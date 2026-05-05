import {
  TaxiVehicleType,
  TaxiDriver,
  TaxiRide,
  type InsertTaxiVehicleType,
  type InsertTaxiDriver,
  type InsertTaxiRide,
  generateId,
} from "@shared/schema";

export interface ITaxiStorage {
  getTaxiVehicleTypes(): Promise<any[]>;
  getTaxiVehicleType(id: string): Promise<any | undefined>;
  createTaxiVehicleType(vt: InsertTaxiVehicleType): Promise<any>;
  updateTaxiVehicleType(id: string, vt: Partial<InsertTaxiVehicleType>): Promise<any | undefined>;
  deleteTaxiVehicleType(id: string): Promise<void>;

  getTaxiDrivers(): Promise<any[]>;
  getTaxiDriver(id: string): Promise<any | undefined>;
  getTaxiDriverByUserId(userId: string): Promise<any | undefined>;
  createTaxiDriver(driver: InsertTaxiDriver): Promise<any>;
  updateTaxiDriver(id: string, driver: Partial<InsertTaxiDriver>): Promise<any | undefined>;
  deleteTaxiDriver(id: string): Promise<void>;
  toggleTaxiDriverOnline(userId: string, isOnline: boolean): Promise<any | undefined>;
  updateTaxiDriverLocation(userId: string, lat: number, lng: number): Promise<any | undefined>;
  setTaxiDriverBusy(driverId: string, isBusy: boolean): Promise<any | undefined>;
  findNearestAvailableTaxiDriver(
    pickup: { lat: number; lng: number },
    vehicleType?: string,
  ): Promise<any | undefined>;
  driverHasActiveRide(driverId: string, excludeRideId?: string): Promise<boolean>;
  getNearbyTaxiVehicles(
    center: { lat: number; lng: number },
    options?: { count?: number; type?: "car" | "bike" | "auto" },
  ): Promise<any[]>;

  getTaxiRides(userId: string): Promise<any[]>;
  getAllTaxiRides(): Promise<any[]>;
  getTaxiRide(id: string): Promise<any | undefined>;
  getDriverTaxiRides(driverId: string): Promise<any[]>;
  createTaxiRide(ride: InsertTaxiRide): Promise<any>;
  updateTaxiRideStatus(id: string, status: string): Promise<any | undefined>;
  updateTaxiRide(id: string, data: Partial<InsertTaxiRide>): Promise<any | undefined>;
  assignTaxiDriver(rideId: string, driverId: string): Promise<any | undefined>;
  assignTaxiDriverSnapshot(
    rideId: string,
    driver: { id: string; driverName: string; vehicleNumber: string; vehicleType: string },
  ): Promise<any | undefined>;
  rateTaxiRide(id: string, rating: number): Promise<any | undefined>;

  getTaxiDriverEarnings(driverId: string): Promise<string>;
  getTaxiDriverStats(driverId: string): Promise<{ totalRides: number; todayRides: number; earnings: string; rating: string }>;
}

type FleetVehicleType = "car" | "bike" | "auto";

type NearbyTaxiVehicle = {
  id: string;
  type: FleetVehicleType;
  lat: number;
  lng: number;
  heading: number;
  driverName: string;
  etaMin: number;
  vehicleType: string;
  vehicleNumber: string;
  distanceKm: number;
  rating: number;
};

type DemoFleetTemplate = {
  id: string;
  driverName: string;
  vehicleType: string;
  vehicleNumber: string;
  rating: number;
  type: FleetVehicleType;
  latOffset: number;
  lngOffset: number;
};

const ACTIVE_TAXI_RIDE_STATUSES = ["scheduled", "driver_assigned", "arriving", "in_ride"];

