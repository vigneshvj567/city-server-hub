import {
  BedDouble,
  Building2,
  Coffee,
  Dumbbell,
  Filter,
  Hotel as HotelIcon,
  MapPin,
  ParkingCircle,
  ShieldCheck,
  Sparkles,
  Waves,
  Wifi,
  Wind,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  HOTEL_AMENITY_OPTIONS,
  HOTEL_GUEST_RATING_OPTIONS,
  HOTEL_PROPERTY_TYPE_OPTIONS,
  HOTEL_ROOM_TYPE_OPTIONS,
  type HotelFilterState,
  type HotelPropertyType,
  type HotelRoomTypeFilter,
} from "@/lib/hotel-filters";

type HotelFilterPanelProps = {
  filters: HotelFilterState;
  resultCount: number;
  availableLocations: string[];
  amenityOptions: string[];
  propertyTypeOptions: HotelPropertyType[];
  priceBounds: { min: number; max: number };
  onChange: (next: HotelFilterState) => void;
  onClear: () => void;
  className?: string;
};

const amenityIcons = {
  WiFi: Wifi,
  AC: Wind,
  Pool: Waves,
  Parking: ParkingCircle,
  Breakfast: Coffee,
  Spa: Sparkles,
  Gym: Dumbbell,
  Restaurant: HotelIcon,
} satisfies Record<string, React.ComponentType<{ className?: string }>>;

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {children}
    </section>
  );
}

function toggleStringValue<T extends string>(values: T[], value: T) {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
}

function toggleNumberValue(values: number[], value: number) {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value].sort((left, right) => left - right);
}

