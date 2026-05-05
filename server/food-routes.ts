import type { Express, Request, Response } from "express";
import multer from "multer";
import { z } from "zod";
import { foodStorage } from "./food-storage";
import { requireAuth, requireAdmin, requirePartner } from "./auth";
import { insertFoodRestaurantSchema, insertFoodMenuItemSchema, insertFoodOrderSchema } from "@shared/schema";
import { classifyFoodImage, createImageSearchCacheKey } from "./food-image-search";
import {
  createFoodReview,
  deleteFoodReview,
  getFoodReviews,
  updateFoodReview,
} from "./controllers/food-review-controller";
import { foodRecommendationService } from "./food-recommendations";
import { getFoodDynamicPrice, updateFoodItemDemand } from "./services/food-dynamic-pricing-service";

type ImageSearchResponse = {
  success: boolean;
  cached?: boolean;
  detectedItems: string[];
  predictions: Array<{ name: string; confidence: number }>;
  results: any[];
  message?: string;
};

const imageSearchUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 6 * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype === "image/jpeg" || file.mimetype === "image/jpg" || file.mimetype === "image/png") {
      callback(null, true);
      return;
    }

    callback(new Error("Only PNG and JPEG images are supported"));
  },
});

const imageSearchCache = new Map<string, { expiresAt: number; payload: ImageSearchResponse }>();
const IMAGE_SEARCH_CACHE_TTL_MS = 1000 * 60 * 30;

function getCachedImageSearch(cacheKey: string) {
  const cached = imageSearchCache.get(cacheKey);

  if (!cached) {
    return null;
  }

  if (cached.expiresAt <= Date.now()) {
    imageSearchCache.delete(cacheKey);
    return null;
  }

  return cached.payload;
}

function setCachedImageSearch(cacheKey: string, payload: ImageSearchResponse) {
  imageSearchCache.set(cacheKey, {
    expiresAt: Date.now() + IMAGE_SEARCH_CACHE_TTL_MS,
    payload,
  });
}

