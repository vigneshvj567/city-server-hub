import {
  User,
  Category,
  Product,
  CartItem,
  WishlistItem,
  Order,
  Banner,
  Service,
  Address,
  DeliveryHub,
  CategoryAd,
  SupportTicket,
  TicketMessage,
  VendorApplication,
  EcomCategory,
  EcomProduct,
  EcomReview,
  EcomCartItem,
  EcomWishlistItem,
  EcomOrder,
  SellerProfile,
  FoodRestaurant,
  FoodMenuItem,
  FoodOrder,
  TaxiVehicleType,
  TaxiDriver,
  TaxiRide,
  Hotel,
  HotelRoom,
  HotelBooking,
  MovingVehicleType,
  MovingDriver,
  MovingBooking,
  CityServiceCategory,
  CityService,
  CityServiceProvider,
  CityServiceBooking,
  type InsertUser,
  type InsertCategory,
  type InsertProduct,
  type InsertCartItem,
  type InsertWishlistItem,
  type InsertOrder,
  type InsertBanner,
  type InsertService,
  type InsertAddress,
  type InsertDeliveryHub,
  type InsertCategoryAd,
  type InsertSupportTicket,
  type InsertTicketMessage,
  type InsertVendorApplication,
  type InsertEcomCategory,
  type InsertEcomProduct,
  type InsertEcomReview,
  type InsertEcomCartItem,
  type InsertEcomWishlistItem,
  type InsertEcomOrder,
  type InsertSellerProfile,
  type InsertFoodRestaurant,
  type InsertFoodMenuItem,
  type InsertFoodOrder,
  type InsertTaxiVehicleType,
  type InsertTaxiDriver,
  type InsertTaxiRide,
  type InsertHotel,
  type InsertHotelRoom,
  type InsertHotelBooking,
  type InsertMovingVehicleType,
  type InsertMovingDriver,
  type InsertMovingBooking,
  type InsertCityServiceCategory,
  type InsertCityService,
  type InsertCityServiceProvider,
  type InsertCityServiceBooking,
  generateId,
} from "@shared/schema";
import { mergeUniqueSuggestions, rankSuggestedProducts } from "./product-suggestions";

type CheckoutOrderItem = {
  productId: string;
  name: string;
  price: number | string;
  quantity: number;
  unit?: string | null;
};

type CheckoutEcomOrderItem = {
  productId: string;
  vendorId?: string | null;
  name: string;
  price: number | string;
  quantity: number;
  selectedVariant?: string;
  variant?: string;
};

function toPositiveNumber(value: unknown) {
  const numericValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : 0;
}

function normalizeCheckoutPaymentMethod(value: unknown): string {
  return value === "razorpay" || value === "online" || value === "cash" || value === "card" || value === "wallet" || value === "upi"
    ? String(value)
    : "cod";
}

function buildProductWritePayload(product: Partial<InsertProduct>) {
  const payload: Record<string, unknown> = {
    ...product,
    lastUpdated: product.lastUpdated ?? new Date(),
  };

  const basePrice = product.basePrice ?? product.originalPrice ?? product.price;
  if (basePrice !== undefined) {
    payload.basePrice = basePrice;
  }

  const currentStock = product.currentStock ?? product.stock;
  if (currentStock !== undefined) {
    payload.currentStock = currentStock;
    payload.stock = currentStock;
  }

  if (product.demandCount !== undefined) {
    payload.demandCount = product.demandCount;
  }

  return payload;
}

/**
 * Storage interface defining all database operations
 */
export interface IStorage {
  // ==================== USERS ====================
  getUser(id: string): Promise<any | undefined>;
  getUserByUsername(username: string): Promise<any | undefined>;
  getUserByPhone(phone: string): Promise<any | undefined>;
  createUser(user: InsertUser): Promise<any>;
  updateUserProfile(
    id: string,
    data: { name?: string; email?: string; phone?: string }
  ): Promise<any | undefined>;
  updateUserPassword(id: string, password: string): Promise<void>;
  updateUserLoginPin(id: string, loginPin: string): Promise<void>;

  // ==================== CATEGORIES ====================
  getCategories(): Promise<any[]>;
  getAllCategories(): Promise<any[]>;
  getCategory(id: string): Promise<any | undefined>;
  createCategory(category: InsertCategory): Promise<any>;
  updateCategory(
    id: string,
    category: Partial<InsertCategory>
  ): Promise<any | undefined>;
  deleteCategory(id: string): Promise<void>;

  // ==================== PRODUCTS ====================
  getProducts(): Promise<any[]>;
  getAllProducts(): Promise<any[]>;
  getProduct(id: string): Promise<any | undefined>;
  getProductsByCategory(categoryId: string): Promise<any[]>;
  getProductSuggestions(id: string, limit?: number): Promise<any[]>;
  createProduct(product: InsertProduct): Promise<any>;
  updateProduct(
    id: string,
    product: Partial<InsertProduct>
  ): Promise<any | undefined>;
  incrementProductDemand(id: string, amount?: number): Promise<any | undefined>;
  deleteProduct(id: string): Promise<void>;

  // ==================== CART ====================
  getCartItems(userId: string): Promise<any[]>;
  addToCart(item: InsertCartItem): Promise<any>;
  updateCartItem(id: string, quantity: number): Promise<any | undefined>;
  updateCartItemForUser(
    id: string,
    userId: string,
    quantity: number
  ): Promise<any | undefined>;
  removeFromCart(id: string): Promise<void>;
  removeFromCartForUser(id: string, userId: string): Promise<void>;
  clearCart(userId: string): Promise<void>;

  // ==================== WISHLIST ====================
  getWishlistItems(userId: string): Promise<any[]>;
  addToWishlist(item: InsertWishlistItem): Promise<any>;
  removeFromWishlist(userId: string, productId: string): Promise<void>;

  // ==================== ORDERS ====================
  getOrders(userId: string): Promise<any[]>;
  getAllOrders(): Promise<any[]>;
  getOrder(id: string): Promise<any | undefined>;
  getOrderWithCustomer(id: string): Promise<any | undefined>;
  createOrder(order: InsertOrder): Promise<any>;
  updateOrderStatus(id: string, status: string): Promise<any | undefined>;

  // ==================== BANNERS ====================
  getBanners(): Promise<any[]>;
  createBanner(banner: InsertBanner): Promise<any>;
  updateBanner(
    id: string,
    banner: Partial<InsertBanner>
  ): Promise<any | undefined>;
  deleteBanner(id: string): Promise<void>;

  // ==================== SERVICES ====================
  getServices(): Promise<any[]>;
  updateService(
    id: string,
    service: Partial<InsertService>
  ): Promise<any | undefined>;
  initializeServices(): Promise<void>;

  // ==================== ADDRESSES ====================
  getAddresses(userId: string): Promise<any[]>;
  getAddress(id: string, userId: string): Promise<any | undefined>;
  createAddress(address: InsertAddress): Promise<any>;
  updateAddress(
    id: string,
    userId: string,
    address: Partial<InsertAddress>
  ): Promise<any | undefined>;
  deleteAddress(id: string, userId: string): Promise<void>;
  setDefaultAddress(id: string, userId: string): Promise<any | undefined>;

