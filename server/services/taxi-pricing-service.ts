import mongoose, { Schema } from "mongoose";
import { TaxiRide, TaxiVehicleType } from "@shared/schema";
import { taxiStorage } from "../taxi-storage";

export type TaxiSurgeConfig = {
  maxMultiplier: number;
  highDemandRadiusKm: number;
  demandBuckets: Array<{
    minRatio: number;
    maxRatio?: number;
    multiplier: number;
    label: string;
  }>;
  rushHours: Array<{
    startHour: number;
    endHour: number;
    multiplier: number;
    label: string;
  }>;
  rainMultiplier: number;
  holidayMultiplier: number;
};

export type TaxiDemandSnapshot = {
  activeRequests: number;
  availableDrivers: number;
  requestedAt?: Date;
  isRaining?: boolean;
  isHoliday?: boolean;
};

export type TaxiFareComponents = {
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
};

export type TaxiPeakPricingBreakdown = {
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
  subtotal: number;
  surgeMultiplier: number;
  surgeAmount: number;
  finalFare: number;
  demandSupplyRatio: number;
  activeRequests: number;
  availableDrivers: number;
  adjustmentLabel: string;
  surgeMessage: string;
  appliedRules: string[];
};

export type TaxiPricingQuoteInput = {
  vehicleTypeId: string;
  pickup: { lat: number; lng: number; address?: string };
  drop: { lat: number; lng: number; address?: string };
  distanceKm: number;
  durationMin: number;
  requestedAt?: Date;
  isRaining?: boolean;
  isHoliday?: boolean;
};

export type TaxiPricingQuote = TaxiPeakPricingBreakdown & {
  vehicleTypeId: string;
  vehicleName: string;
  pickup: TaxiPricingQuoteInput["pickup"];
  drop: TaxiPricingQuoteInput["drop"];
  requestedAt: string;
  locationKey: string;
};

type TaxiSurgeConfigDocument = TaxiSurgeConfig & {
  _id: string;
  updatedAt: Date;
  createdAt: Date;
};

type TaxiPricingLogDocument = {
  _id: string;
  pickupLat: number;
  pickupLng: number;
  dropLat: number;
  dropLng: number;
  locationKey: string;
  requestedAt: Date;
  vehicleTypeId: string;
  vehicleName: string;
  activeRequests: number;
  availableDrivers: number;
  demandSupplyRatio: number;
  surgeMultiplier: number;
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
  subtotal: number;
  finalFare: number;
  appliedRules: string[];
  createdAt: Date;
};

export const DEFAULT_TAXI_SURGE_CONFIG: TaxiSurgeConfig = {
  maxMultiplier: 2,
  highDemandRadiusKm: 3,
  demandBuckets: [
    { minRatio: 0, maxRatio: 1, multiplier: 1, label: "Normal demand" },
    { minRatio: 1, maxRatio: 2, multiplier: 1.2, label: "Elevated demand" },
    { minRatio: 2, maxRatio: 3, multiplier: 1.5, label: "High demand" },
    { minRatio: 3, multiplier: 2, label: "Very high demand" },
  ],
  rushHours: [
    { startHour: 8, endHour: 11, multiplier: 1.1, label: "Morning rush" },
    { startHour: 17, endHour: 21, multiplier: 1.15, label: "Evening rush" },
  ],
  rainMultiplier: 1.1,
  holidayMultiplier: 1.15,
};

const TAXI_SURGE_CONFIG_ID = "default-taxi-surge-config";
const ACTIVE_REQUEST_STATUSES = ["searching", "driver_assigned", "arriving"] as const;

const taxiSurgeConfigSchema = new Schema<TaxiSurgeConfigDocument>({
  _id: { type: String, required: true },
  maxMultiplier: { type: Number, required: true, default: DEFAULT_TAXI_SURGE_CONFIG.maxMultiplier },
  highDemandRadiusKm: { type: Number, required: true, default: DEFAULT_TAXI_SURGE_CONFIG.highDemandRadiusKm },
  demandBuckets: {
    type: [{
      minRatio: { type: Number, required: true },
      maxRatio: { type: Number },
      multiplier: { type: Number, required: true },
      label: { type: String, required: true },
    }],
    required: true,
    default: DEFAULT_TAXI_SURGE_CONFIG.demandBuckets,
  },
  rushHours: {
    type: [{
      startHour: { type: Number, required: true },
      endHour: { type: Number, required: true },
      multiplier: { type: Number, required: true },
      label: { type: String, required: true },
    }],
    required: true,
    default: DEFAULT_TAXI_SURGE_CONFIG.rushHours,
  },
  rainMultiplier: { type: Number, required: true, default: DEFAULT_TAXI_SURGE_CONFIG.rainMultiplier },
  holidayMultiplier: { type: Number, required: true, default: DEFAULT_TAXI_SURGE_CONFIG.holidayMultiplier },
}, { timestamps: true });

