import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { ChevronLeft, Copy, Mic, Phone, Car, Share2, ShieldAlert, ShieldCheck, User, Star, Loader2, CheckCircle2, XCircle, Navigation, Clock, CreditCard, TriangleAlert } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { MapComponent } from "@/components/taxi/MapComponent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { getNearbyVehicles, getRoute, type Coordinates, type LiveTaxiVehicle, type RideLocation, type TaxiMapVehicleType } from "@/lib/taxi-map";
import { formatScheduledLabel, getRideCountdown } from "@/lib/taxi-scheduling";
import type { TaxiRide } from "@shared/schema";
import { getEmergencyContacts, toggleRideAudioRecording, triggerRideSos, type TaxiRideWithSafety } from "@/lib/taxi-safety";

const statusSteps = [
  { key: "scheduled", label: "Scheduled" },
  { key: "searching", label: "Searching" },
  { key: "driver_assigned", label: "Assigned" },
  { key: "arriving", label: "Arriving" },
  { key: "in_ride", label: "In Ride" },
  { key: "completed", label: "Completed" },
];

type TrackingPhase = "to_pickup" | "to_drop";

function projectRouteGeometry(geometry: [number, number][], progress: number) {
  if (geometry.length === 0) {
    return null;
  }

  if (geometry.length === 1) {
    const [lat, lng] = geometry[0];
    return {
      point: { lat, lng },
      remainingGeometry: geometry,
    };
  }

  const normalizedProgress = Math.min(Math.max(progress, 0), 1);
  if (normalizedProgress <= 0) {
    const [lat, lng] = geometry[0];
    return {
      point: { lat, lng },
      remainingGeometry: geometry,
    };
  }

  if (normalizedProgress >= 1) {
    const [lat, lng] = geometry[geometry.length - 1];
    return {
      point: { lat, lng },
      remainingGeometry: [[lat, lng] as [number, number]],
    };
  }

  const segmentLengths: number[] = [];
  let totalLength = 0;

  for (let index = 0; index < geometry.length - 1; index += 1) {
    const [startLat, startLng] = geometry[index];
    const [endLat, endLng] = geometry[index + 1];
    const segmentLength = Math.hypot(endLat - startLat, endLng - startLng);
    segmentLengths.push(segmentLength);
    totalLength += segmentLength;
  }

  if (totalLength <= Number.EPSILON) {
    const [lat, lng] = geometry[geometry.length - 1];
    return {
      point: { lat, lng },
      remainingGeometry: [[lat, lng] as [number, number]],
    };
  }

  let remainingDistance = totalLength * normalizedProgress;

  for (let index = 0; index < segmentLengths.length; index += 1) {
    const segmentLength = segmentLengths[index];
    const isLastSegment = index === segmentLengths.length - 1;

    if (remainingDistance <= segmentLength || isLastSegment) {
      const [startLat, startLng] = geometry[index];
      const [endLat, endLng] = geometry[index + 1];
      const ratio = segmentLength <= Number.EPSILON ? 1 : Math.min(remainingDistance / segmentLength, 1);
      const lat = startLat + ((endLat - startLat) * ratio);
      const lng = startLng + ((endLng - startLng) * ratio);

      return {
        point: { lat, lng },
        remainingGeometry: [[lat, lng] as [number, number], ...geometry.slice(index + 1)],
      };
    }

    remainingDistance -= segmentLength;
  }

  const [lat, lng] = geometry[geometry.length - 1];
  return {
    point: { lat, lng },
    remainingGeometry: [[lat, lng] as [number, number]],
  };
}

function getStatusIndex(status: string): number {
  if (status === "cancelled") return -1;
  return statusSteps.findIndex((s) => s.key === status);
}

function getStatusMessage(status: string): string {
  switch (status) {
    case "scheduled": return "Your ride is scheduled";
    case "searching": return "Looking for a driver...";
    case "driver_assigned": return "Your driver is arriving";
    case "arriving": return "Driver is nearby";
    case "in_ride": return "Enjoy your ride!";
    case "completed": return "Ride completed";
    case "cancelled": return "Ride was cancelled";
    default: return "Processing...";
  }
}

function getVehicleMapType(vehicleType?: string | null): TaxiMapVehicleType | undefined {
  const normalized = vehicleType?.toLowerCase() ?? "";
  if (normalized.includes("bike") || normalized.includes("moto")) {
    return "bike";
  }
  if (normalized.includes("auto") || normalized.includes("rick")) {
    return "auto";
  }
  if (normalized.length > 0) {
    return "car";
  }
  return undefined;
}

