import type { Request, Response } from "express";
import sanitizeHtml from "sanitize-html";
import { z } from "zod";
import { foodStorage } from "../food-storage";

const foodReviewBodySchema = z.object({
  foodId: z.string().min(1, "Food item is required"),
  rating: z.coerce.number().int().min(1, "Select a rating from 1 to 5").max(5, "Select a rating from 1 to 5"),
  comment: z.string().min(3, "Review must be at least 3 characters").max(2000, "Review is too long"),
});

const foodReviewUpdateSchema = z.object({
  rating: z.coerce.number().int().min(1, "Select a rating from 1 to 5").max(5, "Select a rating from 1 to 5"),
  comment: z.string().min(3, "Review must be at least 3 characters").max(2000, "Review is too long"),
});

const foodReviewQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(20).default(5),
  sort: z.enum(["newest", "highest", "lowest"]).default("newest"),
});

function sanitizeReviewText(value: unknown) {
  return sanitizeHtml(String(value ?? ""), {
    allowedTags: [],
    allowedAttributes: {},
  }).replace(/\s+/g, " ").trim();
}

function getSingleValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

async function hasVerifiedFoodOrder(userId: string, foodId: string) {
  const orders = await foodStorage.getFoodOrders(userId);

  return orders.some((order) => {
    if (!order || order.status === "cancelled") {
      return false;
    }

    const items = Array.isArray(order.items) ? order.items : [];
    return items.some((item: { itemId?: string }) => item?.itemId === foodId);
  });
}

export async function getFoodReviews(req: Request, res: Response) {
  try {
    const foodId = getSingleValue(req.params.foodId);
    const parsed = foodReviewQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid review query" });
    }

    const menuItem = await foodStorage.getMenuItem(foodId);
    if (!menuItem) {
      return res.status(404).json({ message: "Food item not found" });
    }

    const summary = await foodStorage.getFoodReviewSummary(foodId, {
      page: parsed.data.page,
      limit: parsed.data.limit,
      sort: parsed.data.sort,
      userId: req.user?._id,
    });

    res.json(summary);
  } catch (error) {
    console.error("Error fetching food reviews:", error);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
}

export async function createFoodReview(req: Request, res: Response) {
  try {
    const userId = String(req.user?._id ?? "");
    const parsed = foodReviewBodySchema.safeParse({
      foodId: req.body.foodId,
      rating: req.body.rating,
      comment: sanitizeReviewText(req.body.comment),
    });

    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid review" });
    }

    const menuItem = await foodStorage.getMenuItem(parsed.data.foodId);
    if (!menuItem) {
      return res.status(404).json({ message: "Food item not found" });
    }

    const existingSummary = await foodStorage.getFoodReviewSummary(parsed.data.foodId, {
      page: 1,
      limit: 1,
      userId,
    });

    if (existingSummary.viewerReview) {
      return res.status(409).json({
        message: "You have already reviewed this food item",
        reviewId: existingSummary.viewerReview.id ?? existingSummary.viewerReview._id,
      });
    }

    const review = await foodStorage.createFoodReview({
      foodId: parsed.data.foodId,
      restaurantId: String(menuItem.restaurantId),
      userId,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      verified: await hasVerifiedFoodOrder(userId, parsed.data.foodId),
    });

    res.status(201).json(review);
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "You have already reviewed this food item" });
    }

    console.error("Error creating food review:", error);
    res.status(500).json({ message: "Failed to submit review" });
  }
}

export async function updateFoodReview(req: Request, res: Response) {
  try {
    const reviewId = getSingleValue(req.params.id);
    const userId = String(req.user?._id ?? "");
    const parsed = foodReviewUpdateSchema.safeParse({
      rating: req.body.rating,
      comment: sanitizeReviewText(req.body.comment),
    });

    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid review update" });
    }

    const existingReview = await foodStorage.getFoodReview(reviewId);
    if (!existingReview) {
      return res.status(404).json({ message: "Review not found" });
    }

    if (String(existingReview.userId) !== userId) {
      return res.status(403).json({ message: "You can only update your own review" });
    }

    const updatedReview = await foodStorage.updateFoodReview(reviewId, userId, parsed.data);
    if (!updatedReview) {
      return res.status(404).json({ message: "Review not found" });
    }

    res.json(updatedReview);
  } catch (error) {
    console.error("Error updating food review:", error);
    res.status(500).json({ message: "Failed to update review" });
  }
}

export async function deleteFoodReview(req: Request, res: Response) {
  try {
    const reviewId = getSingleValue(req.params.id);
    const userId = String(req.user?._id ?? "");
    const existingReview = await foodStorage.getFoodReview(reviewId);
    if (!existingReview) {
      return res.status(404).json({ message: "Review not found" });
    }

    if (String(existingReview.userId) !== userId) {
      return res.status(403).json({ message: "You can only delete your own review" });
    }

    const deleted = await foodStorage.deleteFoodReview(reviewId, userId);
    if (!deleted) {
      return res.status(404).json({ message: "Review not found" });
    }

    res.sendStatus(204);
  } catch (error) {
    console.error("Error deleting food review:", error);
    res.status(500).json({ message: "Failed to delete review" });
  }
}