const taxiPricingLogSchema = new Schema<TaxiPricingLogDocument>({
  _id: { type: String, required: true },
  pickupLat: { type: Number, required: true },
  pickupLng: { type: Number, required: true },
  dropLat: { type: Number, required: true },
  dropLng: { type: Number, required: true },
  locationKey: { type: String, required: true, index: true },
  requestedAt: { type: Date, required: true, index: true },
  vehicleTypeId: { type: String, required: true },
  vehicleName: { type: String, required: true },
  activeRequests: { type: Number, required: true },
  availableDrivers: { type: Number, required: true },
  demandSupplyRatio: { type: Number, required: true },
  surgeMultiplier: { type: Number, required: true, index: true },
  baseFare: { type: Number, required: true },
  distanceCharge: { type: Number, required: true },
  timeCharge: { type: Number, required: true },
  subtotal: { type: Number, required: true },
  finalFare: { type: Number, required: true },
  appliedRules: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now, index: true },
});

const TaxiSurgeConfigModel = (mongoose.models.TaxiSurgeConfig as mongoose.Model<TaxiSurgeConfigDocument> | undefined)
  ?? mongoose.model<TaxiSurgeConfigDocument>("TaxiSurgeConfig", taxiSurgeConfigSchema);

const TaxiPricingLogModel = (mongoose.models.TaxiPricingLog as mongoose.Model<TaxiPricingLogDocument> | undefined)
  ?? mongoose.model<TaxiPricingLogDocument>("TaxiPricingLog", taxiPricingLogSchema);

function roundMoney(value: number) {
  return Number(value.toFixed(2));
}

function mergeTaxiSurgeConfig(
  baseConfig: TaxiSurgeConfig,
  nextConfig?: Partial<TaxiSurgeConfig> | null,
): TaxiSurgeConfig {
  return {
    ...baseConfig,
    ...nextConfig,
    demandBuckets: nextConfig?.demandBuckets?.length ? nextConfig.demandBuckets : baseConfig.demandBuckets,
    rushHours: nextConfig?.rushHours?.length ? nextConfig.rushHours : baseConfig.rushHours,
  };
}

function getBoundingBox(center: { lat: number; lng: number }, radiusKm: number) {
  const latDelta = radiusKm / 111;
  const lngDelta = radiusKm / (111 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.2));

  return {
    minLat: center.lat - latDelta,
    maxLat: center.lat + latDelta,
    minLng: center.lng - lngDelta,
    maxLng: center.lng + lngDelta,
  };
}

function getDistanceKm(start: { lat: number; lng: number }, end: { lat: number; lng: number }) {
  const earthRadiusKm = 6371;
  const latDelta = ((end.lat - start.lat) * Math.PI) / 180;
  const lngDelta = ((end.lng - start.lng) * Math.PI) / 180;
  const startLat = (start.lat * Math.PI) / 180;
  const endLat = (end.lat * Math.PI) / 180;

  const haversine = Math.sin(latDelta / 2) ** 2
    + (Math.cos(startLat) * Math.cos(endLat) * Math.sin(lngDelta / 2) ** 2);

  return 2 * earthRadiusKm * Math.asin(Math.sqrt(haversine));
}

function clampMultiplier(value: number, maxMultiplier: number) {
  return Math.min(Math.max(value, 1), Math.max(maxMultiplier, 1));
}

function getDemandRule(ratio: number, config: TaxiSurgeConfig) {
  return config.demandBuckets.find((bucket) => {
    if (typeof bucket.maxRatio === "number") {
      return ratio >= bucket.minRatio && ratio < bucket.maxRatio;
    }

    return ratio >= bucket.minRatio;
  }) ?? config.demandBuckets[0];
}

function getRushHourRule(requestedAt: Date, config: TaxiSurgeConfig) {
  const hour = requestedAt.getHours();
  return config.rushHours.find((rule) => hour >= rule.startHour && hour < rule.endHour);
}

function resolveSpecialConditions(requestedAt: Date, overrides: { isRaining?: boolean; isHoliday?: boolean }) {
  const month = requestedAt.getMonth();
  const hour = requestedAt.getHours();
  const inferredRain = month >= 5 && month <= 10 && hour >= 16 && hour < 20;
  const inferredHoliday = requestedAt.getDay() === 0;

  return {
    isRaining: overrides.isRaining ?? inferredRain,
    isHoliday: overrides.isHoliday ?? inferredHoliday,
  };
}

