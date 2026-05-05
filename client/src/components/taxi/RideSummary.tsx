import { Bike, CalendarClock, Car, Clock3, Loader2, Route, Sparkles, Truck, Users } from "lucide-react";
import type { TaxiRideMode, TaxiVehicleType } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { formatCurrency, getDocumentId, type LiveTaxiVehicle, type RouteMetrics } from "@/lib/taxi-map";
import type { TaxiPricingQuote } from "@/lib/taxi-pricing";

type RideSummaryProps = {
  vehicleTypes: TaxiVehicleType[];
  selectedVehicleId: string | null;
  onSelectVehicle: (vehicleId: string) => void;
  routeMetrics: RouteMetrics | null;
  trackedDriver: LiveTaxiVehicle | null;
  liveUpdatesEnabled: boolean;
  trackingRequired: boolean;
  trackingStatusLabel: string;
  onEnableTracking: () => void;
  onConfirmRide: () => void;
  confirmDisabled: boolean;
  confirmPending: boolean;
  estimatedFare: number | null;
  fareAdjustmentLabel: string;
  pricingQuote: TaxiPricingQuote | null;
  pricingRefreshing: boolean;
  rideMode: TaxiRideMode;
  scheduledLabel: string | null;
};

function getVehicleIcon(name: string) {
  const normalized = name.toLowerCase();
  if (normalized.includes("bike") || normalized.includes("moto")) {
    return Bike;
  }
  if (normalized.includes("auto") || normalized.includes("rick")) {
    return Truck;
  }
  return Car;
}