  // ==================== DELIVERY HUBS ====================
  getDeliveryHubs(): Promise<any[]>;
  getDeliveryHub(id: string): Promise<any | undefined>;
  getDeliveryHubByPincode(pincode: string): Promise<any | undefined>;
  createDeliveryHub(hub: InsertDeliveryHub & { _id: string }): Promise<any>;
  updateDeliveryHub(id: string, hub: Partial<InsertDeliveryHub>): Promise<any | undefined>;
  deleteDeliveryHub(id: string): Promise<void>;

  // ==================== CATEGORY ADS ====================
  getCategoryAds(categoryId?: string): Promise<any[]>;
  getAllCategoryAds(): Promise<any[]>;
  createCategoryAd(ad: InsertCategoryAd): Promise<any>;
  updateCategoryAd(
    id: string,
    ad: Partial<InsertCategoryAd>
  ): Promise<any | undefined>;
  deleteCategoryAd(id: string): Promise<void>;

  // ==================== SUPPORT TICKETS ====================
  getTickets(userId: string): Promise<any[]>;
  getAllTickets(): Promise<any[]>;
  getTicket(id: string): Promise<any | undefined>;
  createTicket(ticket: InsertSupportTicket): Promise<any>;
  updateTicketStatus(id: string, status: string): Promise<any | undefined>;
  addTicketMessage(message: InsertTicketMessage): Promise<any>;
  getTicketMessages(ticketId: string): Promise<any[]>;

  // ==================== VENDOR APPLICATIONS ====================
  getVendorApplications(): Promise<any[]>;
  getVendorApplication(id: string): Promise<any | undefined>;
  createVendorApplication(application: InsertVendorApplication): Promise<any>;
  updateVendorApplicationStatus(
    id: string,
    status: string,
    adminNote?: string
  ): Promise<any | undefined>;

  // ==================== VENDOR PRODUCTS ====================
  getVendorProducts(vendorId: string): Promise<any[]>;

  // ==================== E-COMMERCE CATEGORIES ====================
  getEcomCategories(): Promise<any[]>;
  getAllEcomCategories(): Promise<any[]>;
  getEcomCategory(id: string): Promise<any | undefined>;
  createEcomCategory(category: InsertEcomCategory): Promise<any>;
  updateEcomCategory(
    id: string,
    category: Partial<InsertEcomCategory>
  ): Promise<any | undefined>;
  deleteEcomCategory(id: string): Promise<void>;

  // ==================== E-COMMERCE PRODUCTS ====================
  getEcomProducts(filters?: {
    categoryId?: string;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    vendorId?: string;
    brand?: string;
    isFeatured?: boolean;
    sortBy?: string;
  }): Promise<any[]>;
  getAllEcomProducts(): Promise<any[]>;
  getEcomProduct(id: string): Promise<any | undefined>;
  getEcomProductSuggestions(id: string, limit?: number): Promise<any[]>;
  createEcomProduct(product: InsertEcomProduct): Promise<any>;
  updateEcomProduct(
    id: string,
    product: Partial<InsertEcomProduct>
  ): Promise<any | undefined>;
  deleteEcomProduct(id: string): Promise<void>;
  getVendorEcomProducts(vendorId: string): Promise<any[]>;

  // ==================== E-COMMERCE REVIEWS ====================
  getEcomReviews(productId: string): Promise<any[]>;
  createEcomReview(review: InsertEcomReview): Promise<any>;

  // ==================== SELLER PROFILES ====================
  getSellerProfile(userId: string): Promise<any | undefined>;
  getSellerProfileById(id: string): Promise<any | undefined>;
  getAllSellerProfiles(): Promise<any[]>;
  createSellerProfile(profile: InsertSellerProfile): Promise<any>;
  updateSellerProfile(
    userId: string,
    profile: Partial<InsertSellerProfile>
  ): Promise<any | undefined>;

  // ==================== E-COMMERCE CART ====================
  getEcomCartItems(userId: string): Promise<any[]>;
  addToEcomCart(item: InsertEcomCartItem): Promise<any>;
  updateEcomCartItem(
    id: string,
    userId: string,
    quantity: number
  ): Promise<any | undefined>;
  removeFromEcomCart(id: string, userId: string): Promise<void>;
  clearEcomCart(userId: string): Promise<void>;

  // ==================== E-COMMERCE WISHLIST ====================
  getEcomWishlistItems(userId: string): Promise<any[]>;
  addToEcomWishlist(item: InsertEcomWishlistItem): Promise<any>;
  removeFromEcomWishlist(userId: string, productId: string): Promise<void>;

  // ==================== E-COMMERCE ORDERS ====================
  getEcomOrders(userId: string): Promise<any[]>;
  getAllEcomOrders(): Promise<any[]>;
  getVendorEcomOrders(vendorId: string): Promise<any[]>;
  getEcomOrder(id: string): Promise<any | undefined>;
  createEcomOrder(order: InsertEcomOrder): Promise<any>;
  updateEcomOrderStatus(id: string, status: string): Promise<any | undefined>;

  // ==================== SELLER ANALYTICS ====================
  getSellerStats(vendorId: string): Promise<{
    totalProducts: number;
    totalOrders: number;
    totalRevenue: string;
    pendingOrders: number;
  }>;

  // ==================== FOOD SERVICES ====================
  getFoodRestaurants(): Promise<any[]>;
  getFoodRestaurant(id: string): Promise<any | undefined>;
  createFoodRestaurant(restaurant: InsertFoodRestaurant): Promise<any>;
  updateFoodRestaurant(
    id: string,
    restaurant: Partial<InsertFoodRestaurant>
  ): Promise<any | undefined>;
  getFoodMenuItems(restaurantId: string): Promise<any[]>;
  getFoodMenuItem(id: string): Promise<any | undefined>;
  createFoodMenuItem(item: InsertFoodMenuItem): Promise<any>;
  updateFoodMenuItem(
    id: string,
    item: Partial<InsertFoodMenuItem>
  ): Promise<any | undefined>;
  deleteFoodMenuItem(id: string): Promise<void>;
  getFoodOrders(userId: string): Promise<any[]>;
  getFoodOrder(id: string): Promise<any | undefined>;
  createFoodOrder(order: InsertFoodOrder): Promise<any>;
  updateFoodOrderStatus(id: string, status: string): Promise<any | undefined>;

  // ==================== TAXI SERVICES ====================
  getTaxiVehicleTypes(): Promise<any[]>;
  getTaxiVehicleType(id: string): Promise<any | undefined>;
  createTaxiVehicleType(vehicleType: InsertTaxiVehicleType): Promise<any>;
  getTaxiDrivers(): Promise<any[]>;
  getTaxiDriver(userId: string): Promise<any | undefined>;
  createTaxiDriver(driver: InsertTaxiDriver): Promise<any>;
  updateTaxiDriver(
    userId: string,
    driver: Partial<InsertTaxiDriver>
  ): Promise<any | undefined>;
  updateTaxiDriverLocation(userId: string, lat: number, lng: number): Promise<void>;
  getTaxiRides(userId: string): Promise<any[]>;
  getTaxiRide(id: string): Promise<any | undefined>;
  createTaxiRide(ride: InsertTaxiRide): Promise<any>;
  updateTaxiRideStatus(id: string, status: string): Promise<any | undefined>;
  assignTaxiRide(rideId: string, driverId: string): Promise<any | undefined>;