export function buildTaxiPricingLocationKey(pickup: { lat: number; lng: number }, precision = 2) {
  return `${pickup.lat.toFixed(precision)}:${pickup.lng.toFixed(precision)}`;
}

export function calculateDemandSupplyRatio(activeRequests: number, availableDrivers: number) {
  if (activeRequests <= 0) {
    return 0;
  }

  if (availableDrivers <= 0) {
    return Number.POSITIVE_INFINITY;
  }

  return activeRequests / availableDrivers;
}

export function calculateTaxiPeakPricing(
  fareComponents: TaxiFareComponents,
  demandSnapshot: TaxiDemandSnapshot,
  config: TaxiSurgeConfig = DEFAULT_TAXI_SURGE_CONFIG,
): TaxiPeakPricingBreakdown {
  const requestedAt = demandSnapshot.requestedAt ?? new Date();
  const specialConditions = resolveSpecialConditions(requestedAt, {
    isRaining: demandSnapshot.isRaining,
    isHoliday: demandSnapshot.isHoliday,
  });
  const activeRequests = Math.max(0, demandSnapshot.activeRequests);
  const availableDrivers = Math.max(0, demandSnapshot.availableDrivers);
  const subtotal = roundMoney(fareComponents.baseFare + fareComponents.distanceCharge + fareComponents.timeCharge);
  const ratio = calculateDemandSupplyRatio(activeRequests, availableDrivers);
  const appliedRules: string[] = [];

  let multiplier = getDemandRule(Number.isFinite(ratio) ? ratio : config.demandBuckets[config.demandBuckets.length - 1]?.minRatio ?? 3, config)?.multiplier ?? 1;
  let adjustmentLabel = getDemandRule(Number.isFinite(ratio) ? ratio : config.demandBuckets[config.demandBuckets.length - 1]?.minRatio ?? 3, config)?.label ?? "Standard fare";

  if (!Number.isFinite(ratio) && activeRequests > 0) {
    multiplier = config.maxMultiplier;
    adjustmentLabel = "No drivers nearby";
    appliedRules.push("No available drivers near pickup");
  } else if (multiplier > 1) {
    appliedRules.push(`${adjustmentLabel} (${ratio.toFixed(2)} demand/supply)`);
  }

  const rushHourRule = getRushHourRule(requestedAt, config);
  if (rushHourRule) {
    multiplier *= rushHourRule.multiplier;
    appliedRules.push(rushHourRule.label);
  }

  if (specialConditions.isRaining) {
    multiplier *= config.rainMultiplier;
    appliedRules.push("Rain pricing");
  }

  if (specialConditions.isHoliday) {
    multiplier *= config.holidayMultiplier;
    appliedRules.push("Holiday pricing");
  }

  const surgeMultiplier = clampMultiplier(multiplier, config.maxMultiplier);
  const finalFare = roundMoney(subtotal * surgeMultiplier);
  const surgeAmount = roundMoney(finalFare - subtotal);

  return {
    baseFare: roundMoney(fareComponents.baseFare),
    distanceCharge: roundMoney(fareComponents.distanceCharge),
    timeCharge: roundMoney(fareComponents.timeCharge),
    subtotal,
    surgeMultiplier,
    surgeAmount,
    finalFare,
    demandSupplyRatio: Number.isFinite(ratio) ? Number(ratio.toFixed(2)) : ratio,
    activeRequests,
    availableDrivers,
    adjustmentLabel: surgeMultiplier > 1 ? adjustmentLabel : "Standard fare",
    surgeMessage: surgeMultiplier > 1
      ? `High demand in your area. Prices are ${surgeMultiplier.toFixed(2)}x higher than usual.`
      : "Prices are normal in your area.",
    appliedRules,
  };
}

async function countActiveRideRequestsNearPickup(
  pickup: { lat: number; lng: number },
  radiusKm: number,
) {
  const bounds = getBoundingBox(pickup, radiusKm);
  const rides = await TaxiRide.find({
    status: { $in: ACTIVE_REQUEST_STATUSES },
    pickupLat: { $gte: bounds.minLat, $lte: bounds.maxLat },
    pickupLng: { $gte: bounds.minLng, $lte: bounds.maxLng },
  }).lean();

  return rides.filter((ride) => getDistanceKm(pickup, { lat: ride.pickupLat, lng: ride.pickupLng }) <= radiusKm).length;
}

