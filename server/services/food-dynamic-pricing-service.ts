import { FoodMenuItem, FoodOrder, FoodRestaurant } from "@shared/schema";

const CACHE_TTL_MS = 30_000;
const INTERACTION_TTL_MS = 1000 * 60 * 30;
const MIN_PRICE_MULTIPLIER = 0.82;
const MAX_PRICE_MULTIPLIER = 1.4;
const RECENT_ORDER_WINDOW_MS = 1000 * 60 * 60 * 6;

type TimeBucket = "breakfast" | "lunch" | "dinner" | "late-night" | "standard";

export type FoodDynamicPriceRule = {
  rule: string;
  label: string;
  percentage: number;
  amount: number;
};

export type FoodDynamicPriceResult = {
  itemId: string;
  restaurantId: string;
  basePrice: number;
  dynamicPrice: number;
  minPrice: number;
  maxPrice: number;
  percentageChange: number;
  demandCount: number;
  recentOrders: number;
  distanceKm: number | null;
  timeBucket: TimeBucket;
  appliedRules: FoodDynamicPriceRule[];
  cached: boolean;
  expiresAt: string;
  lastUpdated: string;
  currency: "INR";
};

type CacheEntry = {
  data: FoodDynamicPriceResult;
  expiresAt: number;
  signature: string;
};

type InteractionEntry = {
  score: number;
  expiresAt: number;
};

const pricingCache = new Map<string, CacheEntry>();
const interactionDemand = new Map<string, InteractionEntry>();

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function normalizeCoordinate(value?: number | null) {
  return value == null || Number.isNaN(value) ? null : Number(value.toFixed(3));
}

function buildCacheKey(itemId: string, lat?: number | null, lng?: number | null) {
  return [itemId, normalizeCoordinate(lat) ?? "na", normalizeCoordinate(lng) ?? "na"].join("::");
}

function createRule(rule: string, label: string, percentage: number, basePrice: number): FoodDynamicPriceRule {
  return {
    rule,
    label,
    percentage,
    amount: roundCurrency(basePrice * percentage),
  };
}

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  return earthRadiusKm * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function getTimeBucket(itemName: string, category: string | undefined, now: Date) {
  const haystack = `${itemName} ${category ?? ""}`.toLowerCase();
  const hour = now.getHours();

  if (hour >= 6 && hour < 11) {
    if (/(dosa|idli|breakfast|coffee|tea)/.test(haystack)) {
      return { bucket: "breakfast" as TimeBucket, percentage: -0.06, label: "Breakfast special" };
    }
    return { bucket: "breakfast" as TimeBucket, percentage: 0, label: "" };
  }

  if (hour >= 11 && hour < 16) {
    if (/(biryani|rice|thali|meal|main course)/.test(haystack)) {
      return { bucket: "lunch" as TimeBucket, percentage: 0.05, label: "Lunch rush demand" };
    }
    return { bucket: "lunch" as TimeBucket, percentage: 0, label: "" };
  }

  if (hour >= 18 && hour < 23) {
    if (/(pizza|biryani|noodles|pasta|fried rice|main course)/.test(haystack)) {
      return { bucket: "dinner" as TimeBucket, percentage: 0.08, label: "Dinner peak pricing" };
    }
    return { bucket: "dinner" as TimeBucket, percentage: 0.04, label: "Evening demand" };
  }

  if (hour >= 23 || hour < 5) {
    return { bucket: "late-night" as TimeBucket, percentage: 0.1, label: "Late-night service fee" };
  }

  return { bucket: "standard" as TimeBucket, percentage: 0, label: "" };
}

function getActiveInteractionScore(itemId: string) {
  const existing = interactionDemand.get(itemId);
  if (!existing) {
    return 0;
  }

  if (existing.expiresAt <= Date.now()) {
    interactionDemand.delete(itemId);
    return 0;
  }

  return existing.score;
}

function invalidateFoodPricingCache(itemId: string) {
  for (const cacheKey of pricingCache.keys()) {
    if (cacheKey.startsWith(`${itemId}::`)) {
      pricingCache.delete(cacheKey);
    }
  }
}

export function updateFoodItemDemand(itemId: string, amount = 1) {
  const currentScore = getActiveInteractionScore(itemId);
  interactionDemand.set(itemId, {
    score: currentScore + amount,
    expiresAt: Date.now() + INTERACTION_TTL_MS,
  });

  invalidateFoodPricingCache(itemId);

  return {
    itemId,
    demandCount: currentScore + amount,
    expiresAt: new Date(Date.now() + INTERACTION_TTL_MS).toISOString(),
  };
}

