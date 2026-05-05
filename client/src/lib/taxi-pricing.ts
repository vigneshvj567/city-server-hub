import { apiRequest } from "@/lib/queryClient";

export type TaxiPricingQuote = {
  vehicleTypeId: string;
  vehicleName: string;
  pickup: { lat: number; lng: number; address?: string };
  drop: { lat: number; lng: number; address?: string };
  requestedAt: string;
  locationKey: string;
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
  subtotal: number;
  surgeMultiplier: number;
  surgeAmount: number;
  finalFare: number;
  demandSupplyRatio: number;
  activeRequests: number;
  availableDrivers: number;
  adjustmentLabel: string;
  surgeMessage: string;
  appliedRules: string[];
};

export type TaxiSurgeConfig = {
  maxMultiplier: number;
  highDemandRadiusKm: number;
  rainMultiplier: number;
  holidayMultiplier: number;
  demandBuckets: Array<{
    minRatio: number;
    maxRatio?: number;
    multiplier: number;
    label: string;
  }>;
  rushHours: Array<{
    startHour: number;
    endHour: number;
    multiplier: number;
    label: string;
  }>;
};

export type TaxiPricingLog = {
  _id: string;
  locationKey: string;
  requestedAt: string;
  vehicleName: string;
  activeRequests: number;
  availableDrivers: number;
  demandSupplyRatio: number;
  surgeMultiplier: number;
  subtotal: number;
  finalFare: number;
  appliedRules: string[];
};

export async function calculateTaxiPricing(payload: {
  vehicleTypeId: string;
  pickupLat: number;
  pickupLng: number;
  dropLat: number;
  dropLng: number;
  pickupAddress?: string;
  dropAddress?: string;
  distance: number;
  duration: number;
  requestedAt?: string;
  isRaining?: boolean;
  isHoliday?: boolean;
}) {
  const response = await apiRequest("POST", "/api/pricing/calculate", payload);
  return response.json() as Promise<TaxiPricingQuote>;
}

export async function getTaxiSurgeConfig() {
  const response = await apiRequest("GET", "/api/admin/taxi/pricing-config");
  return response.json() as Promise<TaxiSurgeConfig>;
}

export async function updateTaxiSurgeConfig(payload: Partial<TaxiSurgeConfig>) {
  const response = await apiRequest("PATCH", "/api/admin/taxi/pricing-config", payload);
  return response.json() as Promise<TaxiSurgeConfig>;
}

export async function getTaxiPricingLogs(limit = 50) {
  const response = await apiRequest("GET", `/api/admin/taxi/pricing-logs?limit=${limit}`);
  return response.json() as Promise<TaxiPricingLog[]>;
}