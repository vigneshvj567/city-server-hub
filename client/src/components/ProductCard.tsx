import { useState } from "react";
import { Heart, Eye, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Product } from "@shared/schema";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { addRecentlyViewedProduct } from "@/lib/recently-viewed";
import { useLocation } from "wouter";
import { WeightPickerModal } from "./WeightPickerModal";
import { DynamicPrice } from "./DynamicPrice";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [showWeightPicker, setShowWeightPicker] = useState(false);
  const isOutOfStock = (product.stock ?? 0) <= 0;

  const { data: wishlistItems = [] } = useQuery<{ productId: string }[]>({
    queryKey: ["/api/wishlist"],
    enabled: !!user,
  });

  const isInWishlist = wishlistItems.some(item => item.productId === product.id);

  const addToCartMutation = useMutation({
    mutationFn: async (params: { variant?: string } | undefined) => {
      const res = await apiRequest("POST", "/api/cart", {
        productId: product.id,
        quantity: 1,
        variant: params?.variant || null,
      });
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
      void apiRequest("POST", `/api/products/${product.id}/update-demand`, {
        action: "add_to_cart",
      }).catch(() => undefined);
      const variantText = variables?.variant ? ` - ${variables.variant}` : "";
      toast({
        title: "Added to cart",
        description: `${product.name}${variantText} has been added to your cart.`,
      });
      setShowWeightPicker(false);
    },
    onError: () => {
      if (!user) {
        setLocation("/auth");
        toast({
          title: "Please login",
          description: "You need to login to add items to cart.",
          variant: "destructive",
        });
      }
    },
  });

  const toggleWishlistMutation = useMutation({
    mutationFn: async () => {
      if (isInWishlist) {
        await apiRequest("DELETE", `/api/wishlist/${product.id}`);
      } else {
        await apiRequest("POST", "/api/wishlist", { productId: product.id });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] });
      toast({
        title: isInWishlist ? "Removed from wishlist" : "Added to wishlist",
        description: isInWishlist 
          ? `${product.name} has been removed from your wishlist.`
          : `${product.name} has been added to your wishlist.`,
      });
    },
    onError: () => {
      if (!user) {
        setLocation("/auth");
        toast({
          title: "Please login",
          description: "You need to login to manage your wishlist.",
          variant: "destructive",
        });
      }
    },
  });

  const handleAddToCart = () => {
    if (isOutOfStock) {
      toast({
        title: "Out of Stock",
        description: "This item is currently unavailable.",
        variant: "destructive",
      });
      return;
    }

    if (!user) {
      setLocation("/auth");
      toast({
        title: "Please login",
        description: "You need to login to add items to cart.",
        variant: "destructive",
      });
      return;
    }
    setShowWeightPicker(true);
  };

  const handleWeightAddToCart = (variant: string) => {
    addToCartMutation.mutate({ variant });
  };

  const handleOpenProduct = () => {
    addRecentlyViewedProduct({
      id: product.id,
      name: product.name,
      image: product.image,
      price: product.price,
      path: `/product/${product.id}`,
    });
    setLocation(`/product/${product.id}`);
  };

  const originalPrice = parseFloat(product.originalPrice);
  const rating = parseFloat(product.rating || "4.0");

  return (
    <>
      <div 
        className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm flex flex-col h-full"
        data-testid={`card-product-${product.id}`}
      >
        <div 
          className="relative aspect-square p-2 cursor-pointer bg-[#fff]"
          onClick={handleOpenProduct}
        >
          {isOutOfStock && (
            <div className="absolute left-2 top-2 z-10">
              <span
                className="inline-flex rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600 shadow-sm"
                data-testid={`badge-out-of-stock-${product.id}`}
              >
                Out of Stock
              </span>
            </div>
          )}

          <div className="absolute top-2 right-2 flex flex-col gap-1 z-10">
            <button 
              onClick={(e) => { e.stopPropagation(); toggleWishlistMutation.mutate(); }}
              className="p-1.5 bg-white rounded-full shadow-md hover-elevate active-elevate-2"
              disabled={toggleWishlistMutation.isPending}
              data-testid={`button-wishlist-${product.id}`}
            >
              <Heart 
                className={`h-4 w-4 ${isInWishlist ? 'fill-red-500 text-red-500' : 'text-gray-400'}`} 
              />
            </button>
            <button 
              onClick={(e) => { e.stopPropagation(); handleOpenProduct(); }}
              className="p-1.5 bg-white rounded-full shadow-md hover-elevate active-elevate-2"
              data-testid={`button-view-${product.id}`}
            >
              <Eye className="h-4 w-4 text-gray-400" />
            </button>
          </div>
          
          {product.image ? (
            <img 
              src={product.image} 
              alt={product.name}
              className="w-full h-full object-contain"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-green-100 to-green-200 rounded-lg" />
          )}
        </div>
        
        <div className="p-3 flex flex-col flex-1">
          <div className="flex items-center justify-between mb-1">
            <h3 
              className="font-medium text-sm text-gray-800 flex-1 cursor-pointer hover:text-primary leading-tight"
              onClick={handleOpenProduct}
            >
              {product.name}
            </h3>
            <div className="flex items-center gap-0.5 ml-2">
              <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
              <span className="text-xs text-gray-600">{rating.toFixed(1)}</span>
            </div>
          </div>
          
          <div className="flex items-center gap-2 mb-2">
            <DynamicPrice
              productId={product.id}
              fallbackBasePrice={Number.isFinite(originalPrice) ? originalPrice : parseFloat(product.price)}
              fallbackDynamicPrice={parseFloat(product.price)}
              unitLabel={product.unit || "Kg"}
              compact
              showRuleSummary={false}
            />
          </div>

          {isOutOfStock && (
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-red-600">
              Currently unavailable
            </p>
          )}
          
          <div className="mt-auto" />
          <Button
            onClick={handleAddToCart}
            disabled={addToCartMutation.isPending || isOutOfStock}
            className="w-full bg-primary hover:bg-primary/90 text-white font-medium disabled:bg-gray-200 disabled:text-gray-500"
            size="sm"
            data-testid={`button-add-cart-${product.id}`}
          >
            {isOutOfStock ? "Out of Stock" : addToCartMutation.isPending && !showWeightPicker ? "Adding..." : "Add to Cart"}
          </Button>
        </div>
      </div>
      <WeightPickerModal
        product={product}
        open={showWeightPicker}
        onClose={() => setShowWeightPicker(false)}
        onAddToCart={handleWeightAddToCart}
        isPending={addToCartMutation.isPending}
      />
    </>
  );
}
