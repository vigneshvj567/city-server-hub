import { User, UserRole, Category, Product, Banner, Service, WishlistItem, CartItem, DeliveryHub } from "@shared/schema";
import type { InsertUser, InsertCategory, InsertProduct, InsertBanner, InsertService, InsertWishlistItem, InsertCartItem } from "@shared/schema";

import { EcomCategory, EcomProduct, SellerProfile } from "@shared/schema";
import type { InsertEcomCategory, InsertEcomProduct, InsertSellerProfile } from "@shared/schema";

import { FoodRestaurant, FoodMenuItem } from "@shared/schema";
import type { InsertFoodRestaurant, InsertFoodMenuItem } from "@shared/schema";

import { MovingVehicleType, MovingDriver } from "@shared/schema";
import type { InsertMovingVehicleType, InsertMovingDriver } from "@shared/schema";

import { Hotel, HotelRoom } from "@shared/schema";
import type { InsertHotel, InsertHotelRoom } from "@shared/schema";

import { TaxiVehicleType, TaxiDriver } from "@shared/schema";
import type { InsertTaxiVehicleType, InsertTaxiDriver } from "@shared/schema";

import { CityServiceCategory, CityService, CityServiceProvider } from "@shared/schema";
import type { InsertCityServiceCategory, InsertCityService, InsertCityServiceProvider } from "@shared/schema";

import { hashPassword } from "./auth";

const DEMO_OUT_OF_STOCK_GROCERY_NAMES = [
  "Banana - Yellow",
  "Potato",
  "Onion",
];

// Helper to generate custom IDs
function generateId(prefix: string): string {
  const timestamp = Date.now().toString(36);
  const randomStr = Math.random().toString(36).substring(2, 9);
  return `${prefix}_${timestamp}_${randomStr}`;
}