  // ==================== HOTEL SERVICES ====================
  getHotels(): Promise<any[]>;
  getHotel(id: string): Promise<any | undefined>;
  createHotel(hotel: InsertHotel): Promise<any>;
  getHotelRooms(hotelId: string): Promise<any[]>;
  getHotelRoom(id: string): Promise<any | undefined>;
  createHotelRoom(room: InsertHotelRoom): Promise<any>;
  getHotelBookings(userId: string): Promise<any[]>;
  getHotelBooking(id: string): Promise<any | undefined>;
  createHotelBooking(booking: InsertHotelBooking): Promise<any>;
  updateHotelBookingStatus(
    id: string,
    status: string
  ): Promise<any | undefined>;

  // ==================== MOVING SERVICES ====================
  getMovingVehicleTypes(): Promise<any[]>;
  getMovingVehicleType(id: string): Promise<any | undefined>;
  createMovingVehicleType(vehicleType: InsertMovingVehicleType): Promise<any>;
  getMovingDrivers(): Promise<any[]>;
  getMovingDriver(userId: string): Promise<any | undefined>;
  createMovingDriver(driver: InsertMovingDriver): Promise<any>;
  getMovingBookings(userId: string): Promise<any[]>;
  getMovingBooking(id: string): Promise<any | undefined>;
  createMovingBooking(booking: InsertMovingBooking): Promise<any>;
  updateMovingBookingStatus(
    id: string,
    status: string
  ): Promise<any | undefined>;

  // ==================== CITY SERVICES ====================
  getCityServiceCategories(): Promise<any[]>;
  getCityServiceCategory(id: string): Promise<any | undefined>;
  createCityServiceCategory(
    category: InsertCityServiceCategory
  ): Promise<any>;
  getCityServices(): Promise<any[]>;
  getCityService(id: string): Promise<any | undefined>;
  createCityService(service: InsertCityService): Promise<any>;
  getCityServiceProviders(): Promise<any[]>;
  getCityServiceProvider(userId: string): Promise<any | undefined>;
  createCityServiceProvider(provider: InsertCityServiceProvider): Promise<any>;
  getCityServiceBookings(userId: string): Promise<any[]>;
  getCityServiceBooking(id: string): Promise<any | undefined>;
  createCityServiceBooking(booking: InsertCityServiceBooking): Promise<any>;
  updateCityServiceBookingStatus(
    id: string,
    status: string
  ): Promise<any | undefined>;
}

/**
 * Helper function to generate unique IDs
 */
function generateId(): string {
  return new Date().getTime().toString(36) + Math.random().toString(36).substr(2);
}

/**
 * MongoDB/Mongoose Storage Implementation
 */
export class DatabaseStorage implements IStorage {
  // ==================== USERS ====================

  async getUser(id: string): Promise<any | undefined> {
    return await User.findById(id).lean();
  }

  async getUserByUsername(username: string): Promise<any | undefined> {
    return await User.findOne({ username }).lean();
  }

  async getUserByPhone(phone: string): Promise<any | undefined> {
    return await User.findOne({ phone }).lean();
  }

  async createUser(insertUser: InsertUser): Promise<any> {
    const user = new User(insertUser);
    return await user.save();
  }

  async updateUserProfile(
    id: string,
    data: { name?: string; email?: string; phone?: string }
  ): Promise<any | undefined> {
    return await User.findByIdAndUpdate(id, data, { new: true }).lean();
  }

  async updateUserPassword(id: string, password: string): Promise<void> {
    await User.findByIdAndUpdate(id, { password });
  }

  async updateUserLoginPin(id: string, loginPin: string): Promise<void> {
    await User.findByIdAndUpdate(id, { loginPin });
  }

  // ==================== CATEGORIES ====================

  async getCategories(): Promise<any[]> {
    return await Category.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
  }

  async getAllCategories(): Promise<any[]> {
    return await Category.find().sort({ sortOrder: 1 }).lean();
  }

  async getCategory(id: string): Promise<any | undefined> {
    return await Category.findById(id).lean();
  }

  async createCategory(category: InsertCategory): Promise<any> {
    const newCategory = new Category(category);
    return await newCategory.save();
  }

  async updateCategory(
    id: string,
    category: Partial<InsertCategory>
  ): Promise<any | undefined> {
    return await Category.findByIdAndUpdate(id, category, { new: true }).lean();
  }

  async deleteCategory(id: string): Promise<void> {
    await Category.findByIdAndDelete(id);
  }

  // ==================== PRODUCTS ====================

  async getProducts(): Promise<any[]> {
    return await Product.find({ isActive: true }).lean();
  }

  async getAllProducts(): Promise<any[]> {
    return await Product.find().lean();
  }

  async getProduct(id: string): Promise<any | undefined> {
    return await Product.findById(id).lean();
  }

  async getProductsByCategory(categoryId: string): Promise<any[]> {
    return await Product.find({ categoryId, isActive: true }).lean();
  }

  async getProductSuggestions(id: string, limit = 5): Promise<any[]> {
    const currentProduct = await Product.findById(id).lean();
    if (!currentProduct) {
      return [];
    }

    const categoryCandidates = await Product.find({
      _id: { $ne: currentProduct._id },
      categoryId: currentProduct.categoryId,
      isActive: true,
      stock: { $gt: 0 },
    })
      .sort({ rating: -1, reviewCount: -1, createdAt: -1 })
      .limit(24)
      .lean();

    const rankedCategorySuggestions = rankSuggestedProducts(currentProduct, categoryCandidates, limit);

    if (rankedCategorySuggestions.length >= limit) {
      return rankedCategorySuggestions;
    }

    const fallbackProducts = await Product.find({
      _id: { $ne: currentProduct._id },
      isActive: true,
      stock: { $gt: 0 },
    })
      .sort({ rating: -1, reviewCount: -1, createdAt: -1 })
      .limit(24)
      .lean();

    return mergeUniqueSuggestions(rankedCategorySuggestions, fallbackProducts, limit);
  }

  async createProduct(product: InsertProduct): Promise<any> {
    const newProduct = new Product(buildProductWritePayload(product));
    return await newProduct.save();
  }

  async updateProduct(
    id: string,
    product: Partial<InsertProduct>
  ): Promise<any | undefined> {
    return await Product.findByIdAndUpdate(id, buildProductWritePayload(product), { new: true }).lean();
  }

  async incrementProductDemand(id: string, amount = 1): Promise<any | undefined> {
    return await Product.findByIdAndUpdate(
      id,
      {
        $inc: { demandCount: amount },
        $set: { lastUpdated: new Date() },
      },
      { new: true }
    ).lean();
  }

  async deleteProduct(id: string): Promise<void> {
    await Product.findByIdAndDelete(id);
  }

  // ==================== CART ====================