function runImageSearchUpload(req: Request, res: Response) {
  return new Promise<void>((resolve, reject) => {
    imageSearchUpload.single("image")(req, res, (error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

const foodOrderCreateSchema = z.object({
  restaurantId: z.string().min(1),
  items: z.array(z.object({
    menuItemId: z.string(),
    name: z.string(),
    price: z.string(),
    quantity: z.number().int().positive(),
    isVeg: z.boolean().optional(),
  })).min(1),
  totalAmount: z.string().min(1),
  deliveryFee: z.string().optional(),
  deliveryAddress: z.string().min(1),
});

const updateFoodOrderStatusSchema = z.object({
  status: z.enum(["placed", "accepted", "preparing", "out_for_delivery", "delivered", "cancelled"]),
});

const updateFoodDemandSchema = z.object({
  action: z.enum(["view", "add_to_cart", "purchase"]).default("view"),
  delta: z.coerce.number().int().min(1).max(100).optional(),
});

const foodDemandActionWeights: Record<"view" | "add_to_cart" | "purchase", number> = {
  view: 1,
  add_to_cart: 3,
  purchase: 5,
};

const restaurantFormSchema = z.object({
  name: z.string().min(1),
  image: z.string().optional().nullable(),
  cuisine: z.array(z.string()).optional(),
  rating: z.string().optional(),
  deliveryTime: z.string().optional(),
  minOrder: z.string().optional(),
  isActive: z.boolean().optional(),
  address: z.string().optional().nullable(),
  ownerId: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  openingTime: z.string().optional(),
  closingTime: z.string().optional(),
});

const menuItemFormSchema = z.object({
  restaurantId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  price: z.string().min(1),
  image: z.string().optional().nullable(),
  category: z.string().optional(),
  isVeg: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
});

function toPlainRecord<T>(value: T): T {
  const recordWithToObject = value as { toObject?: () => T } | null;

  if (recordWithToObject && typeof recordWithToObject === "object" && typeof recordWithToObject.toObject === "function") {
    return recordWithToObject.toObject();
  }

  return value;
}

function serializeFoodRestaurant(restaurant: any) {
  const plainRestaurant = toPlainRecord(restaurant) as Record<string, any>;

  return {
    ...plainRestaurant,
    cuisine: plainRestaurant.cuisine ?? plainRestaurant.cuisineTypes ?? [],
    minOrder: plainRestaurant.minOrder ?? plainRestaurant.minOrderValue ?? 0,
  };
}

function serializeFoodMenuItem(item: any) {
  const plainItem = toPlainRecord(item) as Record<string, any>;

  return {
    ...plainItem,
    isVeg: plainItem.isVeg ?? plainItem.isVegetarian ?? false,
  };
}

function mapRestaurantInput(input: Record<string, unknown>) {
  const cuisine = input.cuisine;
  const cuisineTypes = Array.isArray(cuisine)
    ? cuisine.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : typeof cuisine === "string"
      ? cuisine.split(",").map((value) => value.trim()).filter(Boolean)
      : undefined;

  const mapped: Record<string, unknown> = {
    name: input.name,
    image: input.image ?? undefined,
    rating: input.rating !== undefined && input.rating !== null && input.rating !== "" ? Number(input.rating) : undefined,
    deliveryTime:
      input.deliveryTime !== undefined && input.deliveryTime !== null && input.deliveryTime !== ""
        ? Number.parseInt(String(input.deliveryTime), 10)
        : undefined,
    minOrderValue:
      input.minOrder !== undefined && input.minOrder !== null && input.minOrder !== ""
        ? Number(input.minOrder)
        : undefined,
    isActive: input.isActive,
    address: input.address ?? undefined,
    description: input.description ?? undefined,
    openingTime: input.openingTime,
    closingTime: input.closingTime,
  };

  if (cuisineTypes) {
    mapped.cuisineTypes = cuisineTypes;
  }

  return Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined));
}

function mapMenuItemInput(input: Record<string, unknown>) {
  const mapped: Record<string, unknown> = {
    restaurantId: input.restaurantId,
    name: input.name,
    description: input.description ?? undefined,
    price: input.price !== undefined && input.price !== null && input.price !== "" ? Number(input.price) : undefined,
    image: input.image ?? undefined,
    category: input.category ?? undefined,
    isVegetarian: input.isVeg ?? false,
    isAvailable: input.isAvailable,
  };

  return Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined));
}

function parseListQueryParam(value: unknown) {
  if (Array.isArray(value)) {
    return value.flatMap((item) => String(item).split(",")).map((item) => item.trim()).filter(Boolean);
  }

  if (typeof value !== "string") {
    return [] as string[];
  }

  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function parseNumberQueryParam(value: unknown) {
  if (typeof value !== "string" || value.trim().length === 0) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function registerFoodRoutes(app: Express) {
  // ==================== PUBLIC ROUTES ====================

  app.get("/api/recommendations/trending", async (req, res) => {
    try {
      const result = await foodRecommendationService.getTrendingRecommendations({
        page: parseNumberQueryParam(req.query.page),
        limit: parseNumberQueryParam(req.query.limit),
      });
      res.json(result);
    } catch (error) {
      console.error("Error fetching trending recommendations:", error);
      res.status(500).json({ message: "Failed to fetch trending recommendations" });
    }
  });

  app.get("/api/recommendations/location", async (req, res) => {
    const lat = parseNumberQueryParam(req.query.lat);
    const lng = parseNumberQueryParam(req.query.lng);

    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ message: "lat and lng are required" });
    }

    try {
      const result = await foodRecommendationService.getLocationRecommendations({
        lat,
        lng,
        page: parseNumberQueryParam(req.query.page),
        limit: parseNumberQueryParam(req.query.limit),
      });
      res.json(result);
    } catch (error) {
      console.error("Error fetching location recommendations:", error);
      res.status(500).json({ message: "Failed to fetch location recommendations" });
    }
  });

  app.get("/api/recommendations/user/:userId", requireAuth, async (req, res) => {
    if (req.user?.id !== req.params.userId) {
      return res.status(403).json({ message: "You can only access your own recommendations" });
    }

    try {
      const result = await foodRecommendationService.getUserRecommendations({
        userId: req.params.userId,
        lat: parseNumberQueryParam(req.query.lat),
        lng: parseNumberQueryParam(req.query.lng),
        page: parseNumberQueryParam(req.query.page),
        limit: parseNumberQueryParam(req.query.limit),
        recentItemIds: parseListQueryParam(req.query.recentItemIds),
        favoriteItemIds: parseListQueryParam(req.query.favoriteItemIds),
        searchTerms: parseListQueryParam(req.query.searchTerms),
      });

      res.json(result);
    } catch (error) {
      console.error("Error fetching user recommendations:", error);
      res.status(500).json({ message: "Failed to fetch user recommendations" });
    }
  });

  app.get("/api/food/menu-items/:id/dynamic-price", async (req, res) => {
    try {
      const pricing = await getFoodDynamicPrice(req.params.id, {
        lat: parseNumberQueryParam(req.query.lat),
        lng: parseNumberQueryParam(req.query.lng),
      });

      res.json(pricing);
    } catch (error) {
      if (error instanceof Error && (error.message === "Food item not found" || error.message === "Restaurant not found")) {
        return res.status(404).json({ message: error.message });
      }

      console.error("Error calculating food dynamic price:", error);
      return res.status(500).json({ message: "Failed to calculate food dynamic price" });
    }
  });

  app.post("/api/food/menu-items/:id/update-demand", async (req, res) => {
    try {
      const parsed = updateFoodDemandSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid demand payload" });
      }

      const incrementBy = parsed.data.delta ?? foodDemandActionWeights[parsed.data.action];
      const updatedDemand = updateFoodItemDemand(req.params.id, incrementBy);
      return res.json(updatedDemand);
    } catch (error) {
      console.error("Error updating food item demand:", error);
      return res.status(500).json({ message: "Failed to update food item demand" });
    }
  });

  app.post("/api/image-search", async (req, res) => {
    try {
      await runImageSearchUpload(req, res);
    } catch (error) {
      if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          detectedItems: [],
          predictions: [],
          results: [],
          message: "Image must be 6MB or smaller",
        });
      }

      return res.status(400).json({
        success: false,
        detectedItems: [],
        predictions: [],
        results: [],
        message: error instanceof Error ? error.message : "Invalid image upload",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        detectedItems: [],
        predictions: [],
        results: [],
        message: "Attach an image to search for food",
      });
    }

    try {
      const cacheKey = createImageSearchCacheKey(req.file.buffer);
      const cachedResponse = getCachedImageSearch(cacheKey);

      if (cachedResponse) {
        return res.json({
          ...cachedResponse,
          cached: true,
        });
      }

      const predictions = await classifyFoodImage(req.file.buffer, req.file.mimetype);

      if (predictions.length === 0) {
        return res.status(422).json({
          success: false,
          detectedItems: [],
          predictions: [],
          results: [],
          message: "No food could be identified from that image",
        });
      }

      const detectedItems = predictions.map((prediction) => prediction.name);
      const results = await foodStorage.searchMenuItemsByKeywords(detectedItems);
      const payload: ImageSearchResponse = {
        success: true,
        detectedItems,
        predictions: predictions.map((prediction) => ({
          name: prediction.name,
          confidence: prediction.confidence,
        })),
        results,
        message: results.length === 0 ? "No matching food items found in the menu" : undefined,
      };

      setCachedImageSearch(cacheKey, payload);
      res.json(payload);
    } catch (error) {
      console.error("Error running image search:", error);
      res.status(500).json({
        success: false,
        detectedItems: [],
        predictions: [],
        results: [],
        message: "Image search failed. Please try again.",
      });
    }
  });

  app.get("/api/food/restaurants", async (req, res) => {
    try {
      const { cuisine, search, rating } = req.query;
      const restaurants = await foodStorage.getRestaurants({
        cuisine: cuisine as string | undefined,
        search: search as string | undefined,
        rating: rating ? parseFloat(rating as string) : undefined,
      });
      res.json(restaurants.map(serializeFoodRestaurant));
    } catch (err) {
      console.error("Error fetching restaurants:", err);
      res.status(500).json({ message: "Failed to fetch restaurants" });
    }
  });

  app.get("/api/food/restaurants/:id", async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurant(req.params.id);
      if (!restaurant) {
        return res.status(404).json({ message: "Restaurant not found" });
      }
      const menu = await foodStorage.getMenuItems(req.params.id);
      res.json({
        ...serializeFoodRestaurant(restaurant),
        menu: menu.map(serializeFoodMenuItem),
      });
    } catch (err) {
      console.error("Error fetching restaurant:", err);
      res.status(500).json({ message: "Failed to fetch restaurant" });
    }
  });

  app.get("/api/food/reviews/:foodId", getFoodReviews);

  // ==================== CUSTOMER ROUTES ====================

  app.post("/api/food/reviews", requireAuth, createFoodReview);
  app.put("/api/food/reviews/:id", requireAuth, updateFoodReview);
  app.delete("/api/food/reviews/:id", requireAuth, deleteFoodReview);

  app.post("/api/food/orders", requireAuth, async (req, res) => {
    try {
      const parsed = foodOrderCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid order data" });
      }

      const order = await foodStorage.createFoodOrder({
        userId: req.user!.id,
        restaurantId: parsed.data.restaurantId,
        items: parsed.data.items.map((item) => ({
          itemId: item.menuItemId,
          name: item.name,
          price: Number(item.price),
          quantity: item.quantity,
        })),
        totalAmount: parsed.data.totalAmount,
        deliveryFee: parsed.data.deliveryFee || "30",
        deliveryAddress: parsed.data.deliveryAddress,
        status: "placed",
      });

      parsed.data.items.forEach((item) => {
        updateFoodItemDemand(item.menuItemId, item.quantity * foodDemandActionWeights.purchase);
      });

      res.status(201).json(order);
    } catch (err) {
      console.error("Error creating food order:", err);
      res.status(500).json({ message: "Failed to create order" });
    }
  });

  app.get("/api/food/orders", requireAuth, async (req, res) => {
    try {
      const orders = await foodStorage.getFoodOrders(req.user!.id);
      res.json(orders);
    } catch (err) {
      console.error("Error fetching food orders:", err);
      res.status(500).json({ message: "Failed to fetch orders" });
    }
  });

  // ==================== RESTAURANT OWNER ROUTES ====================

  app.get("/api/food/my-restaurant", requireAuth, async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurantByOwner(req.user!.id);
      if (!restaurant) {
        return res.status(404).json({ message: "No restaurant found for this owner" });
      }
      res.json(serializeFoodRestaurant(restaurant));
    } catch (err) {
      console.error("Error fetching own restaurant:", err);
      res.status(500).json({ message: "Failed to fetch restaurant" });
    }
  });

  app.patch("/api/food/my-restaurant", requireAuth, async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurantByOwner(req.user!.id);
      if (!restaurant) {
        return res.status(404).json({ message: "No restaurant found for this owner" });
      }
      const parsed = restaurantFormSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid data" });
      }
      const updated = await foodStorage.updateRestaurant(restaurant.id, mapRestaurantInput(parsed.data as Record<string, unknown>) as any);
      res.json(updated ? serializeFoodRestaurant(updated) : updated);
    } catch (err) {
      console.error("Error updating restaurant:", err);
      res.status(500).json({ message: "Failed to update restaurant" });
    }
  });

  app.get("/api/food/my-restaurant/menu", requireAuth, async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurantByOwner(req.user!.id);
      if (!restaurant) {
        return res.status(404).json({ message: "No restaurant found" });
      }
      const menu = await foodStorage.getMenuItems(restaurant.id);
      res.json(menu.map(serializeFoodMenuItem));
    } catch (err) {
      console.error("Error fetching menu:", err);
      res.status(500).json({ message: "Failed to fetch menu" });
    }
  });

  app.post("/api/food/my-restaurant/menu", requireAuth, async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurantByOwner(req.user!.id);
      if (!restaurant) {
        return res.status(404).json({ message: "No restaurant found" });
      }
      const parsed = menuItemFormSchema.safeParse({ ...req.body, restaurantId: restaurant.id });
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid menu item data" });
      }
      const item = await foodStorage.createMenuItem(mapMenuItemInput(parsed.data as Record<string, unknown>) as any);
      res.status(201).json(serializeFoodMenuItem(item));
    } catch (err) {
      console.error("Error creating menu item:", err);
      res.status(500).json({ message: "Failed to create menu item" });
    }
  });

  app.patch("/api/food/my-restaurant/menu/:id", requireAuth, async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurantByOwner(req.user!.id);
      if (!restaurant) {
        return res.status(404).json({ message: "No restaurant found" });
      }
      const existing = await foodStorage.getMenuItem(req.params.id);
      if (!existing || existing.restaurantId !== restaurant.id) {
        return res.status(404).json({ message: "Menu item not found" });
      }
      const parsed = menuItemFormSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid data" });
      }
      const updated = await foodStorage.updateMenuItem(req.params.id, mapMenuItemInput(parsed.data as Record<string, unknown>) as any);
      res.json(updated ? serializeFoodMenuItem(updated) : updated);
    } catch (err) {
      console.error("Error updating menu item:", err);
      res.status(500).json({ message: "Failed to update menu item" });
    }
  });

  app.delete("/api/food/my-restaurant/menu/:id", requireAuth, async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurantByOwner(req.user!.id);
      if (!restaurant) {
        return res.status(404).json({ message: "No restaurant found" });
      }
      const existing = await foodStorage.getMenuItem(req.params.id);
      if (!existing || existing.restaurantId !== restaurant.id) {
        return res.status(404).json({ message: "Menu item not found" });
      }
      await foodStorage.deleteMenuItem(req.params.id);
      res.sendStatus(204);
    } catch (err) {
      console.error("Error deleting menu item:", err);
      res.status(500).json({ message: "Failed to delete menu item" });
    }
  });

  app.get("/api/food/my-restaurant/orders", requireAuth, async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurantByOwner(req.user!.id);
      if (!restaurant) {
        return res.status(404).json({ message: "No restaurant found" });
      }
      const orders = await foodStorage.getRestaurantOrders(restaurant.id);
      res.json(orders);
    } catch (err) {
      console.error("Error fetching restaurant orders:", err);
      res.status(500).json({ message: "Failed to fetch orders" });
    }
  });

  app.patch("/api/food/my-restaurant/orders/:id/status", requireAuth, async (req, res) => {
    try {
      const restaurant = await foodStorage.getRestaurantByOwner(req.user!.id);
      if (!restaurant) {
        return res.status(404).json({ message: "No restaurant found" });
      }
      const order = await foodStorage.getFoodOrder(req.params.id);
      if (!order || order.restaurantId !== restaurant.id) {
        return res.status(404).json({ message: "Order not found" });
      }
      const parsed = updateFoodOrderStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid status" });
      }
      const updated = await foodStorage.updateFoodOrderStatus(req.params.id, parsed.data.status);
      res.json(updated);
    } catch (err) {
      console.error("Error updating order status:", err);
      res.status(500).json({ message: "Failed to update order status" });
    }
  });

  // ==================== ADMIN ROUTES ====================

  app.get("/api/admin/food/restaurants", requireAdmin, async (req, res) => {
    try {
      const restaurants = await foodStorage.getAllRestaurants();
      res.json(restaurants.map(serializeFoodRestaurant));
    } catch (err) {
      console.error("Error fetching all restaurants:", err);
      res.status(500).json({ message: "Failed to fetch restaurants" });
    }
  });

  app.post("/api/admin/food/restaurants", requireAdmin, async (req, res) => {
    try {
      const parsed = restaurantFormSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid restaurant data" });
      }
      const restaurant = await foodStorage.createRestaurant(mapRestaurantInput(parsed.data as Record<string, unknown>) as any);
      res.status(201).json(serializeFoodRestaurant(restaurant));
    } catch (err) {
      console.error("Error creating restaurant:", err);
      res.status(500).json({ message: "Failed to create restaurant" });
    }
  });

  app.patch("/api/admin/food/restaurants/:id", requireAdmin, async (req, res) => {
    try {
      const parsed = restaurantFormSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid data" });
      }
      const updated = await foodStorage.updateRestaurant(req.params.id, mapRestaurantInput(parsed.data as Record<string, unknown>) as any);
      if (!updated) {
        return res.status(404).json({ message: "Restaurant not found" });
      }
      res.json(serializeFoodRestaurant(updated));
    } catch (err) {
      console.error("Error updating restaurant:", err);
      res.status(500).json({ message: "Failed to update restaurant" });
    }
  });

  app.delete("/api/admin/food/restaurants/:id", requireAdmin, async (req, res) => {
    try {
      await foodStorage.deleteRestaurant(req.params.id);
      res.sendStatus(204);
    } catch (err) {
      console.error("Error deleting restaurant:", err);
      res.status(500).json({ message: "Failed to delete restaurant" });
    }
  });

  app.get("/api/admin/food/orders", requireAdmin, async (req, res) => {
    try {
      const orders = await foodStorage.getAllFoodOrders();
      res.json(orders);
    } catch (err) {
      console.error("Error fetching all food orders:", err);
      res.status(500).json({ message: "Failed to fetch orders" });
    }
  });

  app.patch("/api/admin/food/orders/:id/status", requireAdmin, async (req, res) => {
    try {
      const parsed = updateFoodOrderStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid status" });
      }
      const updated = await foodStorage.updateFoodOrderStatus(req.params.id, parsed.data.status);
      if (!updated) {
        return res.status(404).json({ message: "Order not found" });
      }
      res.json(updated);
    } catch (err) {
      console.error("Error updating food order status:", err);
      res.status(500).json({ message: "Failed to update order status" });
    }
  });

  app.get("/api/admin/food/menu/:restaurantId", requireAdmin, async (req, res) => {
    try {
      const menu = await foodStorage.getMenuItems(req.params.restaurantId);
      res.json(menu.map(serializeFoodMenuItem));
    } catch (err) {
      console.error("Error fetching menu:", err);
      res.status(500).json({ message: "Failed to fetch menu" });
    }
  });

  app.post("/api/admin/food/menu", requireAdmin, async (req, res) => {
    try {
      const parsed = menuItemFormSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid menu item data" });
      }
      const item = await foodStorage.createMenuItem(mapMenuItemInput(parsed.data as Record<string, unknown>) as any);
      res.status(201).json(serializeFoodMenuItem(item));
    } catch (err) {
      console.error("Error creating menu item:", err);
      res.status(500).json({ message: "Failed to create menu item" });
    }
  });

  app.patch("/api/admin/food/menu/:id", requireAdmin, async (req, res) => {
    try {
      const parsed = menuItemFormSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid data" });
      }
      const updated = await foodStorage.updateMenuItem(req.params.id, mapMenuItemInput(parsed.data as Record<string, unknown>) as any);
      if (!updated) {
        return res.status(404).json({ message: "Menu item not found" });
      }
      res.json(serializeFoodMenuItem(updated));
    } catch (err) {
      console.error("Error updating menu item:", err);
      res.status(500).json({ message: "Failed to update menu item" });
    }
  });

  app.delete("/api/admin/food/menu/:id", requireAdmin, async (req, res) => {
    try {
      await foodStorage.deleteMenuItem(req.params.id);
      res.sendStatus(204);
    } catch (err) {
      console.error("Error deleting menu item:", err);
      res.status(500).json({ message: "Failed to delete menu item" });
    }
  });
}
