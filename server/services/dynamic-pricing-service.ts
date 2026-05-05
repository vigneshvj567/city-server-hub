import { PriceChangeLog } from "@shared/schema";
import { storage } from "../storage";

const CACHE_TTL_MS = 30_000;
const LOW_STOCK_THRESHOLD = 10;
const HIGH_DEMAND_THRESHOLD = 12;
const MIN_PRICE_MULTIPLIER = 0.8;
const MAX_PRICE_MULTIPLIER = 1.35;

const LOCATION_ADJUSTMENTS: Record<string, number> = {
  mumbai: 0.06,
  delhi: 0.05,
  bengaluru: 0.04,
  bangalore: 0.04,
  chennai: 0.03,
  hyderabad: 0.035,
  kolkata: 0.025,
};

const SPECIAL_EVENT_ADJUSTMENTS: Record<string, { label: string; percentage: number }> = {
  festival: { label: "Festival demand surge", percentage: 0.12 },
  flash_sale: { label: "Flash sale discount", percentage: -0.1 },
  weekend_offer: { label: "Weekend offer", percentage: -0.06 },
};

type TimeBucket = "peak" | "off-peak" | "standard";

export type DynamicPriceRule = {
  rule: string;
  label: string;
  percentage: number;
  amount: number;
};

export type DynamicPriceResult = {
  productId: string;
  basePrice: number;
  dynamicPrice: number;
  minPrice: number;
  maxPrice: number;
  percentageChange: number;
  demandCount: number;
  currentStock: number;
  location: string | null;
  specialEvent: string | null;
  timeBucket: TimeBucket;
  appliedRules: DynamicPriceRule[];
  cached: boolean;
  expiresAt: string;
  lastUpdated: string;
  currency: "INR";
};

type PricingCacheEntry = {
  data: DynamicPriceResult;
  expiresAt: number;
  signature: string;
};

const pricingCache = new Map<string, PricingCacheEntry>();

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function normalizeKeyPart(value?: string | null) {
  return value?.trim().toLowerCase() || "default";
}

function buildCacheKey(productId: string, location?: string | null, eventCode?: string | null) {
  return [productId, normalizeKeyPart(location), normalizeKeyPart(eventCode)].join("::");
}

function createRule(rule: string, label: string, percentage: number, basePrice: number): DynamicPriceRule {
  return {
    rule,
    label,
    percentage,
    amount: roundCurrency(basePrice * percentage),
  };
}

function getTimePricingRule(basePrice: number, now: Date) {
  const hour = now.getHours();

  if (hour >= 18 && hour < 22) {
    return {
      timeBucket: "peak" as TimeBucket,
      rule: createRule("time", "Peak-hour surge", 0.06, basePrice),
    };
  }

  if (hour >= 1 && hour < 6) {
    return {
      timeBucket: "off-peak" as TimeBucket,
      rule: createRule("time", "Off-peak discount", -0.08, basePrice),
    };
  }

  return {
    timeBucket: "standard" as TimeBucket,
    rule: null,
  };
}

function invalidatePricingCache(productId: string) {
  for (const cacheKey of pricingCache.keys()) {
    if (cacheKey.startsWith(`${productId}::`)) {
      pricingCache.delete(cacheKey);
    }
  }
}

async function persistPriceLog(result: DynamicPriceResult) {
  try {
    await PriceChangeLog.create({
      productId: result.productId,
      location: result.location ?? undefined,
      eventCode: result.specialEvent ?? undefined,
      basePrice: result.basePrice,
      finalPrice: result.dynamicPrice,
      percentageChange: result.percentageChange,
      demandCount: result.demandCount,
      currentStock: result.currentStock,
      adjustments: result.appliedRules,
    });
  } catch (error) {
    console.error("Failed to persist dynamic price log:", error);
  }
}

export async function updateProductDemand(productId: string, amount = 1) {
  const updatedProduct = await storage.incrementProductDemand(productId, amount);
  if (updatedProduct) {
    invalidatePricingCache(productId);
  }
  return updatedProduct;
}

