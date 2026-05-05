# Taxi Safety API Reference

This module adds rider and driver safety workflows to the taxi stack without changing the app's existing session-based authentication model.

## Feature Notes

- SOS alerts: sends a high-priority alert, stores an in-ride safety notification, and attempts SMS delivery when Twilio is configured.
- Live trip sharing: exposes a public tracking URL backed by a ride-specific token instead of a user session.
- Driver verification: rider responses now include driver verification status, approval metadata, and driver profile imagery when available.
- Route deviation detection: the backend compares live driver movement against the planned route geometry saved during booking.
- OTP pickup verification: drivers must verify the rider's OTP before moving a ride into `in_ride`.
- Emergency contacts: rider contacts are stored encrypted at rest using the server safety crypto helpers.
- Audio recording state: rides can track whether in-trip audio capture is off, ready, or active.
- Safety notifications: route deviation, ride start, arrival, completion, and SOS events are appended to the ride timeline.

## Auth Model

- Protected endpoints use the existing authenticated session middleware.
- Public tracking uses `GET /api/taxi/track/:token` and does not require login.
- If JWT is required later, it should be a separate auth migration rather than a silent change inside these routes.

## Example Responses

### Get Emergency Contacts

`GET /api/user/emergency-contacts`

```json
[
  {
    "id": "contact_1",
    "name": "Priya Raman",
    "relationship": "Sister",
    "phone": "+919876543210",
    "email": "priya@example.com",
    "isPrimary": true
  }
]
```

### Add Emergency Contact

`POST /api/user/emergency-contacts`

Request:

```json
{
  "name": "Arun Kumar",
  "relationship": "Friend",
  "phone": "+919812345678",
  "email": "arun@example.com",
  "isPrimary": false
}
```

Response:

```json
[
  {
    "id": "contact_1",
    "name": "Priya Raman",
    "relationship": "Sister",
    "phone": "+919876543210",
    "email": "priya@example.com",
    "isPrimary": true
  },
  {
    "id": "contact_2",
    "name": "Arun Kumar",
    "relationship": "Friend",
    "phone": "+919812345678",
    "email": "arun@example.com",
    "isPrimary": false
  }
]
```

### Verify Ride OTP

`POST /api/taxi/rides/:id/verify-otp`

Request:

```json
{
  "otp": "483921"
}
```

Response:

```json
{
  "id": "ride_123",
  "status": "arriving",
  "rideOtpVerifiedAt": "2026-04-30T09:20:44.120Z",
  "otpVerificationRequired": true,
  "driverProfile": {
    "name": "Sanjay",
    "phone": "+919999000111",
    "photoUrl": "https://example.com/drivers/sanjay.jpg",
    "rating": 4.8,
    "vehicleNumber": "PY01AB1234",
    "licenseNumber": "TN-XX-2024-12345",
    "verificationStatus": "approved",
    "verificationBadgeLabel": "Govt ID + Vehicle Docs"
  }
}
```

### Get Share Payload

`GET /api/taxi/rides/:id/share`

```json
{
  "rideId": "ride_123",
  "trackingUrl": "https://citybell.example.com/taxi/track/track_abc123",
  "shareMessage": "Track my taxi ride in real time. Driver: Sanjay, Vehicle: PY01AB1234, Live link: https://citybell.example.com/taxi/track/track_abc123"
}
```

### Get Ride Notifications

`GET /api/taxi/rides/:id/notifications`

```json
[
  {
    "type": "driver_arriving",
    "severity": "info",
    "title": "Driver is close to pickup",
    "message": "Sanjay is about 2 minutes away.",
    "createdAt": "2026-04-30T09:18:00.000Z"
  },
  {
    "type": "route_deviation",
    "severity": "warning",
    "title": "Route deviation detected",
    "message": "The taxi moved away from the expected route. Live tracking has been highlighted.",
    "createdAt": "2026-04-30T09:34:10.000Z"
  }
]
```

### Toggle Audio Recording State

`PATCH /api/taxi/rides/:id/audio-recording`

Request:

```json
{
  "enabled": true
}
```

Response:

```json
{
  "id": "ride_123",
  "audioRecordingEnabled": true,
  "audioRecordingStatus": "ready"
}
```

### Trigger SOS

`POST /api/taxi/rides/:id/sos`

Request:

```json
{
  "message": "Driver stopped on a dark side road. Please track my trip."
}
```

Response:

```json
{
  "ok": true,
  "alertedContacts": 2,
  "deliveredVia": "simulated",
  "notification": {
    "type": "sos",
    "severity": "critical",
    "title": "Emergency SOS triggered",
    "message": "Driver stopped on a dark side road. Please track my trip.",
    "createdAt": "2026-04-30T09:36:42.000Z"
  }
}
```

### Public Tracking

`GET /api/taxi/track/:token`

```json
{
  "ride": {
    "id": "ride_123",
    "status": "in_ride",
    "pickupAddress": "MG Road, Pondicherry",
    "dropAddress": "Serenity Beach, Puducherry",
    "routeGeometry": [
      { "lat": 11.9342, "lng": 79.8306 },
      { "lat": 11.9451, "lng": 79.8412 }
    ],
    "driverLiveLocation": { "lat": 11.9401, "lng": 79.8364 },
    "safetyNotifications": [
      {
        "type": "ride_started",
        "severity": "info",
        "title": "Ride started",
        "message": "The trip is now in progress.",
        "createdAt": "2026-04-30T09:22:10.000Z"
      }
    ]
  },
  "driver": {
    "name": "Sanjay",
    "phone": "+919999000111",
    "vehicleNumber": "PY01AB1234",
    "photoUrl": "https://example.com/drivers/sanjay.jpg",
    "verificationStatus": "approved"
  },
  "etaMinutes": 11
}
```

## Configuration

- `SESSION_SECRET` or `SAFETY_DATA_KEY`: key material for emergency contact encryption.
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`: optional SMS delivery.
