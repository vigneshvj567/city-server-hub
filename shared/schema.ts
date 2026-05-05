import mongoose, { Schema } from "mongoose";
import { z } from "zod";

// ==================== ENUMS ====================
export enum UserRole {
  CUSTOMER = "customer",
  VENDOR = "vendor",
  DRIVER = "driver",
  ADMIN = "admin",
}

export enum OrderStatus {
  PENDING = "pending",
  CONFIRMED = "confirmed",
  PROCESSING = "processing",
  IN_TRANSIT = "in_transit",
  DELIVERED = "delivered",
  CANCELLED = "cancelled",
}

export enum PaymentMethod {
  CASH = "cash",
  CARD = "card",
  WALLET = "wallet",
  UPI = "upi",
  COD = "cod",
  ONLINE = "online",
  RAZORPAY = "razorpay",
}

export const taxiRideStatuses = ["searching", "scheduled", "driver_assigned", "arriving", "in_ride", "completed", "cancelled"] as const;
export type TaxiRideStatus = (typeof taxiRideStatuses)[number];
export const taxiRideModes = ["now", "scheduled"] as const;
export type TaxiRideMode = (typeof taxiRideModes)[number];
export const driverVerificationStatuses = ["pending", "approved", "rejected"] as const;
export type DriverVerificationStatus = (typeof driverVerificationStatuses)[number];
export const safetyNotificationSeverities = ["info", "success", "warning", "critical"] as const;
export type SafetyNotificationSeverity = (typeof safetyNotificationSeverities)[number];
export const safetyNotificationTypes = [
  "driver_arrived",
  "ride_started",
  "ride_completed",
  "location_shared",
  "route_deviation",
  "sos_triggered",
  "otp_verified",
  "audio_recording",
] as const;
export type SafetyNotificationType = (typeof safetyNotificationTypes)[number];
export const audioRecordingStatuses = ["disabled", "ready", "recording", "stopped"] as const;
export type AudioRecordingStatus = (typeof audioRecordingStatuses)[number];

// ==================== UTILITY FUNCTIONS ====================
export function generateId(prefix: string): string {
  const timestamp = Date.now().toString(36);
  const randomHash = Math.random().toString(36).substring(2, 8);
  return `${prefix}_${timestamp}_${randomHash}`;
}