export async function getDynamicPrice(
  productId: string,
  userLocation?: string | null,
  options: { specialEvent?: string | null; now?: Date } = {},
): Promise<DynamicPriceResult> {
  const cacheKey = buildCacheKey(productId, userLocation, options.specialEvent);
  const now = options.now ?? new Date();
  const cachedEntry = pricingCache.get(cacheKey);

  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    return {
      ...cachedEntry.data,
      cached: true,
      expiresAt: new Date(cachedEntry.expiresAt).toISOString(),
    };
  }

  const product = await storage.getProduct(productId);
  if (!product) {
    throw new Error("Product not found");
  }

  const basePrice = roundCurrency(Number(product.basePrice ?? product.price ?? 0));
  if (basePrice <= 0) {
    throw new Error("Product base price is invalid");
  }

  const currentStock = Number(product.currentStock ?? product.stock ?? 0);
  const demandCount = Number(product.demandCount ?? 0);
  const appliedRules: DynamicPriceRule[] = [];

  if (currentStock < LOW_STOCK_THRESHOLD) {
    const percentage = currentStock < 3 ? 0.2 : currentStock < 6 ? 0.15 : 0.1;
    appliedRules.push(createRule("stock", `Low stock (${Math.max(currentStock, 0)} left)`, percentage, basePrice));
  }

  if (demandCount > HIGH_DEMAND_THRESHOLD) {
    const percentage = demandCount > 40 ? 0.15 : demandCount > 24 ? 0.1 : 0.05;
    appliedRules.push(createRule("demand", `High demand (${demandCount} recent interactions)`, percentage, basePrice));
  }

  const timeRule = getTimePricingRule(basePrice, now);
  if (timeRule.rule) {
    appliedRules.push(timeRule.rule);
  }

  const normalizedLocation = normalizeKeyPart(userLocation);
  const locationAdjustment = LOCATION_ADJUSTMENTS[normalizedLocation];
  if (locationAdjustment) {
    appliedRules.push(
      createRule("location", `Location adjustment for ${userLocation?.trim() ?? normalizedLocation}`, locationAdjustment, basePrice),
    );
  }

  const normalizedEvent = normalizeKeyPart(options.specialEvent);
  const eventAdjustment = SPECIAL_EVENT_ADJUSTMENTS[normalizedEvent];
  if (eventAdjustment) {
    appliedRules.push(createRule("event", eventAdjustment.label, eventAdjustment.percentage, basePrice));
  }

  const combinedPercentage = appliedRules.reduce((sum, rule) => sum + rule.percentage, 0);
  const rawDynamicPrice = basePrice * (1 + combinedPercentage);
  const minPrice = roundCurrency(basePrice * MIN_PRICE_MULTIPLIER);
  const maxPrice = roundCurrency(basePrice * MAX_PRICE_MULTIPLIER);
  const dynamicPrice = roundCurrency(clamp(rawDynamicPrice, minPrice, maxPrice));

  if (dynamicPrice !== roundCurrency(rawDynamicPrice)) {
    const protectedPercentage = roundCurrency((dynamicPrice - rawDynamicPrice) / basePrice);
    appliedRules.push(
      createRule(
        "guardrail",
        dynamicPrice === minPrice ? "Minimum pricing guardrail" : "Maximum pricing guardrail",
        protectedPercentage,
        basePrice,
      ),
    );
  }

  const expiresAt = Date.now() + CACHE_TTL_MS;
  const result: DynamicPriceResult = {
    productId,
    basePrice,
    dynamicPrice,
    minPrice,
    maxPrice,
    percentageChange: roundCurrency(((dynamicPrice - basePrice) / basePrice) * 100),
    demandCount,
    currentStock,
    location: userLocation?.trim() || null,
    specialEvent: normalizedEvent === "default" ? null : normalizedEvent,
    timeBucket: timeRule.timeBucket,
    appliedRules,
    cached: false,
    expiresAt: new Date(expiresAt).toISOString(),
    lastUpdated: new Date(product.lastUpdated ?? product.updatedAt ?? now).toISOString(),
    currency: "INR",
  };

  const signature = JSON.stringify({
    dynamicPrice: result.dynamicPrice,
    percentageChange: result.percentageChange,
    rules: result.appliedRules.map((rule) => [rule.rule, rule.percentage, rule.label]),
  });

  pricingCache.set(cacheKey, {
    data: result,
    expiresAt,
    signature,
  });

  if (!cachedEntry || cachedEntry.signature !== signature) {
    await persistPriceLog(result);
  }

  return result;
}