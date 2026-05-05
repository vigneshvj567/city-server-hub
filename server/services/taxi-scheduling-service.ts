import cron from "node-cron";
import { TaxiRide, type ITaxiRide } from "@shared/schema";
import { taxiStorage } from "../taxi-storage";

const MIN_SCHEDULE_LEAD_MINUTES = 30;
const MAX_SCHEDULE_AHEAD_DAYS = 7;
const REMINDER_LEAD_MINUTES = 10;

let schedulerStarted = false;

type FareInput = {
  baseFare: number | string;
  pricePerKm: number | string;
  pricePerMinute: number | string;
};

type RideMetrics = {
  distance?: number;
  duration?: number;
};

type FareEstimate = {
  estimatedFare: number;
  multiplier: number;
  adjustmentLabel: string;
};

function normalizeMoneyValue(value: number | string) {
  return typeof value === "number" ? value : Number(value);
}

function getTimeMultiplier(date: Date) {
  const hours = date.getHours();
  const day = date.getDay();

  if ((hours >= 7 && hours < 10) || (hours >= 17 && hours < 21)) {
    return { multiplier: 1.18, label: "Peak time adjustment" };
  }

  if (hours >= 22 || hours < 5) {
    return { multiplier: 1.12, label: "Late night adjustment" };
  }

  if (day === 0 || day === 6) {
    return { multiplier: 1.06, label: "Weekend scheduling adjustment" };
  }

  return { multiplier: 1, label: "Standard fare" };
}

function formatRideTime(value?: Date | string) {
  if (!value) {
    return "unknown time";
  }

  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function validateScheduledDateTime(scheduledDateTime: Date, now = new Date()) {
  if (!(scheduledDateTime instanceof Date) || Number.isNaN(scheduledDateTime.getTime())) {
    return { valid: false, message: "Select a valid ride date and time" };
  }

  const minimumTime = new Date(now.getTime() + MIN_SCHEDULE_LEAD_MINUTES * 60 * 1000);
  if (scheduledDateTime < minimumTime) {
    return {
      valid: false,
      message: `Scheduled rides must be at least ${MIN_SCHEDULE_LEAD_MINUTES} minutes from now`,
    };
  }

  const maximumTime = new Date(now.getTime() + MAX_SCHEDULE_AHEAD_DAYS * 24 * 60 * 60 * 1000);
  if (scheduledDateTime > maximumTime) {
    return {
      valid: false,
      message: `Scheduled rides can only be booked up to ${MAX_SCHEDULE_AHEAD_DAYS} days in advance`,
    };
  }

  return { valid: true };
}

export function estimateScheduledTaxiFare(
  pricing: FareInput,
  metrics: RideMetrics,
  scheduledDateTime?: Date | null,
): FareEstimate {
  const baseFare = normalizeMoneyValue(pricing.baseFare);
  const perKm = normalizeMoneyValue(pricing.pricePerKm);
  const perMinute = normalizeMoneyValue(pricing.pricePerMinute);
  const distance = metrics.distance ?? 0;
  const duration = metrics.duration ?? 0;

  const baseEstimate = baseFare + (perKm * distance) + (perMinute * duration);
  if (!scheduledDateTime) {
    return {
      estimatedFare: Number(baseEstimate.toFixed(2)),
      multiplier: 1,
      adjustmentLabel: "Standard fare",
    };
  }

  const { multiplier, label } = getTimeMultiplier(scheduledDateTime);
  return {
    estimatedFare: Number((baseEstimate * multiplier).toFixed(2)),
    multiplier,
    adjustmentLabel: label,
  };
}

export function notifyRideScheduled(ride: Pick<ITaxiRide, "_id" | "userId" | "scheduledDateTime" | "pickupAddress" | "dropAddress">) {
  console.log(
    `[taxi-scheduler] Scheduled ride confirmed for user ${ride.userId} at ${formatRideTime(ride.scheduledDateTime)} from ${ride.pickupAddress} to ${ride.dropAddress} (ride ${ride._id})`,
  );
}

export function notifyRideReminder(ride: Pick<ITaxiRide, "_id" | "userId" | "scheduledDateTime">) {
  console.log(
    `[taxi-scheduler] Reminder: ride ${ride._id} for user ${ride.userId} starts at ${formatRideTime(ride.scheduledDateTime)} in about ${REMINDER_LEAD_MINUTES} minutes`,
  );
}

export function notifyDriverAssigned(
  ride: Pick<ITaxiRide, "_id" | "userId">,
  driver: { name: string; vehicleNumber: string },
) {
  console.log(
    `[taxi-scheduler] Driver ${driver.name} (${driver.vehicleNumber}) assigned to ride ${ride._id} for user ${ride.userId}`,
  );
}

export async function releaseTaxiDriverIfIdle(driverId?: string, excludeRideId?: string) {
  if (!driverId) {
    return;
  }

  const hasOtherActiveRide = await taxiStorage.driverHasActiveRide(driverId, excludeRideId);
  if (!hasOtherActiveRide) {
    await taxiStorage.setTaxiDriverBusy(driverId, false);
  }
}

export async function processUpcomingScheduledRides(now = new Date()) {
  const reminderThreshold = new Date(now.getTime() + REMINDER_LEAD_MINUTES * 60 * 1000);

  const rides = await TaxiRide.find({
    rideMode: "scheduled",
    status: "scheduled",
    scheduledDateTime: {
      $lte: reminderThreshold,
      $gte: new Date(now.getTime() - 5 * 60 * 1000),
    },
  }).sort({ scheduledDateTime: 1 });

  for (const ride of rides) {
    if (!ride.reminderSentAt) {
      notifyRideReminder(ride);
      ride.reminderSentAt = now;
      await ride.save();
    }

    if (ride.driverId) {
      continue;
    }

    const nearestDriver = await taxiStorage.findNearestAvailableTaxiDriver(
      { lat: ride.pickupLat, lng: ride.pickupLng },
      ride.vehicleType,
    );

    if (!nearestDriver?._id) {
      console.log(`[taxi-scheduler] No available driver found yet for scheduled ride ${ride._id}`);
      continue;
    }

    const assignedRide = await taxiStorage.assignTaxiDriver(String(ride._id), String(nearestDriver._id));
    if (assignedRide) {
      notifyDriverAssigned(assignedRide, {
        name: nearestDriver.name,
        vehicleNumber: nearestDriver.vehicleNumber,
      });
    }
  }
}

export function startTaxiSchedulingService() {
  if (schedulerStarted) {
    return;
  }

  schedulerStarted = true;
  cron.schedule("* * * * *", () => {
    void processUpcomingScheduledRides().catch((error) => {
      console.error("[taxi-scheduler] Failed to process scheduled rides:", error);
    });
  });

  console.log("[taxi-scheduler] Ride scheduling job started");
}

export const taxiSchedulingConfig = {
  maxScheduleAheadDays: MAX_SCHEDULE_AHEAD_DAYS,
  minScheduleLeadMinutes: MIN_SCHEDULE_LEAD_MINUTES,
  reminderLeadMinutes: REMINDER_LEAD_MINUTES,
};