// ==================== USER INTERFACES ====================
export interface IUser {
  _id: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  name: string;
  role: UserRole;
  avatar?: string;
  loginPin?: string;
  referralCode?: string;
  emergencyContactsEncrypted?: string;
  walletBalance: number;
  isActive: boolean;
  isVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAddress {
  _id: string;
  userId: string;
  label: string;
  fullAddress: string;
  lat: number;
  lng: number;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDeliveryHub {
  _id: string;
  state: string;
  city: string;
  pincode: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IEmergencyContact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISafetyNotification {
  type: SafetyNotificationType;
  title: string;
  message: string;
  severity: SafetyNotificationSeverity;
  createdAt: Date;
  readAt?: Date;
  metadata?: Record<string, string>;
}

export interface IRoutePoint {
  lat: number;
  lng: number;
}

// ==================== GROCERY SERVICE INTERFACES ====================
export interface ICategory {
  _id: string;
  name: string;
  description: string;
  image: string;
  icon?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IProduct {
  _id: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  basePrice?: number;
  originalPrice?: number;
  discountPercent?: number;
  discountPrice?: number;
  image: string;
  images?: string[];
  stock: number;
  currentStock?: number;
  unit: string;
  rating: number;
  reviewCount: number;
  vendor?: string;
  demandCount?: number;
  lastUpdated?: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPriceChangeLog {
  _id: string;
  productId: string;
  location?: string;
  eventCode?: string;
  basePrice: number;
  finalPrice: number;
  percentageChange: number;
  demandCount: number;
  currentStock: number;
  adjustments: Array<{
    rule: string;
    label: string;
    percentage: number;
    amount: number;
  }>;
  createdAt: Date;
}

export interface ICartItem {
  _id: string;
  userId: string;
  productId: string;
  quantity: number;
  variant?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IWishlistItem {
  _id: string;
  userId: string;
  productId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IOrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  unit: string;
}

export interface IOrder {
  _id: string;
  orderNumber: string;
  userId: string;
  items: IOrderItem[];
  totalAmount: number;
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
  deliverySlot?: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentId?: string;
  paymentStatus: "pending" | "completed" | "failed";
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IBanner {
  _id: string;
  title: string;
  description?: string;
  image: string;
  link?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IService {
  _id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICategoryAd {
  _id: string;
  categoryId: string;
  image: string;
  link?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== SUPPORT INTERFACES ====================
export interface ISupportTicket {
  _id: string;
  userId: string;
  subject: string;
  description: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  priority: "low" | "medium" | "high";
  createdAt: Date;
  updatedAt: Date;
}

export interface ITicketMessage {
  _id: string;
  ticketId: string;
  senderId: string;
  message: string;
  attachments?: string[];
  createdAt: Date;
  updatedAt: Date;
}

// ==================== VENDOR INTERFACES ====================
export interface IVendorApplication {
  _id: string;
  userId: string;
  businessName: string;
  businessRegistration: string;
  businessCategory: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  lat: number;
  lng: number;
  documents: string[];
  status: "pending" | "approved" | "rejected";
  adminNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== E-COMMERCE INTERFACES ====================
export interface IEcomCategory {
  _id: string;
  name: string;
  description: string;
  image: string;
  icon?: string;
  parentId?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IEcomProduct {
  _id: string;
  categoryId: string;
  vendorId: string;
  name: string;
  description: string;
  price: number;
  discountPrice?: number;
  image: string;
  images?: string[];
  brand?: string;
  stock: number;
  rating: number;
  reviewCount: number;
  specifications?: Record<string, string>;
  variants?: Array<{ name: string; value: string; priceModifier?: number }>;
  isFeatured: boolean;
  isActive: boolean;
  isApproved: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IEcomReview {
  _id: string;
  productId: string;
  userId: string;
  rating: number;
  title: string;
  comment: string;
  images?: string[];
  verified: boolean;
  helpfulCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IEcomCartItem {
  _id: string;
  userId: string;
  productId: string;
  quantity: number;
  selectedVariant?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IEcomWishlistItem {
  _id: string;
  userId: string;
  productId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IEcomOrderItem {
  productId: string;
  vendorId: string;
  name: string;
  price: number;
  quantity: number;
  selectedVariant?: string;
}

export interface IEcomOrder {
  _id: string;
  orderNumber: string;
  userId: string;
  items: IEcomOrderItem[];
  itemsByVendor: Array<{ vendorId: string; items: IEcomOrderItem[] }>;
  totalAmount: number;
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentId?: string;
  paymentStatus: "pending" | "completed" | "failed";
  trackingNumber?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISellerProfile {
  _id: string;
  userId: string;
  storeName: string;
  storeDescription: string;
  storeImage: string;
  bannerImage?: string;
  phone: string;
  email: string;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  totalSales: number;
  isVerified: boolean;
  verificationDocuments?: string[];
  bankDetails?: {
    accountName: string;
    accountNumber: string;
    bankName: string;
    ifscCode: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

// ==================== FOOD DELIVERY INTERFACES ====================
export interface IFoodRestaurant {
  _id: string;
  name: string;
  description: string;
  cuisineTypes: string[];
  image: string;
  rating: number;
  reviewCount: number;
  deliveryTime: number;
  deliveryFee: number;
  minOrderValue: number;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  openingTime: string;
  closingTime: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IFoodMenuItem {
  _id: string;
  restaurantId: string;
  name: string;
  description: string;
  price: number;
  category: string;
  image: string;
  isVegetarian: boolean;
  isSpicy: boolean;
  calories?: number;
  rating: number;
  reviewCount: number;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IFoodReview {
  _id: string;
  foodId: string;
  restaurantId: string;
  userId: string;
  rating: number;
  comment: string;
  verified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IFoodOrder {
  _id: string;
  orderNumber: string;
  userId: string;
  restaurantId: string;
  items: Array<{ itemId: string; name: string; price: number; quantity: number }>;
  totalAmount: number;
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: "pending" | "completed" | "failed";
  estimatedDeliveryTime: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== TAXI SERVICE INTERFACES ====================
export interface ITaxiVehicleType {
  _id: string;
  name: string;
  description: string;
  capacity: number;
  baseFare: number;
  pricePerKm: number;
  pricePerMinute: number;
  image: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITaxiDriver {
  _id: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  photoUrl?: string;
  vehicleType: string;
  vehicleNumber: string;
  licenseNumber: string;
  rating: number;
  reviewCount: number;
  currentLat: number;
  currentLng: number;
  isActive: boolean;
  isApproved: boolean;
  verificationStatus: DriverVerificationStatus;
  verificationBadgeLabel?: string;
  verifiedAt?: Date;
  backgroundCheckCompleted: boolean;
  documentsApproved: boolean;
  rejectionReason?: string;
  totalRides: number;
  totalEarnings: number;
  documents: string[];
  createdAt: Date;
  updatedAt: Date;
  isBusy: boolean;
}

export interface ITaxiRide {
  _id: string;
  orderNumber: string;
  userId: string;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  vehicleNumber?: string;
  vehicleType: string;
  pickupLat: number;
  pickupLng: number;
  dropLat: number;
  dropLng: number;
  pickupAddress: string;
  dropAddress: string;
  fare: number;
  rideMode: TaxiRideMode;
  scheduledDateTime?: Date;
  status: TaxiRideStatus;
  trackingToken?: string;
  publicTrackingEnabled: boolean;
  rideOtpEncrypted?: string;
  rideOtpVerifiedAt?: Date;
  rideOtpAttempts: number;
  paymentMethod: PaymentMethod;
  paymentStatus: "pending" | "completed" | "failed";
  duration?: number;
  distance?: number;
  routeGeometry?: IRoutePoint[];
  driverCurrentLat?: number;
  driverCurrentLng?: number;
  driverLastLocationUpdatedAt?: Date;
  routeDeviationThresholdMeters: number;
  lastRouteDeviationMeters?: number;
  lastRouteDeviationAt?: Date;
  emergencyAlertAt?: Date;
  emergencyAlertMessage?: string;
  safetyNotifications: ISafetyNotification[];
  audioRecordingEnabled: boolean;
  audioRecordingStatus: AudioRecordingStatus;
  rating?: number;
  notes?: string;
  reminderSentAt?: Date;
  assignedAt?: Date;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== HOTEL SERVICE INTERFACES ====================
export interface IHotel {
  _id: string;
  name: string;
  description: string;
  image: string;
  images?: string[];
  address: string;
  lat: number;
  lng: number;
  city: string;
  rating: number;
  reviewCount: number;
  amenities: string[];
  propertyType: string;
  starRating: number;
  priceRange: string;
  phone: string;
  email: string;
  website?: string;
  checkInTime?: string;
  checkOutTime?: string;
  managerId?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IHotelRoom {
  _id: string;
  hotelId: string;
  name?: string;
  type?: string;
  roomNumber: string;
  roomType: string;
  description: string;
  price: number;
  discountPrice?: number;
  capacity: number;
  maxGuests?: number;
  amenities: string[];
  images: string[];
  totalRooms?: number;
  availableRooms?: number;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IHotelBooking {
  _id: string;
  orderNumber: string;
  userId: string;
  hotelId: string;
  roomId: string;
  checkInDate: Date;
  checkOutDate: Date;
  numberOfNights: number;
  totalAmount: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: "pending" | "completed" | "failed";
  guestName: string;
  guestPhone: string;
  specialRequests?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== MOVING SERVICE INTERFACES ====================
export interface IMovingVehicleType {
  _id: string;
  name: string;
  description: string;
  capacity: string;
  baseFare: number;
  pricePerKm: number;
  image: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMovingDriver {
  _id: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  vehicleType: string;
  vehicleNumber: string;
  licenseNumber: string;
  rating: number;
  reviewCount: number;
  isActive: boolean;
  isAvailable: boolean;
  isApproved: boolean;
  totalMoves: number;
  totalEarnings: number;
  experience: number;
  documents: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IMovingBooking {
  _id: string;
  orderNumber: string;
  userId: string;
  driverId?: string;
  vehicleType: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropAddress: string;
  dropLat: number;
  dropLng: number;
  distance: number;
  totalAmount: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: "pending" | "completed" | "failed";
  movingDate: Date;
  numberOfHelpers: number;
  itemsDescription: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== CITY SERVICES INTERFACES ====================
export interface ICityServiceCategory {
  _id: string;
  name: string;
  description: string;
  image: string;
  icon?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICityService {
  _id: string;
  categoryId: string;
  name: string;
  description: string;
  image: string;
  price: number;
  duration: number;
  rating: number;
  reviewCount: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICityServiceProvider {
  _id: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  servicesOffered: string[];
  bio: string;
  rating: number;
  reviewCount: number;
  hourlyRate: number;
  isVerified: boolean;
  isAvailable: boolean;
  experience: number;
  documents: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ICityServiceBooking {
  _id: string;
  orderNumber: string;
  userId: string;
  providerId?: string;
  serviceId: string;
  serviceName: string;
  location: string;
  lat: number;
  lng: number;
  bookingDate: Date;
  bookingTime: string;
  duration: number;
  totalAmount: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: "pending" | "completed" | "failed";
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ==================== TYPE ALIASES ====================
export type User = IUser;
export type EmergencyContact = IEmergencyContact;
export type SafetyNotification = ISafetyNotification;
export type RoutePoint = IRoutePoint;
export type Address = IAddress;
export type DeliveryHub = IDeliveryHub;
export type Category = ICategory;
export type Product = IProduct;
export type ProductPriceChangeLog = IPriceChangeLog;
export type CartItem = ICartItem;
export type WishlistItem = IWishlistItem;
export type Order = IOrder;
export type Banner = IBanner;
export type Service = IService;
export type CategoryAd = ICategoryAd;
export type SupportTicket = ISupportTicket;
export type TicketMessage = ITicketMessage;
export type VendorApplication = IVendorApplication;
export type EcomCategory = IEcomCategory;
export type EcomProduct = IEcomProduct;
export type EcomReview = IEcomReview;
export type EcomReviewWithUser = IEcomReview & {
  id?: string;
  name?: string;
  username?: string;
};
export type EcomReviewSummary = {
  averageRating: number;
  totalReviews: number;
  reviews: EcomReviewWithUser[];
};
export type EcomCartItem = IEcomCartItem;
export type EcomWishlistItem = IEcomWishlistItem;
export type EcomOrder = IEcomOrder;
export type SellerProfile = ISellerProfile;
export type FoodRestaurant = IFoodRestaurant;
export type FoodMenuItem = IFoodMenuItem;
export type FoodReview = IFoodReview;
export type FoodReviewWithUser = IFoodReview & {
  id?: string;
  name?: string;
  username?: string;
  avatar?: string;
};
export type FoodReviewBreakdown = {
  rating: number;
  count: number;
  percentage: number;
};
export type FoodReviewSummary = {
  averageRating: number;
  totalReviews: number;
  breakdown: FoodReviewBreakdown[];
  reviews: FoodReviewWithUser[];
  page: number;
  pageSize: number;
  totalPages: number;
  hasMore: boolean;
  viewerReview: FoodReviewWithUser | null;
};
export type FoodOrder = IFoodOrder;
export type TaxiVehicleType = ITaxiVehicleType;
export type TaxiDriver = ITaxiDriver;
export type TaxiRide = ITaxiRide;
export type Hotel = IHotel;
export type HotelRoom = IHotelRoom;
export type HotelBooking = IHotelBooking;
export type MovingVehicleType = IMovingVehicleType;
export type MovingDriver = IMovingDriver;
export type MovingBooking = IMovingBooking;
export type CityServiceCategory = ICityServiceCategory;
export type CityService = ICityService;
export type CityServiceProvider = ICityServiceProvider;
export type CityServiceBooking = ICityServiceBooking;

// ==================== COMPOSITE EXPORT TYPES ====================
export type OrderItem = IOrderItem;
export type EcomOrderItem = IEcomOrderItem;
export type CartItemWithProduct = ICartItem & { productInfo?: IProduct };
export type EcomCartItemWithProduct = IEcomCartItem & { productInfo?: IEcomProduct };

// ==================== MONGODB SCHEMAS ====================
const routePointSchema = new Schema<IRoutePoint>({
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
}, { _id: false });

const safetyNotificationSchema = new Schema<ISafetyNotification>({
  type: { type: String, enum: safetyNotificationTypes, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  severity: { type: String, enum: safetyNotificationSeverities, default: "info" },
  createdAt: { type: Date, default: Date.now },
  readAt: { type: Date },
  metadata: { type: Map, of: String },
}, { _id: false });

const userSchema = new Schema<IUser>({
  _id: { type: String, required: true },
  username: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, unique: true, index: true },
  phone: { type: String, required: true, unique: true, index: true },
  password: { type: String, required: true },
  name: { type: String, required: true },
  role: { type: String, enum: Object.values(UserRole), default: UserRole.CUSTOMER },
  avatar: { type: String },
  loginPin: { type: String },
  referralCode: { type: String, unique: true, sparse: true },
  emergencyContactsEncrypted: { type: String },
  walletBalance: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  isVerified: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

userSchema.index({ createdAt: -1 });
userSchema.index({ role: 1 });

const addressSchema = new Schema<IAddress>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  label: { type: String, required: true },
  fullAddress: { type: String, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  city: { type: String, required: true },
  state: { type: String, required: true },
  postalCode: { type: String, required: true },
  isDefault: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

addressSchema.index({ userId: 1 });

const deliveryHubSchema = new Schema<IDeliveryHub>({
  _id: { type: String, required: true },
  state: { type: String, required: true, trim: true },
  city: { type: String, required: true, trim: true },
  pincode: { type: String, required: true, unique: true, index: true, match: /^\d{6}$/ },
  active: { type: Boolean, default: true, index: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

deliveryHubSchema.index({ city: 1, state: 1, active: 1 });

const categorySchema = new Schema<ICategory>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String },
  image: { type: String, required: true },
  icon: { type: String },
  isActive: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

categorySchema.index({ isActive: 1, sortOrder: 1 });

const productSchema = new Schema<IProduct>({
  _id: { type: String, required: true },
  categoryId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String },
  price: { type: Number, required: true },
  basePrice: { type: Number },
  originalPrice: { type: Number },
  discountPercent: { type: Number, default: 0 },
  discountPrice: { type: Number },
  image: { type: String, required: true },
  images: [{ type: String }],
  stock: { type: Number, required: true },
  currentStock: { type: Number },
  unit: { type: String, required: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  vendor: { type: String },
  demandCount: { type: Number, default: 0 },
  lastUpdated: { type: Date, default: Date.now },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

productSchema.index({ categoryId: 1, isActive: 1 });
productSchema.index({ demandCount: -1, currentStock: 1 });
productSchema.index({ name: "text", description: "text" });

const priceAdjustmentLogSchema = new Schema(
  {
    rule: { type: String, required: true },
    label: { type: String, required: true },
    percentage: { type: Number, required: true },
    amount: { type: Number, required: true },
  },
  { _id: false }
);

const priceChangeLogSchema = new Schema<IPriceChangeLog>({
  _id: { type: String, required: true, default: () => generateId("price_log") },
  productId: { type: String, required: true, index: true },
  location: { type: String },
  eventCode: { type: String },
  basePrice: { type: Number, required: true },
  finalPrice: { type: Number, required: true },
  percentageChange: { type: Number, required: true },
  demandCount: { type: Number, required: true },
  currentStock: { type: Number, required: true },
  adjustments: { type: [priceAdjustmentLogSchema], default: [] },
  createdAt: { type: Date, default: Date.now },
});

priceChangeLogSchema.index({ productId: 1, createdAt: -1 });

const cartItemSchema = new Schema<ICartItem>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  productId: { type: String, required: true },
  quantity: { type: Number, required: true, default: 1 },
  variant: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

cartItemSchema.index({ userId: 1 });

const wishlistItemSchema = new Schema<IWishlistItem>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  productId: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

wishlistItemSchema.index({ userId: 1 });

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true },
    unit: { type: String, required: true },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>({
  _id: { type: String, required: true, default: () => generateId("order") },
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  items: [orderItemSchema],
  totalAmount: { type: Number, required: true },
  deliveryAddress: { type: String, required: true },
  deliveryLat: { type: Number, required: true, default: 0 },
  deliveryLng: { type: Number, required: true, default: 0 },
  deliverySlot: { type: String },
  status: { type: String, enum: Object.values(OrderStatus), default: OrderStatus.PENDING, index: true },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  paymentId: { type: String },
  paymentStatus: { type: String, enum: ["pending", "completed", "failed"], default: "pending" },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1 });

const bannerSchema = new Schema<IBanner>({
  _id: { type: String, required: true },
  title: { type: String, required: true },
  description: { type: String },
  image: { type: String, required: true },
  link: { type: String },
  isActive: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

bannerSchema.index({ isActive: 1, sortOrder: 1 });

const serviceSchema = new Schema<IService>({
  _id: { type: String, required: true },
  name: { type: String, required: true, unique: true },
  isActive: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const categoryAdSchema = new Schema<ICategoryAd>({
  _id: { type: String, required: true },
  categoryId: { type: String, required: true, index: true },
  image: { type: String, required: true },
  link: { type: String },
  isActive: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

categoryAdSchema.index({ categoryId: 1, isActive: 1 });

const supportTicketSchema = new Schema<ISupportTicket>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  subject: { type: String, required: true },
  description: { type: String, required: true },
  status: {
    type: String,
    enum: ["open", "in_progress", "resolved", "closed"],
    default: "open",
    index: true,
  },
  priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

supportTicketSchema.index({ userId: 1, status: 1 });

const ticketMessageSchema = new Schema<ITicketMessage>({
  _id: { type: String, required: true },
  ticketId: { type: String, required: true, index: true },
  senderId: { type: String, required: true },
  message: { type: String, required: true },
  attachments: [{ type: String }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

ticketMessageSchema.index({ ticketId: 1, createdAt: 1 });

const vendorApplicationSchema = new Schema<IVendorApplication>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, unique: true, index: true },
  businessName: { type: String, required: true },
  businessRegistration: { type: String, required: true },
  businessCategory: { type: String, required: true },
  description: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  address: { type: String, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  documents: [{ type: String }],
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
  adminNote: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

vendorApplicationSchema.index({ status: 1, createdAt: -1 });

const ecomCategorySchema = new Schema<IEcomCategory>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String },
  image: { type: String, required: true },
  icon: { type: String },
  parentId: { type: String },
  isActive: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

ecomCategorySchema.index({ isActive: 1, sortOrder: 1 });

const ecomProductSchema = new Schema<IEcomProduct>({
  _id: { type: String, required: true },
  categoryId: { type: String, required: true, index: true },
  vendorId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String },
  price: { type: Number, required: true },
  discountPrice: { type: Number },
  image: { type: String, required: true },
  images: [{ type: String }],
  brand: { type: String },
  stock: { type: Number, required: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  specifications: { type: Map, of: String },
  variants: [
    {
      name: String,
      value: String,
      priceModifier: Number,
    },
  ],
  isFeatured: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  isApproved: { type: Boolean, default: false, index: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

ecomProductSchema.index({ categoryId: 1, isActive: 1, isApproved: 1 });
ecomProductSchema.index({ vendorId: 1 });
ecomProductSchema.index({ name: "text", description: "text" });

const ecomReviewSchema = new Schema<IEcomReview>({
  _id: { type: String, required: true },
  productId: { type: String, required: true, index: true },
  userId: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  title: { type: String, required: true },
  comment: { type: String, required: true },
  images: [{ type: String }],
  verified: { type: Boolean, default: false },
  helpfulCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

ecomReviewSchema.index({ productId: 1, createdAt: -1 });

const ecomCartItemSchema = new Schema<IEcomCartItem>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  productId: { type: String, required: true },
  quantity: { type: Number, required: true, default: 1 },
  selectedVariant: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

ecomCartItemSchema.index({ userId: 1 });

const ecomWishlistItemSchema = new Schema<IEcomWishlistItem>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  productId: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

ecomWishlistItemSchema.index({ userId: 1 });

const ecomOrderItemSchema = new Schema<IEcomOrderItem>(
  {
    productId: { type: String, required: true },
    vendorId: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true },
    selectedVariant: { type: String },
  },
  { _id: false }
);

const ecomOrderSchema = new Schema<IEcomOrder>({
  _id: { type: String, required: true, default: () => generateId("ecom_order") },
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  items: [ecomOrderItemSchema],
  itemsByVendor: [
    {
      vendorId: String,
      items: [ecomOrderItemSchema],
    },
  ],
  totalAmount: { type: Number, required: true },
  deliveryAddress: { type: String, required: true },
  deliveryLat: { type: Number, required: true, default: 0 },
  deliveryLng: { type: Number, required: true, default: 0 },
  status: { type: String, enum: Object.values(OrderStatus), default: OrderStatus.PENDING, index: true },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  paymentId: { type: String },
  paymentStatus: { type: String, enum: ["pending", "completed", "failed"], default: "pending" },
  trackingNumber: { type: String },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

ecomOrderSchema.index({ userId: 1, createdAt: -1 });
ecomOrderSchema.index({ status: 1 });

const sellerProfileSchema = new Schema<ISellerProfile>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, unique: true, index: true },
  storeName: { type: String, required: true },
  storeDescription: { type: String },
  storeImage: { type: String },
  bannerImage: { type: String },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  address: { type: String, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  totalSales: { type: Number, default: 0 },
  isVerified: { type: Boolean, default: false },
  verificationDocuments: [{ type: String }],
  bankDetails: {
    accountName: String,
    accountNumber: String,
    bankName: String,
    ifscCode: String,
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const foodRestaurantSchema = new Schema<IFoodRestaurant>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String },
  cuisineTypes: [{ type: String }],
  image: { type: String, required: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  deliveryTime: { type: Number, required: true },
  deliveryFee: { type: Number, required: true },
  minOrderValue: { type: Number, default: 0 },
  address: { type: String, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  phone: { type: String, required: true },
  openingTime: { type: String, required: true },
  closingTime: { type: String, required: true },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

foodRestaurantSchema.index({ isActive: 1 });
foodRestaurantSchema.index({ name: "text" });

const foodMenuItemSchema = new Schema<IFoodMenuItem>({
  _id: { type: String, required: true },
  restaurantId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String },
  price: { type: Number, required: true },
  category: { type: String, required: true },
  image: { type: String, required: true },
  isVegetarian: { type: Boolean, default: false },
  isSpicy: { type: Boolean, default: false },
  calories: { type: Number },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  isAvailable: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

foodMenuItemSchema.index({ restaurantId: 1, isAvailable: 1 });

const foodReviewSchema = new Schema<IFoodReview>({
  _id: { type: String, required: true },
  foodId: { type: String, required: true },
  restaurantId: { type: String, required: true },
  userId: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, required: true },
  verified: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

foodReviewSchema.index({ foodId: 1, createdAt: -1 });
foodReviewSchema.index({ foodId: 1, userId: 1 }, { unique: true });

const foodOrderSchema = new Schema<IFoodOrder>({
  _id: { type: String, required: true },
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  restaurantId: { type: String, required: true },
  items: [
    {
      itemId: String,
      name: String,
      price: Number,
      quantity: Number,
    },
  ],
  totalAmount: { type: Number, required: true },
  deliveryAddress: { type: String, required: true },
  deliveryLat: { type: Number, required: true },
  deliveryLng: { type: Number, required: true },
  status: { type: String, enum: Object.values(OrderStatus), default: OrderStatus.PENDING, index: true },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  paymentStatus: { type: String, enum: ["pending", "completed", "failed"], default: "pending" },
  estimatedDeliveryTime: { type: Number },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

foodOrderSchema.index({ userId: 1, createdAt: -1 });
foodOrderSchema.index({ status: 1 });

const taxiVehicleTypeSchema = new Schema<ITaxiVehicleType>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String },
  capacity: { type: Number, required: true },
  baseFare: { type: Number, required: true },
  pricePerKm: { type: Number, required: true },
  pricePerMinute: { type: Number, required: true },
  image: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const taxiDriverSchema = new Schema<ITaxiDriver>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  photoUrl: { type: String },
  vehicleType: { type: String, required: true },
  vehicleNumber: { type: String, required: true, unique: true },
  licenseNumber: { type: String, required: true, unique: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  currentLat: { type: Number },
  currentLng: { type: Number },
  isActive: { type: Boolean, default: true },
  isBusy: { type: Boolean, default: false, index: true },
  isApproved: { type: Boolean, default: false },
  verificationStatus: { type: String, enum: driverVerificationStatuses, default: "pending" },
  verificationBadgeLabel: { type: String, default: "Verification pending" },
  verifiedAt: { type: Date },
  backgroundCheckCompleted: { type: Boolean, default: false },
  documentsApproved: { type: Boolean, default: false },
  rejectionReason: { type: String },
  totalRides: { type: Number, default: 0 },
  totalEarnings: { type: Number, default: 0 },
  documents: [{ type: String }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

taxiDriverSchema.index({ isApproved: 1, isActive: 1 });

const taxiRideSchema = new Schema<ITaxiRide>({
  _id: { type: String, required: true },
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  driverId: { type: String },
  driverName: { type: String },
  driverPhone: { type: String },
  vehicleNumber: { type: String },
  vehicleType: { type: String, required: true },
  pickupLat: { type: Number, required: true },
  pickupLng: { type: Number, required: true },
  dropLat: { type: Number, required: true },
  dropLng: { type: Number, required: true },
  pickupAddress: { type: String, required: true },
  dropAddress: { type: String, required: true },
  fare: { type: Number, required: true },
  rideMode: { type: String, enum: taxiRideModes, default: "now", index: true },
  scheduledDateTime: { type: Date, index: true },
  status: { type: String, enum: taxiRideStatuses, default: "searching", index: true },
  trackingToken: { type: String, unique: true, sparse: true, index: true },
  publicTrackingEnabled: { type: Boolean, default: true },
  rideOtpEncrypted: { type: String },
  rideOtpVerifiedAt: { type: Date },
  rideOtpAttempts: { type: Number, default: 0 },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  paymentStatus: { type: String, enum: ["pending", "completed", "failed"], default: "pending" },
  duration: { type: Number },
  distance: { type: Number },
  routeGeometry: { type: [routePointSchema], default: undefined },
  driverCurrentLat: { type: Number },
  driverCurrentLng: { type: Number },
  driverLastLocationUpdatedAt: { type: Date },
  routeDeviationThresholdMeters: { type: Number, default: 350 },
  lastRouteDeviationMeters: { type: Number },
  lastRouteDeviationAt: { type: Date },
  emergencyAlertAt: { type: Date },
  emergencyAlertMessage: { type: String },
  safetyNotifications: { type: [safetyNotificationSchema], default: [] },
  audioRecordingEnabled: { type: Boolean, default: false },
  audioRecordingStatus: { type: String, enum: audioRecordingStatuses, default: "disabled" },
  rating: { type: Number, min: 1, max: 5 },
  notes: { type: String },
  reminderSentAt: { type: Date },
  assignedAt: { type: Date },
  cancelledAt: { type: Date },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

taxiRideSchema.index({ userId: 1, createdAt: -1 });
taxiRideSchema.index({ status: 1 });
taxiRideSchema.index({ status: 1, scheduledDateTime: 1 });

const hotelSchema = new Schema<IHotel>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String },
  image: { type: String, required: true },
  images: [{ type: String }],
  address: { type: String, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  city: { type: String, required: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  amenities: [{ type: String }],
  propertyType: { type: String, default: "Hotel" },
  starRating: { type: Number, default: 3 },
  priceRange: { type: String },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  website: { type: String },
  checkInTime: { type: String },
  checkOutTime: { type: String },
  managerId: { type: String, default: null },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

hotelSchema.index({ city: 1, isActive: 1 });
hotelSchema.index({ propertyType: 1, isActive: 1 });
hotelSchema.index({ name: "text" });

const hotelRoomSchema = new Schema<IHotelRoom>({
  _id: { type: String, required: true },
  hotelId: { type: String, required: true, index: true },
  name: { type: String },
  type: { type: String },
  roomNumber: { type: String, required: true },
  roomType: { type: String, required: true },
  description: { type: String },
  price: { type: Number, required: true },
  discountPrice: { type: Number },
  capacity: { type: Number, required: true },
  maxGuests: { type: Number },
  amenities: [{ type: String }],
  images: [{ type: String }],
  totalRooms: { type: Number },
  availableRooms: { type: Number },
  isAvailable: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

hotelRoomSchema.index({ hotelId: 1, isAvailable: 1 });

const hotelBookingSchema = new Schema<IHotelBooking>({
  _id: { type: String, required: true },
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  hotelId: { type: String, required: true },
  roomId: { type: String, required: true },
  checkInDate: { type: Date, required: true },
  checkOutDate: { type: Date, required: true },
  numberOfNights: { type: Number, required: true },
  totalAmount: { type: Number, required: true },
  status: { type: String, enum: Object.values(OrderStatus), default: OrderStatus.PENDING, index: true },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  paymentStatus: { type: String, enum: ["pending", "completed", "failed"], default: "pending" },
  guestName: { type: String, required: true },
  guestPhone: { type: String, required: true },
  specialRequests: { type: String },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

hotelBookingSchema.index({ userId: 1, createdAt: -1 });
hotelBookingSchema.index({ status: 1 });

const movingVehicleTypeSchema = new Schema<IMovingVehicleType>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String },
  capacity: { type: String, required: true },
  baseFare: { type: Number, required: true },
  pricePerKm: { type: Number, required: true },
  image: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const movingDriverSchema = new Schema<IMovingDriver>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  vehicleType: { type: String, required: true },
  vehicleNumber: { type: String, required: true, unique: true },
  licenseNumber: { type: String, required: true, unique: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  isAvailable: { type: Boolean, default: true },
  isApproved: { type: Boolean, default: false },
  totalMoves: { type: Number, default: 0 },
  totalEarnings: { type: Number, default: 0 },
  experience: { type: Number, required: true },
  documents: [{ type: String }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

movingDriverSchema.index({ isApproved: 1, isAvailable: 1 });

const movingBookingSchema = new Schema<IMovingBooking>({
  _id: { type: String, required: true },
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  driverId: { type: String },
  vehicleType: { type: String, required: true },
  pickupAddress: { type: String, required: true },
  pickupLat: { type: Number, required: true },
  pickupLng: { type: Number, required: true },
  dropAddress: { type: String, required: true },
  dropLat: { type: Number, required: true },
  dropLng: { type: Number, required: true },
  distance: { type: Number },
  totalAmount: { type: Number, required: true },
  status: { type: String, enum: Object.values(OrderStatus), default: OrderStatus.PENDING, index: true },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  paymentStatus: { type: String, enum: ["pending", "completed", "failed"], default: "pending" },
  movingDate: { type: Date, required: true },
  numberOfHelpers: { type: Number, default: 0 },
  itemsDescription: { type: String },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

movingBookingSchema.index({ userId: 1, createdAt: -1 });
movingBookingSchema.index({ status: 1 });

const cityServiceCategorySchema = new Schema<ICityServiceCategory>({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String },
  image: { type: String, required: true },
  icon: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const cityServiceSchema = new Schema<ICityService>({
  _id: { type: String, required: true },
  categoryId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String },
  image: { type: String, required: true },
  price: { type: Number, required: true },
  duration: { type: Number, required: true },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

cityServiceSchema.index({ categoryId: 1, isActive: 1 });

const cityServiceProviderSchema = new Schema<ICityServiceProvider>({
  _id: { type: String, required: true },
  userId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  servicesOffered: [{ type: String }],
  bio: { type: String },
  rating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  hourlyRate: { type: Number, required: true },
  isVerified: { type: Boolean, default: false },
  isAvailable: { type: Boolean, default: true },
  experience: { type: Number, required: true },
  documents: [{ type: String }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

cityServiceProviderSchema.index({ isVerified: 1, isAvailable: 1 });

const cityServiceBookingSchema = new Schema<ICityServiceBooking>({
  _id: { type: String, required: true },
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  providerId: { type: String },
  serviceId: { type: String, required: true },
  serviceName: { type: String, required: true },
  location: { type: String, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  bookingDate: { type: Date, required: true },
  bookingTime: { type: String, required: true },
  duration: { type: Number, required: true },
  totalAmount: { type: Number, required: true },
  status: { type: String, enum: Object.values(OrderStatus), default: OrderStatus.PENDING, index: true },
  paymentMethod: { type: String, enum: Object.values(PaymentMethod), required: true },
  paymentStatus: { type: String, enum: ["pending", "completed", "failed"], default: "pending" },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
});

cityServiceBookingSchema.index({ userId: 1, createdAt: -1 });
cityServiceBookingSchema.index({ status: 1 });

// ==================== ZOD VALIDATION SCHEMAS ====================
export const emergencyContactSchema = z.object({
  id: z.string(),
  name: z.string().min(2).max(60),
  phone: z.string().regex(/^\d{10,15}$/, "Phone number must be 10-15 digits"),
  email: z.string().email().optional(),
  relationship: z.string().min(2).max(40),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const safetyNotificationSchemaZod = z.object({
  type: z.enum(safetyNotificationTypes),
  title: z.string().min(1),
  message: z.string().min(1),
  severity: z.enum(safetyNotificationSeverities).default("info"),
  createdAt: z.date(),
  readAt: z.date().optional(),
  metadata: z.record(z.string()).optional(),
});

export const insertUserSchema = z.object({
  username: z.string().min(3).max(30),
  email: z.string().email(),
  phone: z.string().min(10),
  password: z.string().min(6),
  name: z.string().min(2),
  role: z.enum([UserRole.CUSTOMER, UserRole.VENDOR, UserRole.DRIVER, UserRole.ADMIN]).default(UserRole.CUSTOMER),
  avatar: z.string().optional(),
  loginPin: z.string().optional(),
  referralCode: z.string().optional(),
  emergencyContactsEncrypted: z.string().optional(),
  walletBalance: z.number().default(0),
  isActive: z.boolean().default(true),
  isVerified: z.boolean().default(false),
});

export type InsertUser = z.infer<typeof insertUserSchema>;

export const insertAddressSchema = z.object({
  userId: z.string(),
  label: z.string().min(1),
  fullAddress: z.string().min(5),
  lat: z.number(),
  isBusy: z.boolean().default(false),
  lng: z.number(),
  city: z.string().min(1),
  state: z.string().min(1),
  postalCode: z.string().min(3),
  isDefault: z.boolean().default(false),
});

export type InsertAddress = z.infer<typeof insertAddressSchema>;

export const insertDeliveryHubSchema = z.object({
  state: z.string().min(2),
  city: z.string().min(2),
  pincode: z.string().regex(/^\d{6}$/, "Pincode must be 6 digits"),
  active: z.boolean().default(true),
});

export type InsertDeliveryHub = z.infer<typeof insertDeliveryHubSchema>;

export const insertCategorySchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  image: z.string().url(),
  icon: z.string().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0),
});

export type InsertCategory = z.infer<typeof insertCategorySchema>;

export const insertProductSchema = z.object({
  categoryId: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
  price: z.number().positive(),
  basePrice: z.number().positive().optional(),
  originalPrice: z.number().positive().optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  discountPrice: z.number().positive().optional(),
  image: z.string().url(),
  images: z.array(z.string().url()).optional(),
  stock: z.number().nonnegative(),
  currentStock: z.number().nonnegative().optional(),
  unit: z.string().min(1),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  vendor: z.string().optional(),
  demandCount: z.number().nonnegative().optional(),
  lastUpdated: z.date().optional(),
  isActive: z.boolean().default(true),
});

export type InsertProduct = z.infer<typeof insertProductSchema>;

export const insertCartItemSchema = z.object({
  userId: z.string(),
  productId: z.string(),
  quantity: z.number().positive().default(1),
  variant: z.string().optional(),
});

export type InsertCartItem = z.infer<typeof insertCartItemSchema>;

export const insertWishlistItemSchema = z.object({
  userId: z.string(),
  productId: z.string(),
});

export type InsertWishlistItem = z.infer<typeof insertWishlistItemSchema>;

export const insertOrderItemSchema = z.object({
  productId: z.string(),
  name: z.string(),
  price: z.coerce.number().positive(),
  quantity: z.number().positive(),
  unit: z.string().default("item"),
});

export const insertOrderSchema = z.object({
  userId: z.string(),
  items: z.array(insertOrderItemSchema).min(1),
  totalAmount: z.coerce.number().positive(),
  deliveryAddress: z.string().min(5),
  deliveryLat: z.number().default(0),
  deliveryLng: z.number().default(0),
  deliverySlot: z.string().optional(),
  status: z.enum([OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED, OrderStatus.CANCELLED]).default(OrderStatus.PENDING),
  paymentMethod: z.nativeEnum(PaymentMethod),
  paymentId: z.string().optional(),
  paymentStatus: z.enum(["pending", "completed", "failed"]).default("pending"),
  notes: z.string().optional(),
});

export type InsertOrder = z.infer<typeof insertOrderSchema>;

export const insertBannerSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  image: z.string().url(),
  link: z.string().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0),
});

export type InsertBanner = z.infer<typeof insertBannerSchema>;

export const insertServiceSchema = z.object({
  name: z.string().min(1),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0),
});

export type InsertService = z.infer<typeof insertServiceSchema>;

export const insertCategoryAdSchema = z.object({
  categoryId: z.string(),
  image: z.string().url(),
  link: z.string().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0),
});

export type InsertCategoryAd = z.infer<typeof insertCategoryAdSchema>;

export const insertSupportTicketSchema = z.object({
  userId: z.string(),
  subject: z.string().min(1),
  description: z.string().min(5),
  status: z.enum(["open", "in_progress", "resolved", "closed"]).default("open"),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
});

export type InsertSupportTicket = z.infer<typeof insertSupportTicketSchema>;

export const insertTicketMessageSchema = z.object({
  ticketId: z.string(),
  senderId: z.string(),
  message: z.string().min(1),
  attachments: z.array(z.string()).optional(),
});

export type InsertTicketMessage = z.infer<typeof insertTicketMessageSchema>;

export const insertVendorApplicationSchema = z.object({
  userId: z.string(),
  businessName: z.string().min(1),
  businessRegistration: z.string().min(1),
  businessCategory: z.string().min(1),
  description: z.string().min(10),
  phone: z.string().min(10),
  email: z.string().email(),
  address: z.string().min(5),
  lat: z.number(),
  lng: z.number(),
  documents: z.array(z.string()).min(1),
  status: z.enum(["pending", "approved", "rejected"]).default("pending"),
  adminNote: z.string().optional(),
});

export type InsertVendorApplication = z.infer<typeof insertVendorApplicationSchema>;

export const insertEcomCategorySchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  image: z.string().url(),
  icon: z.string().optional(),
  parentId: z.string().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0),
});

export type InsertEcomCategory = z.infer<typeof insertEcomCategorySchema>;

export const insertEcomProductSchema = z.object({
  categoryId: z.string(),
  vendorId: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
  price: z.number().positive(),
  discountPrice: z.number().positive().optional(),
  image: z.string().url(),
  images: z.array(z.string().url()).optional(),
  brand: z.string().optional(),
  stock: z.number().nonnegative(),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  specifications: z.record(z.string()).optional(),
  variants: z
    .array(
      z.object({
        name: z.string(),
        value: z.string(),
        priceModifier: z.number().optional(),
      })
    )
    .optional(),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  isApproved: z.boolean().default(false),
});

export type InsertEcomProduct = z.infer<typeof insertEcomProductSchema>;

export const insertEcomReviewSchema = z.object({
  productId: z.string(),
  userId: z.string(),
  rating: z.number().min(1).max(5),
  title: z.string().min(1),
  comment: z.string().min(5),
  images: z.array(z.string()).optional(),
  verified: z.boolean().default(false),
  helpfulCount: z.number().default(0),
});

export type InsertEcomReview = z.infer<typeof insertEcomReviewSchema>;

export const insertEcomCartItemSchema = z.object({
  userId: z.string(),
  productId: z.string(),
  quantity: z.number().positive().default(1),
  selectedVariant: z.string().optional(),
});

export type InsertEcomCartItem = z.infer<typeof insertEcomCartItemSchema>;

export const insertEcomWishlistItemSchema = z.object({
  userId: z.string(),
  productId: z.string(),
});

export type InsertEcomWishlistItem = z.infer<typeof insertEcomWishlistItemSchema>;

export const insertEcomOrderItemSchema = z.object({
  productId: z.string(),
  vendorId: z.string().optional(),
  name: z.string(),
  price: z.coerce.number().positive(),
  quantity: z.number().positive(),
  selectedVariant: z.string().optional(),
});

export const insertEcomOrderSchema = z.object({
  userId: z.string(),
  items: z.array(insertEcomOrderItemSchema).min(1),
  itemsByVendor: z
    .array(
      z.object({
        vendorId: z.string(),
        items: z.array(insertEcomOrderItemSchema),
      })
    )
    .optional(),
  totalAmount: z.coerce.number().positive(),
  deliveryAddress: z.string().min(5),
  deliveryLat: z.number().default(0),
  deliveryLng: z.number().default(0),
  status: z.enum([OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED, OrderStatus.CANCELLED]).default(OrderStatus.PENDING),
  paymentMethod: z.nativeEnum(PaymentMethod),
  paymentId: z.string().optional(),
  paymentStatus: z.enum(["pending", "completed", "failed"]).default("pending"),
  trackingNumber: z.string().optional(),
  notes: z.string().optional(),
});

export type InsertEcomOrder = z.infer<typeof insertEcomOrderSchema>;

export const insertSellerProfileSchema = z.object({
  userId: z.string(),
  storeName: z.string().min(1),
  storeDescription: z.string().optional(),
  storeImage: z.string().optional(),
  bannerImage: z.string().optional(),
  phone: z.string().min(10),
  email: z.string().email(),
  address: z.string().min(5),
  lat: z.number(),
  lng: z.number(),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  totalSales: z.number().default(0),
  isVerified: z.boolean().default(false),
  verificationDocuments: z.array(z.string()).optional(),
  bankDetails: z
    .object({
      accountName: z.string(),
      accountNumber: z.string(),
      bankName: z.string(),
      ifscCode: z.string(),
    })
    .optional(),
});

export type InsertSellerProfile = z.infer<typeof insertSellerProfileSchema>;

export const insertFoodRestaurantSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  cuisineTypes: z.array(z.string()).min(1),
  image: z.string().url(),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  deliveryTime: z.number().positive(),
  deliveryFee: z.number().nonnegative(),
  minOrderValue: z.number().default(0),
  address: z.string().min(5),
  lat: z.number(),
  lng: z.number(),
  phone: z.string().min(10),
  openingTime: z.string(),
  closingTime: z.string(),
  isActive: z.boolean().default(true),
});

export type InsertFoodRestaurant = z.infer<typeof insertFoodRestaurantSchema>;

export const insertFoodMenuItemSchema = z.object({
  restaurantId: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
  price: z.number().positive(),
  category: z.string().min(1),
  image: z.string().url(),
  isVegetarian: z.boolean().default(false),
  isSpicy: z.boolean().default(false),
  calories: z.number().optional(),
  rating: z.number().min(0).max(5).default(0),
  reviewCount: z.number().default(0),
  isAvailable: z.boolean().default(true),
});

export type InsertFoodMenuItem = z.infer<typeof insertFoodMenuItemSchema>;

export const insertFoodReviewSchema = z.object({
  foodId: z.string(),
  restaurantId: z.string(),
  userId: z.string(),
  rating: z.number().min(1).max(5),
  comment: z.string().min(3).max(2000),
  verified: z.boolean().default(false),
});

export type InsertFoodReview = z.infer<typeof insertFoodReviewSchema>;

export const insertFoodOrderSchema = z.object({
  userId: z.string(),
  restaurantId: z.string(),
  items: z
    .array(
      z.object({
        itemId: z.string(),
        name: z.string(),
        price: z.number().positive(),
        quantity: z.number().positive(),
      })
    )
    .min(1),
  totalAmount: z.number().positive(),
  deliveryAddress: z.string().min(5),
  deliveryLat: z.number(),
  deliveryLng: z.number(),
  status: z.enum([OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED, OrderStatus.CANCELLED]).default(OrderStatus.PENDING),
  paymentMethod: z.enum([PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.WALLET, PaymentMethod.UPI]),
  paymentStatus: z.enum(["pending", "completed", "failed"]).default("pending"),
  estimatedDeliveryTime: z.number().optional(),
  notes: z.string().optional(),
});

export type InsertFoodOrder = z.infer<typeof insertFoodOrderSchema>;

export const insertTaxiVehicleTypeSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  capacity: z.number().positive(),
  baseFare: z.number().positive(),
  pricePerKm: z.number().positive(),
  pricePerMinute: z.number().positive(),
  image: z.string().url(),
});

export type InsertTaxiVehicleType = z.infer<typeof insertTaxiVehicleTypeSchema>;

export const insertTaxiDriverSchema = z.object({
  userId: z.string(),
  name: z.string().min(1),
  phone: z.string().min(10),
  email: z.string().email(),
  photoUrl: z.string().url().optional(),
  vehicleType: z.string().min(1),
  vehicleNumber: z.string().min(1),
  licenseNumber: z.string().min(1),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  currentLat: z.number().optional(),
  currentLng: z.number().optional(),
  isActive: z.boolean().default(true),
  isApproved: z.boolean().default(false),
  verificationStatus: z.enum(driverVerificationStatuses).default("pending"),
  verificationBadgeLabel: z.string().optional(),
  verifiedAt: z.date().optional(),
  backgroundCheckCompleted: z.boolean().default(false),
  documentsApproved: z.boolean().default(false),
  rejectionReason: z.string().optional(),
  totalRides: z.number().default(0),
  totalEarnings: z.number().default(0),
  documents: z.array(z.string()).min(1),
});

export type InsertTaxiDriver = z.infer<typeof insertTaxiDriverSchema>;

export const insertTaxiRideSchema = z.object({
  userId: z.string(),
  vehicleType: z.string().min(1),
  pickupLat: z.number(),
  pickupLng: z.number(),
  dropLat: z.number(),
  dropLng: z.number(),
  pickupAddress: z.string().min(5),
  dropAddress: z.string().min(5),
  fare: z.number().positive(),
  rideMode: z.enum(taxiRideModes).default("now"),
  scheduledDateTime: z.date().optional(),
  status: z.enum(taxiRideStatuses).default("searching"),
  trackingToken: z.string().optional(),
  publicTrackingEnabled: z.boolean().default(true),
  rideOtpEncrypted: z.string().optional(),
  rideOtpVerifiedAt: z.date().optional(),
  rideOtpAttempts: z.number().int().min(0).default(0),
  paymentMethod: z.enum([PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.WALLET, PaymentMethod.UPI]),
  paymentStatus: z.enum(["pending", "completed", "failed"]).default("pending"),
  duration: z.number().optional(),
  distance: z.number().optional(),
  routeGeometry: z.array(z.object({ lat: z.number(), lng: z.number() })).optional(),
  driverCurrentLat: z.number().optional(),
  driverCurrentLng: z.number().optional(),
  driverLastLocationUpdatedAt: z.date().optional(),
  routeDeviationThresholdMeters: z.number().positive().default(350),
  lastRouteDeviationMeters: z.number().nonnegative().optional(),
  lastRouteDeviationAt: z.date().optional(),
  emergencyAlertAt: z.date().optional(),
  emergencyAlertMessage: z.string().optional(),
  safetyNotifications: z.array(safetyNotificationSchemaZod).default([]),
  audioRecordingEnabled: z.boolean().default(false),
  audioRecordingStatus: z.enum(audioRecordingStatuses).default("disabled"),
  notes: z.string().optional(),
  reminderSentAt: z.date().optional(),
  assignedAt: z.date().optional(),
  cancelledAt: z.date().optional(),
});

export type InsertTaxiRide = z.infer<typeof insertTaxiRideSchema>;

export const insertHotelSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  image: z.string().url(),
  images: z.array(z.string().url()).optional(),
  address: z.string().min(5),
  lat: z.number(),
  lng: z.number(),
  city: z.string().min(1),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  amenities: z.array(z.string()),
  propertyType: z.string().default("Hotel"),
  starRating: z.number().int().min(1).max(5).default(3),
  priceRange: z.string().optional(),
  phone: z.string().min(10),
  email: z.string().email(),
  website: z.string().optional(),
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  managerId: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export type InsertHotel = z.infer<typeof insertHotelSchema>;

export const insertHotelRoomSchema = z.object({
  hotelId: z.string(),
  name: z.string().min(1).optional(),
  type: z.string().min(1).optional(),
  roomNumber: z.string().min(1),
  roomType: z.string().min(1),
  description: z.string().optional(),
  price: z.number().positive(),
  discountPrice: z.number().positive().optional(),
  capacity: z.number().positive(),
  maxGuests: z.number().positive().optional(),
  amenities: z.array(z.string()),
  images: z.array(z.string().url()).optional(),
  totalRooms: z.number().int().positive().optional(),
  availableRooms: z.number().int().min(0).optional(),
  isAvailable: z.boolean().default(true),
});

export type InsertHotelRoom = z.infer<typeof insertHotelRoomSchema>;

export const insertHotelBookingSchema = z.object({
  userId: z.string(),
  hotelId: z.string(),
  roomId: z.string(),
  checkInDate: z.date(),
  checkOutDate: z.date(),
  numberOfNights: z.number().positive(),
  totalAmount: z.number().positive(),
  status: z.enum([OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED, OrderStatus.CANCELLED]).default(OrderStatus.PENDING),
  paymentMethod: z.enum([PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.WALLET, PaymentMethod.UPI]),
  paymentStatus: z.enum(["pending", "completed", "failed"]).default("pending"),
  guestName: z.string().min(1),
  guestPhone: z.string().min(10),
  specialRequests: z.string().optional(),
});

export type InsertHotelBooking = z.infer<typeof insertHotelBookingSchema>;

export const insertMovingVehicleTypeSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  capacity: z.string().min(1),
  baseFare: z.number().positive(),
  pricePerKm: z.number().positive(),
  image: z.string().url(),
});

export type InsertMovingVehicleType = z.infer<typeof insertMovingVehicleTypeSchema>;

export const insertMovingDriverSchema = z.object({
  userId: z.string(),
  name: z.string().min(1),
  phone: z.string().min(10),
  email: z.string().email(),
  vehicleType: z.string().min(1),
  vehicleNumber: z.string().min(1),
  licenseNumber: z.string().min(1),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  isActive: z.boolean().default(true),
  isAvailable: z.boolean().default(true),
  isApproved: z.boolean().default(false),
  totalMoves: z.number().default(0),
  totalEarnings: z.number().default(0),
  experience: z.number().positive(),
  documents: z.array(z.string()).min(1),
});

export type InsertMovingDriver = z.infer<typeof insertMovingDriverSchema>;

export const insertMovingBookingSchema = z.object({
  userId: z.string(),
  vehicleType: z.string().min(1),
  pickupAddress: z.string().min(5),
  pickupLat: z.number(),
  pickupLng: z.number(),
  dropAddress: z.string().min(5),
  dropLat: z.number(),
  dropLng: z.number(),
  distance: z.number().optional(),
  totalAmount: z.number().positive(),
  status: z.enum([OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED, OrderStatus.CANCELLED]).default(OrderStatus.PENDING),
  paymentMethod: z.enum([PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.WALLET, PaymentMethod.UPI]),
  paymentStatus: z.enum(["pending", "completed", "failed"]).default("pending"),
  movingDate: z.date(),
  numberOfHelpers: z.number().nonnegative().default(0),
  itemsDescription: z.string().optional(),
  notes: z.string().optional(),
});

export type InsertMovingBooking = z.infer<typeof insertMovingBookingSchema>;

export const insertCityServiceCategorySchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  image: z.string().url(),
  icon: z.string().optional(),
});

export type InsertCityServiceCategory = z.infer<typeof insertCityServiceCategorySchema>;

export const insertCityServiceSchema = z.object({
  categoryId: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
  image: z.string().url(),
  price: z.number().positive(),
  duration: z.number().positive(),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  isActive: z.boolean().default(true),
});

export type InsertCityService = z.infer<typeof insertCityServiceSchema>;

export const insertCityServiceProviderSchema = z.object({
  userId: z.string(),
  name: z.string().min(1),
  phone: z.string().min(10),
  email: z.string().email(),
  servicesOffered: z.array(z.string()).min(1),
  bio: z.string().optional(),
  rating: z.number().default(0),
  reviewCount: z.number().default(0),
  hourlyRate: z.number().positive(),
  isVerified: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  experience: z.number().positive(),
  documents: z.array(z.string()).min(1),
});

export type InsertCityServiceProvider = z.infer<typeof insertCityServiceProviderSchema>;

export const insertCityServiceBookingSchema = z.object({
  userId: z.string(),
  serviceId: z.string(),
  serviceName: z.string().min(1),
  location: z.string().min(5),
  lat: z.number(),
  lng: z.number(),
  bookingDate: z.date(),
  bookingTime: z.string().min(1),
  duration: z.number().positive(),
  totalAmount: z.number().positive(),
  status: z.enum([OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED, OrderStatus.CANCELLED]).default(OrderStatus.PENDING),
  paymentMethod: z.enum([PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.WALLET, PaymentMethod.UPI]),
  paymentStatus: z.enum(["pending", "completed", "failed"]).default("pending"),
  notes: z.string().optional(),
});

export type InsertCityServiceBooking = z.infer<typeof insertCityServiceBookingSchema>;

// ==================== MONGOOSE MODEL REGISTRATION ====================
export const User = mongoose.model<IUser>("User", userSchema);
export const Address = mongoose.model<IAddress>("Address", addressSchema);
export const DeliveryHub = mongoose.model<IDeliveryHub>("DeliveryHub", deliveryHubSchema);
export const Category = mongoose.model<ICategory>("Category", categorySchema);
export const Product = mongoose.model<IProduct>("Product", productSchema);
export const PriceChangeLog = mongoose.model<IPriceChangeLog>("PriceChangeLog", priceChangeLogSchema);
export const CartItem = mongoose.model<ICartItem>("CartItem", cartItemSchema);
export const WishlistItem = mongoose.model<IWishlistItem>("WishlistItem", wishlistItemSchema);
export const Order = mongoose.model<IOrder>("Order", orderSchema);
export const Banner = mongoose.model<IBanner>("Banner", bannerSchema);
export const Service = mongoose.model<IService>("Service", serviceSchema);
export const CategoryAd = mongoose.model<ICategoryAd>("CategoryAd", categoryAdSchema);
export const SupportTicket = mongoose.model<ISupportTicket>("SupportTicket", supportTicketSchema);
export const TicketMessage = mongoose.model<ITicketMessage>("TicketMessage", ticketMessageSchema);
export const VendorApplication = mongoose.model<IVendorApplication>("VendorApplication", vendorApplicationSchema);
export const EcomCategory = mongoose.model<IEcomCategory>("EcomCategory", ecomCategorySchema);
export const EcomProduct = mongoose.model<IEcomProduct>("EcomProduct", ecomProductSchema);
export const EcomReview = mongoose.model<IEcomReview>("EcomReview", ecomReviewSchema);
export const EcomCartItem = mongoose.model<IEcomCartItem>("EcomCartItem", ecomCartItemSchema);
export const EcomWishlistItem = mongoose.model<IEcomWishlistItem>("EcomWishlistItem", ecomWishlistItemSchema);
export const EcomOrder = mongoose.model<IEcomOrder>("EcomOrder", ecomOrderSchema);
export const SellerProfile = mongoose.model<ISellerProfile>("SellerProfile", sellerProfileSchema);
export const FoodRestaurant = mongoose.model<IFoodRestaurant>("FoodRestaurant", foodRestaurantSchema);
export const FoodMenuItem = mongoose.model<IFoodMenuItem>("FoodMenuItem", foodMenuItemSchema);
export const FoodReview = mongoose.model<IFoodReview>("FoodReview", foodReviewSchema);
export const FoodOrder = mongoose.model<IFoodOrder>("FoodOrder", foodOrderSchema);
export const TaxiVehicleType = mongoose.model<ITaxiVehicleType>("TaxiVehicleType", taxiVehicleTypeSchema);
export const TaxiDriver = mongoose.model<ITaxiDriver>("TaxiDriver", taxiDriverSchema);
export const TaxiRide = mongoose.model<ITaxiRide>("TaxiRide", taxiRideSchema);
export const Hotel = mongoose.model<IHotel>("Hotel", hotelSchema);
export const HotelRoom = mongoose.model<IHotelRoom>("HotelRoom", hotelRoomSchema);
export const HotelBooking = mongoose.model<IHotelBooking>("HotelBooking", hotelBookingSchema);
export const MovingVehicleType = mongoose.model<IMovingVehicleType>("MovingVehicleType", movingVehicleTypeSchema);
export const MovingDriver = mongoose.model<IMovingDriver>("MovingDriver", movingDriverSchema);
export const MovingBooking = mongoose.model<IMovingBooking>("MovingBooking", movingBookingSchema);
export const CityServiceCategory = mongoose.model<ICityServiceCategory>("CityServiceCategory", cityServiceCategorySchema);
export const CityService = mongoose.model<ICityService>("CityService", cityServiceSchema);
export const CityServiceProvider = mongoose.model<ICityServiceProvider>("CityServiceProvider", cityServiceProviderSchema);
export const CityServiceBooking = mongoose.model<ICityServiceBooking>("CityServiceBooking", cityServiceBookingSchema);
