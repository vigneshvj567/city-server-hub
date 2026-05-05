import type { NextFunction, Request, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import multer from "multer";
import path from "path";
import sanitizeHtml from "sanitize-html";
import { z } from "zod";
import { storage } from "../storage";

const MAX_REVIEW_IMAGES = 5;
const MAX_REVIEW_IMAGE_SIZE = 5 * 1024 * 1024;
const uploadsDir = path.join(process.cwd(), "uploads");
const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const reviewUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => {
      callback(null, uploadsDir);
    },
    filename: (_req, file, callback) => {
      const ext = path.extname(file.originalname || "") || ".jpg";
      callback(null, `review-${crypto.randomUUID()}${ext.toLowerCase()}`);
    },
  }),
  limits: {
    files: MAX_REVIEW_IMAGES,
    fileSize: MAX_REVIEW_IMAGE_SIZE,
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new Error("Only JPG, PNG, WEBP, and GIF images are allowed"));
      return;
    }

    callback(null, true);
  },
});

const createReviewSchema = z.object({
  productId: z.string().min(1, "Product is required"),
  rating: z.coerce.number().int().min(1, "Rating must be at least 1").max(5, "Rating cannot exceed 5"),
  comment: z.string().min(3, "Comment must be at least 3 characters").max(2000, "Comment is too long"),
  title: z.string().max(120, "Title is too long").optional(),
  images: z.array(z.string()).max(MAX_REVIEW_IMAGES, `Only ${MAX_REVIEW_IMAGES} images are allowed`).optional(),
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

function getUploadedImagePaths(files?: Express.Multer.File[]) {
  return (files ?? []).map((file) => `/uploads/${file.filename}`);
}

function cleanupUploadedFiles(files?: Express.Multer.File[]) {
  for (const file of files ?? []) {
    fs.promises.unlink(file.path).catch(() => undefined);
  }
}

async function buildReviewSummary(productId: string) {
  const reviews = await storage.getEcomReviews(productId);
  const totalReviews = reviews.length;
  const averageRating = totalReviews > 0
    ? Number((reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / totalReviews).toFixed(1))
    : 0;

  return {
    averageRating,
    totalReviews,
    reviews,
  };
}

async function createReviewRecord(req: Request, res: Response, imagePaths: string[]) {
  const parsed = createReviewSchema.safeParse({
    productId: req.body.productId,
    rating: req.body.rating,
    comment: sanitizeReviewText(req.body.comment),
    title: sanitizeReviewText(req.body.title),
    images: imagePaths,
  });

  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid review" });
    return null;
  }

  const product = await storage.getEcomProduct(parsed.data.productId);
  if (!product) {
    res.status(404).json({ message: "Product not found" });
    return null;
  }

  const review = await storage.createEcomReview({
    productId: parsed.data.productId,
    userId: String(req.user!._id),
    rating: parsed.data.rating,
    title: parsed.data.title || "",
    comment: parsed.data.comment,
    images: parsed.data.images,
    verified: false,
    helpfulCount: 0,
  });

  return review;
}

export function reviewUploadMiddleware(req: Request, res: Response, next: NextFunction) {
  reviewUpload.array("images", MAX_REVIEW_IMAGES)(req, res, (err) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({ message: `Each image must be ${MAX_REVIEW_IMAGE_SIZE / (1024 * 1024)}MB or smaller` });
        return;
      }

      if (err.code === "LIMIT_FILE_COUNT") {
        res.status(400).json({ message: `Only ${MAX_REVIEW_IMAGES} images are allowed per review` });
        return;
      }
    }

    res.status(400).json({ message: err.message || "Image upload failed" });
  });
}

export async function getProductReviews(req: Request, res: Response) {
  try {
    const summary = await buildReviewSummary(getSingleValue(req.params.productId));
    res.json(summary);
  } catch (err) {
    console.error("Error fetching product reviews:", err);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
}

export async function getProductReviewsList(req: Request, res: Response) {
  try {
    const summary = await buildReviewSummary(getSingleValue(req.params.productId));
    res.json(summary.reviews);
  } catch (err) {
    console.error("Error fetching product reviews:", err);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
}

export async function createReviewWithUploads(req: Request, res: Response) {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];

  try {
    const review = await createReviewRecord(req, res, getUploadedImagePaths(files));
    if (!review) {
      cleanupUploadedFiles(files);
      return;
    }

    res.status(201).json(review);
  } catch (err) {
    cleanupUploadedFiles(files);
    console.error("Error creating review:", err);
    res.status(500).json({ message: "Failed to create review" });
  }
}

export async function createReviewFromJson(req: Request, res: Response) {
  try {
    const images = Array.isArray(req.body.images)
      ? req.body.images.map((value: unknown) => String(value))
      : [];
    const review = await createReviewRecord(req, res, images.slice(0, MAX_REVIEW_IMAGES));
    if (!review) {
      return;
    }

    res.status(201).json(review);
  } catch (err) {
    console.error("Error creating review:", err);
    res.status(500).json({ message: "Failed to create review" });
  }
}