const DEMO_TAXI_FLEET: DemoFleetTemplate[] = [
  {
    id: "demo_driver_sedan_1",
    driverName: "Arjun Demo",
    vehicleType: "Sedan",
    vehicleNumber: "TN09 AB 1425",
    rating: 4.8,
    type: "car",
    latOffset: 0.0084,
    lngOffset: -0.0061,
  },
  {
    id: "demo_driver_bike_1",
    driverName: "Kiran Demo",
    vehicleType: "Bike Taxi",
    vehicleNumber: "TN10 BK 7712",
    rating: 4.7,
    type: "bike",
    latOffset: -0.0063,
    lngOffset: 0.0046,
  },
  {
    id: "demo_driver_auto_1",
    driverName: "Muthu Demo",
    vehicleType: "Auto",
    vehicleNumber: "TN07 AU 5634",
    rating: 4.6,
    type: "auto",
    latOffset: 0.0049,
    lngOffset: 0.0078,
  },
  {
    id: "demo_driver_suv_1",
    driverName: "Priya Demo",
    vehicleType: "SUV",
    vehicleNumber: "TN14 CX 9881",
    rating: 4.9,
    type: "car",
    latOffset: -0.0091,
    lngOffset: -0.0042,
  },
];

function normalizeFleetVehicleType(label?: string | null): FleetVehicleType {
  const normalized = label?.toLowerCase() ?? "";
  if (normalized.includes("bike") || normalized.includes("moto")) {
    return "bike";
  }
  if (normalized.includes("auto") || normalized.includes("rick")) {
    return "auto";
  }
  return "car";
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

function getBearing(from: { lat: number; lng: number }, to: { lat: number; lng: number }) {
  const radians = Math.atan2(to.lng - from.lng, to.lat - from.lat);
  return (radians * 180 / Math.PI + 360) % 360;
}

function getAnimatedSnapshot(baseLat: number, baseLng: number, seed: number) {
  const phase = (Date.now() / 4200) + (seed * 0.73);
  const nextPhase = phase + 0.18;
  const current = {
    lat: baseLat + (Math.sin(phase) * 0.00032),
    lng: baseLng + (Math.cos(phase * 1.08) * 0.00042),
  };
  const next = {
    lat: baseLat + (Math.sin(nextPhase) * 0.00032),
    lng: baseLng + (Math.cos(nextPhase * 1.08) * 0.00042),
  };

  return {
    ...current,
    heading: getBearing(current, next),
  };
}

function buildDemoTaxiVehicles(
  center: { lat: number; lng: number },
  count: number,
  requestedType?: FleetVehicleType,
): NearbyTaxiVehicle[] {
  return DEMO_TAXI_FLEET
    .filter((driver) => !requestedType || driver.type === requestedType)
    .map((driver, index) => {
      const animated = getAnimatedSnapshot(
        center.lat + driver.latOffset,
        center.lng + driver.lngOffset,
        index + 1,
      );
      const distanceKm = getDistanceKm(center, animated);

      return {
        id: driver.id,
        type: driver.type,
        lat: animated.lat,
        lng: animated.lng,
        heading: animated.heading,
        driverName: driver.driverName,
        etaMin: Math.max(2, Math.round((distanceKm * 4.2) + 1 + (index % 2))),
        vehicleType: driver.vehicleType,
        vehicleNumber: driver.vehicleNumber,
        distanceKm: Number(distanceKm.toFixed(2)),
        rating: driver.rating,
      } satisfies NearbyTaxiVehicle;
    })
    .sort((left, right) => left.distanceKm - right.distanceKm)
    .slice(0, count);
}


export class TaxiStorage implements ITaxiStorage {
  private generateOrderNumber(): string {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "TX";
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  async getTaxiVehicleTypes(): Promise<any[]> {
    try {
      return await TaxiVehicleType.find();
    } catch (error) {
      console.error("Error fetching taxi vehicle types:", error);
      return [];
    }
  }

  async getTaxiVehicleType(id: string): Promise<any | undefined> {
    try {
      return await TaxiVehicleType.findById(id);
    } catch (error) {
      console.error("Error fetching taxi vehicle type:", error);
      return undefined;
    }
  }

  async createTaxiVehicleType(vt: InsertTaxiVehicleType): Promise<any> {
    try {
      const newVT = new TaxiVehicleType({
        _id: generateId("vehicletype"),
        ...vt,
      });
      return await newVT.save();
    } catch (error) {
      console.error("Error creating taxi vehicle type:", error);
      throw error;
    }
  }

  async updateTaxiVehicleType(id: string, vt: Partial<InsertTaxiVehicleType>): Promise<any | undefined> {
    try {
      return await TaxiVehicleType.findByIdAndUpdate(id, vt, { new: true });
    } catch (error) {
      console.error("Error updating taxi vehicle type:", error);
      return undefined;
    }
  }

  async deleteTaxiVehicleType(id: string): Promise<void> {
    try {
      await TaxiVehicleType.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting taxi vehicle type:", error);
      throw error;
    }
  }

  async getTaxiDrivers(): Promise<any[]> {
    try {
      return await TaxiDriver.find();
    } catch (error) {
      console.error("Error fetching taxi drivers:", error);
      return [];
    }
  }

  async getTaxiDriver(id: string): Promise<any | undefined> {
    try {
      return await TaxiDriver.findById(id);
    } catch (error) {
      console.error("Error fetching taxi driver:", error);
      return undefined;
    }
  }

  async getTaxiDriverByUserId(userId: string): Promise<any | undefined> {
    try {
      return await TaxiDriver.findOne({ userId });
    } catch (error) {
      console.error("Error fetching taxi driver by user:", error);
      return undefined;
    }
  }

  async createTaxiDriver(driver: InsertTaxiDriver): Promise<any> {
    try {
      const newDriver = new TaxiDriver({
        _id: generateId("driver"),
        ...driver,
      });
      return await newDriver.save();
    } catch (error) {
      console.error("Error creating taxi driver:", error);
      throw error;
    }
  }

  async updateTaxiDriver(id: string, driver: Partial<InsertTaxiDriver>): Promise<any | undefined> {
    try {
      return await TaxiDriver.findByIdAndUpdate(id, driver, { new: true });
    } catch (error) {
      console.error("Error updating taxi driver:", error);
      return undefined;
    }
  }

  async deleteTaxiDriver(id: string): Promise<void> {
    try {
      await TaxiDriver.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting taxi driver:", error);
      throw error;
    }
  }

  async toggleTaxiDriverOnline(userId: string, isOnline: boolean): Promise<any | undefined> {
    try {
      return await TaxiDriver.findOneAndUpdate(
        { userId },
        { isActive: isOnline, ...(isOnline ? {} : { isBusy: false }) },
        { new: true },
      );
    } catch (error) {
      console.error("Error toggling taxi driver online:", error);
      return undefined;
    }
  }

  async updateTaxiDriverLocation(userId: string, lat: number, lng: number): Promise<any | undefined> {
    try {
      return await TaxiDriver.findOneAndUpdate(
        { userId },
        {
          currentLat: lat,
          currentLng: lng,
          updatedAt: new Date(),
        },
        { new: true },
      );
    } catch (error) {
      console.error("Error updating taxi driver location:", error);
      return undefined;
    }
  }

  async setTaxiDriverBusy(driverId: string, isBusy: boolean): Promise<any | undefined> {
    try {
      return await TaxiDriver.findByIdAndUpdate(driverId, { isBusy }, { new: true });
    } catch (error) {
      console.error("Error updating taxi driver busy state:", error);
      return undefined;
    }
  }

  async findNearestAvailableTaxiDriver(
    pickup: { lat: number; lng: number },
    vehicleType?: string,
  ): Promise<any | undefined> {
    try {
      const drivers = await TaxiDriver.find({
        isActive: true,
        isApproved: true,
        isBusy: false,
        currentLat: { $type: "number" },
        currentLng: { $type: "number" },
      }).lean();

      const requestedType = normalizeFleetVehicleType(vehicleType);

      const nearest = drivers
        .filter((driver) => normalizeFleetVehicleType(driver.vehicleType) === requestedType)
        .map((driver) => ({
          ...driver,
          distanceKm: getDistanceKm(pickup, {
            lat: Number(driver.currentLat),
            lng: Number(driver.currentLng),
          }),
        }))
        .sort((left, right) => left.distanceKm - right.distanceKm)[0];

      if (nearest) {
        return nearest;
      }

      return drivers
        .map((driver) => ({
          ...driver,
          distanceKm: getDistanceKm(pickup, {
            lat: Number(driver.currentLat),
            lng: Number(driver.currentLng),
          }),
        }))
        .sort((left, right) => left.distanceKm - right.distanceKm)[0];
    } catch (error) {
      console.error("Error finding nearest available taxi driver:", error);
      return undefined;
    }
  }

  async driverHasActiveRide(driverId: string, excludeRideId?: string): Promise<boolean> {
    try {
      const query: Record<string, unknown> = {
        driverId,
        status: { $in: ACTIVE_TAXI_RIDE_STATUSES },
      };

      if (excludeRideId) {
        query._id = { $ne: excludeRideId };
      }

      const existingRide = await TaxiRide.findOne(query).lean();
      return Boolean(existingRide);
    } catch (error) {
      console.error("Error checking active taxi rides for driver:", error);
      return false;
    }
  }

  async getNearbyTaxiVehicles(
    center: { lat: number; lng: number },
    options?: { count?: number; type?: FleetVehicleType },
  ): Promise<NearbyTaxiVehicle[]> {
    const count = Math.min(Math.max(options?.count ?? 8, 1), 20);

    try {
      const activeDrivers = await TaxiDriver.find({
        isActive: true,
        isApproved: true,
        isBusy: false,
        currentLat: { $type: "number" },
        currentLng: { $type: "number" },
      }).lean();

      const liveVehicles = activeDrivers
        .map((driver, index) => {
        const baseLat = Number(driver.currentLat);
        const baseLng = Number(driver.currentLng);
        if (!Number.isFinite(baseLat) || !Number.isFinite(baseLng)) {
          return null;
        }

        const animated = getAnimatedSnapshot(baseLat, baseLng, index + 1);
        const type = normalizeFleetVehicleType(driver.vehicleType);
        const distanceKm = getDistanceKm(center, animated);

        return {
          id: driver._id,
          type,
          lat: animated.lat,
          lng: animated.lng,
          heading: animated.heading,
          driverName: driver.name,
          etaMin: Math.max(2, Math.round((distanceKm * 4.5) + (index % 3))),
          vehicleType: driver.vehicleType,
          vehicleNumber: driver.vehicleNumber,
          distanceKm: Number(distanceKm.toFixed(2)),
          rating: Number((driver.rating || 4.6).toFixed(1)),
        } satisfies NearbyTaxiVehicle;
      })
        .filter((vehicle): vehicle is NearbyTaxiVehicle => Boolean(vehicle))
        .filter((vehicle) => !options?.type || vehicle.type === options.type)
        .sort((left, right) => left.distanceKm - right.distanceKm)
        .slice(0, count);

      if (liveVehicles.length > 0) {
        return liveVehicles;
      }

      // Keep the local testing flow usable when no approved live drivers are publishing GPS.
      if (process.env.NODE_ENV !== "production") {
        return buildDemoTaxiVehicles(center, count, options?.type);
      }

      return [];
    } catch (error) {
      console.error("Error fetching nearby taxi vehicles:", error);
      return [];
    }
  }

  async getTaxiRides(userId: string): Promise<any[]> {
    try {
      return await TaxiRide.find({ userId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching user taxi rides:", error);
      return [];
    }
  }

  async getAllTaxiRides(): Promise<any[]> {
    try {
      return await TaxiRide.find().sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching all taxi rides:", error);
      return [];
    }
  }

  async getTaxiRide(id: string): Promise<any | undefined> {
    try {
      return await TaxiRide.findById(id);
    } catch (error) {
      console.error("Error fetching taxi ride:", error);
      return undefined;
    }
  }

  async getDriverTaxiRides(driverId: string): Promise<any[]> {
    try {
      return await TaxiRide.find({ driverId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching driver taxi rides:", error);
      return [];
    }
  }

  async createTaxiRide(ride: InsertTaxiRide): Promise<any> {
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const orderNumber = this.generateOrderNumber();
          const newRide = new TaxiRide({
            _id: generateId("ride"),
            orderNumber,
            ...ride,
          });
          return await newRide.save();
        } catch (err: any) {
          if (err.code === 11000 && attempt < 4) continue;
          throw err;
        }
      }
    } catch (error) {
      console.error("Error creating taxi ride:", error);
      throw error;
    }
  }

  async updateTaxiRideStatus(id: string, status: string): Promise<any | undefined> {
    try {
      return await TaxiRide.findByIdAndUpdate(id, { status }, { new: true });
    } catch (error) {
      console.error("Error updating taxi ride status:", error);
      return undefined;
    }
  }

  async updateTaxiRide(id: string, data: Partial<InsertTaxiRide>): Promise<any | undefined> {
    try {
      return await TaxiRide.findByIdAndUpdate(id, data, { new: true });
    } catch (error) {
      console.error("Error updating taxi ride:", error);
      return undefined;
    }
  }

  async assignTaxiDriver(rideId: string, driverId: string): Promise<any | undefined> {
    try {
      const driver = await this.getTaxiDriver(driverId);
      if (!driver) return undefined;

      await this.setTaxiDriverBusy(driverId, true);

      return await TaxiRide.findByIdAndUpdate(
        rideId,
        {
          driverId,
          driverName: driver.name,
          driverPhone: driver.phone,
          vehicleNumber: driver.vehicleNumber,
          status: "driver_assigned",
          assignedAt: new Date(),
        },
        { new: true }
      );
    } catch (error) {
      console.error("Error assigning taxi driver:", error);
      return undefined;
    }
  }

  async assignTaxiDriverSnapshot(
    rideId: string,
    driver: { id: string; driverName: string; vehicleNumber: string; vehicleType: string },
  ): Promise<any | undefined> {
    try {
      await this.setTaxiDriverBusy(driver.id, true);

      return await TaxiRide.findByIdAndUpdate(
        rideId,
        {
          driverId: driver.id,
          driverName: driver.driverName,
          vehicleNumber: driver.vehicleNumber,
          vehicleType: driver.vehicleType,
          status: "driver_assigned",
          assignedAt: new Date(),
        },
        { new: true },
      );
    } catch (error) {
      console.error("Error assigning taxi driver snapshot:", error);
      return undefined;
    }
  }

  async rateTaxiRide(id: string, rating: number): Promise<any | undefined> {
    try {
      return await TaxiRide.findByIdAndUpdate(id, { rating }, { new: true });
    } catch (error) {
      console.error("Error rating taxi ride:", error);
      return undefined;
    }
  }

  async getTaxiDriverEarnings(driverId: string): Promise<string> {
    try {
      const rides = await TaxiRide.find({ driverId, status: "completed" });
      const total = rides.reduce((sum, ride) => sum + (ride.fare || 0), 0);
      return total.toString();
    } catch (error) {
      console.error("Error fetching taxi driver earnings:", error);
      return "0";
    }
  }

  async getTaxiDriverStats(driverId: string): Promise<{ totalRides: number; todayRides: number; earnings: string; rating: string }> {
    try {
      const allRides = await TaxiRide.find({ driverId, status: "completed" });
      const totalRides = allRides.length;

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayRides = allRides.filter(ride => new Date(ride.createdAt) >= today).length;

      const earnings = allRides.reduce((sum, ride) => sum + (ride.fare || 0), 0).toString();

      const driver = await this.getTaxiDriver(driverId);

      return {
        totalRides,
        todayRides,
        earnings,
        rating: (driver?.rating || 4.5).toString(),
      };
    } catch (error) {
      console.error("Error fetching taxi driver stats:", error);
      return { totalRides: 0, todayRides: 0, earnings: "0", rating: "0" };
    }
  }
}

export const taxiStorage = new TaxiStorage();