export function HotelFilterPanel({
  filters,
  resultCount,
  availableLocations,
  amenityOptions,
  propertyTypeOptions,
  priceBounds,
  onChange,
  onClear,
  className,
}: HotelFilterPanelProps) {
  const update = (patch: Partial<HotelFilterState>) => onChange({ ...filters, ...patch });

  return (
    <div className={cn("space-y-4", className)}>
      <div className="rounded-[28px] border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 p-5 text-white shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-300">Hotel filters</p>
            <h2 className="mt-2 text-xl font-semibold">Refine your stay</h2>
            <p className="mt-2 text-sm text-slate-300">{resultCount} matching propert{resultCount === 1 ? "y" : "ies"} updated in real time.</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <Filter className="h-5 w-5" />
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          className="mt-4 h-10 rounded-xl bg-white text-slate-900 hover:bg-slate-100"
          onClick={onClear}
          data-testid="button-clear-all-filters"
        >
          Clear All Filters
        </Button>
      </div>

      <FilterSection title="Price range">
        <Slider
          min={priceBounds.min}
          max={priceBounds.max}
          step={100}
          value={filters.priceRange}
          onValueChange={(value) => update({ priceRange: [value[0] ?? priceBounds.min, value[1] ?? priceBounds.max] })}
          data-testid="slider-price-range"
        />
        <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
          <span className="rounded-full bg-slate-100 px-3 py-1 font-medium">₹{filters.priceRange[0].toLocaleString("en-IN")}</span>
          <span className="rounded-full bg-slate-100 px-3 py-1 font-medium">₹{filters.priceRange[1].toLocaleString("en-IN")}</span>
        </div>
      </FilterSection>

      <FilterSection title="Star rating">
        <div className="grid grid-cols-2 gap-2">
          {[5, 4, 3, 2, 1].map((stars) => (
            <label key={stars} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
              <Checkbox
                checked={filters.starRatings.includes(stars)}
                onCheckedChange={() => update({ starRatings: toggleNumberValue(filters.starRatings, stars) })}
                data-testid={`checkbox-star-${stars}`}
              />
              <span>{stars} star</span>
            </label>
          ))}
        </div>
      </FilterSection>

      <FilterSection title="Amenities">
        <div className="grid grid-cols-2 gap-2">
          {(amenityOptions.length > 0 ? amenityOptions : HOTEL_AMENITY_OPTIONS).map((amenity) => {
            const Icon = amenityIcons[amenity] ?? ShieldCheck;
            return (
              <label key={amenity} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
                <Checkbox
                  checked={filters.amenities.includes(amenity)}
                  onCheckedChange={() => update({ amenities: toggleStringValue(filters.amenities, amenity) })}
                  data-testid={`checkbox-amenity-${amenity.toLowerCase()}`}
                />
                <Icon className="h-4 w-4 text-sky-600" />
                <span>{amenity}</span>
              </label>
            );
          })}
        </div>
      </FilterSection>

      <FilterSection title="Property type">
        <div className="grid grid-cols-2 gap-2">
          {(propertyTypeOptions.length > 0 ? propertyTypeOptions : HOTEL_PROPERTY_TYPE_OPTIONS).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => update({ propertyTypes: toggleStringValue(filters.propertyTypes, type as HotelPropertyType) })}
              className={cn(
                "rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                filters.propertyTypes.includes(type)
                  ? "border-sky-500 bg-sky-50 text-sky-700"
                  : "border-slate-200 bg-white text-slate-700",
              )}
              data-testid={`button-property-type-${type.toLowerCase()}`}
            >
              {type}
            </button>
          ))}
        </div>
      </FilterSection>

      <FilterSection title="Guest rating">
        <div className="flex flex-wrap gap-2">
          {HOTEL_GUEST_RATING_OPTIONS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => update({ guestRating: filters.guestRating === value ? null : value })}
              className={cn(
                "rounded-full border px-3 py-2 text-sm font-medium transition-colors",
                filters.guestRating === value
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-700",
              )}
              data-testid={`button-guest-rating-${String(value).replace('.', '-')}`}
            >
              {value}+ rated
            </button>
          ))}
        </div>
      </FilterSection>

      <FilterSection title="Location / area">
        <div className="relative">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            list="hotel-location-options"
            value={filters.locations[0] ?? ""}
            onChange={(event) => update({ locations: event.target.value ? [event.target.value] : [] })}
            placeholder="Search area or city"
            className="pl-10"
            data-testid="input-location-filter"
          />
          <datalist id="hotel-location-options">
            {availableLocations.map((location) => (
              <option key={location} value={location} />
            ))}
          </datalist>
        </div>
      </FilterSection>

      <FilterSection title="Room type">
        <div className="grid grid-cols-2 gap-2">
          {HOTEL_ROOM_TYPE_OPTIONS.map((roomType) => (
            <button
              key={roomType}
              type="button"
              onClick={() => update({ roomTypes: toggleStringValue(filters.roomTypes, roomType as HotelRoomTypeFilter) })}
              className={cn(
                "inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                filters.roomTypes.includes(roomType)
                  ? "border-violet-500 bg-violet-50 text-violet-700"
                  : "border-slate-200 bg-white text-slate-700",
              )}
              data-testid={`button-room-type-${roomType.toLowerCase()}`}
            >
              <BedDouble className="h-4 w-4" />
              {roomType}
            </button>
          ))}
        </div>
      </FilterSection>

      <FilterSection title="Availability dates">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-slate-500">Check-in</label>
            <Input
              type="date"
              value={filters.checkIn}
              onChange={(event) => update({ checkIn: event.target.value })}
              data-testid="input-check-in"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-slate-500">Check-out</label>
            <Input
              type="date"
              value={filters.checkOut}
              onChange={(event) => update({ checkOut: event.target.value })}
              data-testid="input-check-out"
            />
          </div>
        </div>
      </FilterSection>

      <FilterSection title="Sort by">
        <div className="grid gap-2">
          {[
            { value: "recommended", label: "Recommended" },
            { value: "price-low", label: "Price: Low to High" },
            { value: "price-high", label: "Price: High to Low" },
            { value: "rating-high", label: "Rating: High to Low" },
            { value: "stars-high", label: "Star rating" },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => update({ sortBy: option.value as HotelFilterState["sortBy"] })}
              className={cn(
                "flex items-center justify-between rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                filters.sortBy === option.value
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700",
              )}
              data-testid={`button-sort-${option.value}`}
            >
              <span>{option.label}</span>
              {option.value === "recommended" ? <Building2 className="h-4 w-4" /> : null}
            </button>
          ))}
        </div>
      </FilterSection>
    </div>
  );
}