import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express } from "express";
import session from "express-session";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { z } from "zod";
import { storage } from "./storage";
import { emergencyContactSchema, type EmergencyContact, User as SelectUser, User, UserRole } from "@shared/schema";
import MongoStore from "connect-mongo";
import mongoose from "mongoose";
import { decryptSafetyPayload, encryptSafetyPayload } from "./services/taxi-safety-service";

declare global {
  namespace Express {
    interface User extends SelectUser {}
  }
}

const scryptAsync = promisify(scrypt);

function generateUserId() {
  return `user_${Date.now().toString(36)}_${randomBytes(6).toString("hex")}`;
}

function normalizeUser<T extends Record<string, any> | null | undefined>(user: T) {
  if (!user) {
    return null;
  }

  const plainUser = typeof user.toObject === "function" ? user.toObject() : user;

  const normalizedId = String(plainUser.id ?? plainUser._id ?? "");
  const role = plainUser.role ?? (plainUser.isAdmin ? UserRole.ADMIN : plainUser.isVendor ? UserRole.VENDOR : UserRole.CUSTOMER);
  const isAdmin = role === UserRole.ADMIN || Boolean(plainUser.isAdmin);
  const isVendor = role === UserRole.VENDOR || Boolean(plainUser.isVendor);

  return {
    ...plainUser,
    id: normalizedId,
    _id: normalizedId,
    role,
    isAdmin,
    isVendor,
  };
}

function stripPassword<T extends Record<string, any>>(user: T) {
  const {
    password: _password,
    loginPin: _loginPin,
    emergencyContactsEncrypted: _emergencyContactsEncrypted,
    ...userWithoutPassword
  } = user;
  return userWithoutPassword;
}

const emergencyContactInputSchema = emergencyContactSchema.omit({
  createdAt: true,
  updatedAt: true,
}).extend({
  id: z.string().optional(),
  email: z.preprocess(
    (value) => {
      if (typeof value !== "string") {
        return value;
      }

      const trimmedValue = value.trim();
      return trimmedValue.length > 0 ? trimmedValue : undefined;
    },
    z.string().email().optional(),
  ),
});

const emergencyContactListSchema = z.array(emergencyContactInputSchema).max(5, "You can save up to 5 emergency contacts");

function readEmergencyContacts(user: { emergencyContactsEncrypted?: string | null }) {
  return decryptSafetyPayload<EmergencyContact[]>(user.emergencyContactsEncrypted) ?? [];
}

