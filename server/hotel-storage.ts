import {
  Hotel,
  HotelRoom,
  HotelBooking,
  User,
  type InsertHotel,
  type InsertHotelRoom,
  type InsertHotelBooking,
  generateId,
} from "@shared/schema";

export interface IHotelStorage {
  getHotels(filters?: { city?: string; stars?: number; minPrice?: number; maxPrice?: number; search?: string; amenities?: string[]; propertyTypes?: string[] }): Promise<any[]>;
  getHotel(id: string): Promise<any | undefined>;
  createHotel(hotel: InsertHotel): Promise<any>;
  updateHotel(id: string, hotel: Partial<InsertHotel>): Promise<any | undefined>;
  deleteHotel(id: string): Promise<void>;
  getAllHotels(): Promise<any[]>;
  getHotelsByManager(managerId: string): Promise<any[]>;

  getHotelRooms(hotelId: string): Promise<any[]>;
  getHotelRoom(id: string): Promise<any | undefined>;
  createHotelRoom(room: InsertHotelRoom): Promise<any>;
  updateHotelRoom(id: string, room: Partial<InsertHotelRoom>): Promise<any | undefined>;
  deleteHotelRoom(id: string): Promise<void>;

  getHotelBookings(hotelId: string): Promise<any[]>;
  getUserHotelBookings(userId: string): Promise<(any & { hotelName?: string; roomName?: string })[]>;
  getHotelBooking(id: string): Promise<any | undefined>;
  createHotelBooking(booking: InsertHotelBooking): Promise<any>;
  updateHotelBookingStatus(id: string, status: string): Promise<any | undefined>;
  getAllHotelBookings(): Promise<(any & { hotelName?: string; roomName?: string; guestUsername?: string })[]>;
}