export async function getFoodDynamicPrice(
  itemId: string,
  options: { lat?: number | null; lng?: number | null; now?: Date } = {},
): Promise<FoodDynamicPriceResult> {
  const cacheKey = buildCacheKey(itemId, options.lat, options.lng);
  const cached = pricingCache.get(cacheKey);
  const now = options.now ?? new Date();

  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.data,
      cached: true,
      expiresAt: new Date(cached.expiresAt).toISOString(),
    };
  }

  const item = await FoodMenuItem.findById(itemId).lean();
  if (!item) {
    throw new Error("Food item not found");
  }

  const restaurant = await FoodRestaurant.findById(item.restaurantId).lean();
  if (!restaurant) {
    throw new Error("Restaurant not found");
  }

  const recentOrders = await FoodOrder.aggregate([
    {
      $match: {
        createdAt: { $gte: new Date(Date.now() - RECENT_ORDER_WINDOW_MS) },
        items: { $elemMatch: { itemId } },
      },
    },
    { $unwind: "$items" },
    { $match: { "items.itemId": itemId } },
    { $group: { _id: null, quantity: { $sum: "$items.quantity" } } },
  ]);

  const basePrice = roundCurrency(Number(item.price ?? 0));
  if (basePrice <= 0) {
    throw new Error("Food item base price is invalid");
  }

  const orderDemand = Number(recentOrders[0]?.quantity ?? 0);
  const interactionScore = getActiveInteractionScore(itemId);
  const demandCount = orderDemand + interactionScore;
  const appliedRules: FoodDynamicPriceRule[] = [];

  if (demandCount >= 10) {
    appliedRules.push(createRule("demand", `High demand (${demandCount} active signals)`, demandCount >= 20 ? 0.12 : 0.07, basePrice));
  } else if (demandCount <= 1) {
    appliedRules.push(createRule("demand", "Low demand discount", -0.05, basePrice));
  }

  if (Number(item.rating ?? 0) >= 4.5 || Number(restaurant.rating ?? 0) >= 4.5) {
    appliedRules.push(createRule("quality", "Top-rated seller premium", 0.04, basePrice));
  }

  if (Number(item.reviewCount ?? 0) >= 15) {
    appliedRules.push(createRule("bestseller", "Best-seller momentum", 0.03, basePrice));
  }

  const timeBucket = getTimeBucket(item.name, item.category, now);
  if (timeBucket.percentage !== 0) {
    appliedRules.push(createRule("time", timeBucket.label, timeBucket.percentage, basePrice));
  }

  let distanceKm: number | null = null;
  if (options.lat != null && options.lng != null && restaurant.lat != null && restaurant.lng != null) {
    distanceKm = haversineDistanceKm(options.lat, options.lng, restaurant.lat, restaurant.lng);
    if (distanceKm <= 3) {
      appliedRules.push(createRule("distance", "Nearby kitchen efficiency", -0.03, basePrice));
    } else if (distanceKm >= 8) {
      appliedRules.push(createRule("distance", "Long-distance prep adjustment", 0.05, basePrice));
    }
  }

  if (item.isSpicy && timeBucket.bucket === "late-night") {
    appliedRules.push(createRule("offer", "Late-night comfort discount", -0.04, basePrice));
  }

  if (item.isVegetarian && timeBucket.bucket === "breakfast") {
    appliedRules.push(createRule("offer", "Breakfast veg offer", -0.03, basePrice));
  }

  const combinedPercentage = appliedRules.reduce((sum, rule) => sum + rule.percentage, 0);
  const rawDynamicPrice = basePrice * (1 + combinedPercentage);
  const minPrice = roundCurrency(basePrice * MIN_PRICE_MULTIPLIER);
  const maxPrice = roundCurrency(basePrice * MAX_PRICE_MULTIPLIER);
  const dynamicPrice = roundCurrency(clamp(rawDynamicPrice, minPrice, maxPrice));

  if (dynamicPrice !== roundCurrency(rawDynamicPrice)) {
    const guardrailPercentage = roundCurrency((dynamicPrice - rawDynamicPrice) / basePrice);
    appliedRules.push(
      createRule(
        "guardrail",
        dynamicPrice === minPrice ? "Minimum pricing guardrail" : "Maximum pricing guardrail",
        guardrailPercentage,
        basePrice,
      ),
    );
  }

  const expiresAt = Date.now() + CACHE_TTL_MS;
  const result: FoodDynamicPriceResult = {
    itemId,
    restaurantId: String(item.restaurantId),
    basePrice,
    dynamicPrice,
    minPrice,
    maxPrice,
    percentageChange: roundCurrency(((dynamicPrice - basePrice) / basePrice) * 100),
    demandCount,
    recentOrders: orderDemand,
    distanceKm,
    timeBucket: timeBucket.bucket,
    appliedRules,
    cached: false,
    expiresAt: new Date(expiresAt).toISOString(),
    lastUpdated: new Date(item.updatedAt ?? now).toISOString(),
    currency: "INR",
  };

  const signature = JSON.stringify({
    dynamicPrice: result.dynamicPrice,
    percentageChange: result.percentageChange,
    appliedRules: result.appliedRules.map((rule) => [rule.rule, rule.percentage, rule.label]),
  });

  pricingCache.set(cacheKey, {
    data: result,
    expiresAt,
    signature,
  });

  return result;
}