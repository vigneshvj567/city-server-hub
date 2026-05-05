import type { Express } from "express";
import { z } from "zod";
import { taxiStorage } from "./taxi-storage";
import { requireAuth, requireAdmin } from "./auth";
import { PaymentMethod, TaxiDriver, TaxiRide, User, type EmergencyContact, type RoutePoint, type SafetyNotification, type SafetyNotificationType } from "@shared/schema";
import {
  estimateScheduledTaxiFare,
  notifyRideScheduled,
  releaseTaxiDriverIfIdle,
  taxiSchedulingConfig,
  validateScheduledDateTime,
} from "./services/taxi-scheduling-service";
import {
  calculateTaxiPricingQuote,
  getTaxiPricingLogs,
  getTaxiSurgeConfig,
  updateTaxiSurgeConfig,
} from "./services/taxi-pricing-service";
import {
  appendSafetyNotification,
  buildSafetyNotification,
  buildTrackingUrl,
  buildTripStatusShareMessage,
  calculateRouteDeviationMeters,
  createRideOtp,
  createTrackingToken,
  decryptSafetyPayload,
  deliverEmergencyAlerts,
  encryptSafetyPayload,
} from "./services/taxi-safety-service";

const TAXI_MAP_USER_AGENT = "City-Serve-Hub/1.0";

type NominatimSearchResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
};

type NominatimReverseResult = {
  display_name: string;
  lat: string;
  lon: string;
};

type OsrmRouteResponse = {
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: {
      coordinates: [number, number][];
    };
  }>;
};

type NearbyDriverResponse = {
  id: string;
  name: string;
  vehicleType: string;
  vehicleNumber: string;
  currentLocation: {
    lat: number;
    lng: number;
  };
  status: "available";
  type: "car" | "bike" | "auto";
  heading: number;
  distanceKm: number;
  etaMin: number;
  rating: number;
};

const ACTIVE_TRACKED_RIDE_STATUSES = ["driver_assigned", "arriving", "in_ride"] as const;

const rideGeometrySchema = z.array(z.object({
  lat: z.number().finite(),
  lng: z.number().finite(),
})).max(400).optional();

function getPlaceName(displayName: string, name?: string) {
  if (name && name.trim().length > 0) {
    return name.trim();
  }

  return displayName.split(",")[0]?.trim() || displayName;
}

async function fetchMapJson<T>(url: URL): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": TAXI_MAP_USER_AGENT,
    },
  });

  if (!response.ok) {
    throw new Error(`Map service request failed with ${response.status}`);
  }

  return response.json() as Promise<T>;
}

function toNearbyDriverResponse(vehicle: Awaited<ReturnType<typeof taxiStorage.getNearbyTaxiVehicles>>[number]): NearbyDriverResponse {
  return {
    id: vehicle.id,
    name: vehicle.driverName,
    vehicleType: vehicle.vehicleType,
    vehicleNumber: vehicle.vehicleNumber,
    currentLocation: {
      lat: vehicle.lat,
      lng: vehicle.lng,
    },
    status: "available",
    type: vehicle.type,
    heading: vehicle.heading,
    distanceKm: vehicle.distanceKm,
    etaMin: vehicle.etaMin,
    rating: vehicle.rating,
  };
}

function getRequestUserId(req: { user?: { id?: string; _id?: string } }) {
  const userId = String(req.user?.id ?? req.user?._id ?? "");
  if (!userId) {
    throw new Error("Authenticated user id is unavailable");
  }
  return userId;
}

function getBaseUrl(req: { protocol?: string; get(header: string): string | undefined }) {
  const protocol = req.protocol || "http";
  const host = req.get("host") || "localhost:5000";
  return `${protocol}://${host}`;
}

function getDistanceKm(start: { lat: number; lng: number }, end: { lat: number; lng: number }) {
  const earthRadiusKm = 6371;
  const latDelta = ((end.lat - start.lat) * Math.PI) / 180;
  const lngDelta = ((end.lng - start.lng) * Math.PI) / 180;
  const startLat = (start.lat * Math.PI) / 180;
  const endLat = (end.lat * Math.PI) / 180;

  const haversine = Math.sin(latDelta / 2) ** 2
    + (Math.cos(startLat) * Math.cos(endLat) * Math.sin(lngDelta / 2) ** 2);

  return 2 * earthRadiusKm * Math.asin(Math.sqrt(haversine));
}

function withNotification(
  ride: { safetyNotifications?: SafetyNotification[] },
  type: SafetyNotificationType,
  title: string,
  message: string,
  severity: SafetyNotification["severity"] = "info",
  metadata?: Record<string, string>,
) {
  return appendSafetyNotification(
    ride.safetyNotifications,
    buildSafetyNotification({ type, title, message, severity, metadata }),
  );
}

function getDriverAvatarFallback(vehicleType?: string | null) {
  const normalized = vehicleType?.toLowerCase() ?? "car";
  if (normalized.includes("bike")) {
    return "/assets/icons/bike.svg";
  }
  if (normalized.includes("auto")) {
    return "/assets/icons/auto.svg";
  }
  return "/assets/icons/car.svg";
}

function buildDriverProfile(driver: any, ride: any) {
  if (!driver && !ride?.driverName) {
    return null;
  }

  const vehicleType = driver?.vehicleType ?? ride?.vehicleType;
  const verificationStatus = driver?.verificationStatus ?? (String(ride?.driverId || "").startsWith("demo_driver_") ? "approved" : "pending");

  return {
    id: driver?._id ?? ride?.driverId ?? null,
    name: driver?.name ?? ride?.driverName ?? "Assigned driver",
    phone: driver?.phone ?? ride?.driverPhone ?? null,
    vehicleNumber: driver?.vehicleNumber ?? ride?.vehicleNumber ?? null,
    vehicleType,
    photoUrl: driver?.photoUrl ?? getDriverAvatarFallback(vehicleType),
    rating: Number(driver?.rating ?? 4.7),
    licenseNumberLast4: driver?.licenseNumber ? String(driver.licenseNumber).slice(-4) : "DEMO",
    verificationStatus,
    verificationBadgeLabel: driver?.verificationBadgeLabel ?? (verificationStatus === "approved" ? "Verified Driver" : "Verification pending"),
    verified: verificationStatus === "approved" || Boolean(driver?.isApproved),
    documentsApproved: Boolean(driver?.documentsApproved ?? true),
    backgroundCheckCompleted: Boolean(driver?.backgroundCheckCompleted ?? true),
  };
}

