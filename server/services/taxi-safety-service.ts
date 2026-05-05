import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import type { EmergencyContact, RoutePoint, SafetyNotification, SafetyNotificationSeverity, SafetyNotificationType, TaxiRide } from "@shared/schema";

type SafetyDeliveryResult = {
  contactId: string;
  channel: "sms" | "email" | "simulation";
  delivered: boolean;
  recipient: string;
  message: string;
  error?: string;
};

type TwilioConfig = {
  accountSid: string;
  authToken: string;
  fromNumber: string;
};

function getSafetyKey() {
  const source = process.env.SAFETY_DATA_KEY || process.env.SESSION_SECRET || "city-bell-safety-dev-key";
  return createHash("sha256").update(source).digest();
}

function getTwilioConfig(): TwilioConfig | null {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    return null;
  }

  return { accountSid, authToken, fromNumber };
}

export function encryptSafetyPayload(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getSafetyKey(), iv);
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  const encrypted = Buffer.concat([cipher.update(serialized, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSafetyPayload<T>(payload?: string | null) {
  if (!payload) {
    return null;
  }

  const [ivEncoded, authTagEncoded, encryptedEncoded] = payload.split(".");
  if (!ivEncoded || !authTagEncoded || !encryptedEncoded) {
    return null;
  }

  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      getSafetyKey(),
      Buffer.from(ivEncoded, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(authTagEncoded, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedEncoded, "base64url")),
      decipher.final(),
    ]).toString("utf8");

    try {
      return JSON.parse(decrypted) as T;
    } catch {
      return decrypted as T;
    }
  } catch {
    return null;
  }
}

export function createTrackingToken() {
  return randomBytes(24).toString("base64url");
}

export function createRideOtp(length = 4) {
  return Array.from({ length }, () => Math.floor(Math.random() * 10)).join("");
}

export function buildSafetyNotification(input: {
  type: SafetyNotificationType;
  title: string;
  message: string;
  severity?: SafetyNotificationSeverity;
  metadata?: Record<string, string>;
}) {
  return {
    type: input.type,
    title: input.title,
    message: input.message,
    severity: input.severity ?? "info",
    createdAt: new Date(),
    metadata: input.metadata,
  } satisfies SafetyNotification;
}

export function appendSafetyNotification(
  notifications: SafetyNotification[] | undefined,
  notification: SafetyNotification,
) {
  const next = [...(notifications ?? []), notification];
  return next.slice(-20);
}

export function buildTrackingUrl(baseUrl: string, trackingToken: string) {
  const normalizedBaseUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${normalizedBaseUrl}/taxi/track/${trackingToken}`;
}

export function buildTripStatusShareMessage(input: {
  ride: Pick<TaxiRide, "driverName" | "vehicleNumber" | "pickupAddress" | "dropAddress" | "status">;
  etaMinutes?: number | null;
  trackingUrl: string;
}) {
  const driverPart = input.ride.driverName ? `Driver: ${input.ride.driverName}` : "Driver assigned";
  const etaPart = typeof input.etaMinutes === "number" ? `ETA: ${input.etaMinutes} min` : "ETA updating";
  const vehiclePart = input.ride.vehicleNumber ? `Vehicle: ${input.ride.vehicleNumber}` : "Vehicle assigned";
  return [
    "Track my City Bell ride",
    driverPart,
    vehiclePart,
    etaPart,
    `From: ${input.ride.pickupAddress}`,
    `To: ${input.ride.dropAddress}`,
    `Status: ${input.ride.status.replaceAll("_", " ")}`,
    `Live map: ${input.trackingUrl}`,
  ].join("\n");
}

function toMeters(point: { lat: number; lng: number }, originLat: number) {
  const latFactor = 111_320;
  const lngFactor = Math.cos((originLat * Math.PI) / 180) * 111_320;
  return {
    x: point.lng * lngFactor,
    y: point.lat * latFactor,
  };
}

function distanceToSegmentMeters(point: RoutePoint, start: RoutePoint, end: RoutePoint) {
  const referenceLat = (point.lat + start.lat + end.lat) / 3;
  const p = toMeters(point, referenceLat);
  const a = toMeters(start, referenceLat);
  const b = toMeters(end, referenceLat);

  const abX = b.x - a.x;
  const abY = b.y - a.y;
  const apX = p.x - a.x;
  const apY = p.y - a.y;
  const abSquared = (abX ** 2) + (abY ** 2);
  const t = abSquared === 0 ? 0 : Math.min(1, Math.max(0, ((apX * abX) + (apY * abY)) / abSquared));
  const closestX = a.x + (abX * t);
  const closestY = a.y + (abY * t);
  return Math.hypot(p.x - closestX, p.y - closestY);
}

export function calculateRouteDeviationMeters(point: RoutePoint, geometry?: RoutePoint[] | [number, number][]) {
  if (!geometry || geometry.length < 2) {
    return 0;
  }

  const normalizedGeometry = geometry.map((item) => Array.isArray(item)
    ? { lat: item[0], lng: item[1] }
    : item);

  let minDistance = Number.POSITIVE_INFINITY;

  for (let index = 0; index < normalizedGeometry.length - 1; index += 1) {
    minDistance = Math.min(
      minDistance,
      distanceToSegmentMeters(point, normalizedGeometry[index], normalizedGeometry[index + 1]),
    );
  }

  return Number.isFinite(minDistance) ? minDistance : 0;
}

async function sendTwilioSms(config: TwilioConfig, to: string, body: string) {
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.accountSid}:${config.authToken}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      To: to,
      From: config.fromNumber,
      Body: body,
    }).toString(),
  });

  if (!response.ok) {
    throw new Error(`Twilio responded with ${response.status}`);
  }
}

export async function deliverEmergencyAlerts(input: {
  contacts: EmergencyContact[];
  message: string;
}) {
  const twilioConfig = getTwilioConfig();
  const results: SafetyDeliveryResult[] = [];

  for (const contact of input.contacts) {
    if (twilioConfig) {
      try {
        await sendTwilioSms(twilioConfig, contact.phone, input.message);
        results.push({
          contactId: contact.id,
          channel: "sms",
          delivered: true,
          recipient: contact.phone,
          message: "Emergency alert sent via Twilio SMS",
        });
        continue;
      } catch (error) {
        results.push({
          contactId: contact.id,
          channel: "sms",
          delivered: false,
          recipient: contact.phone,
          message: "Failed to deliver Twilio SMS alert",
          error: error instanceof Error ? error.message : "Unknown SMS delivery failure",
        });
        continue;
      }
    }

    results.push({
      contactId: contact.id,
      channel: "simulation",
      delivered: true,
      recipient: contact.phone,
      message: "Simulated safety alert delivery (configure Twilio env vars for live SMS)",
    });
  }

  return results;
}