async function countAvailableDriversNearPickup(
  pickup: { lat: number; lng: number },
  radiusKm: number,
  requestedVehicleType?: string,
) {
  const nearbyVehicles = await taxiStorage.getNearbyTaxiVehicles(pickup, { count: 50 });

  return nearbyVehicles.filter((vehicle) => {
    const withinRadius = getDistanceKm(pickup, { lat: vehicle.lat, lng: vehicle.lng }) <= radiusKm;
    if (!withinRadius) {
      return false;
    }

    if (!requestedVehicleType) {
      return true;
    }

    return vehicle.vehicleType.toLowerCase() === requestedVehicleType.toLowerCase();
  }).length;
}

export async function getTaxiSurgeConfig() {
  let config = await TaxiSurgeConfigModel.findById(TAXI_SURGE_CONFIG_ID).lean();

  if (!config) {
    config = (await TaxiSurgeConfigModel.create({
      _id: TAXI_SURGE_CONFIG_ID,
      ...DEFAULT_TAXI_SURGE_CONFIG,
    })).toObject();
  }

  return mergeTaxiSurgeConfig(DEFAULT_TAXI_SURGE_CONFIG, config);
}

export async function updateTaxiSurgeConfig(nextConfig: Partial<TaxiSurgeConfig>) {
  const currentConfig = await getTaxiSurgeConfig();
  const mergedConfig = mergeTaxiSurgeConfig(currentConfig, nextConfig);

  await TaxiSurgeConfigModel.findByIdAndUpdate(
    TAXI_SURGE_CONFIG_ID,
    { _id: TAXI_SURGE_CONFIG_ID, ...mergedConfig },
    { new: true, upsert: true },
  );

  return mergedConfig;
}

async function createTaxiPricingLog(quote: TaxiPricingQuote) {
  await TaxiPricingLogModel.create({
    _id: `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    pickupLat: quote.pickup.lat,
    pickupLng: quote.pickup.lng,
    dropLat: quote.drop.lat,
    dropLng: quote.drop.lng,
    locationKey: quote.locationKey,
    requestedAt: new Date(quote.requestedAt),
    vehicleTypeId: quote.vehicleTypeId,
    vehicleName: quote.vehicleName,
    activeRequests: quote.activeRequests,
    availableDrivers: quote.availableDrivers,
    demandSupplyRatio: Number.isFinite(quote.demandSupplyRatio) ? quote.demandSupplyRatio : 999,
    surgeMultiplier: quote.surgeMultiplier,
    baseFare: quote.baseFare,
    distanceCharge: quote.distanceCharge,
    timeCharge: quote.timeCharge,
    subtotal: quote.subtotal,
    finalFare: quote.finalFare,
    appliedRules: quote.appliedRules,
  });
}

export async function getTaxiPricingLogs(limit = 50) {
  return TaxiPricingLogModel.find()
    .sort({ createdAt: -1 })
    .limit(Math.max(1, Math.min(limit, 200)))
    .lean();
}

export async function calculateTaxiPricingQuote(input: TaxiPricingQuoteInput) {
  const requestedAt = input.requestedAt ?? new Date();
  const surgeConfig = await getTaxiSurgeConfig();
  const vehicleType = await TaxiVehicleType.findById(input.vehicleTypeId).lean();

  if (!vehicleType) {
    throw new Error("Vehicle type not found");
  }

  const activeRequests = await countActiveRideRequestsNearPickup(input.pickup, surgeConfig.highDemandRadiusKm);
  const availableDrivers = await countAvailableDriversNearPickup(input.pickup, surgeConfig.highDemandRadiusKm, vehicleType.name);
  const distanceCharge = Number(vehicleType.pricePerKm) * input.distanceKm;
  const timeCharge = Number(vehicleType.pricePerMinute) * input.durationMin;

  const breakdown = calculateTaxiPeakPricing(
    {
      baseFare: Number(vehicleType.baseFare),
      distanceCharge,
      timeCharge,
    },
    {
      activeRequests,
      availableDrivers,
      requestedAt,
      isRaining: input.isRaining,
      isHoliday: input.isHoliday,
    },
    surgeConfig,
  );

  const quote: TaxiPricingQuote = {
    ...breakdown,
    vehicleTypeId: input.vehicleTypeId,
    vehicleName: vehicleType.name,
    pickup: input.pickup,
    drop: input.drop,
    requestedAt: requestedAt.toISOString(),
    locationKey: buildTaxiPricingLocationKey(input.pickup),
  };

  await createTaxiPricingLog(quote);
  return quote;
}