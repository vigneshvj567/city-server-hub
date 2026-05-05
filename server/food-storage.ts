import {
  FoodRestaurant,
  FoodMenuItem,
  FoodReview,
  FoodOrder,
  User,
  type InsertFoodRestaurant,
  type InsertFoodMenuItem,
  type InsertFoodReview,
  type InsertFoodOrder,
  generateId,
} from "@shared/schema";

export interface IFoodStorage {
  getRestaurants(filters?: { cuisine?: string; search?: string; rating?: number }): Promise<any[]>;
  getRestaurant(id: string): Promise<any | undefined>;
  getRestaurantByOwner(ownerId: string): Promise<any | undefined>;
  getAllRestaurants(): Promise<any[]>;
  createRestaurant(restaurant: InsertFoodRestaurant): Promise<any>;
  updateRestaurant(id: string, restaurant: Partial<InsertFoodRestaurant>): Promise<any | undefined>;
  deleteRestaurant(id: string): Promise<void>;

  getMenuItems(restaurantId: string): Promise<any[]>;
  getMenuItem(id: string): Promise<any | undefined>;
  createMenuItem(item: InsertFoodMenuItem): Promise<any>;
  updateMenuItem(id: string, item: Partial<InsertFoodMenuItem>): Promise<any | undefined>;
  deleteMenuItem(id: string): Promise<void>;

  getFoodReviewSummary(
    foodId: string,
    options?: { page?: number; limit?: number; sort?: "newest" | "highest" | "lowest"; userId?: string },
  ): Promise<any>;
  getFoodReview(id: string): Promise<any | undefined>;
  createFoodReview(review: InsertFoodReview): Promise<any>;
  updateFoodReview(
    id: string,
    userId: string,
    review: Pick<InsertFoodReview, "rating" | "comment">,
  ): Promise<any | undefined>;
  deleteFoodReview(id: string, userId: string): Promise<boolean>;

