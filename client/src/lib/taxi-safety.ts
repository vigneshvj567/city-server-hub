import type { EmergencyContact, SafetyNotification, TaxiRide } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";

export type RideDriverProfile = {
  id: string | null;
  name: string;
  phone: string | null;
  vehicleNumber: string | null;
  vehicleType?: string | null;
  photoUrl?: string | null;
  rating: number;
  licenseNumberLast4: string;
  verificationStatus: string;
  verificationBadgeLabel: string;
  verified: boolean;
  documentsApproved: boolean;
  backgroundCheckCompleted: boolean;
};

export type TaxiRideWithSafety = TaxiRide & {
  liveLocation?: { lat: number; lng: number } | null;
  etaMinutes?: number | null;
  trackingUrl?: string | null;
  shareMessage?: string | null;
  rideOtpCode?: string | null;
  driverProfile?: RideDriverProfile | null;
};

export type RideSharePayload = {
  rideId: string;
  trackingUrl: string;
  etaMinutes: number | null;
  driverName: string | null;
  copyText: string;
  whatsappUrl: string;
};

export type PublicRideTracking = {
  id: string;
  status: string;
  pickupAddress: string;
  dropAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropLat: number;
  dropLng: number;
  vehicleType?: string | null;
  vehicleNumber?: string | null;
  routeGeometry?: Array<{ lat: number; lng: number }>;
  liveLocation?: { lat: number; lng: number } | null;
  etaMinutes?: number | null;
  trackingUrl?: string | null;
  driverProfile?: RideDriverProfile | null;
  safetyNotifications?: SafetyNotification[];
  updatedAt?: string;
};

type EmergencyContactInput = Pick<EmergencyContact, "name" | "phone" | "email" | "relationship">;

function normalizeEmergencyContactInput(contact: EmergencyContactInput) {
  const trimmedEmail = typeof contact.email === "string" ? contact.email.trim() : undefined;

  return {
    ...contact,
    email: trimmedEmail ? trimmedEmail : undefined,
  };
}

export async function getEmergencyContacts() {
  const response = await apiRequest("GET", "/api/user/emergency-contacts");
  return response.json() as Promise<EmergencyContact[]>;
}

export async function createEmergencyContact(contact: EmergencyContactInput) {
  const response = await apiRequest("POST", "/api/user/emergency-contacts", normalizeEmergencyContactInput(contact));
  return response.json() as Promise<EmergencyContact>;
}

export async function updateEmergencyContact(contactId: string, contact: EmergencyContactInput) {
  const response = await apiRequest("PATCH", `/api/user/emergency-contacts/${contactId}`, normalizeEmergencyContactInput(contact));
  return response.json() as Promise<EmergencyContact>;
}

export async function deleteEmergencyContact(contactId: string) {
  await apiRequest("DELETE", `/api/user/emergency-contacts/${contactId}`);
}

export async function getRideSharePayload(rideId: string) {
  const response = await apiRequest("GET", `/api/taxi/rides/${rideId}/share`);
  return response.json() as Promise<RideSharePayload>;
}

export async function getRideNotifications(rideId: string) {
  const response = await apiRequest("GET", `/api/taxi/rides/${rideId}/notifications`);
  return response.json() as Promise<SafetyNotification[]>;
}

export async function verifyRideOtp(rideId: string, otp: string) {
  const response = await apiRequest("POST", `/api/taxi/rides/${rideId}/verify-otp`, { otp });
  return response.json() as Promise<TaxiRideWithSafety>;
}

export async function triggerRideSos(rideId: string, payload?: { message?: string; location?: { lat: number; lng: number } }) {
  const response = await apiRequest("POST", `/api/taxi/rides/${rideId}/sos`, payload ?? {});
  return response.json() as Promise<{
    status: string;
    trackingUrl?: string | null;
    emergencyContacts: Array<Pick<EmergencyContact, "id" | "name" | "relationship" | "phone">>;
    delivery: Array<{ channel: string; delivered: boolean; recipient: string; message: string; error?: string }>;
    ride: TaxiRideWithSafety;
  }>;
}

export async function toggleRideAudioRecording(rideId: string, enabled: boolean) {
  const response = await apiRequest("PATCH", `/api/taxi/rides/${rideId}/audio-recording`, { enabled });
  return response.json() as Promise<TaxiRideWithSafety>;
}

export async function getPublicRideTracking(token: string) {
  const response = await fetch(`/api/taxi/track/${token}`, { credentials: "include" });
  if (!response.ok) {
    const message = (await response.text()) || response.statusText;
    throw new Error(message);
  }
  return response.json() as Promise<PublicRideTracking>;
}