  async getCartItems(userId: string): Promise<any[]> {
    const items = await CartItem.find({ userId }).lean();
    if (items.length === 0) {
      return [];
    }

    const products = await Product.find({
      _id: { $in: items.map((item) => item.productId) },
    }).lean();
    const productsById = new Map(products.map((product) => [product._id, product]));

    return items
      .map((item) => ({
        ...item,
        product: productsById.get(item.productId) ?? null,
      }))
      .filter((item) => item.product);
  }

  async addToCart(item: InsertCartItem): Promise<any> {
    const existing = await CartItem.findOne({
      userId: item.userId,
      productId: item.productId,
      ...(item.variant && { variant: item.variant }),
    });

    if (existing) {
      existing.quantity = (existing.quantity || 1) + (item.quantity || 1);
      return await existing.save();
    }

    const cartItem = new CartItem({
      _id: generateId("cart"),
      ...item,
    });
    return await cartItem.save();
  }

  async updateCartItem(id: string, quantity: number): Promise<any | undefined> {
    return await CartItem.findByIdAndUpdate(id, { quantity }, { new: true }).lean();
  }

  async updateCartItemForUser(
    id: string,
    userId: string,
    quantity: number
  ): Promise<any | undefined> {
    return await CartItem.findOneAndUpdate(
      { _id: id, userId },
      { quantity },
      { new: true }
    ).lean();
  }

  async removeFromCart(id: string): Promise<void> {
    await CartItem.findByIdAndDelete(id);
  }

  async removeFromCartForUser(id: string, userId: string): Promise<void> {
    await CartItem.findOneAndDelete({ _id: id, userId });
  }

  async clearCart(userId: string): Promise<void> {
    await CartItem.deleteMany({ userId });
  }

  // ==================== WISHLIST ====================

  async getWishlistItems(userId: string): Promise<any[]> {
    const items = await WishlistItem.find({ userId }).lean();
    if (items.length === 0) {
      return [];
    }

    const products = await Product.find({
      _id: { $in: items.map((item) => item.productId) },
    }).lean();
    const productsById = new Map(products.map((product) => [product._id, product]));

    return items
      .map((item) => ({
        ...item,
        product: productsById.get(item.productId) ?? null,
      }))
      .filter((item) => item.product);
  }

  async addToWishlist(item: InsertWishlistItem): Promise<any> {
    const existing = await WishlistItem.findOne({
      userId: item.userId,
      productId: item.productId,
    });

    if (existing) {
      return existing;
    }

    const wishlistItem = new WishlistItem({
      _id: generateId("wishlist"),
      ...item,
    });
    return await wishlistItem.save();
  }

  async removeFromWishlist(userId: string, productId: string): Promise<void> {
    await WishlistItem.findOneAndDelete({ userId, productId });
  }

  // ==================== ORDERS ====================

  async getOrders(userId: string): Promise<any[]> {
    return await Order.find({ userId }).sort({ createdAt: -1 }).lean();
  }

  async getAllOrders(): Promise<any[]> {
    return await Order.find()
      .sort({ createdAt: -1 })
      .populate("userId")
      .lean();
  }

  async getOrder(id: string): Promise<any | undefined> {
    return await Order.findById(id).lean();
  }

  async getOrderWithCustomer(id: string): Promise<any | undefined> {
    return await Order.findById(id)
      .populate("userId", "name email phone username")
      .lean();
  }

