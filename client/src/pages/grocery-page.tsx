import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, ListFilter } from "lucide-react";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { ComingSoonScreen } from "@/components/ComingSoonScreen";
import { CategoryCard } from "@/components/CategoryCard";
import { ProductCard } from "@/components/ProductCard";
import { ProductSearchInput } from "@/components/ProductSearchInput";
import { BannerSlider } from "@/components/BannerSlider";
import { useDeliveryLocation } from "@/hooks/use-delivery-location";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Category, Product, Banner, CategoryAd } from "@shared/schema";

type ProductsResponse = {
  allowed: boolean;
  pincode: string | null;
  hub: { city: string; state: string } | null;
  products: Product[];
};

export default function GroceryPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("default");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const { selectedLocation, isServiceable, isHydrated, openModal } = useDeliveryLocation();

  useEffect(() => {
    const syncFilters = () => {
      const params = new URLSearchParams(window.location.search);
      setSelectedCategory(params.get('category'));
      setSearchQuery(params.get('q') ?? '');
    };
    syncFilters();

    window.addEventListener('popstate', syncFilters);
    const origPushState = history.pushState.bind(history);
    const origReplaceState = history.replaceState.bind(history);
    history.pushState = (...args: Parameters<typeof history.pushState>) => {
      origPushState(...args);
      syncFilters();
    };
    history.replaceState = (...args: Parameters<typeof history.replaceState>) => {
      origReplaceState(...args);
      syncFilters();
    };
    return () => {
      window.removeEventListener('popstate', syncFilters);
      history.pushState = origPushState;
      history.replaceState = origReplaceState;
    };
  }, []);

  const { data: categories = [], isLoading: categoriesLoading } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
  });

  const { data: productsResponse, isLoading: productsLoading } = useQuery<ProductsResponse>({
    queryKey: ["/api/products", selectedLocation?.pincode ?? "none"],
    enabled: isHydrated,
    queryFn: async () => {
      const response = await fetch("/api/products", {
        credentials: "include",
        headers: selectedLocation?.pincode ? { "x-delivery-pincode": selectedLocation.pincode } : {},
      });
      return await response.json();
    },
  });

  const products = productsResponse?.products ?? [];

  const { data: banners = [] } = useQuery<Banner[]>({
    queryKey: ["/api/banners"],
  });

  const categoryAdsUrl = selectedCategory 
    ? `/api/category-ads?category=${selectedCategory}`
    : `/api/category-ads`;
  const { data: categoryAds = [], isLoading: adsLoading } = useQuery<CategoryAd[]>({
    queryKey: [categoryAdsUrl],
  });

  const filteredProducts = useMemo(() => {
    let result = [...products];
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(p => 
        p.name.toLowerCase().includes(query) ||
        p.description?.toLowerCase().includes(query)
      );
    }
    
    if (selectedCategory) {
      result = result.filter(p => p.categoryId === selectedCategory);
    }
    
    switch (sortBy) {
      case "price-low":
        result.sort((a, b) => parseFloat(a.price) - parseFloat(b.price));
        break;
      case "price-high":
        result.sort((a, b) => parseFloat(b.price) - parseFloat(a.price));
        break;
      case "rating":
        result.sort((a, b) => parseFloat(b.rating || "0") - parseFloat(a.rating || "0"));
        break;
    }
    
    return result;
  }, [products, searchQuery, selectedCategory, sortBy]);

  const searchPreviewProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return [];
    }

    return products.filter((product) => (
      product.name.toLowerCase().includes(query) ||
      product.description?.toLowerCase().includes(query)
    )).slice(0, 5);
  }, [products, searchQuery]);

  const displayCategories = showAllCategories ? categories : categories.slice(0, 4);

  if (selectedLocation && !isServiceable) {
    return (
      <div className="min-h-screen bg-gray-50 pb-20">
        <ComingSoonScreen onChangeLocation={openModal} />
        <BottomNav />
      </div>
    );
  }

  if (selectedLocation && productsResponse && !productsResponse.allowed) {
    return (
      <div className="min-h-screen bg-gray-50 pb-20">
        <ComingSoonScreen onChangeLocation={openModal} />
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <Header variant="commerce" />
      
      <main className="px-4 py-4 max-w-lg mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-800">Shop by category</h2>
          <button 
            onClick={() => setShowAllCategories(!showAllCategories)}
            className="text-sm font-medium text-primary"
            data-testid="button-show-more-categories"
          >
            {showAllCategories ? "Show less" : "Show more"}
          </button>
        </div>
        
        <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
          {categoriesLoading ? (
            Array(4).fill(0).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-2 flex-shrink-0" style={{ width: 'calc(33.333% - 8px)' }}>
                <Skeleton className="w-full aspect-square rounded-lg" />
                <Skeleton className="w-16 h-3" />
              </div>
            ))
          ) : (
            displayCategories.map((category) => (
              <div key={category.id} className="flex-shrink-0" style={{ width: 'calc(33.333% - 8px)' }}>
                <CategoryCard category={category} />
              </div>
            ))
          )}
        </div>

        <BannerSlider banners={banners} />

        <div className="flex gap-2">
          <ProductSearchInput
            value={searchQuery}
            onValueChange={setSearchQuery}
            onSubmit={setSearchQuery}
            placeholder="Search products..."
            searchResults={searchPreviewProducts}
            className="flex-1"
            inputClassName="bg-white border-gray-200"
            inputTestId="input-search"
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="bg-primary text-white hover:bg-primary/90 border-0" data-testid="button-filter">
                <ListFilter className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem 
                onClick={() => setSortBy("default")}
                className={sortBy === "default" ? "bg-primary/10" : ""}
                data-testid="filter-default"
              >
                Default
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setSortBy("price-low")}
                className={sortBy === "price-low" ? "bg-primary/10" : ""}
                data-testid="filter-price-low"
              >
                Price: Low to High
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setSortBy("price-high")}
                className={sortBy === "price-high" ? "bg-primary/10" : ""}
                data-testid="filter-price-high"
              >
                Price: High to Low
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setSortBy("rating")}
                className={sortBy === "rating" ? "bg-primary/10" : ""}
                data-testid="filter-popularity"
              >
                Popularity
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
          <button
            onClick={() => setSelectedCategory(null)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
              !selectedCategory 
                ? 'bg-primary text-white' 
                : 'bg-white text-gray-700 border border-gray-200'
            }`}
            data-testid="button-filter-all"
          >
            All Items
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => setSelectedCategory(
                selectedCategory === category.id ? null : category.id
              )}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                selectedCategory === category.id 
                  ? 'bg-primary text-white' 
                  : 'bg-white text-gray-700 border border-gray-200'
              }`}
              data-testid={`button-filter-${category.id}`}
            >
              {category.name}
            </button>
          ))}
        </div>

        {adsLoading ? (
          <div className="flex gap-2.5 overflow-x-auto pb-2 -mx-4 px-4">
            {Array(3).fill(0).map((_, i) => (
              <Skeleton key={i} className="flex-shrink-0 w-44 h-24 rounded-lg" />
            ))}
          </div>
        ) : categoryAds.length > 0 ? (
          <div className="flex gap-2.5 overflow-x-auto pb-2 -mx-4 px-4 snap-x snap-mandatory scrollbar-hide" data-testid="category-ads-section">
            {categoryAds.map((ad) => (
              <a
                key={ad.id}
                href={ad.linkUrl || "#"}
                target={ad.linkUrl ? "_blank" : undefined}
                rel="noopener noreferrer"
                className="flex-shrink-0 w-44 rounded-lg overflow-hidden border border-gray-100 shadow-sm bg-white snap-start"
                data-testid={`ad-box-${ad.id}`}
              >
                {ad.image ? (
                  <img
                    src={ad.image}
                    alt={ad.title}
                    className="w-full h-24 object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-24 bg-gradient-to-r from-green-100 to-yellow-100 flex items-center justify-center p-2">
                    <span className="text-xs font-semibold text-green-800 text-center">{ad.title}</span>
                  </div>
                )}
              </a>
            ))}
          </div>
        ) : null}

        {productsLoading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array(6).fill(0).map((_, i) => (
              <div key={i} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                <Skeleton className="aspect-square" />
                <div className="p-3 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-8 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">No products found</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </main>
      
      <BottomNav />
    </div>
  );
}
