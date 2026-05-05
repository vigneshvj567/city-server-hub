import {
  MovingVehicleType,
  MovingDriver,
  MovingBooking,
  type InsertMovingVehicleType,
  type InsertMovingDriver,
  type InsertMovingBooking,
  generateId,
} from "@shared/schema";

export interface IMovingStorage {
  getVehicleTypes(): Promise<any[]>;
  getVehicleType(id: string): Promise<any | undefined>;
  createVehicleType(vehicleType: InsertMovingVehicleType): Promise<any>;
  updateVehicleType(id: string, vehicleType: Partial<InsertMovingVehicleType>): Promise<any | undefined>;
  deleteVehicleType(id: string): Promise<void>;

  getDrivers(): Promise<any[]>;
  getDriver(id: string): Promise<any | undefined>;
  getDriverByUserId(userId: string): Promise<any | undefined>;
  createDriver(driver: InsertMovingDriver): Promise<any>;
  updateDriver(id: string, driver: Partial<InsertMovingDriver>): Promise<any | undefined>;
  deleteDriver(id: string): Promise<void>;
  toggleDriverAvailability(userId: string): Promise<any | undefined>;

  getBookings(): Promise<any[]>;
  getBooking(id: string): Promise<any | undefined>;
  getUserBookings(userId: string): Promise<any[]>;
  getDriverBookings(driverId: string): Promise<any[]>;
  createBooking(booking: InsertMovingBooking): Promise<any>;
  updateBookingStatus(id: string, status: string): Promise<any | undefined>;
  assignDriver(bookingId: string, driverId: string): Promise<any | undefined>;
  cancelBooking(id: string, userId: string): Promise<any | undefined>;
  estimatePrice(vehicleTypeId: string, distanceKm: number, helpersCount: number): Promise<{ estimatedPrice: string }>;
}

