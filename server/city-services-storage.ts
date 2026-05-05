import {
  CityServiceCategory,
  CityService,
  CityServiceProvider,
  CityServiceBooking,
  type InsertCityServiceCategory,
  type InsertCityService,
  type InsertCityServiceProvider,
  type InsertCityServiceBooking,
  generateId,
} from "@shared/schema";

export interface ICityServicesStorage {
  getServiceCategories(): Promise<any[]>;
  getServiceCategory(id: string): Promise<any | undefined>;
  getAllServiceCategories(): Promise<any[]>;
  createServiceCategory(category: InsertCityServiceCategory): Promise<any>;
  updateServiceCategory(id: string, category: Partial<InsertCityServiceCategory>): Promise<any | undefined>;
  deleteServiceCategory(id: string): Promise<void>;

  getCityServices(filters?: { categoryId?: string; search?: string }): Promise<any[]>;
  getCityService(id: string): Promise<any | undefined>;
  getAllCityServices(): Promise<any[]>;
  createCityService(service: InsertCityService): Promise<any>;
  updateCityService(id: string, service: Partial<InsertCityService>): Promise<any | undefined>;
  deleteCityService(id: string): Promise<void>;

  getProviders(): Promise<any[]>;
  getProvider(id: string): Promise<any | undefined>;
  getProviderByUserId(userId: string): Promise<any | undefined>;
  createProvider(provider: InsertCityServiceProvider): Promise<any>;
  updateProvider(id: string, provider: Partial<InsertCityServiceProvider>): Promise<any | undefined>;
  deleteProvider(id: string): Promise<void>;

  getBookings(userId: string): Promise<any[]>;
  getProviderBookings(providerId: string): Promise<any[]>;
  getAllBookings(): Promise<any[]>;
  getBooking(id: string): Promise<any | undefined>;
  createBooking(booking: InsertCityServiceBooking): Promise<any>;
  updateBookingStatus(id: string, status: string): Promise<any | undefined>;
  rateBooking(id: string, rating: number): Promise<any | undefined>;
  assignProvider(bookingId: string, providerId: string): Promise<any | undefined>;
}

