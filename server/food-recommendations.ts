import { FoodMenuItem, FoodOrder, FoodRestaurant } from "@shared/schema";

const RECOMMENDATION_CACHE_TTL_MS = 1000 * 60 * 5;
const CATALOG_CACHE_TTL_MS = 1000 * 60 * 2;
const RECENT_ORDER_WINDOW_MS = 1000 * 60 * 60 * 24 * 7;

type CatalogRestaurant = {
  _id: string;
  name: string;
  image?: string;
  rating?: number;
  reviewCount?: number;
  deliveryTime?: number;
  deliveryFee?: number;
  minOrderValue?: number;
  cuisineTypes?: string[];
  lat?: number;
  lng?: number;
  isActive?: boolean;
};

type CatalogItem = {
  _id: string;
  restaurantId: string;
  name: string;
  description?: string;
  price: number;
  category?: string;
  image?: string;
  isVegetarian?: boolean;
  isSpicy?: boolean;
  rating?: number;
  reviewCount?: number;
  isAvailable?: boolean;
};

type CatalogOrder = {
  _id: string;
  userId: string;
  restaurantId: string;
  items?: Array<{ itemId?: string; name?: string; quantity?: number; price?: number }>;
  createdAt?: Date | string;
};

type CatalogEntry = {
  item: CatalogItem;
  restaurant: CatalogRestaurant;
  totalOrders: number;
  recentOrders: number;
};

type UserProfile = {
  orderCount: number;
  orderedItemIds: Set<string>;
  recentOrderedItemIds: string[];
  cuisineCounts: Map<string, number>;
  categoryCounts: Map<string, number>;
  restaurantCounts: Map<string, number>;
  averagePrice: number;
};

export type FoodRecommendationItem = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantImage?: string;
  restaurantRating: number;
  name: string;
  description?: string;
  category?: string;
  cuisine: string[];
  image?: string;
  price: number;
  rating: number;
  reviewCount: number;
  isVeg: boolean;
  isSpicy: boolean;
  deliveryTime: number;
  deliveryFee: number;
  distanceKm?: number;
  badges: string[];
  reason: string;
  offerText?: string;
};

