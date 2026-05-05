import { useEffect, useState } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ChevronLeft, Search, Share2, Heart, Zap, RotateCcw, Truck, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { addRecentlyViewedProduct } from "@/lib/recently-viewed";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Product } from "@shared/schema";
import { WeightPickerModal } from "@/components/WeightPickerModal";
import { OutOfStockSuggestions } from "@/components/OutOfStockSuggestions";
import { DynamicPrice } from "@/components/DynamicPrice";

export default function ProductDetailPage() {
  const [, params] = useRoute("/product/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const [showHighlights, setShowHighlights] = useState(true);
  const [showWeightPicker, setShowWeightPicker] = useState(false);

  useEffect(() => {
    if (!params?.id) {
      return;
    }

    const controller = new AbortController();

    void fetch(`/api/products/${params.id}/update-demand`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action: "view" }),
      signal: controller.signal,
    }).catch(() => undefined);

    return () => controller.abort();
  }, [params?.id]);

  const { data: product, isLoading } = useQuery<Product>({
    queryKey: ["/api/products", params?.id],
    queryFn: async () => {
      const res = await fetch(`/api/products/${params?.id}`);
      if (!res.ok) throw new Error("Product not found");
      return res.json();
    },
    enabled: !!params?.id,
  });

  useEffect(() => {
    if (!product?.id) {
      return;
    }

    addRecentlyViewedProduct({
      id: product.id,
      name: product.name,
      image: product.image,
      price: product.price,
      path: `/product/${product.id}`,
    });
  }, [product]);

  const { data: wishlistItems = [] } = useQuery<{ productId: string }[]>({
    queryKey: ["/api/wishlist"],
    enabled: !!user,
  });

  const isOutOfStock = (product?.stock ?? 0) <= 0;

  const { data: suggestions = [], isLoading: isSuggestionsLoading } = useQuery<Product[]>({
    queryKey: ["/api/products", params?.id, "suggestions"],
    enabled: !!params?.id && isOutOfStock,
  });

  const isInWishlist = wishlistItems.some((item) => item.productId === params?.id);

  const addToCartMutation = useMutation({
    mutationFn: async (variant: string | undefined) => {
      return apiRequest("POST", "/api/cart", {
        productId: params?.id,
        quantity: 1,
        variant: variant || null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
      if (params?.id) {
        void apiRequest("POST", `/api/products/${params.id}/update-demand`, {
          action: "add_to_cart",
        }).catch(() => undefined);
      }
      toast({ title: "Added to cart", description: `${product?.name} added to your cart` });
      setShowWeightPicker(false);
    },
    onError: () => {
      toast({ title: "Please login", description: "You need to login to add items to cart", variant: "destructive" });
    },
  });

  const toggleWishlistMutation = useMutation({
    mutationFn: async () => {
      if (isInWishlist) {
        return apiRequest("DELETE", `/api/wishlist/${params?.id}`);
      }
      return apiRequest("POST", "/api/wishlist", { productId: params?.id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] });
      toast({ 
        title: isInWishlist ? "Removed from wishlist" : "Added to wishlist",
        description: isInWishlist ? `${product?.name} removed from wishlist` : `${product?.name} added to wishlist`
      });
    },
    onError: () => {
      toast({ title: "Please login", description: "You need to login to manage wishlist", variant: "destructive" });
    },
  });

  const suggestionAddToCartMutation = useMutation({
    mutationFn: async (productId: string) => {
      return apiRequest("POST", "/api/cart", {
        productId,
        quantity: 1,
        variant: null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
      if (suggestionAddToCartMutation.variables) {
        void apiRequest("POST", `/api/products/${suggestionAddToCartMutation.variables}/update-demand`, {
          action: "add_to_cart",
        }).catch(() => undefined);
      }
      toast({ title: "Added to cart", description: "Suggested item added to your cart" });
    },
    onError: () => {
      toast({ title: "Please login", description: "You need to login to add items to cart", variant: "destructive" });
      if (!user) {
        setLocation("/auth");
      }
    },
  });

  const handleAddToCart = () => {
    if (isOutOfStock) {
      toast({ title: "Out of Stock", description: "This item is currently unavailable.", variant: "destructive" });
      return;
    }

    if (!user) {
      toast({ title: "Please login", description: "You need to login to add items to cart", variant: "destructive" });
      setLocation("/auth");
      return;
    }
    setShowWeightPicker(true);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="animate-pulse text-gray-400">Loading...</div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-4">
        <p className="text-gray-500 mb-4">Product not found</p>
        <Button onClick={() => setLocation("/grocery")}>Back to Grocery</Button>
      </div>
    );
  }

  const basePrice = parseFloat(product.originalPrice || product.basePrice || product.price);
  const currentPrice = parseFloat(product.price);

  const suggestedProducts = suggestions.map((suggestedProduct) => ({
    id: suggestedProduct.id,
    name: suggestedProduct.name,
    image: suggestedProduct.image,
    price: suggestedProduct.price,
    stock: suggestedProduct.stock,
    href: `/product/${suggestedProduct.id}`,
    isAdding: suggestionAddToCartMutation.isPending && suggestionAddToCartMutation.variables === suggestedProduct.id,
    onAddToCart: () => suggestionAddToCartMutation.mutate(suggestedProduct.id),
  }));

  if (isOutOfStock) {
    return (
      <div className="min-h-screen bg-gray-50 pb-24">
        <main className="px-4 py-4 max-w-lg mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setLocation("/grocery")}
              className="w-10 h-10 bg-white rounded-full shadow-sm flex items-center justify-center"
              data-testid="button-back"
            >
              <ChevronLeft className="h-5 w-5 text-gray-700" />
            </button>

            <button
              onClick={() => toggleWishlistMutation.mutate()}
              className="w-10 h-10 bg-white rounded-full shadow-sm flex items-center justify-center"
              data-testid="button-wishlist"
            >
              <Heart
                className={`h-5 w-5 ${isInWishlist ? "text-red-500 fill-red-500" : "text-gray-400"}`}
              />
            </button>
          </div>

          <div className="mx-auto w-full max-w-[260px]">
            <div className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm">
              <div className="relative aspect-square p-2 bg-white">
                <div className="absolute left-3 top-3 z-10">
                  <span
                    className="inline-flex rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600 shadow-sm"
                    data-testid="badge-out-of-stock"
                  >
                    Out of Stock
                  </span>
                </div>

                <img
                  src={product.image || "https://via.placeholder.com/400"}
                  alt={product.name}
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="p-3">
                <h1 className="text-base font-semibold text-gray-900" data-testid="text-product-name">
                  {product.name}
                </h1>
                <p className="mt-1 text-xs text-gray-500">Net quantity: {product.unit}</p>

                <div className="mt-3">
                  <DynamicPrice
                    productId={product.id}
                    fallbackBasePrice={Number.isFinite(basePrice) ? basePrice : currentPrice}
                    fallbackDynamicPrice={currentPrice}
                    unitLabel={product.unit || "Kg"}
                    compact
                    showRuleSummary={false}
                  />
                </div>

                <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-red-600">
                  Currently unavailable
                </p>

                <Button
                  onClick={handleAddToCart}
                  disabled
                  className="mt-3 w-full bg-gray-200 text-gray-500 hover:bg-gray-200"
                  size="sm"
                  data-testid="button-add-to-cart"
                >
                  Out of Stock
                </Button>
              </div>
            </div>
          </div>

          <OutOfStockSuggestions
            products={suggestedProducts}
            isLoading={isSuggestionsLoading}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white pb-24">
      <main className="mx-auto max-w-lg space-y-6 px-4 py-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setLocation("/grocery")}
            className="w-10 h-10 bg-white rounded-full shadow-sm flex items-center justify-center"
            data-testid="button-back"
          >
            <ChevronLeft className="h-5 w-5 text-gray-700" />
          </button>

          <div className="flex gap-2">
            <button className="w-10 h-10 bg-white rounded-full shadow-sm flex items-center justify-center">
              <Search className="h-5 w-5 text-gray-700" />
            </button>
            <button className="w-10 h-10 bg-white rounded-full shadow-sm flex items-center justify-center">
              <Share2 className="h-5 w-5 text-gray-700" />
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[260px]">
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm">
            <div className="relative aspect-square p-2 bg-white">
              <img
                src={product.image || "https://via.placeholder.com/400"}
                alt={product.name}
                className="w-full h-full object-contain"
              />
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                <div className="w-2 h-2 rounded-full bg-gray-800" />
                <div className="w-2 h-2 rounded-full bg-gray-300" />
                <div className="w-2 h-2 rounded-full bg-gray-300" />
              </div>
            </div>

            <div className="p-3">
              <div className="flex items-center gap-1 text-gray-500 text-sm mb-2">
                <Zap className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                <span>6 mins</span>
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <h1 className="text-base font-semibold text-gray-900" data-testid="text-product-name">
                    {product.name}
                  </h1>
                  <p className="mt-1 text-xs text-gray-500">
                    Net quantity: {product.unit}
                  </p>
                </div>
                <button
                  onClick={() => toggleWishlistMutation.mutate()}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm"
                  data-testid="button-wishlist"
                >
                  <Heart
                    className={`h-5 w-5 ${isInWishlist ? 'text-red-500 fill-red-500' : 'text-gray-400'}`}
                  />
                </button>
              </div>

              <div className="mt-3">
                <DynamicPrice
                  productId={product.id}
                  fallbackBasePrice={Number.isFinite(basePrice) ? basePrice : currentPrice}
                  fallbackDynamicPrice={currentPrice}
                  unitLabel={product.unit || "kg"}
                  compact
                />
                <div className="mt-2 text-xs text-gray-500">Dynamic price updates automatically based on stock, demand, time, and location.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <div className="flex-1 border border-gray-200 rounded-xl p-4 flex flex-col items-center gap-2">
            <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center">
              <RotateCcw className="h-6 w-6 text-gray-600" />
            </div>
            <span className="text-sm text-gray-700 font-medium">Easy Refunds</span>
          </div>
          <div className="flex-1 border border-gray-200 rounded-xl p-4 flex flex-col items-center gap-2">
            <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center">
              <Truck className="h-6 w-6 text-gray-600" />
            </div>
            <span className="text-sm text-gray-700 font-medium">Fast Delivery</span>
          </div>
        </div>

        <div className="border-t border-gray-100 pt-4">
          <button 
            onClick={() => setShowHighlights(!showHighlights)}
            className="w-full flex items-center justify-between py-2"
          >
            <span className="text-lg font-semibold text-gray-900">Highlights</span>
            {showHighlights ? (
              <ChevronUp className="h-5 w-5 text-gray-500" />
            ) : (
              <ChevronDown className="h-5 w-5 text-gray-500" />
            )}
          </button>
          {showHighlights && (
            <div className="py-2 text-gray-600 text-sm space-y-2">
              <p>{product.description || "Fresh and high-quality product delivered to your doorstep."}</p>
              <ul className="list-disc list-inside space-y-1 text-gray-500">
                <li>100% Fresh & Organic</li>
                <li>Carefully handpicked</li>
                <li>No preservatives added</li>
                <li>Farm to table in 24 hours</li>
              </ul>
            </div>
          )}
        </div>

        {isOutOfStock && (
          <div className="mt-8">
            <OutOfStockSuggestions
              products={suggestedProducts}
              isLoading={isSuggestionsLoading}
            />
          </div>
        )}
      </main>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 flex gap-3">
        <Button
          onClick={handleAddToCart}
          disabled={addToCartMutation.isPending || isOutOfStock}
          className="flex-1 bg-primary text-white py-6 rounded-xl text-lg font-semibold"
          data-testid="button-add-to-cart"
        >
          {isOutOfStock
            ? "Out of Stock"
            : addToCartMutation.isPending && !showWeightPicker
            ? "Adding..."
            : "Add to Cart"
          }
        </Button>
      </div>

      {product && (
        <WeightPickerModal
          product={product}
          open={showWeightPicker}
          onClose={() => setShowWeightPicker(false)}
          onAddToCart={(variant) => addToCartMutation.mutate(variant)}
          isPending={addToCartMutation.isPending}
        />
      )}
    </div>
  );
}