export function RideSummary({
  confirmDisabled,
  confirmPending,
  estimatedFare,
  fareAdjustmentLabel,
  pricingQuote,
  pricingRefreshing,
  onConfirmRide,
  onSelectVehicle,
  routeMetrics,
  rideMode,
  scheduledLabel,
  selectedVehicleId,
  trackedDriver,
  liveUpdatesEnabled,
  trackingRequired,
  trackingStatusLabel,
  onEnableTracking,
  vehicleTypes,
}: RideSummaryProps) {
  const selectedVehicle = vehicleTypes.find((vehicleType) => getDocumentId(vehicleType) === selectedVehicleId) ?? null;
  const isScheduledRide = rideMode === "scheduled";

  return (
    <section className="space-y-4 rounded-[32px] border border-white/60 bg-white/80 p-5 shadow-[0_30px_80px_rgba(15,23,42,0.12)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/75">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Ride summary</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-950 dark:text-slate-50">Plan your taxi ride</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Select pickup and drop points on the map or through search, then confirm your fare.</p>
        </div>
        <div className="rounded-full bg-orange-100 p-3 text-orange-600 dark:bg-amber-500/15 dark:text-amber-300">
          <Sparkles className="h-5 w-5" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-3xl bg-slate-100/80 p-4 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
            <Route className="h-4 w-4" />
            Distance
          </div>
          <p className="mt-3 text-2xl font-semibold text-slate-950 dark:text-slate-50">{routeMetrics ? `${routeMetrics.distanceKm.toFixed(1)} km` : "--"}</p>
        </div>
        <div className="rounded-3xl bg-slate-100/80 p-4 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
            <Clock3 className="h-4 w-4" />
            ETA
          </div>
          <p className="mt-3 text-2xl font-semibold text-slate-950 dark:text-slate-50">{routeMetrics ? `${routeMetrics.durationMin} min` : "--"}</p>
        </div>
        <div className="rounded-3xl bg-orange-500 p-4 text-white shadow-lg shadow-orange-500/20 dark:bg-amber-400 dark:text-slate-950 dark:shadow-amber-400/20">
          <div className="text-sm font-medium text-white/80 dark:text-slate-800/80">Estimated fare</div>
          <p className="mt-3 text-2xl font-semibold">{formatCurrency(estimatedFare)}</p>
          <p className="mt-1 text-xs text-white/80 dark:text-slate-800/80">{pricingRefreshing ? "Refreshing live price..." : fareAdjustmentLabel}</p>
        </div>
      </div>

      {pricingQuote?.surgeMultiplier && pricingQuote.surgeMultiplier > 1 ? (
        <div className="rounded-[28px] border border-rose-200 bg-rose-50/90 px-4 py-4 dark:border-rose-900/60 dark:bg-rose-950/30">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-rose-600 dark:text-rose-300">Surge pricing</p>
          <p className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-50">{pricingQuote.surgeMessage}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Demand: {pricingQuote.activeRequests} requests • Supply: {pricingQuote.availableDrivers} drivers • Ratio: {Number.isFinite(pricingQuote.demandSupplyRatio) ? pricingQuote.demandSupplyRatio.toFixed(2) : "High"}
          </p>
        </div>
      ) : null}

      {pricingQuote ? (
        <div className="rounded-[28px] border border-slate-200 bg-slate-50 px-4 py-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Fare breakdown</p>
          <div className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-200">
            <div className="flex items-center justify-between gap-3">
              <span>Base fare</span>
              <span className="font-medium">{formatCurrency(pricingQuote.baseFare)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span>Distance charge</span>
              <span className="font-medium">{formatCurrency(pricingQuote.distanceCharge)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span>Time charge</span>
              <span className="font-medium">{formatCurrency(pricingQuote.timeCharge)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span>Subtotal</span>
              <span className="font-medium">{formatCurrency(pricingQuote.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span>Surge multiplier</span>
              <span className="font-medium">{pricingQuote.surgeMultiplier.toFixed(2)}x</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2 font-semibold text-slate-950 dark:border-slate-800 dark:text-slate-50">
              <span>Final fare</span>
              <span>{formatCurrency(pricingQuote.finalFare)}</span>
            </div>
          </div>
        </div>
      ) : null}

      <div className={`rounded-[28px] border px-4 py-4 ${trackedDriver ? "border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/30" : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"}`}>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Driver tracking</p>
        <p className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-50">
          {isScheduledRide
            ? "A driver will be auto-assigned around 10 minutes before pickup"
            : trackedDriver
            ? `${trackedDriver.driverName} is live before confirmation`
            : trackingRequired
              ? "A live driver must be tracked before you can confirm"
              : "Select your route and vehicle to start live driver tracking"}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{trackingStatusLabel}</p>
        {!isScheduledRide && !liveUpdatesEnabled && trackingRequired ? (
          <Button className="mt-3 rounded-full" onClick={onEnableTracking} type="button" variant="outline">
            Enable Driver Tracking
          </Button>
        ) : null}
      </div>

      {isScheduledRide ? (
        <div className="rounded-[28px] border border-sky-200 bg-sky-50/90 px-4 py-4 dark:border-sky-900/60 dark:bg-sky-950/30">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50">
            <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-300" />
            Scheduled pickup
          </div>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{scheduledLabel ?? "Select a valid date and time"}</p>
        </div>
      ) : null}

      <div className="space-y-3">
        {vehicleTypes.map((vehicleType) => {
          const vehicleId = getDocumentId(vehicleType);
          const VehicleIcon = getVehicleIcon(vehicleType.name);
          const isSelected = vehicleId === selectedVehicleId;
          const fare = selectedVehicleId === vehicleId ? estimatedFare : null;

          return (
            <button
              key={vehicleId}
              className={`flex w-full items-center gap-4 rounded-[28px] border p-4 text-left transition ${isSelected ? "border-orange-400 bg-orange-50 shadow-lg shadow-orange-500/10 dark:border-amber-300 dark:bg-amber-500/10" : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700"}`}
              onClick={() => onSelectVehicle(vehicleId)}
              type="button"
            >
              <span className={`rounded-2xl p-3 ${isSelected ? "bg-orange-500 text-white dark:bg-amber-300 dark:text-slate-950" : "bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"}`}>
                <VehicleIcon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50">
                  {vehicleType.name}
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <Users className="h-3 w-3" />
                    {vehicleType.capacity}
                  </span>
                </span>
                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{vehicleType.description || "Comfortable ride with live route tracking"}</span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-semibold text-slate-950 dark:text-slate-50">{formatCurrency(fare)}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">base {formatCurrency(vehicleType.baseFare)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <Button
        className="h-14 w-full rounded-full bg-slate-950 text-base font-semibold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
        disabled={confirmDisabled}
        onClick={onConfirmRide}
      >
        {confirmPending ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}
        {isScheduledRide ? "Continue To Schedule" : trackedDriver ? "Continue Ride" : liveUpdatesEnabled ? "Searching For Drivers" : "Enable Tracking To Continue"}
      </Button>
    </section>
  );
}