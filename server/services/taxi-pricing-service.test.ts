import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TAXI_SURGE_CONFIG,
  buildTaxiPricingLocationKey,
  calculateDemandSupplyRatio,
  calculateTaxiPeakPricing,
} from "./taxi-pricing-service";

test("returns normal pricing when demand is lower than supply", () => {
  const pricing = calculateTaxiPeakPricing(
    { baseFare: 50, distanceCharge: 40, timeCharge: 10 },
    { activeRequests: 3, availableDrivers: 5, requestedAt: new Date(2026, 3, 30, 13, 0, 0) },
    DEFAULT_TAXI_SURGE_CONFIG,
  );

  assert.equal(pricing.surgeMultiplier, 1);
  assert.equal(pricing.finalFare, 100);
  assert.equal(pricing.adjustmentLabel, "Standard fare");
});

test("applies capped surge pricing when demand greatly exceeds supply", () => {
  const pricing = calculateTaxiPeakPricing(
    { baseFare: 60, distanceCharge: 80, timeCharge: 20 },
    { activeRequests: 20, availableDrivers: 4, requestedAt: new Date(2026, 3, 30, 12, 0, 0) },
    DEFAULT_TAXI_SURGE_CONFIG,
  );

  assert.equal(pricing.surgeMultiplier, 2);
  assert.equal(pricing.finalFare, 320);
  assert.match(pricing.surgeMessage, /2.00x/);
});

test("handles zero available drivers without division errors", () => {
  const pricing = calculateTaxiPeakPricing(
    { baseFare: 40, distanceCharge: 30, timeCharge: 10 },
    { activeRequests: 6, availableDrivers: 0, requestedAt: new Date(2026, 3, 30, 12, 0, 0) },
    DEFAULT_TAXI_SURGE_CONFIG,
  );

  assert.equal(pricing.surgeMultiplier, DEFAULT_TAXI_SURGE_CONFIG.maxMultiplier);
  assert.equal(pricing.availableDrivers, 0);
  assert.equal(pricing.finalFare, 160);
});

test("adds rush hour adjustment on top of demand pricing while respecting the cap", () => {
  const pricing = calculateTaxiPeakPricing(
    { baseFare: 50, distanceCharge: 50, timeCharge: 0 },
    { activeRequests: 5, availableDrivers: 3, requestedAt: new Date(2026, 3, 30, 8, 30, 0) },
    DEFAULT_TAXI_SURGE_CONFIG,
  );

  assert.equal(pricing.surgeMultiplier, 1.32);
  assert.equal(pricing.finalFare, 132);
  assert.ok(pricing.appliedRules.some((rule) => rule.includes("Morning rush")));
});

test("builds stable location keys for pricing buckets", () => {
  assert.equal(buildTaxiPricingLocationKey({ lat: 13.0827, lng: 80.2707 }), "13.08:80.27");
  assert.equal(calculateDemandSupplyRatio(0, 0), 0);
  assert.equal(calculateDemandSupplyRatio(5, 0), Number.POSITIVE_INFINITY);
});