export class CityServicesStorage implements ICityServicesStorage {
  private generateOrderNumber(): string {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "CS";
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  async getServiceCategories(): Promise<any[]> {
    try {
      return await CityServiceCategory.find();
    } catch (error) {
      console.error("Error fetching service categories:", error);
      return [];
    }
  }

  async getServiceCategory(id: string): Promise<any | undefined> {
    try {
      return await CityServiceCategory.findById(id);
    } catch (error) {
      console.error("Error fetching service category:", error);
      return undefined;
    }
  }

  async getAllServiceCategories(): Promise<any[]> {
    try {
      return await CityServiceCategory.find();
    } catch (error) {
      console.error("Error fetching all service categories:", error);
      return [];
    }
  }

  async createServiceCategory(category: InsertCityServiceCategory): Promise<any> {
    try {
      const newCategory = new CityServiceCategory({
        _id: generateId("category"),
        ...category,
      });
      return await newCategory.save();
    } catch (error) {
      console.error("Error creating service category:", error);
      throw error;
    }
  }

  async updateServiceCategory(id: string, category: Partial<InsertCityServiceCategory>): Promise<any | undefined> {
    try {
      return await CityServiceCategory.findByIdAndUpdate(id, category, { new: true });
    } catch (error) {
      console.error("Error updating service category:", error);
      return undefined;
    }
  }

  async deleteServiceCategory(id: string): Promise<void> {
    try {
      await CityService.deleteMany({ categoryId: id });
      await CityServiceCategory.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting service category:", error);
      throw error;
    }
  }

  async getCityServices(filters?: { categoryId?: string; search?: string }): Promise<any[]> {
    try {
      const query: any = { isActive: true };

      if (filters?.categoryId) {
        query.categoryId = filters.categoryId;
      }

      if (filters?.search) {
        query.name = { $regex: filters.search, $options: "i" };
      }

      return await CityService.find(query);
    } catch (error) {
      console.error("Error fetching city services:", error);
      return [];
    }
  }

  async getCityService(id: string): Promise<any | undefined> {
    try {
      return await CityService.findById(id);
    } catch (error) {
      console.error("Error fetching city service:", error);
      return undefined;
    }
  }

  async getAllCityServices(): Promise<any[]> {
    try {
      return await CityService.find();
    } catch (error) {
      console.error("Error fetching all city services:", error);
      return [];
    }
  }

  async createCityService(service: InsertCityService): Promise<any> {
    try {
      const newService = new CityService({
        _id: generateId("service"),
        ...service,
      });
      return await newService.save();
    } catch (error) {
      console.error("Error creating city service:", error);
      throw error;
    }
  }

  async updateCityService(id: string, service: Partial<InsertCityService>): Promise<any | undefined> {
    try {
      return await CityService.findByIdAndUpdate(id, service, { new: true });
    } catch (error) {
      console.error("Error updating city service:", error);
      return undefined;
    }
  }

  async deleteCityService(id: string): Promise<void> {
    try {
      await CityService.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting city service:", error);
      throw error;
    }
  }

  async getProviders(): Promise<any[]> {
    try {
      return await CityServiceProvider.find({ isAvailable: true });
    } catch (error) {
      console.error("Error fetching service providers:", error);
      return [];
    }
  }

  async getProvider(id: string): Promise<any | undefined> {
    try {
      return await CityServiceProvider.findById(id);
    } catch (error) {
      console.error("Error fetching service provider:", error);
      return undefined;
    }
  }

  async getProviderByUserId(userId: string): Promise<any | undefined> {
    try {
      return await CityServiceProvider.findOne({ userId });
    } catch (error) {
      console.error("Error fetching service provider by user:", error);
      return undefined;
    }
  }

  async createProvider(provider: InsertCityServiceProvider): Promise<any> {
    try {
      const newProvider = new CityServiceProvider({
        _id: generateId("provider"),
        ...provider,
      });
      return await newProvider.save();
    } catch (error) {
      console.error("Error creating service provider:", error);
      throw error;
    }
  }

  async updateProvider(id: string, provider: Partial<InsertCityServiceProvider>): Promise<any | undefined> {
    try {
      return await CityServiceProvider.findByIdAndUpdate(id, provider, { new: true });
    } catch (error) {
      console.error("Error updating service provider:", error);
      return undefined;
    }
  }

  async deleteProvider(id: string): Promise<void> {
    try {
      await CityServiceProvider.findByIdAndDelete(id);
    } catch (error) {
      console.error("Error deleting service provider:", error);
      throw error;
    }
  }

  async getBookings(userId: string): Promise<any[]> {
    try {
      return await CityServiceBooking.find({ userId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching user bookings:", error);
      return [];
    }
  }

  async getProviderBookings(providerId: string): Promise<any[]> {
    try {
      return await CityServiceBooking.find({ providerId }).sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching provider bookings:", error);
      return [];
    }
  }

  async getAllBookings(): Promise<any[]> {
    try {
      return await CityServiceBooking.find().sort({ createdAt: -1 });
    } catch (error) {
      console.error("Error fetching all bookings:", error);
      return [];
    }
  }

  async getBooking(id: string): Promise<any | undefined> {
    try {
      return await CityServiceBooking.findById(id);
    } catch (error) {
      console.error("Error fetching booking:", error);
      return undefined;
    }
  }

  async createBooking(booking: InsertCityServiceBooking): Promise<any> {
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const orderNumber = this.generateOrderNumber();
          const newBooking = new CityServiceBooking({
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
      return await CityServiceBooking.findByIdAndUpdate(id, { status }, { new: true });
    } catch (error) {
      console.error("Error updating booking status:", error);
      return undefined;
    }
  }

  async rateBooking(id: string, rating: number): Promise<any | undefined> {
    try {
      return await CityServiceBooking.findByIdAndUpdate(id, { rating }, { new: true });
    } catch (error) {
      console.error("Error rating booking:", error);
      return undefined;
    }
  }

  async assignProvider(bookingId: string, providerId: string): Promise<any | undefined> {
    try {
      return await CityServiceBooking.findByIdAndUpdate(
        bookingId,
        { providerId, status: "provider_assigned" },
        { new: true }
      );
    } catch (error) {
      console.error("Error assigning provider:", error);
      return undefined;
    }
  }
}

export const cityServicesStorage = new CityServicesStorage();