function getRideEtaMinutes(ride: any, liveLocation?: { lat: number; lng: number } | null) {
  if (!liveLocation) {
    return typeof ride?.duration === "number" ? Math.max(1, Math.round(ride.duration)) : null;
  }

  const target = ride?.status === "in_ride"
    ? { lat: Number(ride.dropLat), lng: Number(ride.dropLng) }
    : { lat: Number(ride.pickupLat), lng: Number(ride.pickupLng) };

  if (!Number.isFinite(target.lat) || !Number.isFinite(target.lng)) {
    return typeof ride?.duration === "number" ? Math.max(1, Math.round(ride.duration)) : null;
  }

  return Math.max(1, Math.round(getDistanceKm(liveLocation, target) * 4.5));
}

function readEmergencyContacts(user: { emergencyContactsEncrypted?: string | null }) {
  return decryptSafetyPayload<EmergencyContact[]>(user.emergencyContactsEncrypted) ?? [];
}

async function serializeRideForResponse(
  rideInput: any,
  req: any,
  viewer: "owner" | "driver" | "public" = "owner",
) {
  const ride = typeof rideInput?.toObject === "function" ? rideInput.toObject() : rideInput;
  const driver = ride?.driverId ? await TaxiDriver.findById(ride.driverId).lean() : null;
  const liveLocation = Number.isFinite(ride?.driverCurrentLat) && Number.isFinite(ride?.driverCurrentLng)
    ? { lat: Number(ride.driverCurrentLat), lng: Number(ride.driverCurrentLng) }
    : Number.isFinite(driver?.currentLat) && Number.isFinite(driver?.currentLng)
      ? { lat: Number(driver.currentLat), lng: Number(driver.currentLng) }
      : null;
  const trackingUrl = ride?.trackingToken && ride?.publicTrackingEnabled !== false
    ? buildTrackingUrl(getBaseUrl(req), ride.trackingToken)
    : null;
  const etaMinutes = getRideEtaMinutes(ride, liveLocation);
  const driverProfile = buildDriverProfile(driver, ride);
  const shareMessage = trackingUrl
    ? buildTripStatusShareMessage({ ride, etaMinutes, trackingUrl })
    : null;
  const { rideOtpEncrypted, ...rideWithoutOtp } = ride;

  if (viewer === "public") {
    return {
      id: ride._id ?? ride.id,
      status: ride.status,
      pickupAddress: ride.pickupAddress,
      dropAddress: ride.dropAddress,
      pickupLat: ride.pickupLat,
      pickupLng: ride.pickupLng,
      dropLat: ride.dropLat,
      dropLng: ride.dropLng,
      vehicleType: ride.vehicleType,
      vehicleNumber: ride.vehicleNumber,
      routeGeometry: ride.routeGeometry ?? [],
      liveLocation,
      etaMinutes,
      driverProfile,
      trackingUrl,
      safetyNotifications: (ride.safetyNotifications ?? []).slice(-8),
      updatedAt: ride.updatedAt,
    };
  }

  return {
    ...rideWithoutOtp,
    liveLocation,
    etaMinutes,
    trackingUrl,
    shareMessage,
    driverProfile,
    rideOtpCode: viewer === "owner" && rideOtpEncrypted ? decryptSafetyPayload<string>(rideOtpEncrypted) : null,
  };
}

async function resolveRideViewer(req: any, ride: any) {
  const requesterId = getRequestUserId(req);
  if (req.user?.isAdmin || ride.userId === requesterId) {
    return "owner" as const;
  }

  const driver = await taxiStorage.getTaxiDriverByUserId(requesterId);
  if (driver && String(driver._id ?? driver.id) === String(ride.driverId ?? "")) {
    return "driver" as const;
  }

  return null;
}