export class MovingStorage implements IMovingStorage {
  private generateOrderNumber(): string {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "MV";
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  async getVehicleTypes(): Promise<any[]> {
    try {
      return await MovingVehicleType.find();
    } catch (error) {
      console.error("Error fetching vehicle types:", error);
      return [];
    }
  }

  async getVehicleType(id: string): Promise<any | undefined> {
    try {
      return await MovingVehicleType.findById(id);
    } catch (error) {
      console.error("Error fetching vehicle type:", error);
      return undefined;
    }
  }

  async createVehicleType(vehicleType: InsertMovingVehicleType): Promise<any> {
    try {
      const newVT = new MovingVehicleType({
        _id: generateId("vehicletype"),
        ...vehicleType,
      });
      return await newVT.save();
    } catch (error) {
      console.error("Error creating vehicle type:", error);
      throw error;
    }
  }

  async updateVehicleType(id: string, vehicleType: Partial<InsertMovingVehicleType>): Promise<any | undefined> {
    try {
      return await MovingVehicleType.findByIdAndUpdate(id, vehicleType, { new: true });
    } catch (error) {
      console.error("Error updating vehicle type:", error);
      return undefined;
    }
  }

  async deleteVehicleType(id: string): Promise<void> {
    try {
      await MovingVehicleType.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting vehicle type:", error);
      throw error;
    }
  }

  async getDrivers(): Promise<any[]> {
    try {
      return await MovingDriver.find({ isAvailable: true });
    } catch (error) {
      console.error("Error fetching drivers:", error);
      return [];
    }
  }

  async getDriver(id: string): Promise<any | undefined> {
    try {
      return await MovingDriver.findById(id);
    } catch (error) {
      console.error("Error fetching driver:", error);
      return undefined;
    }
  }

  async getDriverByUserId(userId: string): Promise<any | undefined> {
    try {
      return await MovingDriver.findOne({ userId });
    } catch (error) {
      console.error("Error fetching driver by user:", error);
      return undefined;
    }
  }

  async createDriver(driver: InsertMovingDriver): Promise<any> {
    try {
      const newDriver = new MovingDriver({
        _id: generateId("driver"),
        ...driver,
      });
      return await newDriver.save();
    } catch (error) {
      console.error("Error creating driver:", error);
      throw error;
    }
  }

  async updateDriver(id: string, driver: Partial<InsertMovingDriver>): Promise<any | undefined> {
    try {
      return await MovingDriver.findByIdAndUpdate(id, driver, { new: true });
    } catch (error) {
      console.error("Error updating driver:", error);
      return undefined;
    }
  }

  async deleteDriver(id: string): Promise<void> {
    try {
      await MovingDriver.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting driver:", error);
      throw error;
    }
  }

  async toggleDriverAvailability(userId: string): Promise<any | undefined> {
    try {
      const driver = await this.getDriverByUserId(userId);
      if (!driver) return undefined;
      const newAvailability = !driver.isAvailable;
      return await MovingDriver.findByIdAndUpdate(driver._id, { isAvailable: newAvailability }, { new: true });
    } catch (error) {
      console.error("Error toggling driver availability:", error);
      return undefined;
    }
  }

  async getBookings(): Promise<any[]> {
    try {
      return await MovingBooking.find().sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching bookings:", error);
      return [];
    }
  }

  async getBooking(id: string): Promise<any | undefined> {
    try {
      return await MovingBooking.findById(id);
    } catch (error) {
      console.error("Error fetching booking:", error);
      return undefined;
    }
  }

  async getUserBookings(userId: string): Promise<any[]> {
    try {
      return await MovingBooking.find({ userId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching user bookings:", error);
      return [];
    }
  }

  async getDriverBookings(driverId: string): Promise<any[]> {
    try {
      return await MovingBooking.find({ driverId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching driver bookings:", error);
      return [];
    }
  }

  async createBooking(booking: InsertMovingBooking): Promise<any> {
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const orderNumber = this.generateOrderNumber();
          const newBooking = new MovingBooking({
            _id: generateId("booking"),
            orderNumber,
            ...booking,
          });
          return await newBooking.save();
        } catch (err: any) {
          if (err.code === 11000 && attempt < 4) continue;
          throw err;
        }
      }
    } catch (error) {
      console.error("Error creating booking:", error);
      throw error;
    }
  }

  async updateBookingStatus(id: string, status: string): Promise<any | undefined> {
    try {
      return await MovingBooking.findByIdAndUpdate(id, { status }, { new: true });
    } catch (error) {
      console.error("Error updating booking status:", error);
      return undefined;
    }
  }

  async assignDriver(bookingId: string, driverId: string): Promise<any | undefined> {
    try {
      return await MovingBooking.findByIdAndUpdate(
        bookingId,
        { driverId, status: "confirmed" },
        { new: true }
      );
    } catch (error) {
      console.error("Error assigning driver:", error);
      return undefined;
    }
  }

  async cancelBooking(id: string, userId: string): Promise<any | undefined> {
    try {
      const booking = await MovingBooking.findOne({ _id: id, userId });
      if (!booking) return undefined;
      return await MovingBooking.findByIdAndUpdate(id, { status: "cancelled" }, { new: true });
    } catch (error) {
      console.error("Error cancelling booking:", error);
      return undefined;
    }
  }

  async estimatePrice(vehicleTypeId: string, distanceKm: number, helpersCount: number): Promise<{ estimatedPrice: string }> {
    try {
      const vt = await this.getVehicleType(vehicleTypeId);
      if (!vt) throw new Error("Vehicle type not found");
      const base = vt.baseFare || 0;
      const perKm = vt.pricePerKm || 0;
      const helperCost = helpersCount * 200; // 200 per helper
      const total = base + (perKm * distanceKm) + helperCost;
      return { estimatedPrice: total.toFixed(2) };
    } catch (error) {
      console.error("Error estimating price:", error);
      throw error;
    }
  }
}

export const movingStorage = new MovingStorage();
