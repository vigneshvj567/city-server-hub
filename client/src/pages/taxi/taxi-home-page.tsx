import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { CalendarClock, ChevronLeft, Loader2, LocateFixed, MapPinned, MoonStar, Navigation, SunMedium } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LocationSearchInput } from "@/components/taxi/LocationSearchInput";
import { MapComponent } from "@/components/taxi/MapComponent";
import { NearbyDriversPanel } from "@/components/taxi/NearbyDriversPanel";
import { RideSummary } from "@/components/taxi/RideSummary";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { TAXI_DEFAULT_CENTER, formatCurrency, getDocumentId, getNearbyVehicles, getRoute, hasCoordinates, reverseGeocode, type Coordinates, type LiveTaxiVehicle, type RideLocation, type RouteMetrics, type SearchSuggestion, type TaxiMapVehicleType } from "@/lib/taxi-map";
import {
  defaultTaxiSchedulingConfig,
  formatScheduledLabel,
  getAvailableTimeSlots,
  getDateInputRange,
  validateScheduledSelection,
} from "@/lib/taxi-scheduling";
import { calculateTaxiPricing, type TaxiPricingQuote } from "@/lib/taxi-pricing";
import type { TaxiRideMode, TaxiVehicleType, TaxiRide } from "@shared/schema";

type RideField = "pickup" | "drop";

type RideLocationDraft = Partial<RideLocation> & {
  address: string;
};

function getNextMapField(activeField: RideField, pickup: RideLocationDraft, drop: RideLocationDraft): RideField {
  if (!hasCoordinates(pickup)) {
    return "pickup";
  }
  if (!hasCoordinates(drop)) {
    return "drop";
  }
  return activeField;
}