export class HotelStorage implements IHotelStorage {
  private generateOrderNumber(): string {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "HB";
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  async getHotels(filters?: { city?: string; stars?: number; minPrice?: number; maxPrice?: number; search?: string; amenities?: string[]; propertyTypes?: string[] }): Promise<any[]> {
    try {
      const query: any = { isActive: true };

      if (filters?.city) {
        query.city = { $regex: filters.city, $options: "i" };
      }

      if (filters?.search) {
        query.$or = [
          { name: { $regex: filters.search, $options: "i" } },
          { city: { $regex: filters.search, $options: "i" } },
          { address: { $regex: filters.search, $options: "i" } },
          { propertyType: { $regex: filters.search, $options: "i" } },
        ];
      }

      if (filters?.stars) {
        query.starRating = filters.stars;
      }

      if (filters?.amenities && filters.amenities.length > 0) {
        query.amenities = { $all: filters.amenities };
      }

      if (filters?.propertyTypes && filters.propertyTypes.length > 0) {
        query.propertyType = { $in: filters.propertyTypes };
      }

      let hotels = await Hotel.find(query).sort({ rating: -1 });

      if (filters?.minPrice || filters?.maxPrice) {
        hotels = hotels.filter((h) => {
          // Filter by price range if needed based on room prices
          return true; // Simplified for now
        });
      }

      return hotels;
    } catch (error) {
      console.error("Error fetching hotels:", error);
      return [];
    }
  }

  async getHotel(id: string): Promise<any | undefined> {
    try {
      return await Hotel.findById(id);
    } catch (error) {
      console.error("Error fetching hotel:", error);
      return undefined;
    }
  }

  async createHotel(hotel: InsertHotel): Promise<any> {
    try {
      const newHotel = new Hotel({
        _id: generateId("hotel"),
        ...hotel,
      });
      return await newHotel.save();
    } catch (error) {
      console.error("Error creating hotel:", error);
      throw error;
    }
  }

  async updateHotel(id: string, hotel: Partial<InsertHotel>): Promise<any | undefined> {
    try {
      return await Hotel.findByIdAndUpdate(id, hotel, { new: true });
    } catch (error) {
      console.error("Error updating hotel:", error);
      return undefined;
    }
  }

  async deleteHotel(id: string): Promise<void> {
    try {
      await HotelRoom.deleteMany({ hotelId: id });
      await HotelBooking.deleteMany({ hotelId: id });
      await Hotel.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting hotel:", error);
      throw error;
    }
  }

  async getAllHotels(): Promise<any[]> {
    try {
      return await Hotel.find().sort({ rating: -1 });
    } catch (error) {
      console.error("Error fetching all hotels:", error);
      return [];
    }
  }

  async getHotelsByManager(managerId: string): Promise<any[]> {
    try {
      return await Hotel.find({ managerId });
    } catch (error) {
      console.error("Error fetching hotels by manager:", error);
      return [];
    }
  }

  async getHotelRooms(hotelId: string): Promise<any[]> {
    try {
      return await HotelRoom.find({ hotelId, isAvailable: true });
    } catch (error) {
      console.error("Error fetching hotel rooms:", error);
      return [];
    }
  }

  async getHotelRoom(id: string): Promise<any | undefined> {
    try {
      return await HotelRoom.findById(id);
    } catch (error) {
      console.error("Error fetching hotel room:", error);
      return undefined;
    }
  }

  async createHotelRoom(room: InsertHotelRoom): Promise<any> {
    try {
      const newRoom = new HotelRoom({
        _id: generateId("room"),
        ...room,
      });
      return await newRoom.save();
    } catch (error) {
      console.error("Error creating hotel room:", error);
      throw error;
    }
  }

  async updateHotelRoom(id: string, room: Partial<InsertHotelRoom>): Promise<any | undefined> {
    try {
      return await HotelRoom.findByIdAndUpdate(id, room, { new: true });
    } catch (error) {
      console.error("Error updating hotel room:", error);
      return undefined;
    }
  }

  async deleteHotelRoom(id: string): Promise<void> {
    try {
      await HotelRoom.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting hotel room:", error);
      throw error;
    }
  }

  async getHotelBookings(hotelId: string): Promise<any[]> {
    try {
      return await HotelBooking.find({ hotelId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching hotel bookings:", error);
      return [];
    }
  }

  async getUserHotelBookings(userId: string): Promise<(any & { hotelName?: string; roomName?: string })[]> {
    try {
      const bookings = await HotelBooking.find({ userId })
        .populate("hotelId")
        .populate("roomId")
        .sort({ createdAt: -1 });

      return bookings.map((booking) => ({
        ...booking.toObject(),
        hotelName: (booking.hotelId as any)?.name || undefined,
        roomName: (booking.roomId as any)?.roomType || undefined,
      }));
    } catch (error) {
      console.error("Error fetching user hotel bookings:", error);
      return [];
    }
  }

  async getHotelBooking(id: string): Promise<any | undefined> {
    try {
      return await HotelBooking.findById(id);
    } catch (error) {
      console.error("Error fetching hotel booking:", error);
      return undefined;
    }
  }

  async createHotelBooking(booking: InsertHotelBooking): Promise<any> {
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const orderNumber = this.generateOrderNumber();
          const newBooking = new HotelBooking({
            _id: generateId("booking"),
            orderNumber,
            ...booking,
          });
          const created = await newBooking.save();
          return created;
        } catch (err: any) {
          if (err.code === 11000 && attempt < 4) continue;
          throw err;
        }
      }
    } catch (error) {
      console.error("Error creating hotel booking:", error);
      throw error;
    }
  }

  async updateHotelBookingStatus(id: string, status: string): Promise<any | undefined> {
    try {
      return await HotelBooking.findByIdAndUpdate(id, { status }, { new: true });
    } catch (error) {
      console.error("Error updating hotel booking status:", error);
      return undefined;
    }
  }

  async getAllHotelBookings(): Promise<(any & { hotelName?: string; roomName?: string; guestUsername?: string })[]> {
    try {
      const bookings = await HotelBooking.find()
        .populate("hotelId")
        .populate("roomId")
        .populate("userId", "username")
        .sort({ createdAt: -1 });

      return bookings.map((booking) => ({
        ...booking.toObject(),
        hotelName: (booking.hotelId as any)?.name || undefined,
        roomName: (booking.roomId as any)?.roomType || undefined,
        guestUsername: (booking.userId as any)?.username || undefined,
      }));
    } catch (error) {
      console.error("Error fetching all hotel bookings:", error);
      return [];
    }
  }
}

export const hotelStorage = new HotelStorage();