async function saveEmergencyContacts(userId: string, contacts: EmergencyContact[]) {
  await User.findByIdAndUpdate(userId, {
    emergencyContactsEncrypted: encryptSafetyPayload(contacts),
    updatedAt: new Date(),
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

export async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

export function setupAuth(app: Express) {
  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    store: new MongoStore({
      client: mongoose.connection.getClient() as any,
      dbName: process.env.MONGO_DB_NAME || "city_serve_hub_dev",
    }),
    cookie: {
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  };

  app.set("trust proxy", 1);
  app.use(session(sessionSettings));
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = normalizeUser(
          (await storage.getUserByUsername(username)) ??
          (await User.findOne({ email: username }).lean())
        );
        if (!user || !(await comparePasswords(password, user.password))) {
          return done(null, false);
        }
        return done(null, user);
      } catch (err) {
        return done(err);
      }
    }),
  );

  passport.serializeUser((user, done) => done(null, String(user.id ?? user._id)));
  passport.deserializeUser(async (id: string, done) => {
    try {
      const user = normalizeUser(await storage.getUser(id));
      done(null, user || null);
    } catch (err) {
      done(err);
    }
  });

  app.post("/api/register", async (req, res, next) => {
    try {
      const { username, password, name, email, phone } = req.body;

      if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
      }

      if (username.length < 3) {
        return res.status(400).json({ message: "Username must be at least 3 characters" });
      }

      if (password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }

      const existingUser = await storage.getUserByUsername(username);
      if (existingUser) {
        return res.status(400).json({ message: "Username already exists" });
      }

      const [existingEmail, existingPhone] = await Promise.all([
        User.findOne({ email }).lean(),
        storage.getUserByPhone(phone),
      ]);

      if (existingEmail) {
        return res.status(400).json({ message: "Email already exists" });
      }

      if (existingPhone) {
        return res.status(400).json({ message: "Phone number already exists" });
      }

      const user = normalizeUser(await storage.createUser({
        _id: generateUserId(),
        username,
        password: await hashPassword(password),
        name,
        email,
        phone,
        role: UserRole.CUSTOMER,
        walletBalance: 0,
        isActive: true,
        isVerified: false,
      }));

      req.login(user, (err) => {
        if (err) return next(err);
        res.status(201).json(stripPassword(user));
      });
    } catch (err) {
      console.error("Registration error:", err);
      res.status(500).json({ message: "Registration failed. Please try again." });
    }
  });

  app.post("/api/login", (req, res, next) => {
    passport.authenticate("local", (err: any, user: SelectUser | false) => {
      if (err) {
        console.error("Login error:", err);
        return res.status(500).json({ message: "Login failed. Please try again." });
      }
      if (!user) {
        return res.status(401).json({ message: "Invalid username or password" });
      }
      req.login(user, (loginErr) => {
        if (loginErr) {
          console.error("Session error:", loginErr);
          return res.status(500).json({ message: "Login failed. Please try again." });
        }
        res.status(200).json(stripPassword(user));
      });
    })(req, res, next);
  });

  app.post("/api/check-phone", async (req, res) => {
    try {
      const { phone } = req.body;
      if (!phone || phone.length !== 10) {
        return res.status(400).json({ message: "Please enter a valid 10-digit phone number" });
      }
      const user = await storage.getUserByPhone(phone);
      res.json({ exists: !!user, name: user?.name || null, hasPinSet: !!user?.loginPin });
    } catch (err) {
      console.error("Phone check error:", err);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  app.post("/api/register-phone", async (req, res, next) => {
    try {
      const { phone, pin, name } = req.body;

      if (!phone || phone.length !== 10) {
        return res.status(400).json({ message: "Please enter a valid 10-digit phone number" });
      }
      if (!pin || pin.length < 4 || pin.length > 6) {
        return res.status(400).json({ message: "PIN must be 4-6 digits" });
      }
      if (!/^\d+$/.test(pin)) {
        return res.status(400).json({ message: "PIN must contain only digits" });
      }
      if (!name || name.length < 2) {
        return res.status(400).json({ message: "Name is required" });
      }

      const existingUser = await storage.getUserByPhone(phone);
      if (existingUser) {
        return res.status(400).json({ message: "Phone number already registered. Please login instead." });
      }

      const existingUsername = await storage.getUserByUsername(phone);
      if (existingUsername) {
        return res.status(400).json({ message: "Phone number already registered. Please login instead." });
      }

      const phoneEmail = `${phone}@phone.citybell.local`;
      const existingEmail = await User.findOne({ email: phoneEmail }).lean();
      if (existingEmail) {
        return res.status(400).json({ message: "Phone number already registered. Please login instead." });
      }

      const hashedPin = await hashPassword(pin);
      const user = normalizeUser(await storage.createUser({
        _id: generateUserId(),
        username: phone,
        password: hashedPin,
        name,
        email: phoneEmail,
        phone,
        role: UserRole.CUSTOMER,
        walletBalance: 0,
        isActive: true,
        isVerified: false,
      }));
      await storage.updateUserLoginPin(user.id, hashedPin);

      req.login(user, (err) => {
        if (err) return next(err);
        res.status(201).json(stripPassword(user));
      });
    } catch (err) {
      console.error("Phone registration error:", err);
      res.status(500).json({ message: "Registration failed. Please try again." });
    }
  });

  app.post("/api/login-phone", async (req, res, next) => {
    try {
      const { phone, pin } = req.body;

      if (!phone || phone.length !== 10) {
        return res.status(400).json({ message: "Please enter a valid 10-digit phone number" });
      }
      if (!pin) {
        return res.status(400).json({ message: "Please enter your PIN" });
      }

      const user = normalizeUser(await storage.getUserByPhone(phone));
      if (!user) {
        return res.status(401).json({ message: "No account found with this phone number" });
      }

      if (!user.loginPin) {
        return res.status(400).json({ message: "You haven't set a login PIN yet. Please set one first." });
      }

      const isValid = await comparePasswords(pin, user.loginPin);
      if (!isValid) {
        return res.status(401).json({ message: "Incorrect PIN. Please try again." });
      }

      req.login(user, (err) => {
        if (err) return next(err);
        res.status(200).json(stripPassword(user));
      });
    } catch (err) {
      console.error("Phone login error:", err);
      res.status(500).json({ message: "Login failed. Please try again." });
    }
  });

  app.post("/api/set-pin", async (req, res, next) => {
    try {
      const { phone, pin } = req.body;

      if (!phone || phone.length !== 10) {
        return res.status(400).json({ message: "Please enter a valid 10-digit phone number" });
      }
      if (!pin || pin.length < 4 || pin.length > 6) {
        return res.status(400).json({ message: "PIN must be 4-6 digits" });
      }
      if (!/^\d+$/.test(pin)) {
        return res.status(400).json({ message: "PIN must contain only digits" });
      }

      const user = normalizeUser(await storage.getUserByPhone(phone));
      if (!user) {
        return res.status(404).json({ message: "No account found with this phone number" });
      }

      if (user.loginPin) {
        return res.status(400).json({ message: "PIN already set. Please login with your PIN." });
      }

      const hashedPin = await hashPassword(pin);
      await storage.updateUserLoginPin(user.id, hashedPin);

      req.login(user, (err) => {
        if (err) return next(err);
        res.status(200).json(stripPassword(user));
      });
    } catch (err) {
      console.error("Set PIN error:", err);
      res.status(500).json({ message: "Failed to set PIN. Please try again." });
    }
  });

  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      res.sendStatus(200);
    });
  });

  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) {
      return res.sendStatus(401);
    }
    res.json(stripPassword(normalizeUser(req.user!)!));
  });

  app.patch("/api/user/profile", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Please login to continue" });
    }
    try {
      const { name, email, phone } = req.body;
      const updatedUser = await storage.updateUserProfile(req.user!.id, { name, email, phone });
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }
      res.json(stripPassword(normalizeUser(updatedUser)!));
    } catch (error) {
      res.status(500).json({ message: "Failed to update profile" });
    }
  });

  app.patch("/api/user/password", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Please login to continue" });
    }
    try {
      const { currentPassword, newPassword } = req.body;
      const user = await storage.getUser(req.user!.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      const isValid = await comparePasswords(currentPassword, user.password);
      if (!isValid) {
        return res.status(400).json({ message: "Current password is incorrect" });
      }
      const hashedPassword = await hashPassword(newPassword);
      await storage.updateUserPassword(req.user!.id, hashedPassword);
      res.json({ message: "Password changed successfully" });
    } catch (error) {
      res.status(500).json({ message: "Failed to change password" });
    }
  });

  app.get("/api/user/emergency-contacts", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Please login to continue" });
    }

    const user = await User.findById(req.user!.id).lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json(readEmergencyContacts(user));
  });

  app.put("/api/user/emergency-contacts", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Please login to continue" });
    }

    const parsed = emergencyContactListSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid emergency contacts" });
    }

    const timestamp = new Date();
    const contacts = parsed.data.map((contact, index) => ({
      id: contact.id ?? `ec_${timestamp.getTime().toString(36)}_${index}`,
      name: contact.name,
      phone: contact.phone,
      email: contact.email,
      relationship: contact.relationship,
      createdAt: timestamp,
      updatedAt: timestamp,
    } satisfies EmergencyContact));

    await saveEmergencyContacts(req.user!.id, contacts);
    res.json(contacts);
  });

  app.post("/api/user/emergency-contacts", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Please login to continue" });
    }

    const parsed = emergencyContactInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid emergency contact" });
    }

    const user = await User.findById(req.user!.id).lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const existingContacts = readEmergencyContacts(user);
    if (existingContacts.length >= 5) {
      return res.status(400).json({ message: "You can save up to 5 emergency contacts" });
    }

    const now = new Date();
    const nextContact = {
      id: parsed.data.id ?? `ec_${now.getTime().toString(36)}`,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      relationship: parsed.data.relationship,
      createdAt: now,
      updatedAt: now,
    } satisfies EmergencyContact;

    const contacts = [...existingContacts, nextContact];
    await saveEmergencyContacts(req.user!.id, contacts);
    res.status(201).json(nextContact);
  });

  app.patch("/api/user/emergency-contacts/:contactId", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Please login to continue" });
    }

    const parsed = emergencyContactInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid emergency contact" });
    }

    const user = await User.findById(req.user!.id).lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const contacts = readEmergencyContacts(user);
    const contactIndex = contacts.findIndex((contact) => contact.id === req.params.contactId);
    if (contactIndex === -1) {
      return res.status(404).json({ message: "Emergency contact not found" });
    }

    const existingContact = contacts[contactIndex];
    const nextContact = {
      ...existingContact,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      relationship: parsed.data.relationship,
      updatedAt: new Date(),
    } satisfies EmergencyContact;

    contacts[contactIndex] = nextContact;
    await saveEmergencyContacts(req.user!.id, contacts);
    res.json(nextContact);
  });

  app.delete("/api/user/emergency-contacts/:contactId", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Please login to continue" });
    }

    const user = await User.findById(req.user!.id).lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const contacts = readEmergencyContacts(user);
    const nextContacts = contacts.filter((contact) => contact.id !== req.params.contactId);
    if (nextContacts.length === contacts.length) {
      return res.status(404).json({ message: "Emergency contact not found" });
    }

    await saveEmergencyContacts(req.user!.id, nextContacts);
    res.status(204).send();
  });
}

export function requireAuth(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "Please login to continue" });
  }
  next();
}

export function requireAdmin(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "Please login to continue" });
  }
  if (!req.user?.isAdmin) {
    return res.status(403).json({ message: "Access denied" });
  }
  next();
}

export function requireVendor(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "Please login to continue" });
  }
  if (!req.user?.isVendor) {
    return res.status(403).json({ message: "Vendor access required" });
  }
  next();
}

export function requirePartner(type: string) {
  return (req: Express.Request, res: Express.Response, next: Express.NextFunction) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Please login to continue" });
    }
    if (!req.user?.isVendor || req.user?.partnerType !== type) {
      return res.status(403).json({ message: `${type} partner access required` });
    }
    next();
  };
}
