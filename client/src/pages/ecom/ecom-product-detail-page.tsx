import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute, useLocation, Link } from "wouter";
import {
  Star,
  Heart,
  ShoppingCart,
  ChevronLeft,
  ChevronRight,
  Truck,
  Shield,
  RotateCcw,
  Store,
  Minus,
  Plus,
} from "lucide-react";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import type { EcomProduct, SellerProfile } from "@shared/schema";
import { OutOfStockSuggestions } from "@/components/OutOfStockSuggestions";
import { ReviewForm } from "@/components/ecom/ReviewForm";
import { ReviewList } from "@/components/ecom/ReviewList";

function toNumber(value: unknown, fallback = 0) {
  const numericValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numericValue) ? numericValue : fallback;
}

export default function EcomProductDetailPage() {
  const [, params] = useRoute("/ecommerce/product/:id");
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const productId = params?.id;

  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  const { data: product, isLoading } = useQuery<EcomProduct>({
    queryKey: ["/api/ecom/products", productId],
    enabled: !!productId,
  });

  const { data: sellerProfile } = useQuery<SellerProfile>({
    queryKey: ["/api/ecom/seller", product?.vendorId],
    enabled: !!product?.vendorId,
  });

  const { data: categoryProducts = [] } = useQuery<EcomProduct[]>({
    queryKey: [product?.categoryId ? `/api/ecom/products?category=${product.categoryId}` : "/api/ecom/products"],
    enabled: !!product?.categoryId,
  });

  const isOutOfStock = (product?.stock ?? 0) <= 0;

  const { data: suggestions = [], isLoading: isSuggestionsLoading } = useQuery<EcomProduct[]>({
    queryKey: ["/api/ecom/products", productId, "suggestions"],
    enabled: !!productId && isOutOfStock,
  });

  const { data: wishlistItems = [] } = useQuery<{ productId: string }[]>({
    queryKey: ["/api/ecom/wishlist"],
    enabled: !!user,
  });

  const isInWishlist = wishlistItems.some((w) => w.productId === productId);

  const addToCart = useMutation({
    mutationFn: async ({
      productId: targetProductId,
      quantity: targetQuantity,
      variant,
    }: {
      productId: string;
      quantity: number;
      variant?: string | null;
    }) => {
      const res = await apiRequest("POST", "/api/ecom/cart", {
        productId: targetProductId,
        quantity: targetQuantity,
        variant: variant ?? null,
      });
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/ecom/cart"] });
      const addedProductName = variables.productId === productId ? product?.name : "Suggested item";
      toast({ title: "Added to cart", description: `${addedProductName} added to your cart.` });
    },
    onError: () => {
      if (!user) {
        setLocation("/auth");
        toast({ title: "Please login", description: "Login to add items to cart.", variant: "destructive" });
      }
    },
  });

  const toggleWishlist = useMutation({
    mutationFn: async () => {
      if (isInWishlist) {
        await apiRequest("DELETE", `/api/ecom/wishlist/${productId}`);
      } else {
        await apiRequest("POST", "/api/ecom/wishlist", { productId });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ecom/wishlist"] });
      toast({
        title: isInWishlist ? "Removed from wishlist" : "Added to wishlist",
        description: isInWishlist ? "Removed from your wishlist." : "Added to your wishlist.",
      });
    },
    onError: () => {
      if (!user) {
        setLocation("/auth");
        toast({ title: "Please login", description: "Login to manage wishlist.", variant: "destructive" });
      }
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 pb-20">
        <Header />
        <main className="px-4 py-4 max-w-lg mx-auto space-y-4">
          <Skeleton className="aspect-square rounded-xl" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-20 w-full" />
        </main>
        <BottomNav />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-gray-50 pb-20">
        <Header />
        <div className="flex flex-col items-center justify-center py-20">
          <p className="text-gray-500 mb-4" data-testid="text-not-found">Product not found</p>
          <Link href="/ecommerce">
            <Button variant="outline" data-testid="button-back-to-shop">Back to Shop</Button>
          </Link>
        </div>
        <BottomNav />
      </div>
    );
  }

  const productRecord = product as EcomProduct & {
    image?: string;
    originalPrice?: number | string;
    discountPercent?: number;
  };
  const images = ((product.images as string[]) || []).filter(Boolean);
  const galleryImages = images.length > 0 ? images : productRecord.image ? [productRecord.image] : [];
  const price = toNumber(product.price);
  const origPrice = toNumber(productRecord.originalPrice, price);
  const rating = toNumber(product.rating);
  const discountPercent = toNumber(productRecord.discountPercent);
  const variants = (product.variants as Array<{ type: string; options: string[] }>) || [];
  const specs = (product.specifications as Record<string, string>) || {};
  const relatedProducts = categoryProducts
    .filter((candidate) => candidate.id !== product.id && candidate.isActive && candidate.isApproved)
    .slice(0, 8);

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <Header />

      <main className="px-4 py-4 max-w-lg mx-auto space-y-4">
        <div className="relative rounded-xl overflow-hidden bg-white" data-testid="product-image-gallery">
          <div className="aspect-square bg-white p-4">
            {galleryImages.length > 0 ? (
              <img
                src={galleryImages[selectedImage]}
                alt={product.name}
                className="w-full h-full object-contain"
                data-testid="img-product-main"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-gray-100 to-gray-200 rounded-lg" />
            )}
          </div>

          {galleryImages.length > 1 && (
            <>
              <button
                onClick={() => setSelectedImage((p) => (p - 1 + galleryImages.length) % galleryImages.length)}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 bg-white/80 rounded-full shadow-md"
                data-testid="button-prev-image"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => setSelectedImage((p) => (p + 1) % galleryImages.length)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-white/80 rounded-full shadow-md"
                data-testid="button-next-image"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}

          {discountPercent > 0 && (
            <Badge variant="destructive" className="absolute top-3 left-3" data-testid="badge-discount">
              {discountPercent}% OFF
            </Badge>
          )}
        </div>

        {galleryImages.length > 1 && (
          <div className="flex gap-2 overflow-x-auto scrollbar-hide">
            {galleryImages.map((img, i) => (
              <button
                key={i}
                onClick={() => setSelectedImage(i)}
                className={`flex-shrink-0 w-16 h-16 rounded-md overflow-hidden border-2 ${
                  i === selectedImage ? "border-primary" : "border-gray-200"
                }`}
                data-testid={`button-thumbnail-${i}`}
              >
                <img src={img} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}

        <div className="bg-white rounded-xl p-4 space-y-3">
          {product.brand && (
            <span className="text-xs text-gray-400 uppercase font-medium" data-testid="text-brand">{product.brand}</span>
          )}
          <h1 className="text-lg font-semibold text-gray-900 leading-tight" data-testid="text-product-name">
            {product.name}
          </h1>

          {rating > 0 && (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5 bg-green-600 text-white px-1.5 py-0.5 rounded text-xs font-medium">
                <span>{rating.toFixed(1)}</span>
                <Star className="h-3 w-3 fill-current" />
              </div>
              <span className="text-xs text-gray-500" data-testid="text-review-count">
                {product.reviewCount || 0} reviews
              </span>
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-2xl font-bold text-gray-900" data-testid="text-price">₹{price.toFixed(0)}</span>
            {discountPercent > 0 && origPrice > price && (
              <>
                <span className="text-base text-gray-400 line-through">₹{origPrice.toFixed(0)}</span>
                <span className="text-sm font-medium text-green-600" data-testid="text-savings">
                  Save ₹{(origPrice - price).toFixed(0)}
                </span>
              </>
            )}
          </div>

          {product.stock !== null && product.stock !== undefined && product.stock <= 10 && product.stock > 0 && (
            <Badge variant="secondary" className="text-orange-600 bg-orange-50" data-testid="badge-low-stock">
              Only {product.stock} left in stock
            </Badge>
          )}
          {product.stock === 0 && (
            <Badge variant="destructive" data-testid="badge-out-of-stock">Out of Stock</Badge>
          )}
        </div>

        {variants.length > 0 && (
          <div className="bg-white rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-gray-800">Select Variant</h3>
            {variants.map((v, vi) => (
              <div key={vi}>
                <span className="text-xs text-gray-500 mb-1.5 block">{v.type}</span>
                <div className="flex gap-2 flex-wrap">
                  {v.options.map((opt) => (
                    <Button
                      key={opt}
                      variant={selectedVariant === `${v.type}:${opt}` ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedVariant(`${v.type}:${opt}`)}
                      data-testid={`button-variant-${v.type}-${opt}`}
                    >
                      {opt}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="bg-white rounded-xl p-4">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-gray-700">Quantity</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                data-testid="button-qty-minus"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="w-8 text-center font-medium" data-testid="text-quantity">{quantity}</span>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setQuantity((q) => q + 1)}
                disabled={product.stock !== null && product.stock !== undefined && quantity >= product.stock}
                data-testid="button-qty-plus"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <Button
            variant="outline"
            className="flex-1 gap-2"
            onClick={() => toggleWishlist.mutate()}
            disabled={toggleWishlist.isPending}
            data-testid="button-toggle-wishlist"
          >
            <Heart className={`h-4 w-4 ${isInWishlist ? "fill-red-500 text-red-500" : ""}`} />
            {isInWishlist ? "Wishlisted" : "Wishlist"}
          </Button>
          <Button
            className="flex-1 gap-2"
            onClick={() => addToCart.mutate({ productId: product.id, quantity, variant: selectedVariant })}
            disabled={addToCart.isPending || isOutOfStock}
            data-testid="button-add-to-cart"
          >
            <ShoppingCart className="h-4 w-4" />
            {isOutOfStock ? "Out of Stock" : addToCart.isPending ? "Adding..." : "Add to Cart"}
          </Button>
        </div>

        {isOutOfStock && (
          <OutOfStockSuggestions
            products={suggestions.map((suggestedProduct) => ({
              id: suggestedProduct.id,
              name: suggestedProduct.name,
              image: suggestedProduct.image,
              price: suggestedProduct.price,
              stock: suggestedProduct.stock,
              href: `/ecommerce/product/${suggestedProduct.id}`,
              isAdding: addToCart.isPending && addToCart.variables?.productId === suggestedProduct.id,
              onAddToCart: () => addToCart.mutate({ productId: suggestedProduct.id, quantity: 1, variant: null }),
            }))}
            isLoading={isSuggestionsLoading}
          />
        )}

        <div className="bg-white rounded-xl p-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="flex flex-col items-center gap-1">
              <Truck className="h-5 w-5 text-gray-500" />
              <span className="text-[10px] text-gray-500">Free Delivery</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Shield className="h-5 w-5 text-gray-500" />
              <span className="text-[10px] text-gray-500">Genuine Product</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <RotateCcw className="h-5 w-5 text-gray-500" />
              <span className="text-[10px] text-gray-500">Easy Returns</span>
            </div>
          </div>
        </div>

        {product.description && (
          <div className="bg-white rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-semibold text-gray-800">Description</h3>
            <p className="text-sm text-gray-600 leading-relaxed" data-testid="text-description">{product.description}</p>
          </div>
        )}

        {Object.keys(specs).length > 0 && (
          <div className="bg-white rounded-xl p-4 space-y-2">
            <h3 className="text-sm font-semibold text-gray-800">Specifications</h3>
            <div className="space-y-2">
              {Object.entries(specs).map(([key, val]) => (
                <div key={key} className="flex justify-between text-sm py-1.5 border-b border-gray-50 last:border-0">
                  <span className="text-gray-500">{key}</span>
                  <span className="text-gray-800 font-medium text-right">{val}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {sellerProfile && (
          <Card className="p-4 border-gray-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Store className="h-5 w-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800" data-testid="text-seller-name">{sellerProfile.storeName}</p>
                {sellerProfile.storeDescription && (
                  <p className="text-xs text-gray-500 line-clamp-1">{sellerProfile.storeDescription}</p>
                )}
              </div>
              <Link href={`/ecommerce/products?seller=${product.vendorId}`}>
                <Button variant="outline" size="sm" data-testid="button-visit-store">Visit Store</Button>
              </Link>
            </div>
          </Card>
        )}

        <ReviewForm productId={product.id} />

        <ReviewList productId={product.id} />

        {relatedProducts.length > 0 && (
          <div>
            <h3 className="text-base font-semibold text-gray-800 mb-3">Related Products</h3>
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
              {relatedProducts.map((p) => {
                const relatedRecord = p as EcomProduct & {
                  image?: string;
                  originalPrice?: number | string;
                  discountPercent?: number;
                };
                const pPrice = toNumber(p.price);
                const pOrig = toNumber(relatedRecord.originalPrice, pPrice);
                const pDiscountPercent = toNumber(relatedRecord.discountPercent);
                const pImages = ((p.images as string[]) || []).filter(Boolean);
                const pImg = pImages[0] ?? relatedRecord.image;
                return (
                  <Card
                    key={p.id}
                    className="flex-shrink-0 w-36 overflow-hidden cursor-pointer border-gray-100"
                    onClick={() => setLocation(`/ecommerce/product/${p.id}`)}
                    data-testid={`card-related-${p.id}`}
                  >
                    <div className="aspect-square bg-gray-50 p-2">
                      {pImg ? (
                        <img src={pImg} alt={p.name} className="w-full h-full object-contain" loading="lazy" />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-gray-100 to-gray-200 rounded-md" />
                      )}
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-medium text-gray-800 line-clamp-2 leading-tight mb-1">{p.name}</p>
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-sm font-bold text-gray-900">₹{pPrice.toFixed(0)}</span>
                        {pDiscountPercent > 0 && pOrig > pPrice && (
                          <span className="text-[10px] text-gray-400 line-through">₹{pOrig.toFixed(0)}</span>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}