export async function runSeed(): Promise<void> {
  try {
    console.log("Starting database seeding...");

    // Seed admin user
    console.log("Seeding admin user...");
    const existingAdmin = await User.findOne({ username: "admin" });
    if (!existingAdmin) {
      const adminPassword = await hashPassword("admin123");
      await User.create({
        _id: generateId("user"),
        username: "admin",
        password: adminPassword,
        name: "Admin User",
        email: "admin@city-hub.com",
        phone: "9999999999",
        role: UserRole.ADMIN,
        isAdmin: true,
        isVendor: false,
      });
      console.log("Admin user created (username: admin, password: admin123)");
    } else if (existingAdmin.role !== UserRole.ADMIN || !existingAdmin.isAdmin) {
      await User.updateOne(
        { _id: existingAdmin._id },
        {
          $set: {
            role: UserRole.ADMIN,
            isAdmin: true,
            isVendor: false,
          },
        },
      );
      console.log("Admin user updated with admin privileges");
    }

    console.log("Seeding delivery hubs...");
    const existingHubs = await DeliveryHub.find();
    if (existingHubs.length === 0) {
      await DeliveryHub.create([
        { _id: generateId("hub"), state: "Puducherry", city: "Puducherry", pincode: "605001", active: true },
        { _id: generateId("hub"), state: "Puducherry", city: "Puducherry", pincode: "605004", active: true },
        { _id: generateId("hub"), state: "Puducherry", city: "Puducherry", pincode: "605008", active: true },
        { _id: generateId("hub"), state: "Puducherry", city: "Puducherry", pincode: "605011", active: true },
      ]);
      console.log("Seeded 4 Puducherry delivery hubs");
    }

    // Get IDs for use later
    const fruitsVegId = "fruits-vegetables";
    const bakeryDairyId = "bakery-dairy";
    const breakfastId = "breakfast";
    const beveragesId = "beverages";
    const snacksId = "snacks";
    const groceryId = "grocery";
    const meatFishId = "meat-fish";

    // Seed categories
    console.log("Seeding categories...");
    const existingCategories = await Category.find();
    if (existingCategories.length === 0) {
      const categoryData: InsertCategory[] = [
        { name: "Fruits & Vegetables", image: "/categories/fruits-vegetables.jpg", sortOrder: 0, isActive: true },
        { name: "Bakery, Cakes & Dairy", image: "/categories/bakery-dairy.jpg", sortOrder: 1, isActive: true },
        { name: "Breakfast & More", image: "/categories/breakfast.jpg", sortOrder: 2, isActive: true },
        { name: "Beverages", image: "/categories/beverages.jpg", sortOrder: 3, isActive: true },
        { name: "Snacks", image: "/categories/snacks.jpg", sortOrder: 4, isActive: true },
        { name: "Grocery & Staples", image: "/categories/grocery.jpg", sortOrder: 5, isActive: true },
        { name: "Meat & Fish", image: "/categories/meat-fish.jpg", sortOrder: 6, isActive: true },
      ];
      const insertedCategories = await Category.create(
        categoryData.map((cat) => ({
          _id: generateId("cat"),
          ...cat,
        }))
      );
      console.log(`${insertedCategories.length} categories created`);
    }

    // Seed products
    console.log("Seeding products...");
    const existingProducts = await Product.find();
    if (existingProducts.length === 0) {
      const productData: InsertProduct[] = [
        // Fruits (8 items)
        {
          name: "Banana - Yellow",
          description: "Fresh yellow bananas",
          image: "/products/banana-yellow.jpg",
          categoryId: fruitsVegId,
          originalPrice: 53.0,
          discountPercent: 15,
          price: 45.0,
          rating: 4.4,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Apple - Shimla",
          description: "Fresh Shimla apples",
          image: "/products/apple-shimla.jpg",
          categoryId: fruitsVegId,
          originalPrice: 113.0,
          discountPercent: 15,
          price: 96.0,
          rating: 4.6,
          unit: "2pc",
          isActive: true,
        },
        {
          name: "Grapes - Green Seedless",
          description: "Fresh green seedless grapes",
          image: "/products/grapes-green.jpg",
          categoryId: fruitsVegId,
          originalPrice: 69.0,
          discountPercent: 13,
          price: 60.0,
          rating: 4.5,
          unit: "250g",
          isActive: true,
        },
        {
          name: "Pomegranate",
          description: "Fresh juicy pomegranates",
          image: "/products/pomegranate.jpg",
          categoryId: fruitsVegId,
          originalPrice: 309.0,
          discountPercent: 13,
          price: 268.0,
          rating: 4.7,
          unit: "4pc",
          isActive: true,
        },
        {
          name: "Watermelon",
          description: "Fresh sweet watermelon",
          image: "/products/watermelon.jpg",
          categoryId: fruitsVegId,
          originalPrice: 125.0,
          discountPercent: 18,
          price: 103.0,
          rating: 4.5,
          unit: "1pc",
          isActive: true,
        },
        {
          name: "Pineapple",
          description: "Fresh sweet pineapple",
          image: "/products/pineapple.jpg",
          categoryId: fruitsVegId,
          originalPrice: 120.0,
          discountPercent: 18,
          price: 98.0,
          rating: 4.6,
          unit: "1pc",
          isActive: true,
        },
        {
          name: "Lemon",
          description: "Fresh tangy lemons",
          image: "/products/lemon.jpg",
          categoryId: fruitsVegId,
          originalPrice: 28.0,
          discountPercent: 14,
          price: 24.0,
          rating: 4.6,
          unit: "200g",
          isActive: true,
        },
        {
          name: "Orange - Nagpur",
          description: "Fresh Nagpur oranges",
          image: "/products/orange.jpg",
          categoryId: fruitsVegId,
          originalPrice: 92.0,
          discountPercent: 14,
          price: 79.0,
          rating: 4.5,
          unit: "500g",
          isActive: true,
        },

        // Vegetables (9 items)
        {
          name: "Tomato",
          description: "Fresh red tomatoes",
          image: "/products/tomato.jpg",
          categoryId: fruitsVegId,
          originalPrice: 28.0,
          discountPercent: 29,
          price: 20.0,
          rating: 4.5,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Potato",
          description: "Fresh potatoes",
          image: "/products/potato.jpg",
          categoryId: fruitsVegId,
          originalPrice: 25.0,
          discountPercent: 20,
          price: 20.0,
          rating: 4.3,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Onion",
          description: "Large fresh onions",
          image: "/products/onion.jpg",
          categoryId: fruitsVegId,
          originalPrice: 54.0,
          discountPercent: 17,
          price: 45.0,
          rating: 4.4,
          unit: "1 kg",
          isActive: true,
        },
        {
          name: "Carrot",
          description: "Fresh orange carrots",
          image: "/products/carrot.jpg",
          categoryId: fruitsVegId,
          originalPrice: 42.0,
          discountPercent: 17,
          price: 35.0,
          rating: 4.5,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Cabbage",
          description: "Fresh green cabbage",
          image: "/products/cabbage.jpg",
          categoryId: fruitsVegId,
          originalPrice: 28.0,
          discountPercent: 21,
          price: 22.0,
          rating: 4.3,
          unit: "400-500g",
          isActive: true,
        },
        {
          name: "Cauliflower",
          description: "Fresh white cauliflower",
          image: "/products/cauliflower.jpg",
          categoryId: fruitsVegId,
          originalPrice: 55.0,
          discountPercent: 27,
          price: 40.0,
          rating: 4.4,
          unit: "400-600g",
          isActive: true,
        },
        {
          name: "Ginger",
          description: "Fresh ginger root",
          image: "/products/ginger.jpg",
          categoryId: fruitsVegId,
          originalPrice: 32.0,
          discountPercent: 31,
          price: 22.0,
          rating: 4.6,
          unit: "200g",
          isActive: true,
        },
        {
          name: "Beetroot",
          description: "Fresh beetroots",
          image: "/products/beetroot.jpg",
          categoryId: fruitsVegId,
          originalPrice: 39.0,
          discountPercent: 23,
          price: 30.0,
          rating: 4.4,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Sweet Potato",
          description: "Fresh sweet potatoes",
          image: "/products/sweet-potato.jpg",
          categoryId: fruitsVegId,
          originalPrice: 35.0,
          discountPercent: 14,
          price: 30.0,
          rating: 4.5,
          unit: "500g",
          isActive: true,
        },

        // Dairy (5 items)
        {
          name: "Full Cream Milk",
          description: "Fresh full cream milk",
          image: "/products/milk.jpg",
          categoryId: bakeryDairyId,
          originalPrice: 65.0,
          discountPercent: 0,
          price: 65.0,
          rating: 4.6,
          unit: "1L",
          isActive: true,
        },
        {
          name: "Amul Butter",
          description: "Pure butter",
          image: "/products/butter.jpg",
          categoryId: bakeryDairyId,
          originalPrice: 245.0,
          discountPercent: 10,
          price: 220.0,
          rating: 4.5,
          unit: "200g",
          isActive: true,
        },
        {
          name: "Fresh Paneer",
          description: "Homemade paneer",
          image: "/products/paneer.jpg",
          categoryId: bakeryDairyId,
          originalPrice: 180.0,
          discountPercent: 15,
          price: 153.0,
          rating: 4.6,
          unit: "200g",
          isActive: true,
        },
        {
          name: "Yogurt",
          description: "Fresh yogurt",
          image: "/products/yogurt.jpg",
          categoryId: bakeryDairyId,
          originalPrice: 32.0,
          discountPercent: 12,
          price: 28.0,
          rating: 4.4,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Cheese Slices",
          description: "Processed cheese slices",
          image: "/products/cheese.jpg",
          categoryId: bakeryDairyId,
          originalPrice: 165.0,
          discountPercent: 10,
          price: 148.0,
          rating: 4.3,
          unit: "200g",
          isActive: true,
        },

        // Bakery (3 items)
        {
          name: "White Bread",
          description: "Fresh white bread",
          image: "/products/bread.jpg",
          categoryId: bakeryDairyId,
          originalPrice: 45.0,
          discountPercent: 10,
          price: 41.0,
          rating: 4.5,
          unit: "400g",
          isActive: true,
        },
        {
          name: "Croissants",
          description: "Butter croissants",
          image: "/products/croissants.jpg",
          categoryId: bakeryDairyId,
          originalPrice: 85.0,
          discountPercent: 15,
          price: 72.0,
          rating: 4.6,
          unit: "2pc",
          isActive: true,
        },
        {
          name: "Chocolate Cake",
          description: "Fresh chocolate cake",
          image: "/products/cake.jpg",
          categoryId: bakeryDairyId,
          originalPrice: 199.0,
          discountPercent: 20,
          price: 159.0,
          rating: 4.7,
          unit: "500g",
          isActive: true,
        },

        // Beverages (3 items)
        {
          name: "Orange Juice",
          description: "Fresh orange juice",
          image: "/products/orange-juice.jpg",
          categoryId: beveragesId,
          originalPrice: 89.0,
          discountPercent: 15,
          price: 76.0,
          rating: 4.4,
          unit: "1L",
          isActive: true,
        },
        {
          name: "Green Tea",
          description: "Premium green tea",
          image: "/products/green-tea.jpg",
          categoryId: beveragesId,
          originalPrice: 99.0,
          discountPercent: 20,
          price: 79.0,
          rating: 4.5,
          unit: "100 bags",
          isActive: true,
        },
        {
          name: "Cold Coffee",
          description: "Ready to drink cold coffee",
          image: "/products/cold-coffee.jpg",
          categoryId: beveragesId,
          originalPrice: 59.0,
          discountPercent: 10,
          price: 53.0,
          rating: 4.3,
          unit: "200ml",
          isActive: true,
        },

        // Snacks (3 items)
        {
          name: "Potato Chips",
          description: "Crispy potato chips",
          image: "/products/chips.jpg",
          categoryId: snacksId,
          originalPrice: 29.0,
          discountPercent: 10,
          price: 26.0,
          rating: 4.2,
          unit: "150g",
          isActive: true,
        },
        {
          name: "Mixed Nuts",
          description: "Premium mixed nuts",
          image: "/products/nuts.jpg",
          categoryId: snacksId,
          originalPrice: 199.0,
          discountPercent: 15,
          price: 169.0,
          rating: 4.6,
          unit: "250g",
          isActive: true,
        },
        {
          name: "Dark Chocolate",
          description: "Premium dark chocolate",
          image: "/products/chocolate.jpg",
          categoryId: snacksId,
          originalPrice: 135.0,
          discountPercent: 10,
          price: 122.0,
          rating: 4.7,
          unit: "200g",
          isActive: true,
        },

        // Grocery (4 items)
        {
          name: "Basmati Rice",
          description: "Premium aged rice",
          image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400",
          categoryId: groceryId,
          originalPrice: 180.0,
          discountPercent: 0,
          price: 180.0,
          rating: 4.5,
          unit: "1 kg",
          isActive: true,
        },
        {
          name: "Olive Oil",
          description: "Extra virgin olive oil",
          image: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400",
          categoryId: groceryId,
          originalPrice: 450.0,
          discountPercent: 10,
          price: 405.0,
          rating: 4.6,
          unit: "500ml",
          isActive: true,
        },
        {
          name: "Honey",
          description: "Pure organic honey",
          image: "https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400",
          categoryId: groceryId,
          originalPrice: 280.0,
          discountPercent: 15,
          price: 238.0,
          rating: 4.7,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Whole Wheat Flour",
          description: "Atta for chapati",
          image: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=400",
          categoryId: groceryId,
          originalPrice: 50.0,
          discountPercent: 0,
          price: 50.0,
          rating: 4.3,
          unit: "1 kg",
          isActive: true,
        },

        // Meat & Fish (3 items)
        {
          name: "Chicken Breast",
          description: "Boneless chicken",
          image: "https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=400",
          categoryId: meatFishId,
          originalPrice: 280.0,
          discountPercent: 0,
          price: 280.0,
          rating: 4.4,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Fresh Salmon",
          description: "Atlantic salmon fillet",
          image: "https://images.unsplash.com/photo-1574781330855-d0db8cc6a79c?w=400",
          categoryId: meatFishId,
          originalPrice: 650.0,
          discountPercent: 10,
          price: 585.0,
          rating: 4.6,
          unit: "500g",
          isActive: true,
        },
        {
          name: "Prawns",
          description: "Fresh tiger prawns",
          image: "https://images.unsplash.com/photo-1565680018093-ebb6e41fd8c5?w=400",
          categoryId: meatFishId,
          originalPrice: 450.0,
          discountPercent: 15,
          price: 382.5,
          rating: 4.5,
          unit: "500g",
          isActive: true,
        },
      ];

      const insertedProducts = await Product.create(
        productData.map((prod) => ({
          _id: generateId("prod"),
          stock: 100, // Default stock for all products
          ...prod,
        }))
      );
      console.log(`${insertedProducts.length} products created`);
    }

    const outOfStockResult = await Product.updateMany(
      { name: { $in: DEMO_OUT_OF_STOCK_GROCERY_NAMES } },
      { $set: { stock: 0 } },
    );
    const inStockResult = await Product.updateMany(
      {
        categoryId: fruitsVegId,
        name: { $nin: DEMO_OUT_OF_STOCK_GROCERY_NAMES },
        isActive: true,
        stock: { $lte: 0 },
      },
      { $set: { stock: 100 } },
    );
    console.log(
      `Applied demo grocery stock state (out-of-stock matched: ${outOfStockResult.matchedCount}, restored in-stock: ${inStockResult.modifiedCount})`,
    );

    console.log("Seeding banners...");
    const existingBanners = await Banner.find();
    if (existingBanners.length === 0) {
      const bannerData: InsertBanner[] = [
        {
          title: "CHOOSE FRESH",
          subtitle: "Fruit & Vegetables Special Promo - Fresh every day at pocket-friendly prices",
          image: "https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=600",
          sortOrder: 0,
          isActive: true,
        },
        {
          title: "DAIRY DELIGHTS",
          subtitle: "Farm fresh dairy products delivered to your doorstep",
          image: "https://images.unsplash.com/photo-1628088062854-d1870b4553da?w=600",
          sortOrder: 1,
          isActive: true,
        },
        {
          title: "WEEKEND SPECIALS",
          subtitle: "Up to 30% off on selected grocery items",
          image: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=600",
          sortOrder: 2,
          isActive: true,
        },
      ];
      const insertedBanners = await Banner.create(
        bannerData.map((banner) => ({
          _id: generateId("banner"),
          ...banner,
        }))
      );
      console.log(`${insertedBanners.length} banners created`);
    }

    console.log("Seeding services...");
    const existingServices = await Service.find();
    if (existingServices.length === 0) {
      const serviceData: InsertService[] = [
        {
          name: "Grocery",
          description: "Fresh & Local Delivered Fast",
          image: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400",
          isActive: true,
          sortOrder: 0,
        },
        {
          name: "E-Commerce",
          description: "Essentials & Elegance",
          image: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=400",
          isActive: true,
          sortOrder: 1,
        },
        {
          name: "Food",
          description: "Delicious Meals Delivered",
          image: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400",
          isActive: false,
          sortOrder: 2,
        },
        {
          name: "Taxi",
          description: "Ride With Comfort",
          image: "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=400",
          isActive: false,
          sortOrder: 3,
        },
        {
          name: "Hotel",
          description: "Book Your Stay",
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400",
          isActive: false,
          sortOrder: 4,
        },
        {
          name: "Moving",
          description: "Easy & Safe Moving",
          image: "https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?w=400",
          isActive: false,
          sortOrder: 5,
        },
        {
          name: "City Services",
          description: "Home Services at Your Doorstep",
          image: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=400",
          isActive: false,
          sortOrder: 6,
        },
      ];
      const insertedServices = await Service.create(
        serviceData.map((svc) => ({
          _id: generateId("svc"),
          ...svc,
        }))
      );
      console.log(`${insertedServices.length} services created`);
    }

    console.log("Database seeding complete!");

    // Seed E-Commerce data
    await seedEcommerce();
    await seedFoodServices();
    await seedHotels();
    await seedTaxi();
    await seedMoving();
    await seedCityServices();
  } catch (error) {
    console.error("Seeding failed:", error);
    throw error;
  }
}