export default function TaxiHomePage() {
  const [pickup, setPickup] = useState<RideLocationDraft>({ address: "" });
  const [drop, setDrop] = useState<RideLocationDraft>({ address: "" });
  const [rideMode, setRideMode] = useState<TaxiRideMode>("now");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [mapCenter, setMapCenter] = useState<Coordinates>(TAXI_DEFAULT_CENTER);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [trackedDriverRoute, setTrackedDriverRoute] = useState<[number, number][]>([]);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [activeField, setActiveField] = useState<RideField>("pickup");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [mapTheme, setMapTheme] = useState<"light" | "dark">("light");
  const [liveUpdatesEnabled, setLiveUpdatesEnabled] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const reverseRequestRef = useRef({ pickup: 0, drop: 0 });

  const { data: schedulingConfig = defaultTaxiSchedulingConfig } = useQuery<{
    minScheduleLeadMinutes: number;
    maxScheduleAheadDays: number;
    reminderLeadMinutes: number;
  }>({
    queryKey: ["/api/rides/config"],
  });

  const { data: vehicleTypes = [], isLoading } = useQuery<TaxiVehicleType[]>({
    queryKey: ["/api/taxi/vehicle-types"],
  });

  const selectedVehicle = useMemo(
    () => vehicleTypes.find((vehicleType) => getDocumentId(vehicleType) === selectedVehicleId) ?? null,
    [selectedVehicleId, vehicleTypes],
  );

  const dateInputRange = useMemo(() => getDateInputRange(schedulingConfig), [schedulingConfig]);

  const availableTimeSlots = useMemo(
    () => getAvailableTimeSlots(scheduledDate, schedulingConfig),
    [scheduledDate, schedulingConfig],
  );

  const scheduledSelection = useMemo(
    () => validateScheduledSelection(scheduledDate, scheduledTime, schedulingConfig),
    [scheduledDate, scheduledTime, schedulingConfig],
  );

  const pricingEnabled = Boolean(
    selectedVehicle
    && routeMetrics
    && hasCoordinates(pickup)
    && hasCoordinates(drop)
    && (rideMode === "now" || scheduledSelection.valid),
  );

  const { data: pricingQuote, isFetching: isPricingFetching, error: pricingError } = useQuery<TaxiPricingQuote>({
    queryKey: [
      "/api/pricing/calculate",
      selectedVehicleId,
      pickup.address,
      drop.address,
      pickup.lat,
      pickup.lng,
      drop.lat,
      drop.lng,
      routeMetrics?.distanceKm,
      routeMetrics?.durationMin,
      rideMode,
      scheduledSelection.scheduledDateTime?.toISOString() ?? null,
    ],
    enabled: pricingEnabled,
    placeholderData: (previous) => previous,
    staleTime: 5000,
    refetchInterval: pricingEnabled ? 30000 : false,
    queryFn: () => calculateTaxiPricing({
      vehicleTypeId: getDocumentId(selectedVehicle!),
      pickupLat: pickup.lat,
      pickupLng: pickup.lng,
      dropLat: drop.lat,
      dropLng: drop.lng,
      pickupAddress: pickup.address,
      dropAddress: drop.address,
      distance: routeMetrics!.distanceKm,
      duration: routeMetrics!.durationMin,
      requestedAt: rideMode === "scheduled" && scheduledSelection.scheduledDateTime
        ? scheduledSelection.scheduledDateTime.toISOString()
        : undefined,
    }),
  });

  const estimatedFare = pricingQuote?.finalFare ?? null;
  const fareAdjustmentLabel = pricingQuote
    ? `${pricingQuote.adjustmentLabel}${pricingQuote.surgeMultiplier > 1 ? ` • ${pricingQuote.surgeMultiplier.toFixed(2)}x` : ""}`
    : selectedVehicle
      ? "Fetching live price"
      : "Select a vehicle";

  const preferredVehicleType = useMemo<TaxiMapVehicleType | undefined>(() => {
    if (!selectedVehicle) {
      return undefined;
    }

    const normalized = selectedVehicle.name.toLowerCase();
    if (normalized.includes("bike") || normalized.includes("moto")) {
      return "bike";
    }
    if (normalized.includes("auto") || normalized.includes("rick")) {
      return "auto";
    }
    return "car";
  }, [selectedVehicle]);

  const fleetCenter = useMemo(
    () => (hasCoordinates(pickup) ? { lat: pickup.lat, lng: pickup.lng } : (userLocation ?? mapCenter)),
    [mapCenter, pickup, userLocation],
  );

  const canRequestTracking = hasCoordinates(pickup);

  const trackingRequired = rideMode === "now" && hasCoordinates(pickup) && hasCoordinates(drop) && Boolean(selectedVehicleId);

  const { data: nearbyVehicles = [], isFetching: isRefreshingVehicles } = useQuery<LiveTaxiVehicle[]>({
    queryKey: ["/api/drivers/nearby", fleetCenter.lat.toFixed(4), fleetCenter.lng.toFixed(4), preferredVehicleType ?? "all"],
    queryFn: () => getNearbyVehicles(fleetCenter, { count: 8, type: preferredVehicleType }),
    enabled: liveUpdatesEnabled && canRequestTracking,
    placeholderData: (previous) => previous,
    staleTime: 2000,
    refetchInterval: liveUpdatesEnabled ? 4000 : false,
  });

  const trackedDriver = useMemo(() => {
    if (!liveUpdatesEnabled || !hasCoordinates(pickup) || nearbyVehicles.length === 0) {
      return null;
    }

    return nearbyVehicles.find((driver) => driver.id === selectedDriverId) ?? nearbyVehicles[0] ?? null;
  }, [liveUpdatesEnabled, nearbyVehicles, pickup, selectedDriverId]);
  const highlightedVehicleId = trackedDriver?.id ?? nearbyVehicles[0]?.id ?? null;

  const trackingStatusLabel = useMemo(() => {
    if (trackedDriver) {
      return `${trackedDriver.vehicleType} • ${trackedDriver.etaMin} min to pickup • ${trackedDriver.vehicleNumber}`;
    }
    if (!liveUpdatesEnabled) {
      return canRequestTracking
        ? "Enable driver tracking to search live drivers for this route."
        : "Set a pickup location to enable live driver tracking.";
    }
    if (!hasCoordinates(pickup)) {
      return "Set a pickup location to start scanning nearby drivers.";
    }
    if (!selectedVehicleId) {
      return "Choose a vehicle type to filter nearby drivers.";
    }
    if (isRefreshingVehicles) {
      return "Refreshing live drivers near your pickup point.";
    }
    return "No GPS-sharing driver is available near the selected pickup point yet.";
  }, [canRequestTracking, isRefreshingVehicles, liveUpdatesEnabled, pickup, selectedVehicleId, trackedDriver]);

  useEffect(() => {
    if (!canRequestTracking && liveUpdatesEnabled) {
      setLiveUpdatesEnabled(false);
    }
  }, [canRequestTracking, liveUpdatesEnabled]);

  useEffect(() => {
    if (rideMode !== "scheduled") {
      return;
    }

    if (!scheduledDate) {
      setScheduledDate(dateInputRange.min);
    }
  }, [dateInputRange.min, rideMode, scheduledDate]);

  useEffect(() => {
    if (rideMode !== "scheduled" || !scheduledDate) {
      return;
    }

    if (availableTimeSlots.length === 0) {
      setScheduledTime("");
      return;
    }

    if (!scheduledTime || !availableTimeSlots.includes(scheduledTime)) {
      setScheduledTime(availableTimeSlots[0]);
    }
  }, [availableTimeSlots, rideMode, scheduledDate, scheduledTime]);

  useEffect(() => {
    if (selectedDriverId && !nearbyVehicles.some((driver) => driver.id === selectedDriverId)) {
      setSelectedDriverId(null);
    }
  }, [nearbyVehicles, selectedDriverId]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("Geolocation is not supported in this browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLocation = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };

        setUserLocation(nextLocation);
        setMapCenter(nextLocation);
        setLocationError(null);
        setIsLocating(false);
        void updateLocationFromCoordinates("pickup", nextLocation);
      },
      (error) => {
        setIsLocating(false);
        setLocationError(error.message || "Unable to access your location.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  useEffect(() => {
    if (!hasCoordinates(pickup) || !hasCoordinates(drop)) {
      setRouteMetrics(null);
      setRouteError(null);
      return;
    }

    let cancelled = false;
    setRouteLoading(true);
    setRouteError(null);

    void getRoute({ lat: pickup.lat, lng: pickup.lng }, { lat: drop.lat, lng: drop.lng })
      .then((nextRoute) => {
        if (!cancelled) {
          setRouteMetrics(nextRoute);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setRouteMetrics(null);
          setRouteError(error instanceof Error ? error.message : "Unable to calculate route");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setRouteLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [drop, pickup]);

  useEffect(() => {
    if (!hasCoordinates(pickup) || !trackedDriver) {
      setTrackedDriverRoute([]);
      return;
    }

    let cancelled = false;

    void getRoute(
      { lat: trackedDriver.lat, lng: trackedDriver.lng },
      { lat: pickup.lat, lng: pickup.lng },
    )
      .then((nextRoute) => {
        if (!cancelled) {
          setTrackedDriverRoute(nextRoute.geometry);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTrackedDriverRoute([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pickup, trackedDriver]);

  const bookMutation = useMutation({
    mutationFn: async () => {
      if (!hasCoordinates(pickup) || !hasCoordinates(drop) || !selectedVehicle || !estimatedFare) {
        throw new Error("Pickup, drop and fare details are required");
      }

      let res: Response;
      if (rideMode === "scheduled") {
        if (!scheduledSelection.valid || !scheduledSelection.scheduledDateTime) {
          throw new Error(scheduledSelection.message || "Choose a valid schedule for this ride");
        }

        res = await apiRequest("POST", "/api/rides/schedule", {
          vehicleTypeId: getDocumentId(selectedVehicle),
          pickupLocation: pickup.address,
          pickupAddress: pickup.address,
          dropLocation: drop.address,
          dropAddress: drop.address,
          pickupLat: pickup.lat,
          pickupLng: pickup.lng,
          dropLat: drop.lat,
          dropLng: drop.lng,
          distance: routeMetrics?.distanceKm,
          duration: routeMetrics?.durationMin,
          routeGeometry,
          scheduledDateTime: scheduledSelection.scheduledDateTime.toISOString(),
          paymentMethod: "cash",
        });
      } else {
        res = await apiRequest("POST", "/api/taxi/rides", {
          vehicleTypeId: getDocumentId(selectedVehicle),
          driverId: trackedDriver?.id,
          pickupAddress: pickup.address,
          dropAddress: drop.address,
          pickupLat: pickup.lat,
          pickupLng: pickup.lng,
          dropLat: drop.lat,
          dropLng: drop.lng,
          fare: estimatedFare,
          distance: routeMetrics?.distanceKm,
          duration: routeMetrics?.durationMin,
          routeGeometry,
          paymentMethod: "cash",
        });
      }

      return await res.json();
    },
    onSuccess: (ride: TaxiRide) => {
      setConfirmationOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/api/taxi/rides"] });
      if (rideMode === "scheduled") {
        toast({ title: "Ride Scheduled", description: `Pickup set for ${formatScheduledLabel(scheduledSelection.scheduledDateTime)}` });
        setLocation("/taxi/rides");
      } else {
        toast({ title: "Ride Booked", description: "Searching for a driver..." });
        setLocation(`/taxi/booking/${ride.id}`);
      }
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const updateLocationState = (field: RideField, nextValue: RideLocationDraft) => {
    if (field === "pickup") {
      setPickup(nextValue);
      return;
    }

    setDrop(nextValue);
  };

  const updateLocationFromCoordinates = async (field: RideField, coordinates: Coordinates, fallbackAddress?: string) => {
    reverseRequestRef.current[field] += 1;
    const requestId = reverseRequestRef.current[field];

    updateLocationState(field, {
      ...coordinates,
      address: fallbackAddress ?? "Resolving address...",
    });

    try {
      const resolvedLocation = await reverseGeocode(coordinates);
      if (reverseRequestRef.current[field] !== requestId) {
        return;
      }

      updateLocationState(field, resolvedLocation);
      setMapCenter(coordinates);
      setRouteError(null);
    } catch (error) {
      if (reverseRequestRef.current[field] !== requestId) {
        return;
      }

      updateLocationState(field, {
        ...coordinates,
        address: fallbackAddress ?? `${coordinates.lat.toFixed(5)}, ${coordinates.lng.toFixed(5)}`,
      });
      toast({
        title: "Address lookup failed",
        description: error instanceof Error ? error.message : "Unable to resolve the selected address",
        variant: "destructive",
      });
    }

    if (field === "pickup" && !hasCoordinates(drop)) {
      setActiveField("drop");
    }
  };

  const handleAddressInput = (field: RideField, address: string) => {
    updateLocationState(field, { address });
  };

  const handleSuggestionSelect = (field: RideField, suggestion: SearchSuggestion) => {
    updateLocationState(field, {
      address: suggestion.address,
      lat: suggestion.lat,
      lng: suggestion.lng,
    });
    setMapCenter({ lat: suggestion.lat, lng: suggestion.lng });

    if (field === "pickup" && !hasCoordinates(drop)) {
      setActiveField("drop");
    }
  };

  const handleBook = () => {
    if (!user) {
      setLocation("/auth");
      return;
    }
    if (!hasCoordinates(pickup) || !hasCoordinates(drop)) {
      toast({ title: "Missing Details", description: "Select valid pickup and drop locations first", variant: "destructive" });
      return;
    }
    if (!selectedVehicleId) {
      toast({ title: "Select Vehicle", description: "Please select a vehicle type", variant: "destructive" });
      return;
    }
    if (!routeMetrics || !estimatedFare) {
      toast({ title: "Route not ready", description: "Wait for the route and fare estimate to finish loading", variant: "destructive" });
      return;
    }
    if (rideMode === "now" && !trackedDriver) {
      toast({ title: "Driver tracking required", description: "Track a live driver before confirming a Ride Now booking", variant: "destructive" });
      return;
    }
    if (rideMode === "scheduled" && !scheduledSelection.valid) {
      toast({ title: "Invalid schedule", description: scheduledSelection.message || "Choose a valid future time slot", variant: "destructive" });
      return;
    }
    setConfirmationOpen(true);
  };

  const requestCurrentLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast({ title: "Location unavailable", description: "Geolocation is not supported in this browser", variant: "destructive" });
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLocation = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };

        setIsLocating(false);
        setLocationError(null);
        setUserLocation(nextLocation);
        setMapCenter(nextLocation);
        void updateLocationFromCoordinates("pickup", nextLocation);
      },
      (error) => {
        setIsLocating(false);
        setLocationError(error.message || "Unable to access your current location.");
        toast({ title: "Location denied", description: error.message, variant: "destructive" });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleMapSelect = (coordinates: Coordinates) => {
    const field = getNextMapField(activeField, pickup, drop);
    void updateLocationFromCoordinates(field, coordinates);
  };

  const selectedName = selectedVehicle?.name || "Ride";
  const scheduledLabel = rideMode === "scheduled" ? formatScheduledLabel(scheduledSelection.scheduledDateTime) : null;
  const routeGeometry = routeMetrics?.geometry.map(([lat, lng]) => ({ lat, lng }));
  const confirmationDescription = rideMode === "scheduled"
    ? `Schedule your ${selectedName.toLowerCase()} from ${pickup.address} to ${drop.address} for ${scheduledLabel}.`
    : `Confirm your ${selectedName.toLowerCase()} from ${pickup.address} to ${drop.address}.`;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,146,60,0.18),_transparent_40%),linear-gradient(180deg,_#fff7ed_0%,_#f8fafc_38%,_#f8fafc_100%)] pb-24 dark:bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.2),_transparent_35%),linear-gradient(180deg,_#020617_0%,_#0f172a_40%,_#0f172a_100%)]">
      <div className="sticky top-0 z-40 border-b border-white/60 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button onClick={() => setLocation("/")} size="icon" variant="ghost" data-testid="button-back">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Taxi booking</p>
              <h1 className="text-lg font-semibold text-slate-950 dark:text-slate-50">Interactive ride map</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button className="rounded-full" onClick={() => setMapTheme((theme) => (theme === "light" ? "dark" : "light"))} size="sm" variant="outline">
              {mapTheme === "light" ? <MoonStar className="mr-2 h-4 w-4" /> : <SunMedium className="mr-2 h-4 w-4" />}
              {mapTheme === "light" ? "Dark map" : "Light map"}
            </Button>
            <Button className="rounded-full" onClick={() => setLocation("/taxi/rides")} size="sm" variant="outline">
              My rides
            </Button>
          </div>
        </div>
      </div>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[390px_minmax(0,1fr)] lg:px-8">
        <aside className="space-y-5">
          <section className="rounded-[32px] border border-white/60 bg-white/80 p-5 shadow-[0_30px_80px_rgba(15,23,42,0.12)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/75">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Location controls</p>
                <h2 className="mt-2 text-xl font-semibold text-slate-950 dark:text-slate-50">Choose your route</h2>
              </div>
              <div className="rounded-full bg-orange-100 p-3 text-orange-600 dark:bg-amber-500/15 dark:text-amber-300">
                <MapPinned className="h-5 w-5" />
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div className="grid grid-cols-2 gap-2 rounded-[28px] border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900">
                <Button
                  className="rounded-full"
                  onClick={() => setRideMode("now")}
                  type="button"
                  variant={rideMode === "now" ? "default" : "ghost"}
                >
                  Ride Now
                </Button>
                <Button
                  className="rounded-full"
                  onClick={() => setRideMode("scheduled")}
                  type="button"
                  variant={rideMode === "scheduled" ? "default" : "ghost"}
                >
                  Schedule Ride
                </Button>
              </div>

              <LocationSearchInput
                active={activeField === "pickup"}
                label="Pickup location"
                onChange={(value) => handleAddressInput("pickup", value)}
                onFocus={() => setActiveField("pickup")}
                onSelectSuggestion={(suggestion) => handleSuggestionSelect("pickup", suggestion)}
                placeholder="Click the map or search an address"
                value={pickup.address}
              />
              <LocationSearchInput
                active={activeField === "drop"}
                label="Drop location"
                onChange={(value) => handleAddressInput("drop", value)}
                onFocus={() => setActiveField("drop")}
                onSelectSuggestion={(suggestion) => handleSuggestionSelect("drop", suggestion)}
                placeholder="Search destination with autocomplete"
                value={drop.address}
              />

              {rideMode === "scheduled" ? (
                <div className="rounded-[28px] border border-sky-200 bg-sky-50/80 p-4 dark:border-sky-900/60 dark:bg-sky-950/30">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50">
                    <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-300" />
                    Schedule your pickup
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Choose a slot at least {schedulingConfig.minScheduleLeadMinutes} minutes ahead, up to {schedulingConfig.maxScheduleAheadDays} days in advance.
                  </p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                      <span className="font-medium">Date</span>
                      <Input
                        max={dateInputRange.max}
                        min={dateInputRange.min}
                        onChange={(event) => setScheduledDate(event.target.value)}
                        type="date"
                        value={scheduledDate}
                      />
                    </label>
                    <label className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                      <span className="font-medium">Time</span>
                      <Input
                        onChange={(event) => setScheduledTime(event.target.value)}
                        type="time"
                        value={scheduledTime}
                      />
                    </label>
                  </div>

                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Available time slots</p>
                    <div className="flex flex-wrap gap-2">
                      {availableTimeSlots.length > 0 ? availableTimeSlots.map((slot) => (
                        <Button
                          className="rounded-full"
                          key={slot}
                          onClick={() => setScheduledTime(slot)}
                          size="sm"
                          type="button"
                          variant={scheduledTime === slot ? "default" : "outline"}
                        >
                          {slot}
                        </Button>
                      )) : (
                        <p className="text-sm text-slate-500 dark:text-slate-400">No valid slots left for this day. Choose another date.</p>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button className="rounded-full" onClick={requestCurrentLocation} variant="outline">
                {isLocating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LocateFixed className="mr-2 h-4 w-4" />}
                Use Current Location
              </Button>
              <Button className="rounded-full" onClick={() => setLiveUpdatesEnabled((value) => !value)} variant="outline">
                <Navigation className="mr-2 h-4 w-4" />
                {liveUpdatesEnabled ? "Pause Driver Tracking" : "Enable Driver Tracking"}
              </Button>
            </div>

            {locationError ? (
              <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {locationError}
              </p>
            ) : null}
            {routeError ? (
              <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                {routeError}
              </p>
            ) : null}
            {rideMode === "scheduled" && !scheduledSelection.valid ? (
              <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {scheduledSelection.message}
              </p>
            ) : null}
            {!routeError && routeLoading ? (
              <p className="mt-4 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                Calculating route and travel time...
              </p>
            ) : null}
            {nearbyVehicles.length > 0 ? (
              <p className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                {isRefreshingVehicles
                  ? "Refreshing live driver tracking..."
                  : trackedDriver
                    ? `${trackedDriver.driverName} is being tracked live on the map.`
                    : `${nearbyVehicles.length} nearby drivers visible around your pickup point.`}
              </p>
            ) : !liveUpdatesEnabled ? (
              <p className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                Enable driver tracking to search for live drivers before confirming the ride.
              </p>
            ) : (
              <p className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                No live drivers with GPS are online near this location yet.
              </p>
            )}
            {selectedVehicle && estimatedFare ? (
              <p className="mt-4 rounded-2xl bg-slate-950 px-4 py-3 text-sm text-white dark:bg-amber-400 dark:text-slate-950">
                {pricingQuote?.surgeMultiplier && pricingQuote.surgeMultiplier > 1
                  ? pricingQuote.surgeMessage
                  : `${selectedName} ${rideMode === "scheduled" ? `is scheduled at ${formatScheduledLabel(scheduledSelection.scheduledDateTime)}` : "currently"} estimated at ${formatCurrency(estimatedFare)}.`}
              </p>
            ) : null}
            {pricingError instanceof Error ? (
              <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {pricingError.message}
              </p>
            ) : null}
          </section>

          {isLoading ? (
            <section className="space-y-3 rounded-[32px] border border-white/60 bg-white/80 p-5 shadow-[0_30px_80px_rgba(15,23,42,0.12)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/75">
              {[1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-24 w-full rounded-[24px]" />
              ))}
            </section>
          ) : (
            <RideSummary
              confirmDisabled={
                !hasCoordinates(pickup)
                || !hasCoordinates(drop)
                || !selectedVehicleId
                || !routeMetrics
                || !estimatedFare
                || !pricingQuote
                || isPricingFetching
                || bookMutation.isPending
                || (rideMode === "now" && !trackedDriver)
                || (rideMode === "scheduled" && !scheduledSelection.valid)
              }
              confirmPending={bookMutation.isPending}
              estimatedFare={estimatedFare}
              fareAdjustmentLabel={fareAdjustmentLabel}
              liveUpdatesEnabled={liveUpdatesEnabled}
              onEnableTracking={() => setLiveUpdatesEnabled(true)}
              onConfirmRide={handleBook}
              onSelectVehicle={setSelectedVehicleId}
              pricingQuote={pricingQuote ?? null}
              pricingRefreshing={isPricingFetching}
              rideMode={rideMode}
              routeMetrics={routeMetrics}
              scheduledLabel={scheduledLabel}
              selectedVehicleId={selectedVehicleId}
              trackedDriver={trackedDriver}
              trackingRequired={trackingRequired}
              trackingStatusLabel={trackingStatusLabel}
              vehicleTypes={vehicleTypes}
            />
          )}
        </aside>

        <section className="space-y-4">
          <MapComponent
            activeField={activeField}
            center={mapCenter}
            drop={hasCoordinates(drop) ? drop : null}
            highlightedVehicleId={highlightedVehicleId}
            mapTheme={mapTheme}
            onDropDrag={(coordinates) => void updateLocationFromCoordinates("drop", coordinates)}
            onMapSelect={handleMapSelect}
            onPickupDrag={(coordinates) => void updateLocationFromCoordinates("pickup", coordinates)}
            pickup={hasCoordinates(pickup) ? pickup : null}
            routeGeometry={routeMetrics?.geometry ?? []}
            trackedDriver={trackedDriver}
            trackedDriverRoute={trackedDriverRoute}
            userLocation={userLocation}
            vehicles={nearbyVehicles}
          />

          <NearbyDriversPanel
            canRequestTracking={canRequestTracking}
            drivers={nearbyVehicles}
            highlightedDriverId={trackedDriver?.id ?? highlightedVehicleId}
            isRefreshing={isRefreshingVehicles}
            liveUpdatesEnabled={liveUpdatesEnabled}
            onEnableTracking={() => setLiveUpdatesEnabled(true)}
            onSelectDriver={setSelectedDriverId}
            selectedDriverId={selectedDriverId}
          />

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-[28px] border border-white/60 bg-white/80 p-4 shadow-[0_20px_50px_rgba(15,23,42,0.1)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/75">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Pickup</p>
              <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">{pickup.address || "Tap the map or use current location."}</p>
            </div>
            <div className="rounded-[28px] border border-white/60 bg-white/80 p-4 shadow-[0_20px_50px_rgba(15,23,42,0.1)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/75">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Drop</p>
              <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">{drop.address || "Search for a destination or click the map."}</p>
            </div>
            <div className="rounded-[28px] border border-white/60 bg-slate-950 p-4 text-white shadow-[0_20px_50px_rgba(15,23,42,0.18)] dark:border-slate-800 dark:bg-amber-400 dark:text-slate-950">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/65 dark:text-slate-800/70">Live status</p>
              <p className="mt-3 text-sm">
                {trackedDriver
                  ? `${trackedDriver.driverName} • ${trackedDriver.vehicleType} • ${trackedDriver.etaMin} min to pickup`
                  : nearbyVehicles.length > 0
                    ? `${nearbyVehicles.length} drivers nearby • select one to preview route to pickup`
                  : routeMetrics
                    ? `Route ready • ${routeMetrics.distanceKm.toFixed(1)} km • ${routeMetrics.durationMin} min`
                    : "No live drivers online nearby yet."}
              </p>
            </div>
          </div>
        </section>
      </main>

      <BottomNav />

      <AlertDialog onOpenChange={setConfirmationOpen} open={confirmationOpen}>
        <AlertDialogContent className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-5 sm:px-6 sm:pt-6">
            <AlertDialogHeader>
              <AlertDialogTitle>{rideMode === "scheduled" ? "Confirm Scheduled Ride" : "Confirm Ride"}</AlertDialogTitle>
              <AlertDialogDescription>{confirmationDescription}</AlertDialogDescription>
            </AlertDialogHeader>

            <div className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-200">
            <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Pickup</p>
              <p className="mt-1">{pickup.address}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Drop</p>
              <p className="mt-1">{drop.address}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Vehicle</p>
                <p className="mt-1">{selectedName}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Estimated fare</p>
                <p className="mt-1 font-semibold">{formatCurrency(estimatedFare)}</p>
              </div>
            </div>
            {rideMode === "scheduled" ? (
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-900/60 dark:bg-sky-950/30">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Scheduled pickup</p>
                <p className="mt-1">{scheduledLabel}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{fareAdjustmentLabel}. Driver assignment starts automatically before pickup.</p>
              </div>
            ) : trackedDriver ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Tracked driver</p>
                <p className="mt-1">{trackedDriver.driverName} • {trackedDriver.vehicleType} • {trackedDriver.etaMin} min away</p>
              </div>
            ) : null}
            {pricingQuote ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Fare breakdown</p>
                <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-3"><span>Base fare</span><span>{formatCurrency(pricingQuote.baseFare)}</span></div>
                  <div className="flex items-center justify-between gap-3"><span>Distance charge</span><span>{formatCurrency(pricingQuote.distanceCharge)}</span></div>
                  <div className="flex items-center justify-between gap-3"><span>Time charge</span><span>{formatCurrency(pricingQuote.timeCharge)}</span></div>
                  <div className="flex items-center justify-between gap-3"><span>Surge multiplier</span><span>{pricingQuote.surgeMultiplier.toFixed(2)}x</span></div>
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2 font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-50"><span>Final fare</span><span>{formatCurrency(pricingQuote.finalFare)}</span></div>
                </div>
              </div>
            ) : null}
          </div>

          </div>

          <AlertDialogFooter className="mt-0 shrink-0 border-t bg-background px-4 py-3 sm:px-6">
            <AlertDialogCancel>Go Back</AlertDialogCancel>
            <AlertDialogAction
              className="bg-slate-950 text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              onClick={(event) => {
                event.preventDefault();
                bookMutation.mutate();
              }}
            >
              {bookMutation.isPending ? "Processing..." : rideMode === "scheduled" ? "Continue To Schedule" : "Continue Ride"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