export function registerTaxiRoutes(app: Express) {
  const mapSearchSchema = z.object({
    q: z.string().trim().min(2),
  });

  app.get("/api/taxi/map/search", async (req, res) => {
    try {
      const parsed = mapSearchSchema.safeParse({ q: req.query.q });
      if (!parsed.success) {
        return res.status(400).json({ message: "Search query must be at least 2 characters" });
      }

      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("q", parsed.data.q);
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("addressdetails", "1");
      url.searchParams.set("limit", "5");

      const results = await fetchMapJson<NominatimSearchResult[]>(url);
      res.json(
        results.map((result) => ({
          id: String(result.place_id),
          name: getPlaceName(result.display_name, result.name),
          address: result.display_name,
          lat: Number(result.lat),
          lng: Number(result.lon),
        })),
      );
    } catch (err) {
      console.error("Error searching taxi locations:", err);
      res.status(500).json({ message: "Failed to search locations" });
    }
  });

  const reverseGeocodeSchema = z.object({
    lat: z.coerce.number().finite(),
    lng: z.coerce.number().finite(),
  });

  app.get("/api/taxi/map/reverse", async (req, res) => {
    try {
      const parsed = reverseGeocodeSchema.safeParse({ lat: req.query.lat, lng: req.query.lng });
      if (!parsed.success) {
        return res.status(400).json({ message: "Latitude and longitude are required" });
      }

      const url = new URL("https://nominatim.openstreetmap.org/reverse");
      url.searchParams.set("lat", parsed.data.lat.toString());
      url.searchParams.set("lon", parsed.data.lng.toString());
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("zoom", "18");

      const result = await fetchMapJson<NominatimReverseResult>(url);
      res.json({
        address: result.display_name,
        lat: Number(result.lat),
        lng: Number(result.lon),
      });
    } catch (err) {
      console.error("Error reverse geocoding taxi location:", err);
      res.status(500).json({ message: "Failed to resolve address" });
    }
  });

  const routeQuerySchema = z.object({
    pickupLat: z.coerce.number().finite(),
    pickupLng: z.coerce.number().finite(),
    dropLat: z.coerce.number().finite(),
    dropLng: z.coerce.number().finite(),
  });

  app.get("/api/taxi/map/route", async (req, res) => {
    try {
      const parsed = routeQuerySchema.safeParse({
        pickupLat: req.query.pickupLat,
        pickupLng: req.query.pickupLng,
        dropLat: req.query.dropLat,
        dropLng: req.query.dropLng,
      });

      if (!parsed.success) {
        return res.status(400).json({ message: "Pickup and drop coordinates are required" });
      }

      const { pickupLat, pickupLng, dropLat, dropLng } = parsed.data;
      const url = new URL(`https://router.project-osrm.org/route/v1/driving/${pickupLng},${pickupLat};${dropLng},${dropLat}`);
      url.searchParams.set("overview", "full");
      url.searchParams.set("geometries", "geojson");
      url.searchParams.set("steps", "false");

      const routeData = await fetchMapJson<OsrmRouteResponse>(url);
      const route = routeData.routes?.[0];
      if (!route) {
        return res.status(404).json({ message: "No route found for the selected locations" });
      }

      res.json({
        distanceKm: Number((route.distance / 1000).toFixed(1)),
        durationMin: Math.max(1, Math.round(route.duration / 60)),
        geometry: route.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]),
      });
    } catch (err) {
      console.error("Error fetching taxi route:", err);
      res.status(500).json({ message: "Failed to calculate route" });
    }
  });

  const nearbyVehiclesSchema = z.object({
    lat: z.coerce.number().finite(),
    lng: z.coerce.number().finite(),
    count: z.coerce.number().int().min(1).max(20).default(8),
    type: z.enum(["car", "bike", "auto"]).optional(),
  });

  app.get("/api/taxi/map/vehicles", async (req, res) => {
    try {
      const parsed = nearbyVehiclesSchema.safeParse({
        lat: req.query.lat,
        lng: req.query.lng,
        count: req.query.count,
        type: req.query.type,
      });

      if (!parsed.success) {
        return res.status(400).json({ message: "Valid map center coordinates are required" });
      }

      const vehicles = await taxiStorage.getNearbyTaxiVehicles(
        { lat: parsed.data.lat, lng: parsed.data.lng },
        { count: parsed.data.count, type: parsed.data.type },
      );

      res.json(vehicles);
    } catch (err) {
      console.error("Error fetching nearby taxi vehicles:", err);
      res.status(500).json({ message: "Failed to fetch nearby vehicles" });
    }
  });

  app.get("/api/drivers/nearby", async (req, res) => {
    try {
      const parsed = nearbyVehiclesSchema.safeParse({
        lat: req.query.lat,
        lng: req.query.lng,
        count: req.query.count,
        type: req.query.type,
      });

      if (!parsed.success) {
        return res.status(400).json({ message: "Valid pickup coordinates are required" });
      }

      const vehicles = await taxiStorage.getNearbyTaxiVehicles(
        { lat: parsed.data.lat, lng: parsed.data.lng },
        { count: parsed.data.count, type: parsed.data.type },
      );

      res.json(vehicles.map(toNearbyDriverResponse));
    } catch (err) {
      console.error("Error fetching nearby drivers:", err);
      res.status(500).json({ message: "Failed to fetch nearby drivers" });
    }
  });

  app.get("/api/taxi/vehicle-types", async (req, res) => {
    try {
      const types = await taxiStorage.getTaxiVehicleTypes();
      res.json(types);
    } catch (err) {
      console.error("Error fetching taxi vehicle types:", err);
      res.status(500).json({ message: "Failed to fetch vehicle types" });
    }
  });

  const estimateFareSchema = z.object({
    vehicleTypeId: z.string().min(1),
    distance: z.number().positive(),
    duration: z.number().positive(),
  });

  const calculatePricingSchema = z.object({
    vehicleTypeId: z.string().min(1),
    pickupLat: z.coerce.number().finite(),
    pickupLng: z.coerce.number().finite(),
    dropLat: z.coerce.number().finite(),
    dropLng: z.coerce.number().finite(),
    pickupAddress: z.string().optional(),
    dropAddress: z.string().optional(),
    distance: z.coerce.number().positive(),
    duration: z.coerce.number().positive(),
    requestedAt: z.coerce.date().optional(),
    isRaining: z.boolean().optional(),
    isHoliday: z.boolean().optional(),
  });

  const surgeConfigUpdateSchema = z.object({
    maxMultiplier: z.number().min(1).max(3).optional(),
    highDemandRadiusKm: z.number().min(0.5).max(10).optional(),
    rainMultiplier: z.number().min(1).max(2).optional(),
    holidayMultiplier: z.number().min(1).max(2).optional(),
    demandBuckets: z.array(z.object({
      minRatio: z.number().min(0),
      maxRatio: z.number().positive().optional(),
      multiplier: z.number().min(1).max(3),
      label: z.string().min(1),
    })).min(1).optional(),
    rushHours: z.array(z.object({
      startHour: z.number().int().min(0).max(23),
      endHour: z.number().int().min(1).max(24),
      multiplier: z.number().min(1).max(2),
      label: z.string().min(1),
    })).optional(),
  });

  app.post("/api/pricing/calculate", async (req, res) => {
    try {
      const parsed = calculatePricingSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid pricing request" });
      }

      const pricing = await calculateTaxiPricingQuote({
        vehicleTypeId: parsed.data.vehicleTypeId,
        pickup: {
          lat: parsed.data.pickupLat,
          lng: parsed.data.pickupLng,
          address: parsed.data.pickupAddress,
        },
        drop: {
          lat: parsed.data.dropLat,
          lng: parsed.data.dropLng,
          address: parsed.data.dropAddress,
        },
        distanceKm: parsed.data.distance,
        durationMin: parsed.data.duration,
        requestedAt: parsed.data.requestedAt,
        isRaining: parsed.data.isRaining,
        isHoliday: parsed.data.isHoliday,
      });

      res.json(pricing);
    } catch (err) {
      console.error("Error calculating taxi pricing:", err);
      res.status(500).json({ message: err instanceof Error ? err.message : "Failed to calculate pricing" });
    }
  });

  app.post("/api/taxi/estimate", requireAuth, async (req, res) => {
    try {
      const parsed = estimateFareSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid request" });
      }

      const { vehicleTypeId, distance, duration } = parsed.data;
      const vehicleType = await taxiStorage.getTaxiVehicleType(vehicleTypeId);
      if (!vehicleType) {
        return res.status(404).json({ message: "Vehicle type not found" });
      }

      const baseFare = parseFloat(vehicleType.baseFare);
  const perKm = parseFloat(vehicleType.pricePerKm);
  const perMin = parseFloat(vehicleType.pricePerMinute);
      const estimatedFare = baseFare + (perKm * distance) + (perMin * duration);

      res.json({
        estimatedFare: estimatedFare.toFixed(2),
        baseFare: vehicleType.baseFare,
        distanceCharge: (perKm * distance).toFixed(2),
        timeCharge: (perMin * duration).toFixed(2),
        distance,
        duration,
      });
    } catch (err) {
      console.error("Error estimating fare:", err);
      res.status(500).json({ message: "Failed to estimate fare" });
    }
  });

  const bookRideSchema = z.object({
    vehicleTypeId: z.string().min(1),
    driverId: z.string().min(1).optional(),
    pickupAddress: z.string().min(1),
    dropAddress: z.string().min(1),
    pickupLat: z.coerce.number().finite(),
    pickupLng: z.coerce.number().finite(),
    dropLat: z.coerce.number().finite(),
    dropLng: z.coerce.number().finite(),
    fare: z.coerce.number().positive(),
    distance: z.coerce.number().positive().optional(),
    duration: z.coerce.number().int().positive().optional(),
    routeGeometry: rideGeometrySchema,
    paymentMethod: z.enum([PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.WALLET, PaymentMethod.UPI]).default(PaymentMethod.CASH),
    notes: z.string().trim().max(200).optional(),
  });

  const scheduleRideSchema = z.object({
    vehicleTypeId: z.string().min(1),
    pickupLocation: z.string().min(1).optional(),
    pickupAddress: z.string().min(1).optional(),
    dropLocation: z.string().min(1).optional(),
    dropAddress: z.string().min(1).optional(),
    pickupLat: z.coerce.number().finite(),
    pickupLng: z.coerce.number().finite(),
    dropLat: z.coerce.number().finite(),
    dropLng: z.coerce.number().finite(),
    distance: z.coerce.number().positive(),
    duration: z.coerce.number().positive(),
    routeGeometry: rideGeometrySchema,
    scheduledDateTime: z.coerce.date(),
    paymentMethod: z.enum([PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.WALLET, PaymentMethod.UPI]).default(PaymentMethod.CASH),
    notes: z.string().trim().max(200).optional(),
  });

  const rescheduleRideSchema = z.object({
    scheduledDateTime: z.coerce.date(),
  });

  app.post("/api/taxi/rides", requireAuth, async (req, res) => {
    try {
      const parsed = bookRideSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid request" });
      }

      let selectedNearbyVehicle: Awaited<ReturnType<typeof taxiStorage.getNearbyTaxiVehicles>>[number] | null = null;

      const vehicleType = await taxiStorage.getTaxiVehicleType(parsed.data.vehicleTypeId);
      if (!vehicleType) {
        return res.status(404).json({ message: "Vehicle type not found" });
      }

      if (parsed.data.driverId) {
        const driver = await taxiStorage.getTaxiDriver(parsed.data.driverId);
        if (driver && driver.isActive && driver.isApproved) {
          selectedNearbyVehicle = {
            id: driver._id,
            driverName: driver.name,
            vehicleNumber: driver.vehicleNumber,
            vehicleType: driver.vehicleType,
          } as Awaited<ReturnType<typeof taxiStorage.getNearbyTaxiVehicles>>[number];
        } else {
          const nearbyVehicles = await taxiStorage.getNearbyTaxiVehicles(
            { lat: parsed.data.pickupLat, lng: parsed.data.pickupLng },
            { count: 20 },
          );
          selectedNearbyVehicle = nearbyVehicles.find((vehicle) => vehicle.id === parsed.data.driverId) ?? null;
        }

        if (!selectedNearbyVehicle) {
          return res.status(404).json({ message: "Selected driver is no longer available" });
        }
      }

      const trackingToken = createTrackingToken();
      const rideOtpCode = createRideOtp();

      const ride = await taxiStorage.createTaxiRide({
        userId: getRequestUserId(req),
        vehicleType: vehicleType.name,
        pickupLat: parsed.data.pickupLat,
        pickupLng: parsed.data.pickupLng,
        dropLat: parsed.data.dropLat,
        dropLng: parsed.data.dropLng,
        pickupAddress: parsed.data.pickupAddress,
        dropAddress: parsed.data.dropAddress,
        fare: Number(parsed.data.fare.toFixed(2)),
        rideMode: "now",
        status: "searching",
        trackingToken,
        publicTrackingEnabled: true,
        rideOtpEncrypted: encryptSafetyPayload(rideOtpCode),
        rideOtpAttempts: 0,
        paymentMethod: parsed.data.paymentMethod,
        paymentStatus: "pending",
        distance: parsed.data.distance,
        duration: parsed.data.duration,
        routeGeometry: parsed.data.routeGeometry,
        routeDeviationThresholdMeters: 350,
        safetyNotifications: [],
        audioRecordingEnabled: false,
        audioRecordingStatus: "disabled",
        notes: parsed.data.notes,
      });

      if (selectedNearbyVehicle) {
        const assignedRide = await taxiStorage.assignTaxiDriverSnapshot(ride.id ?? ride._id, {
          id: selectedNearbyVehicle.id,
          driverName: selectedNearbyVehicle.driverName,
          vehicleNumber: selectedNearbyVehicle.vehicleNumber,
          vehicleType: selectedNearbyVehicle.vehicleType,
        });
        const hydratedAssignedRide = assignedRide
          ? await taxiStorage.updateTaxiRide(assignedRide.id ?? assignedRide._id, {
              driverCurrentLat: selectedNearbyVehicle.lat,
              driverCurrentLng: selectedNearbyVehicle.lng,
              driverLastLocationUpdatedAt: new Date(),
            } as any)
          : assignedRide;
        return res.status(201).json(await serializeRideForResponse(hydratedAssignedRide ?? ride, req, "owner"));
      }

      res.status(201).json(await serializeRideForResponse(ride, req, "owner"));
    } catch (err) {
      console.error("Error booking ride:", err);
      res.status(500).json({ message: "Failed to book ride" });
    }
  });

  app.get("/api/rides/config", (_req, res) => {
    res.json(taxiSchedulingConfig);
  });

  app.post("/api/rides/schedule", requireAuth, async (req, res) => {
    try {
      const parsed = scheduleRideSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid schedule request" });
      }

      const validation = validateScheduledDateTime(parsed.data.scheduledDateTime);
      if (!validation.valid) {
        return res.status(400).json({ message: validation.message });
      }

      const vehicleType = await taxiStorage.getTaxiVehicleType(parsed.data.vehicleTypeId);
      if (!vehicleType) {
        return res.status(404).json({ message: "Vehicle type not found" });
      }

      const fareEstimate = estimateScheduledTaxiFare(
        {
          baseFare: vehicleType.baseFare,
          pricePerKm: vehicleType.pricePerKm,
          pricePerMinute: vehicleType.pricePerMinute,
        },
        {
          distance: parsed.data.distance,
          duration: parsed.data.duration,
        },
        parsed.data.scheduledDateTime,
      );

      const ride = await taxiStorage.createTaxiRide({
        userId: getRequestUserId(req),
        vehicleType: vehicleType.name,
        pickupLat: parsed.data.pickupLat,
        pickupLng: parsed.data.pickupLng,
        dropLat: parsed.data.dropLat,
        dropLng: parsed.data.dropLng,
        pickupAddress: parsed.data.pickupAddress ?? parsed.data.pickupLocation ?? "",
        dropAddress: parsed.data.dropAddress ?? parsed.data.dropLocation ?? "",
        fare: fareEstimate.estimatedFare,
        rideMode: "scheduled",
        scheduledDateTime: parsed.data.scheduledDateTime,
        status: "scheduled",
        trackingToken: createTrackingToken(),
        publicTrackingEnabled: true,
        rideOtpEncrypted: encryptSafetyPayload(createRideOtp()),
        rideOtpAttempts: 0,
        paymentMethod: parsed.data.paymentMethod,
        paymentStatus: "pending",
        distance: parsed.data.distance,
        duration: parsed.data.duration,
        routeGeometry: parsed.data.routeGeometry,
        routeDeviationThresholdMeters: 350,
        safetyNotifications: [],
        audioRecordingEnabled: false,
        audioRecordingStatus: "disabled",
        notes: parsed.data.notes,
      });

      notifyRideScheduled(ride);
      const serializedRide = await serializeRideForResponse(ride, req, "owner");
      res.status(201).json({
        ...serializedRide,
        estimatedFare: fareEstimate.estimatedFare,
        fareMultiplier: fareEstimate.multiplier,
        fareAdjustmentLabel: fareEstimate.adjustmentLabel,
      });
    } catch (err) {
      console.error("Error scheduling taxi ride:", err);
      res.status(500).json({ message: "Failed to schedule ride" });
    }
  });

  app.get("/api/rides/user/:userId", requireAuth, async (req, res) => {
    try {
      const requesterId = getRequestUserId(req);
      if (requesterId !== req.params.userId && !req.user?.isAdmin) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const rides = await TaxiRide.find({ userId: req.params.userId, rideMode: "scheduled" }).sort({ scheduledDateTime: 1 });
      res.json(rides);
    } catch (err) {
      console.error("Error fetching scheduled rides:", err);
      res.status(500).json({ message: "Failed to fetch scheduled rides" });
    }
  });

  app.put("/api/rides/cancel/:rideId", requireAuth, async (req, res) => {
    try {
      const ride = await taxiStorage.getTaxiRide(req.params.rideId);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }

      if (ride.userId !== getRequestUserId(req) && !req.user?.isAdmin) {
        return res.status(403).json({ message: "Not authorized" });
      }

      if (ride.status === "completed" || ride.status === "cancelled") {
        return res.status(400).json({ message: "Cannot cancel this ride" });
      }

      const updated = await taxiStorage.updateTaxiRide(req.params.rideId, {
        status: "cancelled",
        cancelledAt: new Date(),
      });

      await releaseTaxiDriverIfIdle(ride.driverId, req.params.rideId);
      res.json(updated);
    } catch (err) {
      console.error("Error cancelling scheduled ride:", err);
      res.status(500).json({ message: "Failed to cancel ride" });
    }
  });

  app.put("/api/rides/reschedule/:rideId", requireAuth, async (req, res) => {
    try {
      const parsed = rescheduleRideSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid reschedule request" });
      }

      const ride = await taxiStorage.getTaxiRide(req.params.rideId);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }

      if (ride.userId !== getRequestUserId(req) && !req.user?.isAdmin) {
        return res.status(403).json({ message: "Not authorized" });
      }

      if (ride.rideMode !== "scheduled") {
        return res.status(400).json({ message: "Only scheduled rides can be rescheduled" });
      }

      if (ride.status === "completed" || ride.status === "cancelled") {
        return res.status(400).json({ message: "Cannot reschedule this ride" });
      }

      const validation = validateScheduledDateTime(parsed.data.scheduledDateTime);
      if (!validation.valid) {
        return res.status(400).json({ message: validation.message });
      }

      const vehicleType = (await taxiStorage.getTaxiVehicleTypes()).find((item) => item.name === ride.vehicleType);
      const fareEstimate = vehicleType
        ? estimateScheduledTaxiFare(
            {
              baseFare: vehicleType.baseFare,
              pricePerKm: vehicleType.pricePerKm,
              pricePerMinute: vehicleType.pricePerMinute,
            },
            {
              distance: ride.distance,
              duration: ride.duration,
            },
            parsed.data.scheduledDateTime,
          )
        : { estimatedFare: ride.fare, multiplier: 1, adjustmentLabel: "Standard fare" };

      const updated = await TaxiRide.findByIdAndUpdate(
        req.params.rideId,
        {
          $set: {
            scheduledDateTime: parsed.data.scheduledDateTime,
            fare: fareEstimate.estimatedFare,
            status: "scheduled",
          },
          $unset: {
            reminderSentAt: 1,
            assignedAt: 1,
            cancelledAt: 1,
            driverId: 1,
            driverName: 1,
            driverPhone: 1,
            vehicleNumber: 1,
          },
        },
        { new: true },
      );

      await releaseTaxiDriverIfIdle(ride.driverId, req.params.rideId);
      if (updated) {
        notifyRideScheduled(updated);
      }

      res.json({
        ...updated?.toObject(),
        estimatedFare: fareEstimate.estimatedFare,
        fareMultiplier: fareEstimate.multiplier,
        fareAdjustmentLabel: fareEstimate.adjustmentLabel,
      });
    } catch (err) {
      console.error("Error rescheduling ride:", err);
      res.status(500).json({ message: "Failed to reschedule ride" });
    }
  });

  app.get("/api/taxi/rides", requireAuth, async (req, res) => {
    try {
      const rides = await taxiStorage.getTaxiRides(getRequestUserId(req));
      res.json(await Promise.all(rides.map((ride) => serializeRideForResponse(ride, req, "owner"))));
    } catch (err) {
      console.error("Error fetching rides:", err);
      res.status(500).json({ message: "Failed to fetch rides" });
    }
  });

  app.get("/api/taxi/rides/:id", requireAuth, async (req, res) => {
    try {
      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }

      const viewer = await resolveRideViewer(req, ride);
      if (!viewer) {
        return res.status(403).json({ message: "Not authorized" });
      }

      res.json(await serializeRideForResponse(ride, req, viewer));
    } catch (err) {
      console.error("Error fetching ride:", err);
      res.status(500).json({ message: "Failed to fetch ride" });
    }
  });

  app.patch("/api/taxi/rides/:id/cancel", requireAuth, async (req, res) => {
    try {
      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }
      if (ride.userId !== getRequestUserId(req)) {
        return res.status(403).json({ message: "Not authorized" });
      }
      if (ride.status === "completed" || ride.status === "cancelled") {
        return res.status(400).json({ message: "Cannot cancel this ride" });
      }
      const updated = await taxiStorage.updateTaxiRide(req.params.id, {
        status: "cancelled",
        cancelledAt: new Date(),
      });
      await releaseTaxiDriverIfIdle(ride.driverId, req.params.id);
      res.json(updated);
    } catch (err) {
      console.error("Error cancelling ride:", err);
      res.status(500).json({ message: "Failed to cancel ride" });
    }
  });

  const rateRideSchema = z.object({
    rating: z.number().int().min(1).max(5),
  });

  const verifyRideOtpSchema = z.object({
    otp: z.string().regex(/^\d{4,6}$/, "Ride OTP must be 4-6 digits"),
  });

  const sosAlertSchema = z.object({
    message: z.string().trim().max(240).optional(),
    location: z.object({
      lat: z.number().finite(),
      lng: z.number().finite(),
    }).optional(),
  });

  const toggleAudioSchema = z.object({
    enabled: z.boolean(),
  });

  app.post("/api/taxi/rides/:id/rate", requireAuth, async (req, res) => {
    try {
      const parsed = rateRideSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid rating" });
      }

      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }
      if (ride.userId !== getRequestUserId(req)) {
        return res.status(403).json({ message: "Not authorized" });
      }
      if (ride.status !== "completed") {
        return res.status(400).json({ message: "Can only rate completed rides" });
      }

      const updated = await taxiStorage.rateTaxiRide(req.params.id, parsed.data.rating);
      res.json(updated);
    } catch (err) {
      console.error("Error rating ride:", err);
      res.status(500).json({ message: "Failed to rate ride" });
    }
  });

  app.post("/api/taxi/rides/:id/verify-otp", requireAuth, async (req, res) => {
    try {
      const parsed = verifyRideOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid OTP" });
      }

      const driver = await taxiStorage.getTaxiDriverByUserId(getRequestUserId(req));
      if (!driver) {
        return res.status(404).json({ message: "Driver profile not found" });
      }

      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }

      if (String(ride.driverId ?? "") !== String(driver._id)) {
        return res.status(403).json({ message: "Not assigned to this ride" });
      }

      const expectedOtp = decryptSafetyPayload<string>(ride.rideOtpEncrypted);
      if (!expectedOtp || expectedOtp !== parsed.data.otp) {
        const updatedRide = await taxiStorage.updateTaxiRide(req.params.id, {
          rideOtpAttempts: Number(ride.rideOtpAttempts ?? 0) + 1,
        } as any);
        return res.status(400).json({
          message: "OTP mismatch. Ask the rider to confirm the trip OTP.",
          attempts: updatedRide?.rideOtpAttempts ?? Number(ride.rideOtpAttempts ?? 0) + 1,
        });
      }

      const updatedRide = await taxiStorage.updateTaxiRide(req.params.id, {
        rideOtpVerifiedAt: new Date(),
        rideOtpAttempts: 0,
        safetyNotifications: withNotification(
          ride,
          "otp_verified",
          "Ride OTP verified",
          "The driver verified the rider's trip OTP.",
          "success",
        ),
      } as any);

      res.json(await serializeRideForResponse(updatedRide ?? ride, req, "driver"));
    } catch (err) {
      console.error("Error verifying ride OTP:", err);
      res.status(500).json({ message: "Failed to verify ride OTP" });
    }
  });

  app.get("/api/taxi/rides/:id/share", requireAuth, async (req, res) => {
    try {
      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }

      const viewer = await resolveRideViewer(req, ride);
      if (!viewer) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const serializedRide = await serializeRideForResponse(ride, req, viewer);
      if (!serializedRide.trackingUrl || !serializedRide.shareMessage) {
        return res.status(400).json({ message: "Live tracking is not enabled for this ride" });
      }

      res.json({
        rideId: ride._id ?? ride.id,
        trackingUrl: serializedRide.trackingUrl,
        etaMinutes: serializedRide.etaMinutes,
        driverName: serializedRide.driverProfile?.name ?? ride.driverName ?? null,
        copyText: serializedRide.shareMessage,
        whatsappUrl: `https://wa.me/?text=${encodeURIComponent(serializedRide.shareMessage)}`,
      });
    } catch (err) {
      console.error("Error building trip share payload:", err);
      res.status(500).json({ message: "Failed to build share link" });
    }
  });

  app.get("/api/taxi/rides/:id/notifications", requireAuth, async (req, res) => {
    try {
      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }

      const viewer = await resolveRideViewer(req, ride);
      if (!viewer) {
        return res.status(403).json({ message: "Not authorized" });
      }

      res.json(ride.safetyNotifications ?? []);
    } catch (err) {
      console.error("Error fetching ride notifications:", err);
      res.status(500).json({ message: "Failed to fetch ride notifications" });
    }
  });

  app.patch("/api/taxi/rides/:id/audio-recording", requireAuth, async (req, res) => {
    try {
      const parsed = toggleAudioSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid audio recording toggle" });
      }

      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }

      if (ride.userId !== getRequestUserId(req) && !req.user?.isAdmin) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const nextStatus = parsed.data.enabled
        ? ride.status === "in_ride" ? "recording" : "ready"
        : "disabled";

      const updatedRide = await taxiStorage.updateTaxiRide(req.params.id, {
        audioRecordingEnabled: parsed.data.enabled,
        audioRecordingStatus: nextStatus,
        safetyNotifications: withNotification(
          ride,
          "audio_recording",
          parsed.data.enabled ? "Audio recording enabled" : "Audio recording disabled",
          parsed.data.enabled
            ? "Ride audio recording is ready for this trip."
            : "Ride audio recording has been turned off.",
          parsed.data.enabled ? "info" : "warning",
        ),
      } as any);

      res.json(await serializeRideForResponse(updatedRide ?? ride, req, "owner"));
    } catch (err) {
      console.error("Error toggling ride audio recording:", err);
      res.status(500).json({ message: "Failed to update audio recording" });
    }
  });

  app.post("/api/taxi/rides/:id/sos", requireAuth, async (req, res) => {
    try {
      const parsed = sosAlertSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid SOS alert payload" });
      }

      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }

      if (ride.userId !== getRequestUserId(req) && !req.user?.isAdmin) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const user = await User.findById(ride.userId).lean();
      if (!user) {
        return res.status(404).json({ message: "Ride owner not found" });
      }

      const contacts = readEmergencyContacts(user);
      if (contacts.length === 0) {
        return res.status(400).json({ message: "Add emergency contacts before using SOS" });
      }

      const serializedRide = await serializeRideForResponse(ride, req, "owner");
      const liveLocation = parsed.data.location ?? serializedRide.liveLocation;
      const liveLocationText = liveLocation
        ? `Live location: ${liveLocation.lat.toFixed(5)}, ${liveLocation.lng.toFixed(5)}`
        : "Live location unavailable";
      const message = [
        "SOS ALERT from City Bell taxi ride",
        `Driver: ${serializedRide.driverProfile?.name ?? ride.driverName ?? "Not assigned"}`,
        `Vehicle: ${serializedRide.driverProfile?.vehicleNumber ?? ride.vehicleNumber ?? "Unknown"}`,
        liveLocationText,
        serializedRide.trackingUrl ? `Tracking: ${serializedRide.trackingUrl}` : null,
        parsed.data.message ? `Message: ${parsed.data.message}` : null,
      ].filter(Boolean).join("\n");

      const delivery = await deliverEmergencyAlerts({ contacts, message });
      const updatedRide = await taxiStorage.updateTaxiRide(req.params.id, {
        emergencyAlertAt: new Date(),
        emergencyAlertMessage: parsed.data.message ?? "SOS triggered from rider safety toolkit",
        safetyNotifications: withNotification(
          ride,
          "sos_triggered",
          "Emergency SOS triggered",
          "Emergency contacts were notified with the live ride details.",
          "critical",
        ),
      } as any);

      console.warn("Taxi SOS triggered", {
        rideId: ride._id ?? ride.id,
        driverId: ride.driverId,
        userId: ride.userId,
        liveLocation,
      });

      res.json({
        status: "logged",
        trackingUrl: serializedRide.trackingUrl,
        emergencyContacts: contacts.map((contact) => ({
          id: contact.id,
          name: contact.name,
          relationship: contact.relationship,
          phone: contact.phone,
        })),
        delivery,
        ride: await serializeRideForResponse(updatedRide ?? ride, req, "owner"),
      });
    } catch (err) {
      console.error("Error triggering taxi SOS:", err);
      res.status(500).json({ message: "Failed to trigger SOS alert" });
    }
  });

  app.get("/api/taxi/track/:token", async (req, res) => {
    try {
      const ride = await TaxiRide.findOne({
        trackingToken: req.params.token,
        publicTrackingEnabled: true,
      });

      if (!ride) {
        return res.status(404).json({ message: "Tracking link not found" });
      }

      res.json(await serializeRideForResponse(ride, req, "public"));
    } catch (err) {
      console.error("Error fetching public ride tracking:", err);
      res.status(500).json({ message: "Failed to fetch ride tracking" });
    }
  });

  app.get("/api/taxi/driver/profile", requireAuth, async (req, res) => {
    try {
      const driver = await taxiStorage.getTaxiDriverByUserId(getRequestUserId(req));
      if (!driver) {
        return res.status(404).json({ message: "Driver profile not found" });
      }
      res.json(driver);
    } catch (err) {
      console.error("Error fetching driver profile:", err);
      res.status(500).json({ message: "Failed to fetch driver profile" });
    }
  });

  app.patch("/api/taxi/driver/toggle-online", requireAuth, async (req, res) => {
    try {
      const driver = await taxiStorage.getTaxiDriverByUserId(getRequestUserId(req));
      if (!driver) {
        return res.status(404).json({ message: "Driver profile not found" });
      }

      const { isOnline } = req.body;
      const updated = await taxiStorage.toggleTaxiDriverOnline(getRequestUserId(req), !!isOnline);
      res.json(updated);
    } catch (err) {
      console.error("Error toggling online status:", err);
      res.status(500).json({ message: "Failed to update status" });
    }
  });

  const driverLocationSchema = z.object({
    lat: z.number().finite(),
    lng: z.number().finite(),
  });

  app.patch("/api/taxi/driver/location", requireAuth, async (req, res) => {
    try {
      const driver = await taxiStorage.getTaxiDriverByUserId(getRequestUserId(req));
      if (!driver) {
        return res.status(404).json({ message: "Driver profile not found" });
      }

      const parsed = driverLocationSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Valid latitude and longitude are required" });
      }

      const updated = await taxiStorage.updateTaxiDriverLocation(getRequestUserId(req), parsed.data.lat, parsed.data.lng);

      if (driver) {
        const activeRide = await TaxiRide.findOne({
          driverId: String(driver._id),
          status: { $in: ACTIVE_TRACKED_RIDE_STATUSES },
        });

        if (activeRide) {
          const rideUpdates: Record<string, unknown> = {
            driverCurrentLat: parsed.data.lat,
            driverCurrentLng: parsed.data.lng,
            driverLastLocationUpdatedAt: new Date(),
          };

          if ((activeRide.status === "driver_assigned" || activeRide.status === "arriving")
            && Number.isFinite(activeRide.pickupLat)
            && Number.isFinite(activeRide.pickupLng)) {
            const distanceToPickupKm = getDistanceKm(
              { lat: parsed.data.lat, lng: parsed.data.lng },
              { lat: Number(activeRide.pickupLat), lng: Number(activeRide.pickupLng) },
            );

            if (distanceToPickupKm <= 0.15) {
              rideUpdates.safetyNotifications = withNotification(
                activeRide,
                "driver_arrived",
                "Driver arrived",
                "Your driver is at the pickup point.",
                "success",
              );
            }
          }

          if (activeRide.status === "in_ride" && (activeRide.routeGeometry?.length ?? 0) > 1) {
            const deviationMeters = calculateRouteDeviationMeters(
              { lat: parsed.data.lat, lng: parsed.data.lng },
              activeRide.routeGeometry as RoutePoint[],
            );

            if (deviationMeters > Number(activeRide.routeDeviationThresholdMeters ?? 350)) {
              rideUpdates.lastRouteDeviationMeters = Math.round(deviationMeters);
              rideUpdates.lastRouteDeviationAt = new Date();
              rideUpdates.safetyNotifications = withNotification(
                activeRide,
                "route_deviation",
                "Route deviation detected",
                `Driver is ${Math.round(deviationMeters)}m away from the planned route.`,
                "warning",
              );
            }
          }

          await taxiStorage.updateTaxiRide(String(activeRide._id), rideUpdates as any);
        }
      }

      res.json(updated);
    } catch (err) {
      console.error("Error updating taxi driver location:", err);
      res.status(500).json({ message: "Failed to update driver location" });
    }
  });

  app.get("/api/taxi/driver/rides", requireAuth, async (req, res) => {
    try {
      const driver = await taxiStorage.getTaxiDriverByUserId(getRequestUserId(req));
      if (!driver) {
        return res.status(404).json({ message: "Driver profile not found" });
      }
      const rides = await taxiStorage.getDriverTaxiRides(driver._id);
      res.json(rides);
    } catch (err) {
      console.error("Error fetching driver rides:", err);
      res.status(500).json({ message: "Failed to fetch rides" });
    }
  });

  const updateRideStatusSchema = z.object({
    status: z.enum(["driver_assigned", "arriving", "in_ride", "completed", "cancelled"]),
  });

  app.patch("/api/taxi/driver/rides/:id/status", requireAuth, async (req, res) => {
    try {
      const driver = await taxiStorage.getTaxiDriverByUserId(getRequestUserId(req));
      if (!driver) {
        return res.status(404).json({ message: "Driver profile not found" });
      }

      const parsed = updateRideStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid status" });
      }

      const ride = await taxiStorage.getTaxiRide(req.params.id);
      if (!ride) {
        return res.status(404).json({ message: "Ride not found" });
      }
      if (ride.driverId !== driver._id) {
        return res.status(403).json({ message: "Not assigned to this ride" });
      }

      if (parsed.data.status === "in_ride" && !ride.rideOtpVerifiedAt) {
        return res.status(400).json({ message: "Verify the rider OTP before starting the trip" });
      }

      const updateData: Record<string, unknown> = { status: parsed.data.status };

      if (parsed.data.status === "arriving") {
        updateData.safetyNotifications = withNotification(
          ride,
          "driver_arrived",
          "Driver arrived",
          "Your driver marked the pickup as reached.",
          "success",
        );
      }

      if (parsed.data.status === "in_ride") {
        updateData.safetyNotifications = withNotification(
          ride,
          "ride_started",
          "Ride started",
          "Your trip has started. Live tracking and safety monitoring are active.",
          "success",
        );
        if (ride.audioRecordingEnabled) {
          updateData.audioRecordingStatus = "recording";
        }
      }

      if (parsed.data.status === "completed") {
        updateData.safetyNotifications = withNotification(
          ride,
          "ride_completed",
          "Ride completed",
          "You have arrived at your destination.",
          "success",
        );
        if (ride.audioRecordingEnabled) {
          updateData.audioRecordingStatus = "stopped";
        }
      }

      const updated = await taxiStorage.updateTaxiRide(req.params.id, updateData);
      if (parsed.data.status === "completed" || parsed.data.status === "cancelled") {
        await releaseTaxiDriverIfIdle(driver._id, req.params.id);
      }
      res.json(await serializeRideForResponse(updated ?? ride, req, "driver"));
    } catch (err) {
      console.error("Error updating ride status:", err);
      res.status(500).json({ message: "Failed to update ride status" });
    }
  });

  app.get("/api/taxi/driver/stats", requireAuth, async (req, res) => {
    try {
      const driver = await taxiStorage.getTaxiDriverByUserId(getRequestUserId(req));
      if (!driver) {
        return res.status(404).json({ message: "Driver profile not found" });
      }
      const stats = await taxiStorage.getTaxiDriverStats(driver._id);
      res.json(stats);
    } catch (err) {
      console.error("Error fetching driver stats:", err);
      res.status(500).json({ message: "Failed to fetch stats" });
    }
  });

  app.get("/api/admin/taxi/vehicle-types", requireAdmin, async (req, res) => {
    try {
      const types = await taxiStorage.getTaxiVehicleTypes();
      res.json(types);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch vehicle types" });
    }
  });

  app.post("/api/admin/taxi/vehicle-types", requireAdmin, async (req, res) => {
    try {
      const vt = await taxiStorage.createTaxiVehicleType(req.body);
      res.status(201).json(vt);
    } catch (err) {
      res.status(500).json({ message: "Failed to create vehicle type" });
    }
  });

  app.patch("/api/admin/taxi/vehicle-types/:id", requireAdmin, async (req, res) => {
    try {
      const updated = await taxiStorage.updateTaxiVehicleType(req.params.id, req.body);
      if (!updated) return res.status(404).json({ message: "Not found" });
      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: "Failed to update vehicle type" });
    }
  });

  app.delete("/api/admin/taxi/vehicle-types/:id", requireAdmin, async (req, res) => {
    try {
      await taxiStorage.deleteTaxiVehicleType(req.params.id);
      res.sendStatus(204);
    } catch (err) {
      res.status(500).json({ message: "Failed to delete vehicle type" });
    }
  });

  app.get("/api/admin/taxi/drivers", requireAdmin, async (req, res) => {
    try {
      const drivers = await taxiStorage.getTaxiDrivers();
      res.json(drivers);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch drivers" });
    }
  });

  app.post("/api/admin/taxi/drivers", requireAdmin, async (req, res) => {
    try {
      const driver = await taxiStorage.createTaxiDriver(req.body);
      res.status(201).json(driver);
    } catch (err) {
      res.status(500).json({ message: "Failed to create driver" });
    }
  });

  app.patch("/api/admin/taxi/drivers/:id", requireAdmin, async (req, res) => {
    try {
      const updated = await taxiStorage.updateTaxiDriver(req.params.id, req.body);
      if (!updated) return res.status(404).json({ message: "Not found" });
      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: "Failed to update driver" });
    }
  });

  app.delete("/api/admin/taxi/drivers/:id", requireAdmin, async (req, res) => {
    try {
      await taxiStorage.deleteTaxiDriver(req.params.id);
      res.sendStatus(204);
    } catch (err) {
      res.status(500).json({ message: "Failed to delete driver" });
    }
  });

  app.get("/api/admin/taxi/rides", requireAdmin, async (req, res) => {
    try {
      const rides = await taxiStorage.getAllTaxiRides();
      res.json(rides);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch rides" });
    }
  });

  app.patch("/api/admin/taxi/rides/:id/assign", requireAdmin, async (req, res) => {
    try {
      const { driverId } = req.body;
      if (!driverId) {
        return res.status(400).json({ message: "driverId is required" });
      }
      const updated = await taxiStorage.assignTaxiDriver(req.params.id, driverId);
      if (!updated) return res.status(404).json({ message: "Ride or driver not found" });
      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: "Failed to assign driver" });
    }
  });

  app.patch("/api/admin/taxi/rides/:id/status", requireAdmin, async (req, res) => {
    try {
      const { status } = req.body;
      const updated = await taxiStorage.updateTaxiRideStatus(req.params.id, status);
      if (!updated) return res.status(404).json({ message: "Ride not found" });
      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: "Failed to update ride status" });
    }
  });

  app.get("/api/admin/taxi/stats", requireAdmin, async (req, res) => {
    try {
      const [rides, drivers, vehicleTypes] = await Promise.all([
        taxiStorage.getAllTaxiRides(),
        taxiStorage.getTaxiDrivers(),
        taxiStorage.getTaxiVehicleTypes(),
      ]);

      const totalRevenue = rides.reduce((sum, ride) => sum + Number(ride.fare || 0), 0);

      res.json({
        totalRides: rides.length,
        totalDrivers: drivers.length,
        totalVehicleTypes: vehicleTypes.length,
        totalRevenue: totalRevenue.toFixed(2),
      });
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch stats" });
    }
  });

  app.get("/api/admin/taxi/pricing-config", requireAdmin, async (_req, res) => {
    try {
      const config = await getTaxiSurgeConfig();
      res.json(config);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch pricing config" });
    }
  });

  app.patch("/api/admin/taxi/pricing-config", requireAdmin, async (req, res) => {
    try {
      const parsed = surgeConfigUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid pricing config" });
      }

      const config = await updateTaxiSurgeConfig(parsed.data);
      res.json(config);
    } catch (err) {
      res.status(500).json({ message: "Failed to update pricing config" });
    }
  });

  app.get("/api/admin/taxi/pricing-logs", requireAdmin, async (req, res) => {
    try {
      const limit = Number(req.query.limit ?? 50);
      const logs = await getTaxiPricingLogs(limit);
      res.json(logs);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch pricing logs" });
    }
  });
}