  private generateOrderNumber(): string {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "CB";
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  async createOrder(order: InsertOrder): Promise<any> {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const incomingOrder = order as InsertOrder & {
          _id?: string;
          deliverySlot?: string;
          paymentId?: string;
          items: CheckoutOrderItem[];
          totalAmount: number | string;
          paymentMethod?: string;
          paymentStatus?: "pending" | "completed" | "failed";
        };
        const productIds = [...new Set(incomingOrder.items.map((item) => item.productId))];
        const products = productIds.length > 0
          ? await Product.find({ _id: { $in: productIds } }).lean()
          : [];
        const productById = new Map(products.map((product) => [String(product._id), product]));
        const normalizedItems = incomingOrder.items.map((item) => ({
          productId: item.productId,
          name: item.name,
          price: toPositiveNumber(item.price),
          quantity: item.quantity,
          unit: item.unit || productById.get(item.productId)?.unit || "item",
        }));
        const orderNumber = this.generateOrderNumber();
        const newOrder = new Order({
          _id: incomingOrder._id || generateId("order"),
          orderNumber,
          userId: incomingOrder.userId,
          items: normalizedItems,
          totalAmount: toPositiveNumber(incomingOrder.totalAmount),
          deliveryAddress: incomingOrder.deliveryAddress,
          deliveryLat: typeof incomingOrder.deliveryLat === "number" ? incomingOrder.deliveryLat : 0,
          deliveryLng: typeof incomingOrder.deliveryLng === "number" ? incomingOrder.deliveryLng : 0,
          deliverySlot: incomingOrder.deliverySlot,
          status: incomingOrder.status,
          paymentMethod: normalizeCheckoutPaymentMethod(incomingOrder.paymentMethod),
          paymentId: incomingOrder.paymentId,
          paymentStatus: incomingOrder.paymentStatus || (incomingOrder.paymentId ? "completed" : "pending"),
          notes: incomingOrder.notes,
        });
        return await newOrder.save();
      } catch (err: any) {
        if (err.code === 11000 && attempt < 4) continue;
        throw err;
      }
    }
  }

  async updateOrderStatus(id: string, status: string): Promise<any | undefined> {
    return await Order.findByIdAndUpdate(id, { status }, { new: true }).lean();
  }

  // ==================== BANNERS ====================

  async getBanners(): Promise<any[]> {
    return await Banner.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
  }

  async createBanner(banner: InsertBanner): Promise<any> {
    const newBanner = new Banner(banner);
    return await newBanner.save();
  }

  async updateBanner(
    id: string,
    banner: Partial<InsertBanner>
  ): Promise<any | undefined> {
    return await Banner.findByIdAndUpdate(id, banner, { new: true }).lean();
  }

  async deleteBanner(id: string): Promise<void> {
    await Banner.findByIdAndDelete(id);
  }

  // ==================== SERVICES ====================

  async getServices(): Promise<any[]> {
    return await Service.find().sort({ sortOrder: 1 }).lean();
  }

  async updateService(
    id: string,
    service: Partial<InsertService>
  ): Promise<any | undefined> {
    return await Service.findByIdAndUpdate(id, service, { new: true }).lean();
  }

  async initializeServices(): Promise<void> {
    const services = [
      { name: "Grocery", isActive: true, sortOrder: 1 },
      { name: "Food", isActive: true, sortOrder: 2 },
      { name: "Taxi", isActive: true, sortOrder: 3 },
      { name: "Hotel", isActive: true, sortOrder: 4 },
      { name: "Moving", isActive: true, sortOrder: 5 },
      { name: "City Services", isActive: true, sortOrder: 6 },
    ];

    for (const service of services) {
      const existing = await Service.findOne({ name: service.name });
      if (!existing) {
        const newService = new Service(service);
        await newService.save();
      }
    }
  }

  // ==================== ADDRESSES ====================

  async getAddresses(userId: string): Promise<any[]> {
    return await Address.find({ userId }).lean();
  }

  async getAddress(id: string, userId: string): Promise<any | undefined> {
    return await Address.findOne({ _id: id, userId }).lean();
  }

  async createAddress(address: InsertAddress): Promise<any> {
    const newAddress = new Address(address);
    return await newAddress.save();
  }

  async updateAddress(
    id: string,
    userId: string,
    address: Partial<InsertAddress>
  ): Promise<any | undefined> {
    return await Address.findOneAndUpdate({ _id: id, userId }, address, {
      new: true,
    }).lean();
  }

  async deleteAddress(id: string, userId: string): Promise<void> {
    await Address.findOneAndDelete({ _id: id, userId });
  }

  async setDefaultAddress(id: string, userId: string): Promise<any | undefined> {
    await Address.updateMany({ userId }, { isDefault: false });
    return await Address.findOneAndUpdate(
      { _id: id, userId },
      { isDefault: true },
      { new: true }
    ).lean();
  }

  // ==================== DELIVERY HUBS ====================

  async getDeliveryHubs(): Promise<any[]> {
    return await DeliveryHub.find().sort({ state: 1, city: 1, pincode: 1 }).lean();
  }

  async getDeliveryHub(id: string): Promise<any | undefined> {
    return await DeliveryHub.findById(id).lean();
  }

  async getDeliveryHubByPincode(pincode: string): Promise<any | undefined> {
    return await DeliveryHub.findOne({ pincode }).lean();
  }

  async createDeliveryHub(hub: InsertDeliveryHub & { _id: string }): Promise<any> {
    const newHub = new DeliveryHub(hub);
    return await newHub.save();
  }

  async updateDeliveryHub(
    id: string,
    hub: Partial<InsertDeliveryHub>
  ): Promise<any | undefined> {
    return await DeliveryHub.findByIdAndUpdate(id, hub, { new: true }).lean();
  }

  async deleteDeliveryHub(id: string): Promise<void> {
    await DeliveryHub.findByIdAndDelete(id);
  }

  // ==================== CATEGORY ADS ====================

  async getCategoryAds(categoryId?: string): Promise<any[]> {
    const query = categoryId ? { categoryId, isActive: true } : { isActive: true };
    return await CategoryAd.find(query).sort({ sortOrder: 1 }).lean();
  }

  async getAllCategoryAds(): Promise<any[]> {
    return await CategoryAd.find().sort({ sortOrder: 1 }).lean();
  }

  async createCategoryAd(ad: InsertCategoryAd): Promise<any> {
    const newAd = new CategoryAd(ad);
    return await newAd.save();
  }

  async updateCategoryAd(
    id: string,
    ad: Partial<InsertCategoryAd>
  ): Promise<any | undefined> {
    return await CategoryAd.findByIdAndUpdate(id, ad, { new: true }).lean();
  }

  async deleteCategoryAd(id: string): Promise<void> {
    await CategoryAd.findByIdAndDelete(id);
  }

  // ==================== SUPPORT TICKETS ====================

  async getTickets(userId: string): Promise<any[]> {
    return await SupportTicket.find({ userId }).lean();
  }

  async getAllTickets(): Promise<any[]> {
    return await SupportTicket.find()
      .populate("userId", "username name")
      .lean();
  }

  async getTicket(id: string): Promise<any | undefined> {
    const ticket = await SupportTicket.findById(id)
      .populate("userId", "username")
      .lean();
    if (!ticket) return undefined;
    const messages = await TicketMessage.find({ ticketId: id })
      .populate("senderId", "name")
      .lean();
    return { ...ticket, messages };
  }

  async createTicket(ticket: InsertSupportTicket): Promise<any> {
    const newTicket = new SupportTicket(ticket);
    return await newTicket.save();
  }

  async updateTicketStatus(id: string, status: string): Promise<any | undefined> {
    return await SupportTicket.findByIdAndUpdate(id, { status }, { new: true }).lean();
  }

  async addTicketMessage(message: InsertTicketMessage): Promise<any> {
    const newMessage = new TicketMessage(message);
    return await newMessage.save();
  }

  async getTicketMessages(ticketId: string): Promise<any[]> {
    return await TicketMessage.find({ ticketId }).lean();
  }

  // ==================== VENDOR APPLICATIONS ====================

  async getVendorApplications(): Promise<any[]> {
    return await VendorApplication.find().lean();
  }

  async getVendorApplication(id: string): Promise<any | undefined> {
    return await VendorApplication.findById(id).lean();
  }

  async createVendorApplication(
    application: InsertVendorApplication
  ): Promise<any> {
    const newApp = new VendorApplication(application);
    return await newApp.save();
  }

  async updateVendorApplicationStatus(
    id: string,
    status: string,
    adminNote?: string
  ): Promise<any | undefined> {
    const update: any = { status };
    if (adminNote) update.adminNote = adminNote;
    return await VendorApplication.findByIdAndUpdate(id, update, { new: true }).lean();
  }

  // ==================== VENDOR PRODUCTS ====================

  async getVendorProducts(vendorId: string): Promise<any[]> {
    return await Product.find({ vendorId }).lean();
  }

  // ==================== E-COMMERCE CATEGORIES ====================

  async getEcomCategories(): Promise<any[]> {
    return await EcomCategory.find({ isActive: true })
      .sort({ sortOrder: 1 })
      .lean();
  }

  async getAllEcomCategories(): Promise<any[]> {
    return await EcomCategory.find().sort({ sortOrder: 1 }).lean();
  }

  async getEcomCategory(id: string): Promise<any | undefined> {
    return await EcomCategory.findById(id).lean();
  }

  async createEcomCategory(category: InsertEcomCategory): Promise<any> {
    const newCategory = new EcomCategory(category);
    return await newCategory.save();
  }

  async updateEcomCategory(
    id: string,
    category: Partial<InsertEcomCategory>
  ): Promise<any | undefined> {
    return await EcomCategory.findByIdAndUpdate(id, category, { new: true }).lean();
  }

  async deleteEcomCategory(id: string): Promise<void> {
    await EcomCategory.findByIdAndDelete(id);
  }

  // ==================== E-COMMERCE PRODUCTS ====================

  async getEcomProducts(filters?: {
    categoryId?: string;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    vendorId?: string;
    brand?: string;
    isFeatured?: boolean;
    sortBy?: string;
  }): Promise<any[]> {
    let query: any = { isActive: true, isApproved: true };

    if (filters?.categoryId) query.categoryId = filters.categoryId;
    if (filters?.vendorId) query.vendorId = filters.vendorId;
    if (filters?.brand) query.brand = filters.brand;
    if (filters?.isFeatured) query.isFeatured = true;
    if (filters?.search) {
      query.$or = [
        { name: { $regex: filters.search, $options: "i" } },
        { description: { $regex: filters.search, $options: "i" } },
      ];
    }
    if (filters?.minPrice || filters?.maxPrice) {
      query.price = {};
      if (filters?.minPrice) query.price.$gte = filters.minPrice;
      if (filters?.maxPrice) query.price.$lte = filters.maxPrice;
    }

    let sortBy: any = { createdAt: -1 };
    if (filters?.sortBy === "price-low") sortBy = { price: 1 };
    if (filters?.sortBy === "price-high") sortBy = { price: -1 };
    if (filters?.sortBy === "rating") sortBy = { rating: -1 };

    return await EcomProduct.find(query).sort(sortBy).lean();
  }

  async getAllEcomProducts(): Promise<any[]> {
    return await EcomProduct.find().lean();
  }

  async getEcomProduct(id: string): Promise<any | undefined> {
    return await EcomProduct.findById(id)
      .populate("categoryId")
      .populate("vendorId", "name")
      .lean();
  }

  async getEcomProductSuggestions(id: string, limit = 5): Promise<any[]> {
    const currentProduct = await EcomProduct.findById(id).lean();
    if (!currentProduct) {
      return [];
    }

    const categoryCandidates = await EcomProduct.find({
      _id: { $ne: currentProduct._id },
      categoryId: currentProduct.categoryId,
      isActive: true,
      isApproved: true,
      stock: { $gt: 0 },
    })
      .sort({ isFeatured: -1, rating: -1, reviewCount: -1, createdAt: -1 })
      .limit(24)
      .lean();

    const rankedCategorySuggestions = rankSuggestedProducts(currentProduct, categoryCandidates, limit);

    if (rankedCategorySuggestions.length >= limit) {
      return rankedCategorySuggestions;
    }

    const fallbackProducts = await EcomProduct.find({
      _id: { $ne: currentProduct._id },
      isActive: true,
      isApproved: true,
      stock: { $gt: 0 },
    })
      .sort({ isFeatured: -1, rating: -1, reviewCount: -1, createdAt: -1 })
      .limit(24)
      .lean();

    return mergeUniqueSuggestions(rankedCategorySuggestions, fallbackProducts, limit);
  }

  async createEcomProduct(product: InsertEcomProduct): Promise<any> {
    const newProduct = new EcomProduct(product);
    return await newProduct.save();
  }

  async updateEcomProduct(
    id: string,
    product: Partial<InsertEcomProduct>
  ): Promise<any | undefined> {
    return await EcomProduct.findByIdAndUpdate(id, product, { new: true }).lean();
  }

  async deleteEcomProduct(id: string): Promise<void> {
    await EcomProduct.findByIdAndDelete(id);
  }

  async getVendorEcomProducts(vendorId: string): Promise<any[]> {
    return await EcomProduct.find({ vendorId }).lean();
  }

  // ==================== E-COMMERCE REVIEWS ====================

  async getEcomReviews(productId: string): Promise<any[]> {
    const reviews = await EcomReview.find({ productId })
      .sort({ createdAt: -1 })
      .lean();

    const userIds = Array.from(new Set(reviews.map((review) => String(review.userId)).filter(Boolean)));
    const users = userIds.length > 0
      ? await User.find({ _id: { $in: userIds } }, { name: 1, username: 1 }).lean()
      : [];
    const userById = new Map(users.map((user) => [String(user._id), user]));

    return reviews.map((review) => {
      const user = userById.get(String(review.userId));

      return {
        ...review,
        name: user?.name,
        username: user?.username,
      };
    });
  }

  async createEcomReview(review: InsertEcomReview): Promise<any> {
    const newReview = new EcomReview({
      _id: generateId("ecom_review"),
      title: review.title ?? "",
      images: review.images ?? [],
      ...review,
    });
    const saved = await newReview.save();

    // Update product rating
    const reviews = await EcomReview.find({ productId: review.productId });
    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    await EcomProduct.findByIdAndUpdate(review.productId, {
      rating: avgRating,
      reviewCount: reviews.length,
    });

    return saved;
  }

  // ==================== SELLER PROFILES ====================

  async getSellerProfile(userId: string): Promise<any | undefined> {
    return await SellerProfile.findOne({ userId }).lean();
  }

  async getSellerProfileById(id: string): Promise<any | undefined> {
    return await SellerProfile.findById(id).lean();
  }

  async getAllSellerProfiles(): Promise<any[]> {
    return await SellerProfile.find()
      .populate("userId", "username name")
      .lean();
  }

  async createSellerProfile(profile: InsertSellerProfile): Promise<any> {
    const newProfile = new SellerProfile(profile);
    return await newProfile.save();
  }

  async updateSellerProfile(
    userId: string,
    profile: Partial<InsertSellerProfile>
  ): Promise<any | undefined> {
    return await SellerProfile.findOneAndUpdate({ userId }, profile, {
      new: true,
    }).lean();
  }

  // ==================== E-COMMERCE CART ====================

  async getEcomCartItems(userId: string): Promise<any[]> {
    const items = await EcomCartItem.find({ userId }).lean();
    if (items.length === 0) {
      return [];
    }

    const products = await EcomProduct.find({
      _id: { $in: items.map((item) => item.productId) },
    }).lean();
    const productsById = new Map(products.map((product) => [product._id, product]));

    return items
      .map((item) => ({
        ...item,
        product: productsById.get(item.productId) ?? null,
      }))
      .filter((item) => item.product);
  }

  async addToEcomCart(item: InsertEcomCartItem): Promise<any> {
    const existing = await EcomCartItem.findOne({
      userId: item.userId,
      productId: item.productId,
      ...(item.selectedVariant && { selectedVariant: item.selectedVariant }),
    });

    if (existing) {
      existing.quantity = (existing.quantity || 1) + (item.quantity || 1);
      return await existing.save();
    }

    const cartItem = new EcomCartItem({
      _id: generateId("ecom_cart"),
      ...item,
    });
    return await cartItem.save();
  }

  async updateEcomCartItem(
    id: string,
    userId: string,
    quantity: number
  ): Promise<any | undefined> {
    return await EcomCartItem.findOneAndUpdate(
      { _id: id, userId },
      { quantity },
      { new: true }
    ).lean();
  }

  async removeFromEcomCart(id: string, userId: string): Promise<void> {
    await EcomCartItem.findOneAndDelete({ _id: id, userId });
  }

  async clearEcomCart(userId: string): Promise<void> {
    await EcomCartItem.deleteMany({ userId });
  }

  // ==================== E-COMMERCE WISHLIST ====================

  async getEcomWishlistItems(userId: string): Promise<any[]> {
    const items = await EcomWishlistItem.find({ userId }).lean();
    if (items.length === 0) {
      return [];
    }

    const products = await EcomProduct.find({
      _id: { $in: items.map((item) => item.productId) },
    }).lean();
    const productsById = new Map(products.map((product) => [product._id, product]));

    return items
      .map((item) => ({
        ...item,
        product: productsById.get(item.productId) ?? null,
      }))
      .filter((item) => item.product);
  }

  async addToEcomWishlist(item: InsertEcomWishlistItem): Promise<any> {
    const existing = await EcomWishlistItem.findOne({
      userId: item.userId,
      productId: item.productId,
    });

    if (existing) {
      return existing;
    }

    const wishlistItem = new EcomWishlistItem({
      _id: generateId("ecom_wishlist"),
      ...item,
    });
    return await wishlistItem.save();
  }

  async removeFromEcomWishlist(userId: string, productId: string): Promise<void> {
    await EcomWishlistItem.findOneAndDelete({ userId, productId });
  }

  // ==================== E-COMMERCE ORDERS ====================

  async getEcomOrders(userId: string): Promise<any[]> {
    return await EcomOrder.find({ userId }).sort({ createdAt: -1 }).lean();
  }

  async getAllEcomOrders(): Promise<any[]> {
    return await EcomOrder.find().sort({ createdAt: -1 }).lean();
  }

  async getVendorEcomOrders(vendorId: string): Promise<any[]> {
    return await EcomOrder.find({ "itemsByVendor.vendorId": vendorId })
      .sort({ createdAt: -1 })
      .lean();
  }

  async getEcomOrder(id: string): Promise<any | undefined> {
    return await EcomOrder.findById(id).lean();
  }

  async createEcomOrder(order: InsertEcomOrder): Promise<any> {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const incomingOrder = order as InsertEcomOrder & {
          _id?: string;
          paymentId?: string;
          items: CheckoutEcomOrderItem[];
          totalAmount: number | string;
          paymentMethod?: string;
          paymentStatus?: "pending" | "completed" | "failed";
        };
        const productIds = [...new Set(incomingOrder.items.map((item) => item.productId))];
        const products = productIds.length > 0
          ? await EcomProduct.find({ _id: { $in: productIds } }).lean()
          : [];
        const productById = new Map(products.map((product) => [String(product._id), product]));
        const normalizedItems = incomingOrder.items.map((item) => ({
          productId: item.productId,
          vendorId: item.vendorId || productById.get(item.productId)?.vendorId || "unknown_vendor",
          name: item.name,
          price: toPositiveNumber(item.price),
          quantity: item.quantity,
          selectedVariant: item.selectedVariant || item.variant,
        }));
        const itemsByVendorMap = new Map<string, typeof normalizedItems>();
        for (const item of normalizedItems) {
          const vendorItems = itemsByVendorMap.get(item.vendorId) || [];
          vendorItems.push(item);
          itemsByVendorMap.set(item.vendorId, vendorItems);
        }
        const orderNumber = this.generateOrderNumber();
        const newOrder = new EcomOrder({
          _id: incomingOrder._id || generateId("ecom_order"),
          orderNumber,
          userId: incomingOrder.userId,
          items: normalizedItems,
          itemsByVendor: Array.from(itemsByVendorMap.entries()).map(([vendorId, items]) => ({ vendorId, items })),
          totalAmount: toPositiveNumber(incomingOrder.totalAmount),
          deliveryAddress: incomingOrder.deliveryAddress,
          deliveryLat: typeof incomingOrder.deliveryLat === "number" ? incomingOrder.deliveryLat : 0,
          deliveryLng: typeof incomingOrder.deliveryLng === "number" ? incomingOrder.deliveryLng : 0,
          status: incomingOrder.status,
          paymentMethod: normalizeCheckoutPaymentMethod(incomingOrder.paymentMethod),
          paymentId: incomingOrder.paymentId,
          paymentStatus: incomingOrder.paymentStatus || (incomingOrder.paymentId ? "completed" : "pending"),
          trackingNumber: incomingOrder.trackingNumber,
          notes: incomingOrder.notes,
        });
        return await newOrder.save();
      } catch (err: any) {
        if (err.code === 11000 && attempt < 4) continue;
        throw err;
      }
    }
  }

  async updateEcomOrderStatus(
    id: string,
    status: string
  ): Promise<any | undefined> {
    return await EcomOrder.findByIdAndUpdate(id, { status }, { new: true }).lean();
  }

  // ==================== SELLER ANALYTICS ====================

  async getSellerStats(vendorId: string): Promise<{
    totalProducts: number;
    totalOrders: number;
    totalRevenue: string;
    pendingOrders: number;
  }> {
    const totalProducts = await EcomProduct.countDocuments({ vendorId });
    const totalOrders = await EcomOrder.countDocuments({
      "itemsByVendor.vendorId": vendorId,
    });
    const pendingOrders = await EcomOrder.countDocuments({
      "itemsByVendor.vendorId": vendorId,
      status: "pending",
    });

    let totalRevenue = "0";
    const orders = await EcomOrder.find({ "itemsByVendor.vendorId": vendorId });
    const revenue = orders.reduce((sum, order) => sum + (order.totalAmount || 0), 0);
    totalRevenue = revenue.toString();

    return { totalProducts, totalOrders, totalRevenue, pendingOrders };
  }

  // ==================== FOOD SERVICES ====================

  async getFoodRestaurants(): Promise<any[]> {
    return await FoodRestaurant.find({ isActive: true }).lean();
  }

  async getFoodRestaurant(id: string): Promise<any | undefined> {
    return await FoodRestaurant.findById(id).lean();
  }

  async createFoodRestaurant(restaurant: InsertFoodRestaurant): Promise<any> {
    const newRestaurant = new FoodRestaurant(restaurant);
    return await newRestaurant.save();
  }

  async updateFoodRestaurant(
    id: string,
    restaurant: Partial<InsertFoodRestaurant>
  ): Promise<any | undefined> {
    return await FoodRestaurant.findByIdAndUpdate(id, restaurant, {
      new: true,
    }).lean();
  }

  async getFoodMenuItems(restaurantId: string): Promise<any[]> {
    return await FoodMenuItem.find({ restaurantId, isAvailable: true }).lean();
  }

  async getFoodMenuItem(id: string): Promise<any | undefined> {
    return await FoodMenuItem.findById(id).lean();
  }

  async createFoodMenuItem(item: InsertFoodMenuItem): Promise<any> {
    const newItem = new FoodMenuItem(item);
    return await newItem.save();
  }

  async updateFoodMenuItem(
    id: string,
    item: Partial<InsertFoodMenuItem>
  ): Promise<any | undefined> {
    return await FoodMenuItem.findByIdAndUpdate(id, item, { new: true }).lean();
  }

  async deleteFoodMenuItem(id: string): Promise<void> {
    await FoodMenuItem.findByIdAndDelete(id);
  }

  async getFoodOrders(userId: string): Promise<any[]> {
    return await FoodOrder.find({ userId }).sort({ createdAt: -1 }).lean();
  }

  async getFoodOrder(id: string): Promise<any | undefined> {
    return await FoodOrder.findById(id).populate("restaurantId").lean();
  }

  async createFoodOrder(order: InsertFoodOrder): Promise<any> {
    const newOrder = new FoodOrder(order);
    return await newOrder.save();
  }

  async updateFoodOrderStatus(id: string, status: string): Promise<any | undefined> {
    return await FoodOrder.findByIdAndUpdate(id, { status }, { new: true }).lean();
  }

  // ==================== TAXI SERVICES ====================

  async getTaxiVehicleTypes(): Promise<any[]> {
    return await TaxiVehicleType.find().lean();
  }

  async getTaxiVehicleType(id: string): Promise<any | undefined> {
    return await TaxiVehicleType.findById(id).lean();
  }

  async createTaxiVehicleType(vehicleType: InsertTaxiVehicleType): Promise<any> {
    const newType = new TaxiVehicleType(vehicleType);
    return await newType.save();
  }

  async getTaxiDrivers(): Promise<any[]> {
    return await TaxiDriver.find().lean();
  }

  async getTaxiDriver(userId: string): Promise<any | undefined> {
    return await TaxiDriver.findOne({ userId }).lean();
  }

  async createTaxiDriver(driver: InsertTaxiDriver): Promise<any> {
    const newDriver = new TaxiDriver(driver);
    return await newDriver.save();
  }

  async updateTaxiDriver(
    userId: string,
    driver: Partial<InsertTaxiDriver>
  ): Promise<any | undefined> {
    return await TaxiDriver.findOneAndUpdate({ userId }, driver, {
      new: true,
    }).lean();
  }

  async updateTaxiDriverLocation(
    userId: string,
    lat: number,
    lng: number
  ): Promise<void> {
    await TaxiDriver.findOneAndUpdate({ userId }, { currentLat: lat, currentLng: lng });
  }

  async getTaxiRides(userId: string): Promise<any[]> {
    return await TaxiRide.find({ userId }).sort({ createdAt: -1 }).lean();
  }

  async getTaxiRide(id: string): Promise<any | undefined> {
    return await TaxiRide.findById(id).lean();
  }

  async createTaxiRide(ride: InsertTaxiRide): Promise<any> {
    const newRide = new TaxiRide(ride);
    return await newRide.save();
  }

  async updateTaxiRideStatus(id: string, status: string): Promise<any | undefined> {
    return await TaxiRide.findByIdAndUpdate(id, { status }, { new: true }).lean();
  }

  async assignTaxiRide(rideId: string, driverId: string): Promise<any | undefined> {
    const driver = await TaxiDriver.findById(driverId);
    return await TaxiRide.findByIdAndUpdate(
      rideId,
      {
        driverId,
        driverName: driver?.name,
        driverPhone: driver?.phone,
        vehicleNumber: driver?.vehicleNumber,
      },
      { new: true }
    ).lean();
  }

  // ==================== HOTEL SERVICES ====================

  async getHotels(): Promise<any[]> {
    return await Hotel.find({ isActive: true }).lean();
  }

  async getHotel(id: string): Promise<any | undefined> {
    return await Hotel.findById(id).lean();
  }

  async createHotel(hotel: InsertHotel): Promise<any> {
    const newHotel = new Hotel(hotel);
    return await newHotel.save();
  }

  async getHotelRooms(hotelId: string): Promise<any[]> {
    return await HotelRoom.find({ hotelId, isAvailable: true }).lean();
  }

  async getHotelRoom(id: string): Promise<any | undefined> {
    return await HotelRoom.findById(id).lean();
  }

  async createHotelRoom(room: InsertHotelRoom): Promise<any> {
    const newRoom = new HotelRoom(room);
    return await newRoom.save();
  }

  async getHotelBookings(userId: string): Promise<any[]> {
    return await HotelBooking.find({ userId }).sort({ createdAt: -1 }).lean();
  }

  async getHotelBooking(id: string): Promise<any | undefined> {
    return await HotelBooking.findById(id)
      .populate("hotelId")
      .populate("roomId")
      .lean();
  }

  async createHotelBooking(booking: InsertHotelBooking): Promise<any> {
    const newBooking = new HotelBooking(booking);
    return await newBooking.save();
  }

  async updateHotelBookingStatus(
    id: string,
    status: string
  ): Promise<any | undefined> {
    return await HotelBooking.findByIdAndUpdate(id, { status }, { new: true }).lean();
  }

  // ==================== MOVING SERVICES ====================

  async getMovingVehicleTypes(): Promise<any[]> {
    return await MovingVehicleType.find().lean();
  }

  async getMovingVehicleType(id: string): Promise<any | undefined> {
    return await MovingVehicleType.findById(id).lean();
  }

  async createMovingVehicleType(vehicleType: InsertMovingVehicleType): Promise<any> {
    const newType = new MovingVehicleType(vehicleType);
    return await newType.save();
  }

  async getMovingDrivers(): Promise<any[]> {
    return await MovingDriver.find({ isAvailable: true }).lean();
  }

  async getMovingDriver(userId: string): Promise<any | undefined> {
    return await MovingDriver.findOne({ userId }).lean();
  }

  async createMovingDriver(driver: InsertMovingDriver): Promise<any> {
    const newDriver = new MovingDriver(driver);
    return await newDriver.save();
  }

  async getMovingBookings(userId: string): Promise<any[]> {
    return await MovingBooking.find({ userId }).sort({ createdAt: -1 }).lean();
  }

  async getMovingBooking(id: string): Promise<any | undefined> {
    return await MovingBooking.findById(id).lean();
  }

  async createMovingBooking(booking: InsertMovingBooking): Promise<any> {
    const newBooking = new MovingBooking(booking);
    return await newBooking.save();
  }

  async updateMovingBookingStatus(
    id: string,
    status: string
  ): Promise<any | undefined> {
    return await MovingBooking.findByIdAndUpdate(id, { status }, { new: true }).lean();
  }

  // ==================== CITY SERVICES ====================

  async getCityServiceCategories(): Promise<any[]> {
    return await CityServiceCategory.find().lean();
  }

  async getCityServiceCategory(id: string): Promise<any | undefined> {
    return await CityServiceCategory.findById(id).lean();
  }

  async createCityServiceCategory(
    category: InsertCityServiceCategory
  ): Promise<any> {
    const newCategory = new CityServiceCategory(category);
    return await newCategory.save();
  }

  async getCityServices(): Promise<any[]> {
    return await CityService.find({ isActive: true }).lean();
  }

  async getCityService(id: string): Promise<any | undefined> {
    return await CityService.findById(id).lean();
  }

  async createCityService(service: InsertCityService): Promise<any> {
    const newService = new CityService(service);
    return await newService.save();
  }

  async getCityServiceProviders(): Promise<any[]> {
    return await CityServiceProvider.find({ isAvailable: true }).lean();
  }

  async getCityServiceProvider(userId: string): Promise<any | undefined> {
    return await CityServiceProvider.findOne({ userId }).lean();
  }

  async createCityServiceProvider(provider: InsertCityServiceProvider): Promise<any> {
    const newProvider = new CityServiceProvider(provider);
    return await newProvider.save();
  }

  async getCityServiceBookings(userId: string): Promise<any[]> {
    return await CityServiceBooking.find({ userId })
      .sort({ createdAt: -1 })
      .lean();
  }

  async getCityServiceBooking(id: string): Promise<any | undefined> {
    return await CityServiceBooking.findById(id).lean();
  }

  async createCityServiceBooking(booking: InsertCityServiceBooking): Promise<any> {
    const newBooking = new CityServiceBooking(booking);
    return await newBooking.save();
  }

  async updateCityServiceBookingStatus(
    id: string,
    status: string
  ): Promise<any | undefined> {
    return await CityServiceBooking.findByIdAndUpdate(id, { status }, {
      new: true,
    }).lean();
  }
}

// Export storage instance
export const storage = new DatabaseStorage();