export type RecommendationSectionResult = {
  items: FoodRecommendationItem[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
};

export type UserRecommendationResponse = {
  recommendedForYou: RecommendationSectionResult;
  popularNearYou: RecommendationSectionResult;
  trendingNow: RecommendationSectionResult;
  becauseYouOrdered: RecommendationSectionResult;
  generatedAt: string;
};

type RecommendationQuery = {
  userId?: string;
  lat?: number;
  lng?: number;
  page?: number;
  limit?: number;
  recentItemIds?: string[];
  favoriteItemIds?: string[];
  searchTerms?: string[];
};

type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

function normalizeText(value: string | undefined | null) {
  return (value ?? "").trim().toLowerCase();
}

function uniqueStrings(values: Array<string | undefined | null>) {
  return Array.from(new Set(values.map((value) => normalizeText(value)).filter(Boolean)));
}

function clampPage(value?: number) {
  if (!value || Number.isNaN(value)) {
    return 1;
  }

  return Math.max(1, Math.trunc(value));
}

function clampLimit(value?: number) {
  if (!value || Number.isNaN(value)) {
    return 10;
  }

  return Math.min(20, Math.max(1, Math.trunc(value)));
}

function paginateItems<T>(items: T[], page: number, limit: number): { items: T[]; total: number; hasMore: boolean } {
  const start = (page - 1) * limit;
  const paginated = items.slice(start, start + limit);

  return {
    items: paginated,
    total: items.length,
    hasMore: start + limit < items.length,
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

function getMealWindow() {
  const hour = new Date().getHours();

  if (hour >= 5 && hour < 11) {
    return "breakfast" as const;
  }

  if (hour >= 11 && hour < 16) {
    return "lunch" as const;
  }

  if (hour >= 16 && hour < 23) {
    return "dinner" as const;
  }

  return "late-night" as const;
}

function getMealBoost(entry: CatalogEntry) {
  const haystack = [
    entry.item.name,
    entry.item.category,
    entry.item.description,
    ...(entry.restaurant.cuisineTypes ?? []),
  ]
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .join(" ")
    .toLowerCase();

  const mealWindow = getMealWindow();
  if (mealWindow === "breakfast" && /(dosa|idli|breakfast|coffee|tea)/.test(haystack)) {
    return 6;
  }

  if (mealWindow === "lunch" && /(biryani|rice|thali|meal|naan|curry)/.test(haystack)) {
    return 6;
  }

  if (mealWindow === "dinner" && /(pizza|biryani|noodle|fried rice|pasta|main course)/.test(haystack)) {
    return 6;
  }

  if (mealWindow === "late-night" && /(pizza|burger|noodle|dessert|biryani|coffee)/.test(haystack)) {
    return 5;
  }

  return 0;
}

function sumMap(map: Map<string, number>, key: string, increment = 1) {
  map.set(key, (map.get(key) ?? 0) + increment);
}

function overlapScore(left: Set<string>, right: Set<string>) {
  if (left.size === 0 || right.size === 0) {
    return 0;
  }

  let overlap = 0;
  for (const value of left) {
    if (right.has(value)) {
      overlap += 1;
    }
  }

  return overlap;
}

class FoodRecommendationService {
  private responseCache = new Map<string, CacheEntry<unknown>>();
  private catalogCache: CacheEntry<{
    entries: CatalogEntry[];
    itemById: Map<string, CatalogEntry>;
    itemIdByRestaurantAndName: Map<string, string>;
    orders: CatalogOrder[];
  }> | null = null;

  private getCacheKey(prefix: string, query: RecommendationQuery) {
    return JSON.stringify({
      prefix,
      userId: query.userId,
      lat: query.lat,
      lng: query.lng,
      page: clampPage(query.page),
      limit: clampLimit(query.limit),
      recentItemIds: uniqueStrings(query.recentItemIds ?? []),
      favoriteItemIds: uniqueStrings(query.favoriteItemIds ?? []),
      searchTerms: uniqueStrings(query.searchTerms ?? []),
    });
  }

  private getCached<T>(key: string) {
    const cached = this.responseCache.get(key);
    if (!cached) {
      return null;
    }

    if (cached.expiresAt <= Date.now()) {
      this.responseCache.delete(key);
      return null;
    }

    return cached.value as T;
  }

  private setCached<T>(key: string, value: T) {
    this.responseCache.set(key, {
      expiresAt: Date.now() + RECOMMENDATION_CACHE_TTL_MS,
      value,
    });
  }

  private async getCatalog() {
    if (this.catalogCache && this.catalogCache.expiresAt > Date.now()) {
      return this.catalogCache.value;
    }

    const [restaurants, menuItems, orders] = await Promise.all([
      FoodRestaurant.find({ isActive: true }).lean(),
      FoodMenuItem.find({ isAvailable: true }).lean(),
      FoodOrder.find({}).lean(),
    ]);

    const restaurantById = new Map<string, CatalogRestaurant>(
      restaurants.map((restaurant: any) => [String(restaurant._id), restaurant as CatalogRestaurant]),
    );
    const itemIdByRestaurantAndName = new Map<string, string>();

    for (const item of menuItems as any[]) {
      itemIdByRestaurantAndName.set(
        `${String(item.restaurantId)}::${normalizeText(item.name)}`,
        String(item._id),
      );
    }

    const totalOrdersByItemId = new Map<string, number>();
    const recentOrdersByItemId = new Map<string, number>();
    const now = Date.now();

    for (const order of orders as any[]) {
      const createdAtMs = order.createdAt ? new Date(order.createdAt).getTime() : now;
      for (const orderItem of Array.isArray(order.items) ? order.items : []) {
        const resolvedItemId =
          (typeof orderItem.itemId === "string" && orderItem.itemId) ||
          itemIdByRestaurantAndName.get(`${String(order.restaurantId)}::${normalizeText(orderItem.name)}`);

        if (!resolvedItemId) {
          continue;
        }

        const quantity = Number(orderItem.quantity ?? 1) || 1;
        totalOrdersByItemId.set(resolvedItemId, (totalOrdersByItemId.get(resolvedItemId) ?? 0) + quantity);
        if (now - createdAtMs <= RECENT_ORDER_WINDOW_MS) {
          recentOrdersByItemId.set(resolvedItemId, (recentOrdersByItemId.get(resolvedItemId) ?? 0) + quantity);
        }
      }
    }

    const entries: CatalogEntry[] = (menuItems as any[])
      .map((item) => {
        const restaurant = restaurantById.get(String(item.restaurantId));
        if (!restaurant) {
          return null;
        }

        return {
          item: item as CatalogItem,
          restaurant,
          totalOrders: totalOrdersByItemId.get(String(item._id)) ?? 0,
          recentOrders: recentOrdersByItemId.get(String(item._id)) ?? 0,
        };
      })
      .filter((entry): entry is CatalogEntry => entry !== null);

    const value = {
      entries,
      itemById: new Map(entries.map((entry) => [String(entry.item._id), entry])),
      itemIdByRestaurantAndName,
      orders: orders as CatalogOrder[],
    };

    this.catalogCache = {
      expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
      value,
    };

    return value;
  }

  private buildUserProfiles(orders: CatalogOrder[], itemById: Map<string, CatalogEntry>, itemIdByRestaurantAndName: Map<string, string>) {
    const profiles = new Map<string, UserProfile>();

    for (const order of orders) {
      if (!order.userId) {
        continue;
      }

      const profile = profiles.get(order.userId) ?? {
        orderCount: 0,
        orderedItemIds: new Set<string>(),
        recentOrderedItemIds: [],
        cuisineCounts: new Map<string, number>(),
        categoryCounts: new Map<string, number>(),
        restaurantCounts: new Map<string, number>(),
        averagePrice: 0,
      };

      const priceSamples: number[] = [];

      for (const orderItem of Array.isArray(order.items) ? order.items : []) {
        const resolvedItemId =
          (typeof orderItem.itemId === "string" && orderItem.itemId) ||
          itemIdByRestaurantAndName.get(`${String(order.restaurantId)}::${normalizeText(orderItem.name)}`);
        const entry = resolvedItemId ? itemById.get(resolvedItemId) : undefined;

        if (!entry) {
          continue;
        }

        profile.orderedItemIds.add(String(entry.item._id));
        profile.recentOrderedItemIds.push(String(entry.item._id));
        sumMap(profile.restaurantCounts, String(entry.restaurant._id));
        sumMap(profile.categoryCounts, normalizeText(entry.item.category));
        for (const cuisine of entry.restaurant.cuisineTypes ?? []) {
          sumMap(profile.cuisineCounts, normalizeText(cuisine));
        }
        priceSamples.push(Number(entry.item.price) || 0);
      }

      profile.orderCount += 1;
      if (priceSamples.length > 0) {
        const previousSamples = profile.averagePrice > 0 ? profile.orderCount - 1 : 0;
        const previousTotal = profile.averagePrice * previousSamples;
        const nextTotal = previousTotal + priceSamples.reduce((sum, value) => sum + value, 0) / priceSamples.length;
        profile.averagePrice = nextTotal / profile.orderCount;
      }

      profiles.set(order.userId, profile);
    }

    for (const profile of profiles.values()) {
      profile.recentOrderedItemIds = profile.recentOrderedItemIds.slice(-6).reverse();
    }

    return profiles;
  }

  private buildRecommendationItem(entry: CatalogEntry, options: { distanceKm?: number; reason: string; badges: string[]; offerText?: string }): FoodRecommendationItem {
    return {
      id: String(entry.item._id),
      restaurantId: String(entry.restaurant._id),
      restaurantName: entry.restaurant.name,
      restaurantImage: entry.restaurant.image,
      restaurantRating: Number(entry.restaurant.rating ?? 0),
      name: entry.item.name,
      description: entry.item.description,
      category: entry.item.category,
      cuisine: entry.restaurant.cuisineTypes ?? [],
      image: entry.item.image,
      price: Number(entry.item.price ?? 0),
      rating: Number(entry.item.rating ?? 0),
      reviewCount: Number(entry.item.reviewCount ?? 0),
      isVeg: Boolean(entry.item.isVegetarian),
      isSpicy: Boolean(entry.item.isSpicy),
      deliveryTime: Number(entry.restaurant.deliveryTime ?? 0),
      deliveryFee: Number(entry.restaurant.deliveryFee ?? 0),
      distanceKm: options.distanceKm,
      badges: options.badges,
      reason: options.reason,
      offerText: options.offerText,
    };
  }

  private getBadges(entry: CatalogEntry, options: { distanceKm?: number; isValuePick?: boolean }) {
    const badges: string[] = [];

    if (Number(entry.item.rating ?? 0) >= 4.5 || Number(entry.restaurant.rating ?? 0) >= 4.5) {
      badges.push("Top Rated");
    }
    if (entry.recentOrders >= 2) {
      badges.push("Trending");
    }
    if (entry.totalOrders >= 3) {
      badges.push("Best Seller");
    }
    if (options.distanceKm !== undefined && options.distanceKm <= 3) {
      badges.push("Nearby");
    }
    if (options.isValuePick) {
      badges.push("Value Pick");
    }

    return badges.slice(0, 3);
  }

  private buildSection(items: FoodRecommendationItem[], page: number, limit: number): RecommendationSectionResult {
    const paginated = paginateItems(items, page, limit);

    return {
      items: paginated.items,
      page,
      limit,
      total: paginated.total,
      hasMore: paginated.hasMore,
    };
  }

  async getTrendingRecommendations(query: RecommendationQuery = {}) {
    const cacheKey = this.getCacheKey("trending", query);
    const cached = this.getCached<RecommendationSectionResult>(cacheKey);
    if (cached) {
      return cached;
    }

    const page = clampPage(query.page);
    const limit = clampLimit(query.limit);
    const { entries } = await this.getCatalog();

    const ranked = [...entries]
      .sort((left, right) => {
        const leftScore = left.recentOrders * 10 + left.totalOrders * 4 + Number(left.item.rating ?? 0) * 8 + Number(left.restaurant.rating ?? 0) * 5;
        const rightScore = right.recentOrders * 10 + right.totalOrders * 4 + Number(right.item.rating ?? 0) * 8 + Number(right.restaurant.rating ?? 0) * 5;
        return rightScore - leftScore;
      })
      .map((entry) => {
        const isValuePick = Number(entry.item.price ?? 0) <= 250;
        return this.buildRecommendationItem(entry, {
          badges: this.getBadges(entry, { isValuePick }),
          reason: entry.recentOrders > 0 ? `${entry.recentOrders} recent orders are driving this trend` : "Popular picks across recent orders",
          offerText: isValuePick ? "Budget-friendly pick" : undefined,
        });
      });

    const result = this.buildSection(ranked, page, limit);
    this.setCached(cacheKey, result);
    return result;
  }

  async getLocationRecommendations(query: RecommendationQuery) {
    const cacheKey = this.getCacheKey("location", query);
    const cached = this.getCached<RecommendationSectionResult>(cacheKey);
    if (cached) {
      return cached;
    }

    const page = clampPage(query.page);
    const limit = clampLimit(query.limit);
    const { entries } = await this.getCatalog();

    const ranked = [...entries]
      .map((entry) => {
        const hasCoordinates = query.lat !== undefined && query.lng !== undefined && entry.restaurant.lat !== undefined && entry.restaurant.lng !== undefined;
        const distanceKm = hasCoordinates
          ? haversineDistanceKm(query.lat!, query.lng!, Number(entry.restaurant.lat), Number(entry.restaurant.lng))
          : undefined;
        const distancePenalty = distanceKm !== undefined ? Math.min(distanceKm, 15) * 2.2 : 0;
        const score = Number(entry.restaurant.rating ?? 0) * 9 + Number(entry.item.rating ?? 0) * 6 + entry.totalOrders * 2 + entry.recentOrders * 4 - distancePenalty;
        const isValuePick = Number(entry.item.price ?? 0) <= 250;

        return {
          entry,
          distanceKm,
          isValuePick,
          score,
        };
      })
      .sort((left, right) => right.score - left.score)
      .map(({ entry, distanceKm, isValuePick }) =>
        this.buildRecommendationItem(entry, {
          distanceKm,
          badges: this.getBadges(entry, { distanceKm, isValuePick }),
          reason:
            distanceKm !== undefined
              ? `${distanceKm.toFixed(1)} km away and loved by nearby customers`
              : "Highly rated around your delivery zone",
          offerText: isValuePick ? "Value pick near you" : undefined,
        }),
      );

    const result = this.buildSection(ranked, page, limit);
    this.setCached(cacheKey, result);
    return result;
  }

  async getUserRecommendations(query: RecommendationQuery): Promise<UserRecommendationResponse> {
    const cacheKey = this.getCacheKey("user", query);
    const cached = this.getCached<UserRecommendationResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const page = clampPage(query.page);
    const limit = clampLimit(query.limit);
    const { entries, itemById, itemIdByRestaurantAndName, orders } = await this.getCatalog();
    const profiles = this.buildUserProfiles(orders, itemById, itemIdByRestaurantAndName);
    const userProfile = query.userId ? profiles.get(query.userId) : undefined;
    const recentItemIds = new Set(uniqueStrings(query.recentItemIds ?? []));
    const favoriteItemIds = new Set(uniqueStrings(query.favoriteItemIds ?? []));
    const searchTerms = uniqueStrings(query.searchTerms ?? []);

    const collaborativeBoosts = new Map<string, number>();
    if (userProfile && query.userId) {
      const userCuisineSet = new Set(userProfile.cuisineCounts.keys());
      const userCategorySet = new Set(userProfile.categoryCounts.keys());
      const userRestaurantSet = new Set(userProfile.restaurantCounts.keys());

      for (const [candidateUserId, candidateProfile] of profiles.entries()) {
        if (candidateUserId === query.userId) {
          continue;
        }

        const similarity =
          overlapScore(userProfile.orderedItemIds, candidateProfile.orderedItemIds) * 4 +
          overlapScore(userCuisineSet, new Set(candidateProfile.cuisineCounts.keys())) * 3 +
          overlapScore(userCategorySet, new Set(candidateProfile.categoryCounts.keys())) * 2 +
          overlapScore(userRestaurantSet, new Set(candidateProfile.restaurantCounts.keys())) * 2;

        if (similarity <= 0) {
          continue;
        }

        for (const itemId of candidateProfile.orderedItemIds) {
          collaborativeBoosts.set(itemId, (collaborativeBoosts.get(itemId) ?? 0) + similarity);
        }
      }
    }

    const averagePrice = userProfile?.averagePrice ?? 260;
    const recentAnchorIds = userProfile?.recentOrderedItemIds.length
      ? userProfile.recentOrderedItemIds
      : [...recentItemIds, ...favoriteItemIds].slice(0, 6);
    const recentAnchors = recentAnchorIds
      .map((itemId) => itemById.get(itemId))
      .filter((entry): entry is CatalogEntry => Boolean(entry));

    const recommendedRanked = [...entries]
      .map((entry) => {
        const itemId = String(entry.item._id);
        const haystack = [
          entry.item.name,
          entry.item.description,
          entry.item.category,
          entry.restaurant.name,
          ...(entry.restaurant.cuisineTypes ?? []),
        ]
          .filter((value): value is string => typeof value === "string" && value.length > 0)
          .join(" ")
          .toLowerCase();
        const searchMatchCount = searchTerms.reduce((count, term) => (haystack.includes(term) ? count + 1 : count), 0);
        const cuisineScore = (entry.restaurant.cuisineTypes ?? []).reduce(
          (sum, cuisine) => sum + (userProfile?.cuisineCounts.get(normalizeText(cuisine)) ?? 0),
          0,
        );
        const categoryScore = userProfile?.categoryCounts.get(normalizeText(entry.item.category)) ?? 0;
        const restaurantScore = userProfile?.restaurantCounts.get(String(entry.restaurant._id)) ?? 0;
        const collaborativeScore = collaborativeBoosts.get(itemId) ?? 0;
        const favoriteBoost = favoriteItemIds.has(itemId) ? 18 : 0;
        const recentBoost = recentItemIds.has(itemId) ? 12 : 0;
        const exactOrderedPenalty = userProfile?.orderedItemIds.has(itemId) ? -3 : 0;
        const priceDelta = Math.abs(Number(entry.item.price ?? 0) - averagePrice);
        const priceAffinity = Math.max(0, 10 - priceDelta / 35);
        const hasCoordinates = query.lat !== undefined && query.lng !== undefined && entry.restaurant.lat !== undefined && entry.restaurant.lng !== undefined;
        const distanceKm = hasCoordinates
          ? haversineDistanceKm(query.lat!, query.lng!, Number(entry.restaurant.lat), Number(entry.restaurant.lng))
          : undefined;
        const distanceBoost = distanceKm !== undefined ? Math.max(0, 8 - distanceKm) : 0;
        const timeBoost = getMealBoost(entry);
        const isValuePick = Number(entry.item.price ?? 0) <= averagePrice * 0.9;
        const score =
          Number(entry.item.rating ?? 0) * 8 +
          Number(entry.restaurant.rating ?? 0) * 5 +
          entry.recentOrders * 3 +
          entry.totalOrders * 1.5 +
          cuisineScore * 5 +
          categoryScore * 5 +
          restaurantScore * 4 +
          collaborativeScore * 0.6 +
          favoriteBoost +
          recentBoost +
          searchMatchCount * 10 +
          priceAffinity +
          distanceBoost +
          timeBoost +
          exactOrderedPenalty;

        return {
          entry,
          distanceKm,
          isValuePick,
          score,
          searchMatchCount,
        };
      })
      .sort((left, right) => right.score - left.score)
      .map(({ entry, distanceKm, isValuePick, searchMatchCount }) =>
        this.buildRecommendationItem(entry, {
          distanceKm,
          badges: this.getBadges(entry, { distanceKm, isValuePick }),
          reason:
            searchMatchCount > 0
              ? "Matches what you searched recently"
              : favoriteItemIds.has(String(entry.item._id))
                ? "Saved as one of your favorites"
                : userProfile && userProfile.orderCount > 0
                  ? "Picked for your cuisine, price, and order preferences"
                  : "Recommended from current trends and popular picks",
          offerText: isValuePick ? "Great value for your usual spend" : undefined,
        }),
      );

    const becauseYouOrderedRanked = [...entries]
      .filter((entry) => !recentAnchorIds.includes(String(entry.item._id)))
      .map((entry) => {
        const similarity = recentAnchors.reduce((sum, anchor) => {
          const sameRestaurant = String(anchor.restaurant._id) === String(entry.restaurant._id) ? 4 : 0;
          const sameCategory = normalizeText(anchor.item.category) === normalizeText(entry.item.category) ? 5 : 0;
          const cuisineOverlap = (entry.restaurant.cuisineTypes ?? []).filter((cuisine) =>
            (anchor.restaurant.cuisineTypes ?? []).map((value) => normalizeText(value)).includes(normalizeText(cuisine)),
          ).length * 3;
          const priceGap = Math.abs(Number(anchor.item.price ?? 0) - Number(entry.item.price ?? 0));
          const priceSimilarity = Math.max(0, 4 - priceGap / 60);

          return sum + sameRestaurant + sameCategory + cuisineOverlap + priceSimilarity;
        }, 0);

        const isValuePick = Number(entry.item.price ?? 0) <= averagePrice * 0.95;
        const score = similarity + Number(entry.item.rating ?? 0) * 6 + entry.recentOrders * 2 + getMealBoost(entry);

        return {
          entry,
          similarity,
          isValuePick,
          score,
        };
      })
      .filter((candidate) => candidate.similarity > 0)
      .sort((left, right) => right.score - left.score)
      .map(({ entry, isValuePick }) =>
        this.buildRecommendationItem(entry, {
          badges: this.getBadges(entry, { isValuePick }),
          reason: "Because it matches dishes and cuisines from your recent orders",
          offerText: isValuePick ? "Smart value reorder" : undefined,
        }),
      );

    const trendingNow = await this.getTrendingRecommendations({ page, limit });
    const popularNearYou = await this.getLocationRecommendations({ lat: query.lat, lng: query.lng, page, limit });
    const response: UserRecommendationResponse = {
      recommendedForYou: this.buildSection(recommendedRanked, page, limit),
      popularNearYou,
      trendingNow,
      becauseYouOrdered: this.buildSection(becauseYouOrderedRanked, page, limit),
      generatedAt: new Date().toISOString(),
    };

    this.setCached(cacheKey, response);
    return response;
  }
}

export const foodRecommendationService = new FoodRecommendationService();