export default function TaxiBookingPage() {
  const [, params] = useRoute("/taxi/booking/:id");
  const rideId = params?.id;
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [userRating, setUserRating] = useState(0);
  const [trackingNow, setTrackingNow] = useState(() => Date.now());
  const [trackedDriverSeed, setTrackedDriverSeed] = useState<LiveTaxiVehicle | null>(null);
  const [sosDialogOpen, setSosDialogOpen] = useState(false);
  const [sosMessage, setSosMessage] = useState("");

  const { data: ride, isLoading } = useQuery<TaxiRideWithSafety>({
    queryKey: ["/api/taxi/rides", rideId],
    enabled: !!rideId,
    refetchInterval: (query) => {
      const data = query.state.data as TaxiRideWithSafety | undefined;
      if (data && (data.status === "completed" || data.status === "cancelled")) return false;
      return 5000;
    },
  });

  const { data: emergencyContacts = [] } = useQuery({
    queryKey: ["/api/user/emergency-contacts"],
    enabled: !!rideId,
    queryFn: getEmergencyContacts,
    staleTime: 60_000,
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("PATCH", `/api/taxi/rides/${rideId}/cancel`);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/taxi/rides", rideId] });
      queryClient.invalidateQueries({ queryKey: ["/api/taxi/rides"] });
      toast({ title: "Ride Cancelled", description: "Your ride has been cancelled" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const rateMutation = useMutation({
    mutationFn: async (rating: number) => {
      const res = await apiRequest("POST", `/api/taxi/rides/${rideId}/rate`, { rating });
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/taxi/rides", rideId] });
      queryClient.invalidateQueries({ queryKey: ["/api/taxi/rides"] });
      toast({ title: "Thanks!", description: "Your rating has been submitted" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const audioMutation = useMutation({
    mutationFn: async (enabled: boolean) => toggleRideAudioRecording(rideId!, enabled),
    onSuccess: (updatedRide) => {
      queryClient.setQueryData(["/api/taxi/rides", rideId], updatedRide);
      toast({
        title: updatedRide.audioRecordingEnabled ? "Audio recording enabled" : "Audio recording disabled",
        description: updatedRide.audioRecordingEnabled
          ? "Ride audio protection is ready for this trip."
          : "Ride audio protection is turned off.",
      });
    },
    onError: (error: Error) => {
      toast({ title: "Audio setting failed", description: error.message, variant: "destructive" });
    },
  });

  const sosMutation = useMutation({
    mutationFn: async () => triggerRideSos(rideId!, {
      message: sosMessage.trim() || undefined,
      location: ride?.liveLocation || (pickupLocation ? { lat: pickupLocation.lat, lng: pickupLocation.lng } : undefined),
    }),
    onSuccess: (response) => {
      queryClient.setQueryData(["/api/taxi/rides", rideId], response.ride);
      setSosDialogOpen(false);
      setSosMessage("");
      toast({
        title: "SOS alerts sent",
        description: `Emergency ride details shared with ${response.emergencyContacts.length} contact(s).`,
      });
    },
    onError: (error: Error) => {
      toast({ title: "SOS failed", description: error.message, variant: "destructive" });
    },
  });

  const rideStatus = ride?.status ?? "searching";
  const currentStepIndex = getStatusIndex(rideStatus);
  const isCancelled = rideStatus === "cancelled";
  const isCompleted = rideStatus === "completed";
  const canCancel = Boolean(ride) && !isCancelled && !isCompleted && rideStatus !== "in_ride";
  const hasDriver = Boolean(ride && (ride.driverProfile?.name || ride.driverName || ride.driverPhone || ride.vehicleNumber));
  const displayRating = ride?.rating || userRating;
  const isScheduledRide = ride?.rideMode === "scheduled";
  const scheduledLabel = isScheduledRide ? formatScheduledLabel(ride?.scheduledDateTime) : null;
  const countdownLabel = isScheduledRide ? getRideCountdown(ride?.scheduledDateTime) : null;
  const pickupLocation = useMemo<RideLocation | null>(() => {
    if (!Number.isFinite(ride?.pickupLat) || !Number.isFinite(ride?.pickupLng)) {
      return null;
    }

    return {
      lat: ride.pickupLat,
      lng: ride.pickupLng,
      address: ride.pickupAddress,
    };
  }, [ride?.pickupAddress, ride?.pickupLat, ride?.pickupLng]);
  const dropLocation = useMemo<RideLocation | null>(() => {
    if (!Number.isFinite(ride?.dropLat) || !Number.isFinite(ride?.dropLng)) {
      return null;
    }

    return {
      lat: ride.dropLat,
      lng: ride.dropLng,
      address: ride.dropAddress,
    };
  }, [ride?.dropAddress, ride?.dropLat, ride?.dropLng]);
  const preferredVehicleType = useMemo(() => getVehicleMapType(ride?.vehicleType), [ride?.vehicleType]);
  const storedRouteGeometry = useMemo<[number, number][]>(() => {
    if (!ride?.routeGeometry?.length) {
      return [];
    }

    return ride.routeGeometry.map((point) => [point.lat, point.lng] as [number, number]);
  }, [ride?.routeGeometry]);
  const backendTrackedDriver = useMemo<LiveTaxiVehicle | null>(() => {
    if (!ride?.liveLocation) {
      return null;
    }

    const vehicleType = ride.driverProfile?.vehicleType || ride.vehicleType || "Taxi";
    return {
      id: ride.driverProfile?.id || ride.driverId || "tracked-driver",
      driverName: ride.driverProfile?.name || ride.driverName || "Assigned driver",
      name: ride.driverProfile?.name || ride.driverName || "Assigned driver",
      vehicleType,
      vehicleNumber: ride.driverProfile?.vehicleNumber || ride.vehicleNumber || "--",
      currentLocation: ride.liveLocation,
      status: "available",
      type: vehicleType.toLowerCase().includes("bike")
        ? "bike"
        : vehicleType.toLowerCase().includes("auto")
          ? "auto"
          : "car",
      heading: 0,
      distanceKm: 0,
      etaMin: ride.etaMinutes || 0,
      rating: ride.driverProfile?.rating || Number(ride.rating || 4.8),
      lat: ride.liveLocation.lat,
      lng: ride.liveLocation.lng,
    };
  }, [ride?.driverId, ride?.driverName, ride?.driverProfile, ride?.etaMinutes, ride?.liveLocation, ride?.rating, ride?.vehicleNumber, ride?.vehicleType]);
  const safetyNotifications = ride?.safetyNotifications ?? [];
  const latestSafetyNotification = safetyNotifications[safetyNotifications.length - 1] ?? null;
  const rideOtpCode = ride?.rideOtpCode ?? null;
  const isOtpVerified = Boolean(ride?.rideOtpVerifiedAt);
  const shareMessage = ride?.shareMessage ?? null;
  const trackingUrl = ride?.trackingUrl ?? null;

  const { data: nearbyVehicles = [] } = useQuery<LiveTaxiVehicle[]>({
    queryKey: ["/api/drivers/nearby", "booking", ride?.id ?? "pending", pickupLocation?.lat?.toFixed(4), pickupLocation?.lng?.toFixed(4), preferredVehicleType ?? "all"],
    enabled: Boolean(ride?.id && pickupLocation) && !isCompleted && !isCancelled,
    queryFn: () => getNearbyVehicles(
      { lat: pickupLocation!.lat, lng: pickupLocation!.lng },
      { count: 8, type: preferredVehicleType },
    ),
    placeholderData: (previous) => previous,
    refetchInterval: 4000,
    staleTime: 2000,
  });

  const trackedDriverCandidate = useMemo(() => {
    if (!ride?.driverId) {
      return null;
    }

    return nearbyVehicles.find((vehicle) => vehicle.id === ride.driverId) ?? null;
  }, [nearbyVehicles, ride?.driverId]);

  useEffect(() => {
    if (!ride?.driverId) {
      setTrackedDriverSeed(null);
      return;
    }

    if (!trackedDriverCandidate) {
      return;
    }

    setTrackedDriverSeed((current) => {
      if (current?.id === trackedDriverCandidate.id) {
        return current;
      }

      return trackedDriverCandidate;
    });
  }, [ride?.driverId, trackedDriverCandidate]);

  useEffect(() => {
    if (!ride?.driverId || isCompleted || isCancelled) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setTrackingNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isCancelled, isCompleted, ride?.driverId]);

  const trackedDriverSource = backendTrackedDriver ?? trackedDriverSeed ?? trackedDriverCandidate;

  const { data: routeMetrics } = useQuery({
    queryKey: ["/api/taxi/map/route", "booking", ride?.id ?? "pending", pickupLocation?.lat, pickupLocation?.lng, dropLocation?.lat, dropLocation?.lng],
    enabled: Boolean(pickupLocation && dropLocation),
    queryFn: () => getRoute(
      { lat: pickupLocation!.lat, lng: pickupLocation!.lng },
      { lat: dropLocation!.lat, lng: dropLocation!.lng },
    ),
    initialData: storedRouteGeometry.length > 1 && ride?.distance && ride?.duration
      ? {
          geometry: storedRouteGeometry,
          distanceKm: Number(ride.distance),
          durationMin: Number(ride.duration),
        }
      : undefined,
  });

  const { data: trackedDriverRouteMetrics } = useQuery({
    queryKey: ["/api/taxi/map/route", "live-driver", ride?.id ?? "pending", trackedDriverSource?.id, trackedDriverSource?.lat, trackedDriverSource?.lng, pickupLocation?.lat, pickupLocation?.lng],
    enabled: Boolean(trackedDriverSource && pickupLocation) && !isCompleted && !isCancelled,
    queryFn: () => getRoute(
      { lat: trackedDriverSource!.lat, lng: trackedDriverSource!.lng },
      { lat: pickupLocation!.lat, lng: pickupLocation!.lng },
    ),
    placeholderData: (previous) => previous,
    refetchInterval: 4000,
    staleTime: 2000,
  });

  const trackedDriverSimulation = useMemo(() => {
    if (!trackedDriverSource || isCancelled || isCompleted) {
      return null;
    }

    const rideStartedAt = ride?.createdAt ? new Date(ride.createdAt).getTime() : Date.now();
    const elapsedMs = Math.max(0, trackingNow - rideStartedAt);
    const approachDurationMs = Math.max(45_000, (trackedDriverRouteMetrics?.durationMin ?? 1) * 60_000);
    const rideDurationMs = Math.max(90_000, (routeMetrics?.durationMin ?? ride?.duration ?? 1) * 60_000);

    if (elapsedMs < approachDurationMs && trackedDriverRouteMetrics?.geometry.length) {
      const projection = projectRouteGeometry(trackedDriverRouteMetrics.geometry, elapsedMs / approachDurationMs);
      if (!projection) {
        return null;
      }

      return {
        phase: "to_pickup" as TrackingPhase,
        routeGeometry: projection.remainingGeometry,
        vehicle: {
          ...trackedDriverSource,
          lat: projection.point.lat,
          lng: projection.point.lng,
          etaMin: Math.max(1, Math.ceil((approachDurationMs - elapsedMs) / 60000)),
        },
      };
    }

    if (routeMetrics?.geometry.length) {
      const inRideElapsedMs = Math.max(0, elapsedMs - approachDurationMs);
      const projection = projectRouteGeometry(routeMetrics.geometry, Math.min(inRideElapsedMs / rideDurationMs, 1));
      if (!projection) {
        return null;
      }

      return {
        phase: "to_drop" as TrackingPhase,
        routeGeometry: projection.remainingGeometry,
        vehicle: {
          ...trackedDriverSource,
          lat: projection.point.lat,
          lng: projection.point.lng,
          etaMin: Math.max(1, Math.ceil((rideDurationMs - inRideElapsedMs) / 60000)),
        },
      };
    }

    return null;
  }, [isCancelled, isCompleted, ride?.createdAt, ride?.duration, routeMetrics?.durationMin, routeMetrics?.geometry, trackedDriverRouteMetrics?.durationMin, trackedDriverRouteMetrics?.geometry, trackedDriverSource, trackingNow]);

  const trackedDriver = trackedDriverSimulation?.vehicle ?? trackedDriverSource;
  const trackedDriverRoute = trackedDriverSimulation?.routeGeometry ?? trackedDriverRouteMetrics?.geometry ?? [];
  const trackingPhase: TrackingPhase = trackedDriverSimulation?.phase ?? (rideStatus === "in_ride" ? "to_drop" : "to_pickup");

  const mapCenter = useMemo<Coordinates>(() => {
    if (trackedDriver) {
      return { lat: trackedDriver.lat, lng: trackedDriver.lng };
    }
    if (pickupLocation) {
      return { lat: pickupLocation.lat, lng: pickupLocation.lng };
    }
    if (dropLocation) {
      return { lat: dropLocation.lat, lng: dropLocation.lng };
    }
    return { lat: 11.9416, lng: 79.8083 };
  }, [dropLocation, pickupLocation, trackedDriver]);

  const trackingHeadingText = trackedDriver
    ? trackingPhase === "to_drop"
      ? `${trackedDriver.driverName} is taking you to your drop`
      : `${trackedDriver.driverName} is heading to your pickup`
    : undefined;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-20">
        <div className="bg-gradient-to-r from-yellow-400 to-amber-500 p-4">
          <Skeleton className="h-6 w-32 bg-yellow-300/50" />
        </div>
        <div className="px-4 py-4 max-w-lg mx-auto space-y-4">
          <Skeleton className="h-48 w-full rounded-md" />
          <Skeleton className="h-32 w-full rounded-md" />
          <Skeleton className="h-24 w-full rounded-md" />
        </div>
        <BottomNav />
      </div>
    );
  }

  if (!ride) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-20">
        <div className="bg-gradient-to-r from-yellow-400 to-amber-500 p-4">
          <div className="flex items-center gap-3 max-w-lg mx-auto">
            <Button size="icon" variant="ghost" onClick={() => setLocation("/taxi")} className="text-gray-900" data-testid="button-back">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-lg font-bold text-gray-900">Ride Status</h1>
          </div>
        </div>
        <div className="px-4 py-12 max-w-lg mx-auto text-center">
          <XCircle className="h-16 w-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <p className="text-muted-foreground mb-4">Ride not found</p>
          <Button onClick={() => setLocation("/taxi")} className="bg-gradient-to-r from-yellow-400 to-amber-500 text-gray-900 border-amber-500" data-testid="button-back-to-taxi">
            Back to Taxi
          </Button>
        </div>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-20">
      <div className="bg-gradient-to-r from-yellow-400 to-amber-500 sticky top-0 z-50 p-4">
        <div className="flex items-center gap-3 max-w-lg mx-auto">
          <Button size="icon" variant="ghost" onClick={() => setLocation("/taxi")} className="text-gray-900" data-testid="button-back">
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-lg font-bold text-gray-900" data-testid="text-page-title">Ride Status</h1>
        </div>
      </div>

      <div className="px-4 pt-4 max-w-lg mx-auto">
        <MapComponent
          activeField="pickup"
          allowMarkerDrag={false}
          center={mapCenter}
          drop={dropLocation}
          highlightedVehicleId={trackedDriver?.id ?? ride.driverId ?? null}
          interactive={false}
          mapClassName="h-[260px] w-full sm:h-[320px]"
          mapTheme="light"
          onDropDrag={() => undefined}
          onMapSelect={() => undefined}
          onPickupDrag={() => undefined}
          pickup={pickupLocation}
          routeGeometry={routeMetrics?.geometry ?? []}
          showSelectionHint={false}
          showTrackingCard={Boolean(trackedDriver)}
          trackedDriver={trackedDriver}
          trackedDriverRoute={trackedDriverRoute}
          trackingHeadingText={trackingHeadingText}
          vehicles={nearbyVehicles}
        />
        {ride.status === "searching" && !trackedDriver ? (
          <div className="mt-3 flex justify-center">
            <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 shadow dark:bg-gray-800">
              <div className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              <span className="text-xs font-medium text-foreground">Finding nearby drivers</span>
            </div>
          </div>
        ) : null}
      </div>

      <main className="px-4 max-w-lg mx-auto pt-4 relative z-10 space-y-3">
        {isCancelled && (
          <Card className="p-4 border-red-200 dark:border-red-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                <XCircle className="h-5 w-5 text-red-500" />
              </div>
              <div>
                <p className="font-semibold text-sm text-foreground" data-testid="text-ride-cancelled">Ride Cancelled</p>
                <p className="text-xs text-muted-foreground">This ride has been cancelled</p>
              </div>
            </div>
          </Card>
        )}

        {latestSafetyNotification && !isCancelled && !isCompleted && (
          <Card className={`p-4 ${latestSafetyNotification.severity === "critical" ? "border-red-300 bg-red-50 dark:bg-red-950/20" : latestSafetyNotification.severity === "warning" ? "border-amber-300 bg-amber-50 dark:bg-amber-950/20" : "border-emerald-200 bg-emerald-50 dark:bg-emerald-950/20"}`}>
            <div className="flex items-start gap-3">
              <div className={`mt-0.5 flex h-10 w-10 items-center justify-center rounded-full ${latestSafetyNotification.severity === "critical" ? "bg-red-100 text-red-600" : latestSafetyNotification.severity === "warning" ? "bg-amber-100 text-amber-600" : "bg-emerald-100 text-emerald-600"}`}>
                {latestSafetyNotification.severity === "critical" ? <ShieldAlert className="h-5 w-5" /> : latestSafetyNotification.severity === "warning" ? <TriangleAlert className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{latestSafetyNotification.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{latestSafetyNotification.message}</p>
              </div>
            </div>
          </Card>
        )}

        <Card className="p-4">
          <div className="flex items-center gap-3 mb-4">
            {ride.status === "searching" ? (
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
                <Loader2 className="h-5 w-5 text-amber-600 animate-spin" />
              </div>
            ) : ride.status === "completed" ? (
              <div className="w-10 h-10 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center flex-shrink-0">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              </div>
            ) : isCancelled ? (
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                <XCircle className="h-5 w-5 text-red-500" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
                <Car className="h-5 w-5 text-amber-600" />
              </div>
            )}
            <div>
              <p className="font-bold text-foreground" data-testid="text-status-message">{getStatusMessage(ride.status || "searching")}</p>
              {isScheduledRide && scheduledLabel ? (
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Pickup at {scheduledLabel}
                </p>
              ) : (ride.etaMinutes || ride.duration) && !isCompleted && !isCancelled ? (
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  ETA: {ride.etaMinutes || ride.duration} min
                </p>
              ) : null}
              {countdownLabel && !isCompleted && !isCancelled ? (
                <p className="mt-1 text-xs text-sky-600 dark:text-sky-300">{countdownLabel}</p>
              ) : null}
            </div>
          </div>

          {!isCancelled && (
            <div className="flex items-center gap-1 justify-between">
              {statusSteps.map((step, index) => {
                const isActive = index <= currentStepIndex;
                const isCurrent = index === currentStepIndex;
                return (
                  <div key={step.key} className="flex flex-col items-center flex-1 gap-1">
                    <div
                      className={`w-3 h-3 rounded-full border-2 transition-colors ${
                        isCurrent
                          ? "bg-amber-500 border-amber-500 shadow-sm"
                          : isActive
                            ? "bg-green-500 border-green-500"
                            : "bg-gray-200 dark:bg-gray-700 border-gray-300 dark:border-gray-600"
                      }`}
                      data-testid={`dot-status-${step.key}`}
                    />
                    <span
                      className={`text-[9px] leading-tight text-center ${
                        isCurrent ? "font-semibold text-amber-600 dark:text-amber-400" : isActive ? "text-green-600 dark:text-green-400" : "text-muted-foreground"
                      }`}
                      data-testid={`text-status-${step.key}`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {hasDriver && (
          <Card className="p-4">
            <div className="flex items-center gap-3">
              {ride.driverProfile?.photoUrl ? (
                <img
                  src={ride.driverProfile.photoUrl}
                  alt={ride.driverProfile.name || ride.driverName || "Driver"}
                  className="h-12 w-12 rounded-full border-2 border-amber-200 object-cover dark:border-amber-700"
                />
              ) : (
                <div className="w-12 h-12 bg-amber-50 dark:bg-amber-900/20 rounded-full flex items-center justify-center flex-shrink-0 border-2 border-amber-200 dark:border-amber-700">
                  <User className="h-6 w-6 text-amber-700 dark:text-amber-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                {(ride.driverProfile?.name || ride.driverName) && (
                  <p className="font-semibold text-sm text-foreground" data-testid="text-driver-name">{ride.driverProfile?.name || ride.driverName}</p>
                )}
                <div className="flex items-center gap-2 flex-wrap">
                  {(ride.driverProfile?.vehicleNumber || ride.vehicleNumber) && (
                    <Badge variant="secondary" className="text-[10px]" data-testid="text-vehicle-number">
                      {ride.driverProfile?.vehicleNumber || ride.vehicleNumber}
                    </Badge>
                  )}
                  {ride.driverProfile?.verified && (
                    <Badge className="border-transparent bg-emerald-500/15 text-[10px] text-emerald-700 dark:text-emerald-300">
                      Verified Driver
                    </Badge>
                  )}
                  {(ride.driverProfile?.rating || ride.rating) && (
                    <div className="flex items-center gap-0.5">
                      <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                      <span className="text-xs text-muted-foreground">{Number(ride.driverProfile?.rating ?? ride.rating ?? 0).toFixed(1)}</span>
                    </div>
                  )}
                </div>
                {ride.driverProfile ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {ride.driverProfile.verificationBadgeLabel} · License ending {ride.driverProfile.licenseNumberLast4}
                  </p>
                ) : null}
              </div>
              {(ride.driverProfile?.phone || ride.driverPhone) && (
                <a href={`tel:${ride.driverProfile?.phone || ride.driverPhone}`} data-testid="link-call-driver">
                  <Button size="icon" className="bg-green-500 border-green-600 text-white rounded-full">
                    <Phone className="h-4 w-4" />
                  </Button>
                </a>
              )}
            </div>
          </Card>
        )}

        {!isCancelled && !isCompleted && rideOtpCode && !isOtpVerified && (
          <Card className="border-amber-200 bg-amber-50/70 p-4 dark:bg-amber-950/20">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Ride OTP verification</p>
                <p className="mt-1 text-xs text-muted-foreground">Share this OTP with your driver before the trip starts.</p>
                <div className="mt-3 inline-flex rounded-2xl border border-amber-300 bg-white px-4 py-2 text-xl font-black tracking-[0.4em] text-amber-700 shadow-sm dark:bg-gray-900 dark:text-amber-300">
                  {rideOtpCode}
                </div>
              </div>
            </div>
          </Card>
        )}

        <Card className="p-4">
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex flex-col items-center gap-0.5 pt-1">
                <div className="w-3 h-3 rounded-full bg-green-500 flex-shrink-0" />
                <div className="w-0.5 h-6 bg-gray-200 dark:bg-gray-700" />
                <div className="w-3 h-3 rounded-full bg-red-500 flex-shrink-0" />
              </div>
              <div className="flex-1 min-w-0 space-y-3">
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Pickup</p>
                  <p className="text-sm text-foreground" data-testid="text-pickup">{ride.pickupAddress}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Drop</p>
                  <p className="text-sm text-foreground" data-testid="text-drop">{ride.dropAddress}</p>
                </div>
                {isScheduledRide && scheduledLabel ? (
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Scheduled Pickup</p>
                    <p className="text-sm text-foreground">{scheduledLabel}</p>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Ride Fare</p>
              <p className="text-xl font-bold text-foreground" data-testid="text-estimated-fare">
                ₹{typeof ride.fare === "number" ? ride.fare.toFixed(0) : "--"}
              </p>
            </div>
            {isScheduledRide && countdownLabel ? (
              <div className="text-right">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Countdown</p>
                <p className="text-sm font-bold text-sky-600 dark:text-sky-300">
                  {countdownLabel}
                </p>
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-4 mt-3 pt-3 border-t flex-wrap">
            {ride.distance && (
              <div className="flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">{parseFloat(ride.distance).toFixed(1)} km</span>
              </div>
            )}
            {ride.duration && (
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">{ride.duration} min</span>
              </div>
            )}
            <div className="flex items-center gap-1.5 ml-auto">
              <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Cash</span>
            </div>
          </div>
        </Card>

        {!isCancelled && !isCompleted && (
          <Card className="border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">Safety Toolkit</p>
                <h2 className="mt-1 text-lg font-semibold text-foreground">Stay connected during your ride</h2>
              </div>
              <Badge className="border-transparent bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                {emergencyContacts.length} contacts ready
              </Badge>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Button
                variant="outline"
                className="justify-start gap-2"
                onClick={async () => {
                  if (!shareMessage) {
                    toast({ title: "Tracking link unavailable", description: "Live tracking becomes shareable once the ride is active.", variant: "destructive" });
                    return;
                  }

                  try {
                    await navigator.clipboard.writeText(shareMessage);
                    toast({ title: "Trip status copied", description: "Share the copied live tracking message with friends or family." });
                  } catch (error) {
                    toast({ title: "Copy failed", description: error instanceof Error ? error.message : "Unable to copy ride link", variant: "destructive" });
                  }
                }}
                data-testid="button-copy-trip-status"
              >
                <Copy className="h-4 w-4" />
                Copy live trip link
              </Button>

              <Button
                variant="outline"
                className="justify-start gap-2"
                onClick={() => {
                  if (!shareMessage) {
                    toast({ title: "Tracking link unavailable", description: "Live tracking becomes shareable once the ride is active.", variant: "destructive" });
                    return;
                  }

                  window.open(`https://wa.me/?text=${encodeURIComponent(shareMessage)}`, "_blank", "noopener,noreferrer");
                }}
                data-testid="button-share-whatsapp"
              >
                <Share2 className="h-4 w-4" />
                Share via WhatsApp
              </Button>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">Ride audio recording</p>
                  <p className="text-xs text-muted-foreground">Simulated secure in-app recording protection for this trip.</p>
                </div>
                <Switch
                  checked={Boolean(ride.audioRecordingEnabled)}
                  onCheckedChange={(checked) => audioMutation.mutate(checked)}
                  disabled={audioMutation.isPending}
                  data-testid="switch-audio-recording"
                />
              </div>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Mic className="h-3.5 w-3.5" />
                Status: {ride.audioRecordingStatus || "disabled"}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-4 dark:border-red-900/40 dark:bg-red-950/20">
              <div>
                <p className="text-sm font-semibold text-red-700 dark:text-red-300">Emergency SOS</p>
                <p className="text-xs text-red-600/80 dark:text-red-300/80">Instantly share driver, vehicle, and live ride details with your emergency contacts.</p>
              </div>
              <Button
                className="bg-red-600 text-white hover:bg-red-700"
                onClick={() => setSosDialogOpen(true)}
                data-testid="button-trigger-sos"
              >
                <ShieldAlert className="mr-2 h-4 w-4" />
                Trigger SOS
              </Button>
            </div>
          </Card>
        )}

        {isCompleted && !ride.rating && (
          <Card className="p-4">
            <p className="text-sm font-semibold text-foreground mb-3 text-center">Rate your ride</p>
            <div className="flex items-center justify-center gap-2 mb-3">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  onClick={() => setUserRating(star)}
                  className="p-1"
                  data-testid={`button-rate-${star}`}
                >
                  <Star
                    className={`h-8 w-8 transition-colors ${
                      star <= (userRating || 0)
                        ? "fill-amber-500 text-amber-500"
                        : "text-gray-300 dark:text-gray-600"
                    }`}
                  />
                </button>
              ))}
            </div>
            {userRating > 0 && (
              <Button
                className="w-full bg-gradient-to-r from-yellow-400 to-amber-500 text-gray-900 border-amber-500"
                onClick={() => rateMutation.mutate(userRating)}
                disabled={rateMutation.isPending}
                data-testid="button-submit-rating"
              >
                {rateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Submit Rating
              </Button>
            )}
          </Card>
        )}

        {isCompleted && ride.rating && (
          <Card className="p-4">
            <div className="flex flex-col items-center gap-2">
              <p className="text-sm text-muted-foreground">Your Rating</p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-5 w-5 ${
                      star <= ride.rating! ? "fill-amber-500 text-amber-500" : "text-gray-300 dark:text-gray-600"
                    }`}
                  />
                ))}
              </div>
            </div>
          </Card>
        )}

        <div className="flex gap-2 pb-4 flex-wrap">
          {canCancel && (
            <Button
              variant="outline"
              className="flex-1 border-red-300 dark:border-red-700 text-red-600 dark:text-red-400"
              onClick={() => cancelMutation.mutate()}
              disabled={cancelMutation.isPending}
              data-testid="button-cancel-ride"
            >
              {cancelMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Cancel Ride
            </Button>
          )}
          {(isCompleted || isCancelled) && (
            <Button
              className="flex-1 bg-gradient-to-r from-yellow-400 to-amber-500 text-gray-900 border-amber-500"
              onClick={() => setLocation("/taxi")}
              data-testid="button-book-another"
            >
              Book Again
            </Button>
          )}
        </div>
      </main>

      <Dialog open={sosDialogOpen} onOpenChange={setSosDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Trigger emergency SOS</DialogTitle>
            <DialogDescription>
              Your ride details, driver information, and live location will be shared with {emergencyContacts.length} emergency contact(s).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300">
              Use this only for urgent safety issues during an active ride.
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">Need immediate help?</p>
                  <p className="text-xs text-amber-700/80 dark:text-amber-300/80">
                    Call emergency services on 112 right away, then send the in-app SOS alert to share your live trip details.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="border-amber-300 bg-white text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                  onClick={() => {
                    window.location.href = "tel:112";
                  }}
                  data-testid="button-call-112"
                >
                  <Phone className="mr-2 h-4 w-4" />
                  Call 112
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground">Optional message</p>
              <Textarea
                value={sosMessage}
                onChange={(event) => setSosMessage(event.target.value)}
                placeholder="Add a short note for your emergency contacts"
                rows={4}
                data-testid="textarea-sos-message"
              />
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground">Contacts ready</p>
              <div className="space-y-2">
                {emergencyContacts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No contacts saved yet. Add contacts from Profile → Safety & Emergency first.</p>
                ) : emergencyContacts.map((contact) => (
                  <div key={contact.id} className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
                    <p className="font-medium text-foreground">{contact.name}</p>
                    <p className="text-xs text-muted-foreground">{contact.relationship} · {contact.phone}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSosDialogOpen(false)}>Cancel</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                window.location.href = "tel:112";
              }}
              data-testid="button-footer-call-112"
            >
              <Phone className="mr-2 h-4 w-4" />
              Call 112 now
            </Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => sosMutation.mutate()}
              disabled={sosMutation.isPending || emergencyContacts.length === 0}
              data-testid="button-confirm-sos"
            >
              {sosMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-2 h-4 w-4" />}
              Send SOS alert
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
}
