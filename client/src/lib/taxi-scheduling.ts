import type { TaxiRideMode, TaxiVehicleType } from "@shared/schema";
import { calculateFare, type RouteMetrics } from "@/lib/taxi-map";

export type TaxiSchedulingConfig = {
  minScheduleLeadMinutes: number;
  maxScheduleAheadDays: number;
  reminderLeadMinutes: number;
};

export const defaultTaxiSchedulingConfig: TaxiSchedulingConfig = {
  minScheduleLeadMinutes: 30,
  maxScheduleAheadDays: 7,
  reminderLeadMinutes: 10,
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function getFareMultiplier(scheduleDateTime?: Date | null) {
  if (!scheduleDateTime) {
    return { multiplier: 1, label: "Standard fare" };
  }

  const hour = scheduleDateTime.getHours();
  const day = scheduleDateTime.getDay();

  if ((hour >= 7 && hour < 10) || (hour >= 17 && hour < 21)) {
    return { multiplier: 1.18, label: "Peak time adjustment" };
  }

  if (hour >= 22 || hour < 5) {
    return { multiplier: 1.12, label: "Late night adjustment" };
  }

  if (day === 0 || day === 6) {
    return { multiplier: 1.06, label: "Weekend scheduling adjustment" };
  }

  return { multiplier: 1, label: "Standard fare" };
}

export function getDateInputRange(config: TaxiSchedulingConfig = defaultTaxiSchedulingConfig, now = new Date()) {
  const minDate = new Date(now);
  const maxDate = new Date(now);
  maxDate.setDate(maxDate.getDate() + config.maxScheduleAheadDays);

  return {
    min: `${minDate.getFullYear()}-${pad(minDate.getMonth() + 1)}-${pad(minDate.getDate())}`,
    max: `${maxDate.getFullYear()}-${pad(maxDate.getMonth() + 1)}-${pad(maxDate.getDate())}`,
  };
}

export function combineScheduleDateTime(date: string, time: string) {
  if (!date || !time) {
    return null;
  }

  const combined = new Date(`${date}T${time}:00`);
  if (Number.isNaN(combined.getTime())) {
    return null;
  }

  return combined;
}

export function validateScheduledSelection(
  date: string,
  time: string,
  config: TaxiSchedulingConfig = defaultTaxiSchedulingConfig,
  now = new Date(),
) {
  const scheduledDateTime = combineScheduleDateTime(date, time);
  if (!scheduledDateTime) {
    return { valid: false, message: "Select a valid date and time", scheduledDateTime: null };
  }

  const minimumTime = new Date(now.getTime() + config.minScheduleLeadMinutes * 60 * 1000);
  if (scheduledDateTime < minimumTime) {
    return {
      valid: false,
      message: `Choose a time at least ${config.minScheduleLeadMinutes} minutes from now`,
      scheduledDateTime,
    };
  }

  const maximumTime = new Date(now.getTime() + config.maxScheduleAheadDays * 24 * 60 * 60 * 1000);
  if (scheduledDateTime > maximumTime) {
    return {
      valid: false,
      message: `Choose a date within ${config.maxScheduleAheadDays} days`,
      scheduledDateTime,
    };
  }

  return { valid: true, message: null, scheduledDateTime };
}

export function getAvailableTimeSlots(
  date: string,
  config: TaxiSchedulingConfig = defaultTaxiSchedulingConfig,
  now = new Date(),
) {
  if (!date) {
    return [] as string[];
  }

  const selectedDate = new Date(`${date}T00:00:00`);
  if (Number.isNaN(selectedDate.getTime())) {
    return [] as string[];
  }

  const minLeadDate = new Date(now.getTime() + config.minScheduleLeadMinutes * 60 * 1000);
  const isToday = selectedDate.toDateString() === now.toDateString();
  const slotStart = new Date(selectedDate);
  slotStart.setHours(isToday ? minLeadDate.getHours() : 0, isToday ? minLeadDate.getMinutes() : 0, 0, 0);

  const roundedMinutes = Math.ceil(slotStart.getMinutes() / 30) * 30;
  if (roundedMinutes === 60) {
    slotStart.setHours(slotStart.getHours() + 1, 0, 0, 0);
  } else {
    slotStart.setMinutes(roundedMinutes, 0, 0);
  }

  const slots: string[] = [];
  const cursor = new Date(slotStart);
  const end = new Date(selectedDate);
  end.setHours(23, 30, 0, 0);

  while (cursor <= end) {
    slots.push(`${pad(cursor.getHours())}:${pad(cursor.getMinutes())}`);
    cursor.setMinutes(cursor.getMinutes() + 30);
  }

  return slots;
}

export function estimateTaxiRideFare(
  vehicleType: TaxiVehicleType | null,
  routeMetrics: RouteMetrics | null,
  rideMode: TaxiRideMode,
  scheduledDateTime?: Date | null,
) {
  if (!vehicleType) {
    return { estimatedFare: null, multiplier: 1, adjustmentLabel: "Select a vehicle" };
  }

  const baseFare = calculateFare(vehicleType, routeMetrics);
  if (rideMode === "now" || !scheduledDateTime) {
    return { estimatedFare: baseFare, multiplier: 1, adjustmentLabel: "Standard fare" };
  }

  const { multiplier, label } = getFareMultiplier(scheduledDateTime);
  return {
    estimatedFare: Number((baseFare * multiplier).toFixed(2)),
    multiplier,
    adjustmentLabel: label,
  };
}

export function formatScheduledLabel(dateTime?: Date | null) {
  if (!dateTime) {
    return "Select a schedule";
  }

  return dateTime.toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getRideCountdown(dateTime?: Date | string | null, now = new Date()) {
  if (!dateTime) {
    return null;
  }

  const target = dateTime instanceof Date ? dateTime : new Date(dateTime);
  const diff = target.getTime() - now.getTime();
  if (Number.isNaN(target.getTime()) || diff <= 0) {
    return "Starting soon";
  }

  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m remaining`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m remaining`;
  }
  return `${minutes}m remaining`;
}