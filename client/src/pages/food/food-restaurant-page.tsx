import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useParams } from "wouter";
import { Star, Clock, ChevronLeft, Plus, Minus, ShoppingBag, Leaf, CircleDot, MessageSquareMore } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import type { FoodRestaurant, FoodMenuItem } from "@shared/schema";
import { FoodDynamicPrice } from "@/components/food/FoodDynamicPrice";
import { FoodMenuItemDetailDialog } from "@/components/food/FoodMenuItemDetailDialog";
import { useLocation as useGeoLocation } from "@/hooks/use-location";
import { postFoodDemandSignal, useFoodDynamicPrices } from "@/hooks/use-food-dynamic-price";
import { FOOD_CART_UPDATED_EVENT, addFoodCartItem, loadFoodCart, snapshotFoodCartItem, updateFoodCartQuantity } from "@/lib/food-cart";
import { recordViewedFoodItem } from "@/lib/food-personalization";

interface CartEntry {
  item: FoodMenuItem;
  quantity: number;
}

function MenuItemCard({
  item,
  quantity,
  onAdd,
  onRemove,
  onOpenDetails,
  lat,
  lng,
}: {
  item: FoodMenuItem;
  quantity: number;
  onAdd: () => void;
  onRemove: () => void;
  onOpenDetails: () => void;
  lat?: number | null;
  lng?: number | null;
}) {
  const itemRating = Number(item.rating ?? 0);
  const itemReviewCount = Number(item.reviewCount ?? 0);
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <>
      <div
        className="flex gap-3 py-3 border-b border-gray-100 last:border-0"
        data-testid={`menu-item-${item.id}`}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            {item.isVeg ? (
              <div className="w-4 h-4 border-2 border-green-600 rounded-sm flex items-center justify-center flex-shrink-0">
                <CircleDot className="h-2.5 w-2.5 text-green-600" />
              </div>
            ) : (
              <div className="w-4 h-4 border-2 border-red-600 rounded-sm flex items-center justify-center flex-shrink-0">
                <CircleDot className="h-2.5 w-2.5 text-red-600" />
              </div>
            )}
            <button
              type="button"
              className="min-w-0 text-left"
              onClick={() => {
                onOpenDetails();
                setDetailsOpen(true);
              }}
              data-testid={`button-menu-details-${item.id}`}
            >
              <h4 className="font-medium text-sm text-gray-800 truncate" data-testid={`text-menu-name-${item.id}`}>
                {item.name}
              </h4>
            </button>
          </div>
          <div data-testid={`text-menu-price-${item.id}`}>
            <FoodDynamicPrice
              itemId={item.id}
              fallbackBasePrice={parseFloat(String(item.price))}
              lat={lat}
              lng={lng}
              compact
              showRuleSummary={false}
            />
          </div>
          {item.description && (
            <p className="text-xs text-gray-400 mt-1 line-clamp-2">{item.description}</p>
          )}
          <div className="mt-2 flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => {
                onOpenDetails();
                setDetailsOpen(true);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 hover:text-orange-700"
            >
              <MessageSquareMore className="h-3.5 w-3.5" />
              Details & reviews
            </button>
            {itemReviewCount > 0 ? (
              <div className="flex items-center gap-1 text-xs text-gray-500">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                <span>{itemRating.toFixed(1)}</span>
                <span>({itemReviewCount})</span>
              </div>
            ) : (
              <span className="text-xs text-gray-400">No reviews yet</span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 flex-shrink-0">
          {item.image && (
            <button
              type="button"
              onClick={() => {
                onOpenDetails();
                setDetailsOpen(true);
              }}
              className="w-20 h-20 rounded-md overflow-hidden bg-gray-100"
            >
              <img src={item.image} alt={item.name} className="w-full h-full object-cover" loading="lazy" />
            </button>
          )}
          {quantity === 0 ? (
            <Button
              size="sm"
              variant="outline"
              className="border-orange-500 text-orange-500"
              onClick={onAdd}
              data-testid={`button-add-${item.id}`}
            >
              ADD
            </Button>
          ) : (
            <div className="flex items-center gap-2 bg-orange-500 rounded-md px-1">
              <button onClick={onRemove} className="p-1 text-white" data-testid={`button-minus-${item.id}`}>
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="text-white text-sm font-semibold min-w-[16px] text-center" data-testid={`text-qty-${item.id}`}>
                {quantity}
              </span>
              <button onClick={onAdd} className="p-1 text-white" data-testid={`button-plus-${item.id}`}>
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      <FoodMenuItemDetailDialog
        item={item}
        quantity={quantity}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onAdd={onAdd}
        onRemove={onRemove}
        lat={lat}
        lng={lng}
      />
    </>
  );
}

export default function FoodRestaurantPage() {
  const params = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const geoLocation = useGeoLocation();
  const [vegOnly, setVegOnly] = useState(false);
  const [cart, setCart] = useState<CartEntry[]>(loadFoodCart);

  const { data, isLoading } = useQuery<FoodRestaurant & { menu: FoodMenuItem[] }>({
    queryKey: ["/api/food/restaurants", params.id],
  });

  const restaurant = data;
  const menu = data?.menu || [];

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncCart = () => setCart(loadFoodCart());
    window.addEventListener(FOOD_CART_UPDATED_EVENT, syncCart);
    window.addEventListener("storage", syncCart);

    return () => {
      window.removeEventListener(FOOD_CART_UPDATED_EVENT, syncCart);
      window.removeEventListener("storage", syncCart);
    };
  }, []);

  const categories = Array.from(new Set(menu.map((m) => m.category || "Main Course")));

  const filteredMenu = vegOnly ? menu.filter((m) => m.isVeg) : menu;
  const menuDynamicPrices = useFoodDynamicPrices(
    menu.map((item) => ({
      itemId: item.id,
      fallbackBasePrice: parseFloat(String(item.price)),
    })),
    geoLocation.latitude,
    geoLocation.longitude,
  );

  const getCurrentPrice = (item: FoodMenuItem) => {
    return menuDynamicPrices.get(item.id)?.dynamicPrice ?? parseFloat(String(item.price));
  };

  const getQty = (itemId: string) => {
    const entry = cart.find((c) => c.item.id === itemId);
    return entry?.quantity || 0;
  };

  const addItem = (item: FoodMenuItem) => {
    const result = addFoodCartItem(snapshotFoodCartItem(item, getCurrentPrice(item)));
    setCart(result.cart);
    void postFoodDemandSignal(item.id, "add_to_cart");
  };

  const removeItem = (itemId: string) => {
    setCart(updateFoodCartQuantity(itemId, -1));
  };

  const cartForRestaurant = restaurant
    ? cart.filter((c) => c.item.restaurantId === restaurant.id)
    : [];
  const cartTotal = cartForRestaurant.reduce(
    (sum, c) => sum + getCurrentPrice(c.item) * c.quantity,
    0
  );
  const cartCount = cartForRestaurant.reduce((sum, c) => sum + c.quantity, 0);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Skeleton className="h-48 w-full" />
        <div className="p-4 space-y-4">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <div className="space-y-3 mt-6">
            {Array(5)
              .fill(0)
              .map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
          </div>
        </div>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-500">Restaurant not found</p>
      </div>
    );
  }

  const rating = parseFloat(restaurant.rating || "4.0");
  const cuisines = (restaurant.cuisine as string[]) || [];

  const trackItemView = (item: FoodMenuItem) => {
    recordViewedFoodItem({
      id: item.id,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      name: item.name,
      image: item.image,
      price: getCurrentPrice(item),
      rating: Number(item.rating ?? 0),
      reviewCount: Number(item.reviewCount ?? 0),
      category: item.category,
      cuisine: cuisines,
      isVeg: item.isVeg,
      isSpicy: item.isSpicy,
    });
    void postFoodDemandSignal(item.id, "view");
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <div className="relative">
        {restaurant.image ? (
          <div className="aspect-[16/9] max-h-48 overflow-hidden">
            <img src={restaurant.image} alt={restaurant.name} className="w-full h-full object-cover" />
          </div>
        ) : (
          <div className="aspect-[16/9] max-h-48 bg-gradient-to-br from-orange-200 to-red-200" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
        <button
          onClick={() => setLocation("/food")}
          className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm rounded-full p-2"
          data-testid="button-back"
        >
          <ChevronLeft className="h-5 w-5 text-gray-700" />
        </button>
      </div>

      <div className="px-4 -mt-6 relative z-10 max-w-lg mx-auto">
        <Card className="p-4">
          <h1 className="text-lg font-bold text-gray-800" data-testid="text-restaurant-name">
            {restaurant.name}
          </h1>
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            <div className="flex items-center gap-1">
              <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
              <span className="text-sm font-medium text-gray-700">{rating.toFixed(1)}</span>
            </div>
            {restaurant.deliveryTime && (
              <div className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-gray-400" />
                <span className="text-sm text-gray-500">{restaurant.deliveryTime}</span>
              </div>
            )}
          </div>
          {cuisines.length > 0 && (
            <p className="text-xs text-gray-500 mt-1">{cuisines.join(", ")}</p>
          )}
        </Card>
      </div>

      <div className="px-4 mt-4 max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-800">Menu</h2>
          <div className="flex items-center gap-2">
            <Leaf className="h-4 w-4 text-green-600" />
            <span className="text-xs text-gray-600">Veg Only</span>
            <Switch
              checked={vegOnly}
              onCheckedChange={setVegOnly}
              data-testid="switch-veg-only"
            />
          </div>
        </div>

        {categories.map((cat) => {
          const items = filteredMenu.filter((m) => (m.category || "Main Course") === cat && m.isAvailable);
          if (items.length === 0) return null;
          return (
            <div key={cat} className="mb-6">
              <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-2" data-testid={`text-category-${cat}`}>
                {cat} ({items.length})
              </h3>
              <Card className="px-4">
                {items.map((item) => (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    quantity={getQty(item.id)}
                    onAdd={() => {
                      trackItemView(item);
                      addItem(item);
                    }}
                    onRemove={() => removeItem(item.id)}
                    onOpenDetails={() => trackItemView(item)}
                    lat={geoLocation.latitude}
                    lng={geoLocation.longitude}
                  />
                ))}
              </Card>
            </div>
          );
        })}
      </div>

      {cartCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-50 p-4 bg-white border-t border-gray-200">
          <div className="max-w-lg mx-auto">
            <Button
              className="w-full bg-orange-500 border-orange-600 text-white"
              onClick={() => setLocation("/food/cart")}
              data-testid="button-view-cart"
            >
              <ShoppingBag className="h-4 w-4 mr-2" />
              {cartCount} {cartCount === 1 ? "item" : "items"} | ₹{cartTotal.toFixed(0)}
              <span className="ml-auto text-sm">View Cart</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
