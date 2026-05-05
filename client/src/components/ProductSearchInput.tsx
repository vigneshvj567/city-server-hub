import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { useLocation } from "wouter";
import { useRecentlyViewedProducts } from "@/hooks/use-recently-viewed";
import type { RecentlyViewedProduct } from "@/lib/recently-viewed";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Product } from "@shared/schema";

type ProductSearchInputProps = {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (value: string) => void;
  placeholder: string;
  searchResults?: Product[];
  className?: string;
  formClassName?: string;
  inputClassName?: string;
  inputTestId?: string;
  trailingAdornment?: ReactNode;
  onProductSelect?: (product: Product) => void;
  onRecentSelect?: (product: RecentlyViewedProduct) => void;
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatPrice(price: string) {
  const numericPrice = Number.parseFloat(price);
  if (!Number.isFinite(numericPrice)) {
    return price;
  }

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: numericPrice % 1 === 0 ? 0 : 2,
  }).format(numericPrice);
}

function renderHighlightedText(text: string, query: string) {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return text;
  }

  const matcher = new RegExp(`(${escapeRegExp(query.trim())})`, "ig");
  const parts = text.split(matcher);

  return parts.map((part, index) => (
    part.toLowerCase() === normalizedQuery
      ? <mark key={`${part}-${index}`} className="rounded bg-yellow-100 px-0.5 text-gray-900">{part}</mark>
      : <span key={`${part}-${index}`}>{part}</span>
  ));
}

function ProductListItem({
  image,
  name,
  price,
  query,
  onSelect,
}: {
  image: string;
  name: string;
  price: string;
  query: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-gray-50"
    >
      <div className="h-11 w-11 overflow-hidden rounded-xl bg-gray-100">
        {image ? (
          <img src={image} alt={name} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-green-100 to-yellow-100 text-xs font-semibold text-gray-500">
            {name.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-gray-900">{renderHighlightedText(name, query)}</p>
        <p className="mt-1 text-xs font-semibold text-primary">{formatPrice(price)}</p>
      </div>
    </button>
  );
}

export function ProductSearchInput({
  value,
  onValueChange,
  onSubmit,
  placeholder,
  searchResults = [],
  className,
  formClassName,
  inputClassName,
  inputTestId,
  trailingAdornment,
  onProductSelect,
  onRecentSelect,
}: ProductSearchInputProps) {
  const [, setLocation] = useLocation();
  const { recentlyViewedProducts, clearAllRecentlyViewedProducts } = useRecentlyViewedProducts();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const normalizedQuery = value.trim().toLowerCase();

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const recentItems = useMemo(() => {
    if (!normalizedQuery) {
      return recentlyViewedProducts;
    }

    return recentlyViewedProducts.filter((item) => item.name.toLowerCase().includes(normalizedQuery));
  }, [normalizedQuery, recentlyViewedProducts]);

  const uniqueSearchResults = useMemo(() => {
    const seenProductIds = new Set<string>();

    return searchResults.filter((product) => {
      const productId = String(product.id);
      if (seenProductIds.has(productId)) {
        return false;
      }

      seenProductIds.add(productId);
      return true;
    }).slice(0, 5);
  }, [searchResults]);

  const showSearchResultsSection = normalizedQuery.length > 0 && uniqueSearchResults.length > 0;
  const showRecentSection = isOpen;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(value);
    setIsOpen(false);
  };

  const handleSelectRecent = (product: RecentlyViewedProduct) => {
    setIsOpen(false);
    if (onRecentSelect) {
      onRecentSelect(product);
      return;
    }

    setLocation(product.path);
  };

  const handleSelectProduct = (product: Product) => {
    setIsOpen(false);
    if (onProductSelect) {
      onProductSelect(product);
      return;
    }

    setLocation(`/product/${product.id}`);
  };

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <form onSubmit={handleSubmit} className={cn("relative", formClassName)}>
        <button
          type="submit"
          className="absolute left-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 transition-colors hover:text-gray-600"
          aria-label="Search products"
        >
          <Search className="h-4 w-4" />
        </button>

        <Input
          type="search"
          value={value}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onChange={(event) => {
            onValueChange(event.target.value);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          className={cn("pl-11 pr-12", inputClassName)}
          data-testid={inputTestId}
        />

        {trailingAdornment ? (
          <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center justify-center">
            {trailingAdornment}
          </div>
        ) : null}
      </form>

      {isOpen && (showSearchResultsSection || showRecentSection) ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-200">
          <div className="max-h-[26rem] overflow-y-auto px-2 py-2">
            {showSearchResultsSection ? (
              <div className="px-2 pb-1 pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gray-400">Search Results</p>
              </div>
            ) : null}
            {showSearchResultsSection ? (
              <div className="space-y-1">
                {uniqueSearchResults.map((product) => (
                  <ProductListItem
                    key={`result-${product.id}`}
                    image={product.image || ""}
                    name={product.name}
                    price={String(product.price ?? "")}
                    query={value}
                    onSelect={() => handleSelectProduct(product)}
                  />
                ))}
              </div>
            ) : normalizedQuery ? (
              <div className="px-3 py-2 text-sm text-gray-500">No matching products</div>
            ) : null}

            <div className="flex items-center justify-between px-2 pb-1 pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gray-400">Recently Viewed</p>
              {recentlyViewedProducts.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearAllRecentlyViewedProducts}
                  className="h-auto rounded-full px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/5"
                >
                  Clear All
                </Button>
              ) : null}
            </div>

            {recentItems.length > 0 ? (
              <div className="space-y-1 pb-1">
                {recentItems.map((product) => (
                  <ProductListItem
                    key={`recent-${product.id}`}
                    image={product.image}
                    name={product.name}
                    price={product.price}
                    query={value}
                    onSelect={() => handleSelectRecent(product)}
                  />
                ))}
              </div>
            ) : (
              <div className="px-3 py-4 text-sm text-gray-500">No recent items</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}