  getFoodOrders(userId: string): Promise<any[]>;
  getRestaurantOrders(restaurantId: string): Promise<any[]>;
  getAllFoodOrders(): Promise<any[]>;
  getFoodOrder(id: string): Promise<any | undefined>;
  createFoodOrder(order: InsertFoodOrder): Promise<any>;
  updateFoodOrderStatus(id: string, status: string): Promise<any | undefined>;
  searchMenuItemsByKeywords(keywords: string[]): Promise<any[]>;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function createFuzzyRegex(keyword: string) {
  const pattern = keyword
    .trim()
    .split(/\s+/)
    .map((part) => escapeRegExp(part))
    .join(".*");

  return new RegExp(pattern, "i");
}

export class FoodStorage implements IFoodStorage {
  private generateOrderNumber(): string {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "FO";
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  private async recalculateFoodMenuItemReviewStats(foodId: string) {
    const [stats] = await FoodReview.aggregate([
      { $match: { foodId } },
      {
        $group: {
          _id: "$foodId",
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
        },
      },
    ]);

    const averageRating = stats?.averageRating ? Number(stats.averageRating.toFixed(1)) : 0;
    const reviewCount = stats?.reviewCount ?? 0;

    await FoodMenuItem.findByIdAndUpdate(foodId, {
      rating: averageRating,
      reviewCount,
      updatedAt: new Date(),
    });
  }

  private mapFoodReviewWithUser(review: any, userById: Map<string, any>) {
    const plainReview = typeof review?.toObject === "function" ? review.toObject() : review;
    const user = userById.get(String(plainReview.userId));

    return {
      ...plainReview,
      id: String(plainReview._id),
      name: user?.name,
      username: user?.username,
      avatar: user?.avatar,
    };
  }

  async getRestaurants(filters?: { cuisine?: string; search?: string; rating?: number }): Promise<any[]> {
    try {
      const query: any = { isActive: true };

      if (filters?.search) {
        query.name = { $regex: filters.search, $options: "i" };
      }

      let restaurants = await FoodRestaurant.find(query).sort({ rating: -1 });

      if (filters?.cuisine) {
        restaurants = restaurants.filter((r) => r.cuisineTypes?.includes(filters.cuisine!));
      }

      if (filters?.rating) {
        restaurants = restaurants.filter((r) => r.rating >= filters.rating!);
      }

      return restaurants;
    } catch (error) {
      console.error("Error fetching restaurants:", error);
      throw error;
    }
  }

  async getRestaurant(id: string): Promise<any | undefined> {
    try {
      return await FoodRestaurant.findById(id);
    } catch (error) {
      console.error("Error fetching restaurant:", error);
      return undefined;
    }
  }

  async getRestaurantByOwner(ownerId: string): Promise<any | undefined> {
    try {
      return await FoodRestaurant.findOne({ ownerId });
    } catch (error) {
      console.error("Error fetching restaurant by owner:", error);
      return undefined;
    }
  }

  async getAllRestaurants(): Promise<any[]> {
    try {
      return await FoodRestaurant.find().sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching all restaurants:", error);
      return [];
    }
  }

  async createRestaurant(restaurant: InsertFoodRestaurant): Promise<any> {
    try {
      const newRestaurant = new FoodRestaurant({
        _id: generateId("restaurant"),
        ...restaurant,
      });
      return await newRestaurant.save();
    } catch (error) {
      console.error("Error creating restaurant:", error);
      throw error;
    }
  }

  async updateRestaurant(id: string, restaurant: Partial<InsertFoodRestaurant>): Promise<any | undefined> {
    try {
      return await FoodRestaurant.findByIdAndUpdate(id, restaurant, { new: true });
    } catch (error) {
      console.error("Error updating restaurant:", error);
      return undefined;
    }
  }

  async deleteRestaurant(id: string): Promise<void> {
    try {
      await FoodReview.deleteMany({ restaurantId: id });
      await FoodMenuItem.deleteMany({ restaurantId: id });
      await FoodOrder.deleteMany({ restaurantId: id });
      await FoodRestaurant.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting restaurant:", error);
      throw error;
    }
  }

  async getMenuItems(restaurantId: string): Promise<any[]> {
    try {
      return await FoodMenuItem.find({ restaurantId, isAvailable: true }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching menu items:", error);
      return [];
    }
  }

  async getMenuItem(id: string): Promise<any | undefined> {
    try {
      return await FoodMenuItem.findById(id);
    } catch (error) {
      console.error("Error fetching menu item:", error);
      return undefined;
    }
  }

  async createMenuItem(item: InsertFoodMenuItem): Promise<any> {
    try {
      const newItem = new FoodMenuItem({
        _id: generateId("menuitem"),
        ...item,
      });
      return await newItem.save();
    } catch (error) {
      console.error("Error creating menu item:", error);
      throw error;
    }
  }

  async updateMenuItem(id: string, item: Partial<InsertFoodMenuItem>): Promise<any | undefined> {
    try {
      return await FoodMenuItem.findByIdAndUpdate(id, item, { new: true });
    } catch (error) {
      console.error("Error updating menu item:", error);
      return undefined;
    }
  }

  async deleteMenuItem(id: string): Promise<void> {
    try {
      await FoodReview.deleteMany({ foodId: id });
      await FoodMenuItem.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting menu item:", error);
      throw error;
    }
  }

  async getFoodReviewSummary(
    foodId: string,
    options?: { page?: number; limit?: number; sort?: "newest" | "highest" | "lowest"; userId?: string },
  ): Promise<any> {
    try {
      const page = Math.max(1, options?.page ?? 1);
      const limit = Math.min(20, Math.max(1, options?.limit ?? 5));
      const sort = options?.sort ?? "newest";
      const skip = (page - 1) * limit;
      const sortQuery =
        sort === "highest"
          ? { rating: -1, createdAt: -1 }
          : sort === "lowest"
            ? { rating: 1, createdAt: -1 }
            : { createdAt: -1 };

      const [menuItem, totalReviews, ratingBuckets, reviewDocs, viewerReviewDoc] = await Promise.all([
        FoodMenuItem.findById(foodId).lean(),
        FoodReview.countDocuments({ foodId }),
        FoodReview.aggregate([
          { $match: { foodId } },
          { $group: { _id: "$rating", count: { $sum: 1 } } },
        ]),
        FoodReview.find({ foodId }).sort(sortQuery).skip(skip).limit(limit).lean(),
        options?.userId ? FoodReview.findOne({ foodId, userId: options.userId }).lean() : null,
      ]);

      const userIds = Array.from(
        new Set(
          [
            ...reviewDocs.map((review) => String(review.userId)),
            viewerReviewDoc ? String(viewerReviewDoc.userId) : null,
          ].filter((value): value is string => Boolean(value)),
        ),
      );

      const users = userIds.length > 0 ? await User.find({ _id: { $in: userIds } }).lean() : [];
      const userById = new Map(users.map((user) => [String(user._id), user]));
      const averageRating = Number(menuItem?.rating ?? 0);
      const breakdownMap = new Map(ratingBuckets.map((bucket) => [Number(bucket._id), Number(bucket.count)]));
      const breakdown = [5, 4, 3, 2, 1].map((rating) => {
        const count = breakdownMap.get(rating) ?? 0;

        return {
          rating,
          count,
          percentage: totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0,
        };
      });

      return {
        averageRating,
        totalReviews,
        breakdown,
        reviews: reviewDocs.map((review) => this.mapFoodReviewWithUser(review, userById)),
        page,
        pageSize: limit,
        totalPages: totalReviews > 0 ? Math.ceil(totalReviews / limit) : 1,
        hasMore: skip + reviewDocs.length < totalReviews,
        viewerReview: viewerReviewDoc ? this.mapFoodReviewWithUser(viewerReviewDoc, userById) : null,
      };
    } catch (error) {
      console.error("Error fetching food review summary:", error);
      throw error;
    }
  }

  async getFoodReview(id: string): Promise<any | undefined> {
    try {
      return await FoodReview.findById(id).lean();
    } catch (error) {
      console.error("Error fetching food review:", error);
      return undefined;
    }
  }

  async createFoodReview(review: InsertFoodReview): Promise<any> {
    try {
      const newReview = new FoodReview({
        _id: generateId("food_review"),
        ...review,
      });

      const savedReview = await newReview.save();
      await this.recalculateFoodMenuItemReviewStats(review.foodId);
      return savedReview;
    } catch (error) {
      console.error("Error creating food review:", error);
      throw error;
    }
  }

  async updateFoodReview(
    id: string,
    userId: string,
    review: Pick<InsertFoodReview, "rating" | "comment">,
  ): Promise<any | undefined> {
    try {
      const updatedReview = await FoodReview.findOneAndUpdate(
        { _id: id, userId },
        {
          rating: review.rating,
          comment: review.comment,
          updatedAt: new Date(),
        },
        { new: true },
      );

      if (!updatedReview) {
        return undefined;
      }

      await this.recalculateFoodMenuItemReviewStats(updatedReview.foodId);
      return updatedReview;
    } catch (error) {
      console.error("Error updating food review:", error);
      throw error;
    }
  }

  async deleteFoodReview(id: string, userId: string): Promise<boolean> {
    try {
      const deletedReview = await FoodReview.findOneAndDelete({ _id: id, userId });

      if (!deletedReview) {
        return false;
      }

      await this.recalculateFoodMenuItemReviewStats(deletedReview.foodId);
      return true;
    } catch (error) {
      console.error("Error deleting food review:", error);
      throw error;
    }
  }

  async getFoodOrders(userId: string): Promise<any[]> {
    try {
      return await FoodOrder.find({ userId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching user food orders:", error);
      return [];
    }
  }

  async getRestaurantOrders(restaurantId: string): Promise<any[]> {
    try {
      return await FoodOrder.find({ restaurantId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching restaurant orders:", error);
      return [];
    }
  }

  async getAllFoodOrders(): Promise<any[]> {
    try {
      return await FoodOrder.find().sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching all food orders:", error);
      return [];
    }
  }

  async getFoodOrder(id: string): Promise<any | undefined> {
    try {
      return await FoodOrder.findById(id).populate("restaurantId");
    } catch (error) {
      console.error("Error fetching food order:", error);
      return undefined;
    }
  }

  async createFoodOrder(order: InsertFoodOrder): Promise<any> {
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const orderNumber = this.generateOrderNumber();
          const newOrder = new FoodOrder({
            _id: generateId("foodorder"),
            orderNumber,
            ...order,
          });
          return await newOrder.save();
        } catch (err: any) {
          if (err.code === 11000 && attempt < 4) continue;
          throw err;
        }
      }
    } catch (error) {
      console.error("Error creating food order:", error);
      throw error;
    }
  }

  async updateFoodOrderStatus(id: string, status: string): Promise<any | undefined> {
    try {
      return await FoodOrder.findByIdAndUpdate(id, { status }, { new: true });
    } catch (error) {
      console.error("Error updating food order status:", error);
      return undefined;
    }
  }

  async searchMenuItemsByKeywords(keywords: string[]): Promise<any[]> {
    try {
      const normalizedKeywords = Array.from(
        new Set(
          keywords
            .map((keyword) => keyword.trim().toLowerCase())
            .filter(Boolean),
        ),
      );

      if (normalizedKeywords.length === 0) {
        return [];
      }

      const regexes = normalizedKeywords.map((keyword) => createFuzzyRegex(keyword));
      const query = {
        isAvailable: true,
        $or: regexes.flatMap((regex) => ([
          { name: regex },
          { description: regex },
          { category: regex },
        ])),
      };

      const menuItems = await FoodMenuItem.find(query).limit(24).lean();
      if (menuItems.length === 0) {
        return [];
      }

      const restaurantIds = Array.from(new Set(menuItems.map((item) => item.restaurantId)));
      const restaurants = await FoodRestaurant.find({ _id: { $in: restaurantIds }, isActive: true }).lean();
      const restaurantById = new Map(restaurants.map((restaurant) => [restaurant._id, restaurant]));

      return menuItems
        .map((item) => {
          const restaurant = restaurantById.get(item.restaurantId);
          if (!restaurant) {
            return null;
          }

          const searchableText = [item.name, item.description, item.category]
            .filter((value): value is string => typeof value === "string" && value.length > 0)
            .join(" ")
            .toLowerCase();

          const matchedKeywords = normalizedKeywords.filter((keyword) => searchableText.includes(keyword));
          const exactNameMatch = normalizedKeywords.some((keyword) => item.name.toLowerCase() === keyword);

          return {
            ...item,
            restaurantName: restaurant.name,
            restaurantImage: restaurant.image,
            restaurantRating: restaurant.rating,
            matchKeywords: matchedKeywords,
            relevanceScore: matchedKeywords.length + (exactNameMatch ? 2 : 0),
          };
        })
        .filter((item): item is Record<string, any> => item !== null)
        .sort((left, right) => {
          if (right.relevanceScore !== left.relevanceScore) {
            return right.relevanceScore - left.relevanceScore;
          }

          return left.name.localeCompare(right.name);
        })
        .slice(0, 12);
    } catch (error) {
      console.error("Error searching menu items by keywords:", error);
      return [];
    }
  }
}

export const foodStorage = new FoodStorage();
