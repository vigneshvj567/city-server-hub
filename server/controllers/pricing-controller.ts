import type { Express, Request, Response } from "express";
import { z } from "zod";
import { getDynamicPrice, updateProductDemand } from "../services/dynamic-pricing-service";

const updateDemandSchema = z.object({
  action: z.enum(["view", "add_to_cart", "purchase"]).default("view"),
  delta: z.coerce.number().int().min(1).max(100).optional(),
});

const actionWeights: Record<"view" | "add_to_cart" | "purchase", number> = {
  view: 1,
  add_to_cart: 3,
  purchase: 5,
};

function getLocationFromRequest(req: Request) {
  const queryLocation = typeof req.query.location === "string"
    ? req.query.location
    : typeof req.query.city === "string"
      ? req.query.city
      : null;

  return queryLocation || req.header("x-user-city") || req.header("x-delivery-city") || null;
}

function getSpecialEventFromRequest(req: Request) {
  if (typeof req.query.event === "string") {
    return req.query.event;
  }

  return req.header("x-special-event") || null;
}

export async function getDynamicPriceHandler(req: Request, res: Response) {
  try {
    const pricing = await getDynamicPrice(req.params.id, getLocationFromRequest(req), {
      specialEvent: getSpecialEventFromRequest(req),
    });

    res.json(pricing);
  } catch (error) {
    if (error instanceof Error && error.message === "Product not found") {
      return res.status(404).json({ message: error.message });
    }

    console.error("Error calculating dynamic price:", error);
    return res.status(500).json({ message: "Failed to calculate dynamic price" });
  }
}

export async function updateDemandHandler(req: Request, res: Response) {
  try {
    const parsed = updateDemandSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid demand payload" });
    }

    const incrementBy = parsed.data.delta ?? actionWeights[parsed.data.action];
    const updatedProduct = await updateProductDemand(req.params.id, incrementBy);

    if (!updatedProduct) {
      return res.status(404).json({ message: "Product not found" });
    }

    return res.json({
      productId: req.params.id,
      demandCount: Number(updatedProduct.demandCount ?? 0),
      lastUpdated: new Date(updatedProduct.lastUpdated ?? new Date()).toISOString(),
    });
  } catch (error) {
    console.error("Error updating product demand:", error);
    return res.status(500).json({ message: "Failed to update product demand" });
  }
}

export function registerPricingRoutes(app: Express) {
  app.get("/api/products/:id/dynamic-price", getDynamicPriceHandler);
  app.post("/api/products/:id/update-demand", updateDemandHandler);
}