async function seedEcommerce(): Promise<void> {
  const ecomCatData: InsertEcomCategory[] = [
    { name: "Electronics", image: "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=400", sortOrder: 0, isActive: true },
    { name: "Fashion", image: "https://images.unsplash.com/photo-1445205170230-053b83016050?w=400", sortOrder: 1, isActive: true },
    { name: "Home & Kitchen", image: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400", sortOrder: 2, isActive: true },
    { name: "Beauty & Personal Care", image: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=400", sortOrder: 3, isActive: true },
    { name: "Sports & Fitness", image: "https://images.unsplash.com/photo-1461896836934-bd45ba8fcf9b?w=400", sortOrder: 4, isActive: true },
    { name: "Books", image: "https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=400", sortOrder: 5, isActive: true },
    { name: "Toys & Games", image: "https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=400", sortOrder: 6, isActive: true },
  ];
  console.log("Seeding e-commerce data...");

  const existingEcomCats = await EcomCategory.find();
  if (existingEcomCats.length === 0) {
    const insertedEcomCats = await EcomCategory.create(
      ecomCatData.map((cat) => ({
        _id: generateId("ecat"),
        ...cat,
      }))
    );
    console.log(`${insertedEcomCats.length} e-com categories created`);
  } else {
    const existingCategoryNames = new Set(existingEcomCats.map((category) => category.name));
    const missingCategories = ecomCatData.filter((category) => !existingCategoryNames.has(category.name));

    if (missingCategories.length > 0) {
      const insertedMissingCategories = await EcomCategory.create(
        missingCategories.map((category) => ({
          _id: generateId("ecat"),
          ...category,
        }))
      );
      console.log(`${insertedMissingCategories.length} missing e-com categories created`);
    } else {
      console.log(`Found ${existingEcomCats.length} existing e-com categories, reusing them`);
    }
  }

  const ecomCategories = await EcomCategory.find();
  const categoryIdByName = new Map(ecomCategories.map((category) => [category.name, category._id.toString()]));

  const electronicsId = categoryIdByName.get("Electronics");
  const fashionId = categoryIdByName.get("Fashion");
  const homeId = categoryIdByName.get("Home & Kitchen");
  const beautyId = categoryIdByName.get("Beauty & Personal Care");
  const sportsId = categoryIdByName.get("Sports & Fitness");
  const booksId = categoryIdByName.get("Books");
  const toysId = categoryIdByName.get("Toys & Games");

  console.log("Seeding e-com seller...");

  const sellerPassword = await hashPassword("seller123");

  let existingSeller = await User.findOne({ username: "seller1" });
  let sellerId: string;

  if (!existingSeller) {
    existingSeller = await User.create({
      _id: generateId("user"),
      username: "seller1",
      password: sellerPassword,
      name: "City Hub Store",
      email: "seller@city-hub.com",
      phone: "9876543201",
      isVendor: true,
    });
    sellerId = existingSeller._id.toString();
    console.log("Demo seller created (username: seller1, password: seller123)");
  } else {
    sellerId = existingSeller._id.toString();
    await User.findByIdAndUpdate(sellerId, { isVendor: true });
  }

  const existingProfile = await SellerProfile.findOne({ userId: sellerId });
  if (!existingProfile) {
    await SellerProfile.create({
      _id: generateId("sprof"),
      userId: sellerId,
      storeName: "City Hub Official Store",
      storeDescription: "Your one-stop shop for quality electronics, fashion, and more. Fast delivery and genuine products guaranteed.",
      logo: "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=200",
      email: "seller@cityhub.com",
      phone: "9999999998",
      address: "123 Business Street, City Center",
      lat: 28.6139,
      lng: 77.2090,
    });
  }

  console.log("Seeding e-com products...");

  const ecomProductData: any[] = [
    {
      name: "Wireless Bluetooth Earbuds",
      description: "Premium wireless earbuds with noise cancellation, 24-hour battery life, and IPX5 water resistance.",
      images: ["https://images.unsplash.com/photo-1590658268037-6bf12f032f55?w=600"],
      categoryId: electronicsId,
      vendorId: sellerId,
      brand: "SoundMax",
      sku: "SM-EB-001",
      originalPrice: 2999.0,
      discountPercent: 40,
      price: 1799.0,
      stock: 150,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
    {
      name: "Smart Watch Pro",
      description: "Advanced smartwatch with heart rate monitor, SpO2 tracking, GPS, and 14-day battery life.",
      images: ["https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600"],
      categoryId: electronicsId,
      vendorId: sellerId,
      brand: "TechFit",
      sku: "TF-SW-002",
      originalPrice: 4999.0,
      discountPercent: 30,
      price: 3499.0,
      stock: 80,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
    {
      name: "Men's Cotton Casual Shirt",
      description: "Premium cotton casual shirt with a relaxed fit. Breathable fabric perfect for everyday wear.",
      images: ["https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=600"],
      categoryId: fashionId,
      vendorId: sellerId,
      brand: "UrbanStyle",
      sku: "US-SH-006",
      originalPrice: 1299.0,
      discountPercent: 35,
      price: 844.0,
      stock: 300,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
    {
      name: "Women's Running Shoes",
      description: "Lightweight running shoes with memory foam insole and breathable mesh upper.",
      images: ["https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600"],
      categoryId: fashionId,
      vendorId: sellerId,
      brand: "RunFlex",
      sku: "RF-RS-007",
      originalPrice: 3499.0,
      discountPercent: 30,
      price: 2449.0,
      stock: 150,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
    {
      name: "Non-Stick Cookware Set 5pc",
      description: "Premium 5-piece non-stick cookware set includes kadhai, frying pan, saucepan, and more.",
      images: ["https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=600"],
      categoryId: homeId,
      vendorId: sellerId,
      brand: "CookMaster",
      sku: "CM-CK-010",
      originalPrice: 3999.0,
      discountPercent: 25,
      price: 2999.0,
      stock: 60,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
    {
      name: "LED Desk Lamp",
      description: "Adjustable LED desk lamp with 5 brightness levels and 3 color temperatures.",
      images: ["https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=600"],
      categoryId: homeId,
      vendorId: sellerId,
      brand: "BrightLife",
      sku: "BL-DL-012",
      originalPrice: 1299.0,
      discountPercent: 15,
      price: 1104.0,
      stock: 140,
      isApproved: true,
      isActive: true,
    },
    {
      name: "Vitamin C Face Serum",
      description: "20% Vitamin C serum with Hyaluronic Acid and Niacinamide. Brightens skin.",
      images: ["https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600"],
      categoryId: beautyId,
      vendorId: sellerId,
      brand: "GlowUp",
      sku: "GU-FS-013",
      originalPrice: 699.0,
      discountPercent: 20,
      price: 559.0,
      stock: 300,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
    {
      name: "Yoga Mat Premium 6mm",
      description: "Extra thick 6mm yoga mat with alignment lines. Anti-slip surface, eco-friendly.",
      images: ["https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=600"],
      categoryId: sportsId,
      vendorId: sellerId,
      brand: "FlexFit",
      sku: "FF-YM-015",
      originalPrice: 1299.0,
      discountPercent: 25,
      price: 974.0,
      stock: 200,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
    {
      name: "Atomic Habits by James Clear",
      description: "An easy and proven way to build good habits and break bad ones.",
      images: ["https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=600"],
      categoryId: booksId,
      vendorId: sellerId,
      brand: "Penguin",
      sku: "PG-BK-018",
      originalPrice: 799.0,
      discountPercent: 30,
      price: 559.0,
      stock: 500,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
    {
      name: "Building Blocks Set 500pc",
      description: "Creative building blocks set with 500 pieces in multiple colors and shapes.",
      images: ["https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?w=600"],
      categoryId: toysId,
      vendorId: sellerId,
      brand: "BuildFun",
      sku: "BF-BB-020",
      originalPrice: 1499.0,
      discountPercent: 20,
      price: 1199.0,
      stock: 120,
      isApproved: true,
      isFeatured: true,
      isActive: true,
    },
  ];

  const existingEcomProducts = await EcomProduct.find({}, { name: 1 }).lean();
  const existingProductNames = new Set(existingEcomProducts.map((product) => product.name));
  const missingEcomProducts = ecomProductData.filter((product) => !existingProductNames.has(product.name));

  if (missingEcomProducts.length > 0) {
    const insertedEcomProducts = await EcomProduct.create(
      missingEcomProducts.map((product) => ({
        _id: generateId("eprod"),
        image: product.image ?? product.images?.[0] ?? "",
        stock: product.stock ?? 100,
        ...product,
      }))
    );
    console.log(`${insertedEcomProducts.length} e-com products created`);
  } else {
    console.log(`Found ${existingEcomProducts.length} existing e-com products, reusing them`);
  }

  console.log("E-commerce seeding complete!");
}

async function seedFoodServices(): Promise<void> {
  console.log("Seeding food delivery data...");

  const restaurantData: InsertFoodRestaurant[] = [
    {
      name: "Spice Garden",
      image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600",
      cuisineTypes: ["North Indian", "Mughlai"],
      rating: 4.3,
      deliveryTime: 30,
      deliveryFee: 50,
      minOrderValue: 149,
      address: "123 MG Road, Bangalore",
      lat: 12.9716,
      lng: 77.5946,
      phone: "9999999991",
      openingTime: "09:00",
      closingTime: "23:00",
      description: "Authentic North Indian cuisine with rich flavors",
      isActive: true,
    },
    {
      name: "Dragon Wok",
      image: "https://images.unsplash.com/photo-1552566626-52f8b828add9?w=600",
      cuisineTypes: ["Chinese", "Thai"],
      rating: 4.1,
      deliveryTime: 25,
      deliveryFee: 50,
      minOrderValue: 199,
      address: "45 Brigade Road, Bangalore",
      lat: 12.9716,
      lng: 77.5946,
      phone: "9999999991",
      openingTime: "09:00",
      closingTime: "23:00",
      description: "Pan-Asian delights with fresh ingredients",
      isActive: true,
    },
    {
      name: "Pizza Paradise",
      image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600",
      cuisineTypes: ["Italian", "Fast Food"],
      rating: 4.5,
      deliveryTime: 20,
      deliveryFee: 50,
      minOrderValue: 249,
      address: "78 Church Street, Bangalore",
      lat: 12.9716,
      lng: 77.5946,
      phone: "9999999991",
      openingTime: "09:00",
      closingTime: "23:00",
      description: "Wood-fired pizzas and Italian favorites",
      isActive: true,
    },
    {
      name: "Dosa Corner",
      image: "https://images.unsplash.com/photo-1630383249896-424e482df921?w=600",
      cuisineTypes: ["South Indian"],
      rating: 4.4,
      deliveryTime: 15,
      deliveryFee: 50,
      minOrderValue: 99,
      address: "22 Jayanagar, Bangalore",
      lat: 12.9716,
      lng: 77.5946,
      phone: "9999999991",
      openingTime: "09:00",
      closingTime: "23:00",
      description: "Crispy dosas and authentic South Indian meals",
      isActive: true,
    },
    {
      name: "Biryani House",
      image: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600",
      cuisineTypes: ["Biryani", "Mughlai"],
      rating: 4.6,
      deliveryTime: 35,
      deliveryFee: 50,
      minOrderValue: 199,
      address: "56 Koramangala, Bangalore",
      lat: 12.9716,
      lng: 77.5946,
      phone: "9999999991",
      openingTime: "09:00",
      closingTime: "23:00",
      description: "Hyderabadi dum biryani cooked to perfection",
      isActive: true,
    },
  ];

  const existingRestaurants = await FoodRestaurant.find({}, { name: 1 }).lean();
  const restaurantIdByName = new Map(existingRestaurants.map((restaurant) => [restaurant.name, String(restaurant._id)]));
  let createdRestaurantCount = 0;

  for (const restaurant of restaurantData) {
    const existingRestaurantId = restaurantIdByName.get(restaurant.name);

    if (existingRestaurantId) {
      await FoodRestaurant.findByIdAndUpdate(existingRestaurantId, restaurant, { new: true });
      continue;
    }

    const createdRestaurant = await FoodRestaurant.create({
      _id: generateId("rest"),
      ...restaurant,
    });

    restaurantIdByName.set(restaurant.name, String(createdRestaurant._id));
    createdRestaurantCount += 1;
  }

  if (createdRestaurantCount > 0) {
    console.log(`${createdRestaurantCount} food restaurants created`);
  } else {
    console.log(`Found ${existingRestaurants.length} existing food restaurants, updated them in place`);
  }

  const menuTemplatesByRestaurantName: Record<string, Array<Omit<InsertFoodMenuItem, "restaurantId">>> = {
    "Spice Garden": [
      {
        name: "Butter Chicken",
        description: "Tender chicken in creamy tomato gravy",
        price: 320,
        category: "Main Course",
        image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=600",
        isVegetarian: false,
        isAvailable: true,
      },
      {
        name: "Paneer Butter Masala",
        description: "Cottage cheese in rich butter gravy",
        price: 280,
        category: "Main Course",
        image: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Garlic Naan",
        description: "Fresh baked garlic bread",
        price: 60,
        category: "Breads",
        image: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Chicken Tikka",
        description: "Char-grilled chicken tikka with smoky spices",
        price: 310,
        category: "Starters",
        image: "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=600",
        isVegetarian: false,
        isAvailable: true,
      },
    ],
    "Dragon Wok": [
      {
        name: "Veg Manchurian",
        description: "Crispy veggie balls in tangy sauce",
        price: 220,
        category: "Starters",
        image: "https://images.unsplash.com/photo-1547592180-85f173990554?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Chicken Fried Rice",
        description: "Wok-tossed rice with chicken",
        price: 280,
        category: "Main Course",
        image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600",
        isVegetarian: false,
        isAvailable: true,
      },
      {
        name: "Hakka Noodles",
        description: "Stir-fried noodles with vegetables",
        price: 240,
        category: "Main Course",
        image: "https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Thai Basil Chicken",
        description: "Savory basil chicken with peppers and jasmine rice",
        price: 330,
        category: "Chef Specials",
        image: "https://images.unsplash.com/photo-1562967916-eb82221dfb92?w=600",
        isVegetarian: false,
        isAvailable: true,
      },
    ],
    "Pizza Paradise": [
      {
        name: "Margherita Pizza",
        description: "Classic tomato and mozzarella",
        price: 299,
        category: "Pizzas",
        image: "https://images.unsplash.com/photo-1604382355076-af4b0eb60143?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Pepperoni Pizza",
        description: "Loaded with pepperoni slices",
        price: 449,
        category: "Pizzas",
        image: "https://images.unsplash.com/photo-1628840042765-356cda07504e?w=600",
        isVegetarian: false,
        isAvailable: true,
      },
      {
        name: "Pasta Alfredo",
        description: "Creamy white sauce pasta",
        price: 329,
        category: "Pasta",
        image: "https://images.unsplash.com/photo-1645112411341-6c4fd023714a?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Garlic Bread Supreme",
        description: "Toasted garlic bread with herbs and cheese",
        price: 179,
        category: "Sides",
        image: "https://images.unsplash.com/photo-1573140247632-f8fd74997d5c?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
    ],
    "Dosa Corner": [
      {
        name: "Masala Dosa",
        description: "Classic dosa with spiced potato filling",
        price: 120,
        category: "Dosas",
        image: "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Idli Vada Combo",
        description: "Soft idlis and crispy vada with chutney and sambar",
        price: 110,
        category: "Breakfast",
        image: "https://images.unsplash.com/photo-1630409351217-bc4fa6422075?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Ghee Roast Dosa",
        description: "Crispy roast dosa finished with aromatic ghee",
        price: 145,
        category: "Dosas",
        image: "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Filter Coffee",
        description: "Fresh brewed South Indian filter coffee",
        price: 45,
        category: "Beverages",
        image: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
    ],
    "Biryani House": [
      {
        name: "Chicken Biryani",
        description: "Fragrant basmati rice with chicken",
        price: 350,
        category: "Rice",
        image: "https://images.unsplash.com/photo-1701579231305-d84d8af9a3fd?w=600",
        isVegetarian: false,
        isAvailable: true,
      },
      {
        name: "Mutton Biryani",
        description: "Slow-cooked biryani with tender mutton pieces",
        price: 420,
        category: "Rice",
        image: "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=600",
        isVegetarian: false,
        isAvailable: true,
      },
      {
        name: "Veg Biryani",
        description: "Aromatic biryani with garden vegetables and spices",
        price: 240,
        category: "Rice",
        image: "https://images.unsplash.com/photo-1701579231373-4298f0b7e159?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
      {
        name: "Double Ka Meetha",
        description: "Traditional Hyderabadi dessert with bread and saffron",
        price: 130,
        category: "Desserts",
        image: "https://images.unsplash.com/photo-1576618148400-f54bed99fcfd?w=600",
        isVegetarian: true,
        isAvailable: true,
      },
    ],
  };

  let createdMenuItemCount = 0;

  for (const [restaurantName, menuTemplates] of Object.entries(menuTemplatesByRestaurantName)) {
    const restaurantId = restaurantIdByName.get(restaurantName);
    if (!restaurantId) {
      continue;
    }

    const existingMenuItems = await FoodMenuItem.find({ restaurantId }, { name: 1 }).lean();
    const existingMenuNames = new Set(existingMenuItems.map((item) => item.name));
    const missingMenuItems = menuTemplates.filter((item) => !existingMenuNames.has(item.name));

    if (missingMenuItems.length === 0) {
      continue;
    }

    await FoodMenuItem.create(
      missingMenuItems.map((item) => ({
        _id: generateId("menu"),
        restaurantId,
        ...item,
      }))
    );

    createdMenuItemCount += missingMenuItems.length;
  }

  if (createdMenuItemCount > 0) {
    console.log(`${createdMenuItemCount} food menu items created`);
  } else {
    console.log("Food menu items already seeded, reusing them");
  }
}

async function seedHotels(): Promise<void> {
  console.log("Seeding hotel data...");

  const hotelData: InsertHotel[] = [
    {
      name: "Grand Palace Hotel",
      description: "Luxury 5-star hotel in the heart of the city",
      image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600",
      images: ["https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600"],
      city: "Bangalore",
      address: "MG Road, Bangalore",
      lat: 12.9751,
      lng: 77.6050,
      rating: 4.7,
      reviewCount: 612,
      amenities: ["WiFi", "Pool", "Spa", "Gym", "Restaurant", "Bar"],
      propertyType: "Hotel",
      starRating: 5,
      priceRange: "₹6,500 - ₹12,500",
      phone: "9999999992",
      email: "grandpalace@cityhub.com",
      website: "https://grandpalace.example.com",
      checkInTime: "14:00",
      checkOutTime: "11:00",
      isActive: true,
    },
    {
      name: "Comfort Inn Express",
      description: "Budget-friendly hotel with all essentials",
      image: "https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=600",
      images: ["https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=600"],
      city: "Bangalore",
      address: "Koramangala, Bangalore",
      lat: 12.9352,
      lng: 77.6245,
      rating: 4.0,
      reviewCount: 248,
      amenities: ["WiFi", "AC", "TV", "Parking", "Breakfast", "Work Desk"],
      propertyType: "Hotel",
      starRating: 3,
      priceRange: "₹2,200 - ₹4,100",
      phone: "9999999993",
      email: "comfortinn@cityhub.com",
      checkInTime: "13:00",
      checkOutTime: "11:00",
      isActive: true,
    },
    {
      name: "Seaside Resort",
      description: "Beautiful beachfront resort",
      image: "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=600",
      images: ["https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=600"],
      city: "Goa",
      address: "Calangute Beach, Goa",
      lat: 15.5439,
      lng: 73.7553,
      rating: 4.5,
      reviewCount: 431,
      amenities: ["WiFi", "Pool", "Beach Access", "Restaurant", "Bar", "Spa", "Airport Shuttle"],
      propertyType: "Resort",
      starRating: 4,
      priceRange: "₹5,200 - ₹9,800",
      phone: "9999999994",
      email: "seaside@cityhub.com",
      checkInTime: "15:00",
      checkOutTime: "11:00",
      isActive: true,
    },
    {
      name: "Royal Heritage Hotel",
      description: "Heritage property with modern amenities",
      image: "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=600",
      images: ["https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=600"],
      city: "Jaipur",
      address: "MI Road, Jaipur",
      lat: 26.9124,
      lng: 75.7873,
      rating: 4.6,
      reviewCount: 389,
      amenities: ["WiFi", "Pool", "Spa", "Heritage Walk", "Restaurant", "Bar"],
      propertyType: "Boutique",
      starRating: 5,
      priceRange: "₹6,800 - ₹11,400",
      phone: "9999999995",
      email: "royalheritage@cityhub.com",
      checkInTime: "14:00",
      checkOutTime: "12:00",
      isActive: true,
    },
    {
      name: "Palm Grove Villa Stays",
      description: "Private villa retreat with curated family experiences and poolside dining.",
      image: "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=600",
      images: [
        "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=600",
        "https://images.unsplash.com/photo-1505693416388-cb4b73f8f4df?w=600",
      ],
      city: "Pondicherry",
      address: "Auroville Beach Road, Pondicherry",
      lat: 11.9685,
      lng: 79.8357,
      rating: 4.8,
      reviewCount: 274,
      amenities: ["WiFi", "Pool", "Parking", "Breakfast", "Kitchenette", "Pet Friendly"],
      propertyType: "Villa",
      starRating: 5,
      priceRange: "₹7,500 - ₹13,900",
      phone: "9999999996",
      email: "palmgrove@cityhub.com",
      checkInTime: "14:00",
      checkOutTime: "11:00",
      isActive: true,
    },
    {
      name: "Urban Nest Apartments",
      description: "Serviced apartments tailored for business and long-stay guests.",
      image: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=600",
      images: ["https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=600"],
      city: "Hyderabad",
      address: "HITEC City Main Road, Hyderabad",
      lat: 17.4435,
      lng: 78.3772,
      rating: 4.2,
      reviewCount: 198,
      amenities: ["WiFi", "AC", "Parking", "Gym", "Kitchenette", "Work Desk"],
      propertyType: "Apartment",
      starRating: 4,
      priceRange: "₹3,400 - ₹6,300",
      phone: "9999999997",
      email: "urbannest@cityhub.com",
      checkInTime: "13:00",
      checkOutTime: "11:00",
      isActive: true,
    },
    {
      name: "Cedar Peak Resort",
      description: "Scenic hillside resort with spa rituals, heated pool, and panoramic decks.",
      image: "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=600",
      images: ["https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=600"],
      city: "Ooty",
      address: "Hill View Estate, Ooty",
      lat: 11.4102,
      lng: 76.6950,
      rating: 4.7,
      reviewCount: 456,
      amenities: ["WiFi", "Pool", "Spa", "Gym", "Restaurant", "Breakfast", "Parking"],
      propertyType: "Resort",
      starRating: 5,
      priceRange: "₹8,100 - ₹14,500",
      phone: "9999999998",
      email: "cedarpeak@cityhub.com",
      checkInTime: "14:00",
      checkOutTime: "11:00",
      isActive: true,
    },
    {
      name: "Lotus Courtyard Homestay",
      description: "Warm host-led stay with local breakfast, airy courtyards, and neighborhood charm.",
      image: "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=600",
      images: ["https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=600"],
      city: "Mysore",
      address: "Gokulam 3rd Stage, Mysore",
      lat: 12.3345,
      lng: 76.6320,
      rating: 4.4,
      reviewCount: 167,
      amenities: ["WiFi", "Breakfast", "Parking", "Pet Friendly", "Heritage Walk"],
      propertyType: "Homestay",
      starRating: 4,
      priceRange: "₹2,900 - ₹5,100",
      phone: "9999999991",
      email: "lotuscourtyard@cityhub.com",
      checkInTime: "12:30",
      checkOutTime: "10:30",
      isActive: true,
    },
  ];

  const seededHotels: any[] = [];
  let createdHotelCount = 0;
  let updatedHotelCount = 0;

  for (const hotel of hotelData) {
    const existingHotel = await Hotel.findOne({ name: hotel.name });

    if (existingHotel) {
      const updatedHotel = await Hotel.findByIdAndUpdate(existingHotel._id, hotel, { new: true });
      if (updatedHotel) {
        seededHotels.push(updatedHotel);
      }
      updatedHotelCount++;
      continue;
    }

    const createdHotel = await Hotel.create({
      _id: generateId("hotel"),
      ...hotel,
    });
    seededHotels.push(createdHotel);
    createdHotelCount++;
  }

  let createdRoomCount = 0;
  let updatedRoomCount = 0;

  for (let hotelIndex = 0; hotelIndex < seededHotels.length; hotelIndex++) {
    const hotel = seededHotels[hotelIndex];
    const baseStandardPrice = hotel.starRating >= 5 ? 5200 : hotel.starRating >= 4 ? 3600 : 2400;
    const roomTemplates = [
      {
        roomNumber: `${hotelIndex + 1}01`,
        name: "Single Room",
        type: "single",
        roomType: "Single",
        description: "Compact room for solo travelers with work-friendly layout.",
        capacity: 1,
        maxGuests: 1,
        price: baseStandardPrice,
        amenities: ["WiFi", "AC", "Work Desk"],
        totalRooms: 10,
        availableRooms: 7,
      },
      {
        roomNumber: `${hotelIndex + 1}02`,
        name: "Deluxe Room",
        type: "deluxe",
        roomType: "Deluxe",
        description: "Spacious stay with breakfast and elevated amenities.",
        capacity: 2,
        maxGuests: 2,
        price: baseStandardPrice + 1800,
        amenities: ["WiFi", "AC", "Breakfast", "TV", "Parking"],
        totalRooms: 14,
        availableRooms: 10,
      },
      {
        roomNumber: `${hotelIndex + 1}03`,
        name: "Suite Room",
        type: "suite",
        roomType: hotel.propertyType === "Apartment" ? "Double" : "Suite",
        description: "Premium room with generous space and signature hotel services.",
        capacity: hotel.propertyType === "Apartment" ? 3 : 4,
        maxGuests: hotel.propertyType === "Apartment" ? 3 : 4,
        price: baseStandardPrice + 3600,
        amenities: ["WiFi", "AC", "Mini Bar", "City View", "Breakfast"],
        totalRooms: 6,
        availableRooms: 4,
      },
    ];

    for (const roomTemplate of roomTemplates) {
      const payload = {
        hotelId: hotel._id,
        roomNumber: roomTemplate.roomNumber,
        name: roomTemplate.name,
        type: roomTemplate.type,
        roomType: roomTemplate.roomType,
        description: roomTemplate.description,
        price: roomTemplate.price,
        capacity: roomTemplate.capacity,
        maxGuests: roomTemplate.maxGuests,
        amenities: roomTemplate.amenities,
        images: hotel.images?.length ? hotel.images : [hotel.image],
        totalRooms: roomTemplate.totalRooms,
        availableRooms: roomTemplate.availableRooms,
        isAvailable: true,
      };

      const existingRoom = await HotelRoom.findOne({ hotelId: hotel._id, roomNumber: roomTemplate.roomNumber });

      if (existingRoom) {
        await HotelRoom.findByIdAndUpdate(existingRoom._id, payload, { new: true });
        updatedRoomCount++;
      } else {
        await HotelRoom.create({
          _id: generateId("room"),
          ...payload,
        });
        createdRoomCount++;
      }
    }
  }

  console.log(`Hotel seed synced: ${createdHotelCount} created, ${updatedHotelCount} updated`);
  console.log(`Hotel room seed synced: ${createdRoomCount} created, ${updatedRoomCount} updated`);
}

async function seedTaxi(): Promise<void> {
  const existingTaxiTypes = await TaxiVehicleType.find();
  if (existingTaxiTypes.length > 0) {
    console.log("Taxi vehicle types already seeded, skipping");
    return;
  }

  console.log("Seeding taxi data...");

  const taxiData: InsertTaxiVehicleType[] = [
    {
      name: "Auto",
      description: "Affordable 3-wheeler rides",
      baseFare: 25,
      perKmRate: 12,
      perMinRate: 1,
      capacity: 3,
      icon: "auto",
    },
    {
      name: "Mini",
      description: "Compact car for city rides",
      baseFare: 40,
      perKmRate: 14,
      perMinRate: 1.5,
      capacity: 4,
      icon: "car-mini",
    },
    {
      name: "Sedan",
      description: "Comfortable sedan rides",
      baseFare: 60,
      perKmRate: 18,
      perMinRate: 2,
      capacity: 4,
      icon: "car-sedan",
    },
    {
      name: "SUV",
      description: "Spacious SUV for groups",
      baseFare: 80,
      perKmRate: 22,
      perMinRate: 2.5,
      capacity: 6,
      icon: "car-suv",
    },
  ];
  await TaxiVehicleType.create(
    taxiData.map((vt) => ({
      _id: generateId("tvtype"),
      image: "https://images.unsplash.com/photo-1552820728-8ac41f1ce891?w=400",
      pricePerKm: vt.perKmRate,
      pricePerMinute: vt.perMinRate,
      ...vt,
    }))
  );
  console.log("4 taxi vehicle types created");
}

async function seedMoving(): Promise<void> {
  const existingMovingTypes = await MovingVehicleType.find();
  if (existingMovingTypes.length > 0) {
    console.log("Moving vehicle types already seeded, skipping");
    return;
  }

  console.log("Seeding moving services data...");

  const vehicleData: InsertMovingVehicleType[] = [
    {
      name: "Two Wheeler",
      description: "Perfect for small packages and documents",
      basePrice: 50,
      pricePerKm: 8,
      capacity: "Up to 20 kg",
      icon: "bike",
    },
    {
      name: "Auto Rickshaw",
      description: "Good for medium packages",
      basePrice: 100,
      pricePerKm: 12,
      capacity: "Up to 50 kg",
      icon: "auto",
    },
    {
      name: "Mini Truck",
      description: "Ideal for furniture and appliances",
      basePrice: 300,
      pricePerKm: 18,
      capacity: "Up to 500 kg",
      icon: "truck",
    },
    {
      name: "Large Truck",
      description: "For full house shifting",
      basePrice: 800,
      pricePerKm: 25,
      capacity: "Up to 2000 kg",
      icon: "truck-large",
    },
  ];
  await MovingVehicleType.create(
    vehicleData.map((vt) => ({
      _id: generateId("mvtype"),
      image: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=400",
      baseFare: vt.basePrice,
      ...vt,
    }))
  );
  console.log("4 moving vehicle types created");
}

async function seedCityServices(): Promise<void> {
  const existingServiceCats = await CityServiceCategory.find();
  if (existingServiceCats.length > 0) {
    console.log("City service categories already seeded, skipping");
    return;
  }

  console.log("Seeding city services data...");

  const serviceCatData: InsertCityServiceCategory[] = [
    {
      name: "Cleaning",
      description: "Home and office cleaning services",
      image: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=400",
      icon: "sparkles",
    },
    {
      name: "Plumbing",
      description: "Plumbing repair and installation",
      image: "https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?w=400",
      icon: "wrench",
    },
    {
      name: "Electrician",
      description: "Electrical repair and wiring",
      image: "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=400",
      icon: "zap",
    },
    {
      name: "Painting",
      description: "Home and wall painting",
      image: "https://images.unsplash.com/photo-1562259929-b4e1fd3aef09?w=400",
      icon: "paintbrush",
    },
    {
      name: "Pest Control",
      description: "Pest removal and prevention",
      image: "https://images.unsplash.com/photo-1632935190508-1cbc0a1e02cd?w=400",
      icon: "bug",
    },
  ];

  const insertedServiceCats = await CityServiceCategory.create(
    serviceCatData.map((cat) => ({
      _id: generateId("scat"),
      ...cat,
    }))
  );

  const serviceItems: Record<string, Array<{ name: string; price: number; duration: string; rating: number }>> = {
    Cleaning: [
      { name: "Full Home Deep Cleaning", price: 2499, duration: "4-5 hours", rating: 4.5 },
      { name: "Bathroom Cleaning", price: 499, duration: "1 hour", rating: 4.3 },
      { name: "Kitchen Deep Clean", price: 799, duration: "2 hours", rating: 4.4 },
    ],
    Plumbing: [
      { name: "Tap Repair/Replacement", price: 299, duration: "30-45 min", rating: 4.3 },
      { name: "Toilet Repair", price: 499, duration: "1 hour", rating: 4.1 },
    ],
    Electrician: [
      { name: "Fan Installation", price: 299, duration: "30-45 min", rating: 4.4 },
      { name: "Switchboard Repair", price: 199, duration: "30 min", rating: 4.2 },
    ],
    Painting: [
      { name: "1 Room Painting", price: 4999, duration: "1-2 days", rating: 4.5 },
      { name: "Full Home Painting", price: 14999, duration: "3-5 days", rating: 4.6 },
    ],
    "Pest Control": [
      { name: "General Pest Control", price: 999, duration: "1-2 hours", rating: 4.4 },
      { name: "Cockroach Treatment", price: 799, duration: "1 hour", rating: 4.3 },
    ],
  };

  const cityServiceData: any[] = [];
  for (const cat of insertedServiceCats) {
    const items = serviceItems[cat.name] || [];
    for (const item of items) {
      // Parse duration to get an average in minutes
      let durationMinutes = 60; // default
      if (item.duration.includes("hour")) {
        const match = item.duration.match(/(\d+)/);
        if (match) durationMinutes = parseInt(match[1]) * 60;
      } else if (item.duration.includes("day")) {
        const match = item.duration.match(/(\d+)/);
        if (match) durationMinutes = parseInt(match[1]) * 24 * 60;
      } else if (item.duration.includes("min")) {
        const match = item.duration.match(/(\d+)/);
        if (match) durationMinutes = parseInt(match[1]);
      }
      
      cityServiceData.push({
        _id: generateId("csvc"),
        categoryId: cat._id,
        name: item.name,
        price: item.price,
        duration: durationMinutes,
        image: cat.image || "https://images.unsplash.com/photo-1633365753852-9f177342d25e?w=400",
        rating: item.rating,
        description: `Professional ${cat.name.toLowerCase()} service`,
        isActive: true,
      });
    }
  }

  if (cityServiceData.length > 0) {
    await CityService.create(cityServiceData);
  }
  console.log(`${insertedServiceCats.length} service categories with ${cityServiceData.length} services created`);
  console.log("All database seeding completed successfully!");
}
