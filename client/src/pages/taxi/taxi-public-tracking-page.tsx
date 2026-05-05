import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useRoute } from "wouter";
import { Car, Clock3, MapPinned, ShieldCheck } from "lucide-react";
import { MapComponent } from "@/components/taxi/MapComponent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { LiveTaxiVehicle, RideLocation } from "@/lib/taxi-map";
import { getPublicRideTracking } from "@/lib/taxi-safety";

export default function TaxiPublicTrackingPage() {
  const [, params] = useRoute("/taxi/track/:token");
  const trackingToken = params?.token;

  const { data, isLoading, error } = useQuery({
    queryKey: ["/api/taxi/track", trackingToken],
    enabled: !!trackingToken,
    queryFn: () => getPublicRideTracking(trackingToken!),
    refetchInterval: 5000,
  });

  const pickup = useMemo<RideLocation | null>(() => {
    if (!data) {
      return null;
    }

    return {
      lat: data.pickupLat,
      lng: data.pickupLng,
      address: data.pickupAddress,
    };
  }, [data]);

  const drop = useMemo<RideLocation | null>(() => {
    if (!data) {
      return null;
    }

    return {
      lat: data.dropLat,
      lng: data.dropLng,
      address: data.dropAddress,
    };
  }, [data]);

  const trackedDriver = useMemo<LiveTaxiVehicle | null>(() => {
    if (!data?.liveLocation) {
      return null;
    }

    return {
      id: data.driverProfile?.id || "tracked-driver",
      driverName: data.driverProfile?.name || "Assigned driver",
      name: data.driverProfile?.name || "Assigned driver",
      vehicleType: data.driverProfile?.vehicleType || data.vehicleType || "Taxi",
      vehicleNumber: data.driverProfile?.vehicleNumber || data.vehicleNumber || "--",
      currentLocation: data.liveLocation,
      status: "available",
      type: data.driverProfile?.vehicleType?.toLowerCase().includes("bike")
        ? "bike"
        : data.driverProfile?.vehicleType?.toLowerCase().includes("auto")
          ? "auto"
          : "car",
      heading: 0,
      distanceKm: 0,
      etaMin: data.etaMinutes || 0,
      rating: data.driverProfile?.rating || 4.8,
      lat: data.liveLocation.lat,
      lng: data.liveLocation.lng,
    };
  }, [data]);

  const routeGeometry = useMemo(() => (data?.routeGeometry ?? []).map((point) => [point.lat, point.lng] as [number, number]), [data]);

  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-200">Loading live ride tracking...</div>;
  }

  if (error || !data || !pickup || !drop) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 px-6 text-center text-slate-100">
        <ShieldCheck className="h-12 w-12 text-red-400" />
        <div>
          <h1 className="text-2xl font-semibold">Tracking link unavailable</h1>
          <p className="mt-2 text-sm text-slate-400">This ride link may have expired or live tracking has been turned off.</p>
        </div>
        <Link href="/">
          <Button className="bg-red-500 hover:bg-red-600">Go to City Bell</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 lg:flex-row">
        <div className="flex-1 overflow-hidden rounded-3xl border border-slate-800 bg-slate-900">
          <MapComponent
            center={trackedDriver?.currentLocation ?? pickup}
            pickup={pickup}
            drop={drop}
            trackedDriver={trackedDriver}
            trackedDriverRoute={[]}
            routeGeometry={routeGeometry}
            activeField="pickup"
            mapTheme="dark"
            interactive={false}
            allowMarkerDrag={false}
            showSelectionHint={false}
            showTrackingCard
            trackingHeadingText="Shared live tracking"
            mapClassName="h-[55vh] min-h-[420px]"
            onMapSelect={() => undefined}
            onPickupDrag={() => undefined}
            onDropDrag={() => undefined}
          />
        </div>

        <div className="w-full max-w-md space-y-4">
          <Card className="border-slate-800 bg-slate-900 p-5 text-slate-100">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Ride status</p>
                <h1 className="mt-2 text-2xl font-semibold capitalize">{data.status.replaceAll("_", " ")}</h1>
              </div>
              <Badge className="border-transparent bg-emerald-500/20 text-emerald-200">Safe Ride</Badge>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-500">
                  <Clock3 className="h-4 w-4" /> ETA
                </div>
                <p className="mt-2 text-xl font-semibold">{data.etaMinutes ? `${data.etaMinutes} min` : "Live"}</p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-500">
                  <Car className="h-4 w-4" /> Driver
                </div>
                <p className="mt-2 text-sm font-semibold">{data.driverProfile?.name || "Driver assigned"}</p>
                <p className="text-xs text-slate-400">{data.vehicleNumber || data.driverProfile?.vehicleNumber || "Vehicle updating"}</p>
              </div>
            </div>
          </Card>

          <Card className="border-slate-800 bg-slate-900 p-5 text-slate-100">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-500">
              <MapPinned className="h-4 w-4" /> Route transparency
            </div>
            <div className="mt-4 space-y-4 text-sm">
              <div>
                <p className="text-slate-400">Pickup</p>
                <p className="mt-1 font-medium">{data.pickupAddress}</p>
              </div>
              <div>
                <p className="text-slate-400">Drop</p>
                <p className="mt-1 font-medium">{data.dropAddress}</p>
              </div>
            </div>
          </Card>

          <Card className="border-slate-800 bg-slate-900 p-5 text-slate-100">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-500">
              <ShieldCheck className="h-4 w-4" /> Safety timeline
            </div>
            <div className="mt-4 space-y-3">
              {(data.safetyNotifications ?? []).slice().reverse().map((notification, index) => (
                <div key={`${notification.type}-${index}`} className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
                  <p className="text-sm font-semibold">{notification.title}</p>
                  <p className="mt-1 text-sm text-slate-400">{notification.message}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}