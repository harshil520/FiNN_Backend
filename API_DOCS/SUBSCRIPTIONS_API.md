# Subscriptions API

## Overview
The Subscriptions module manages recurring payments and memberships (Netflix, Spotify, Gym, Cloud Storage, etc.). It automates billing tracking, payment history logging, due date advancement, and atomic available balance deductions.

## Base URL
`/api/v1/subscriptions`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users have full access strictly to their own subscriptions and subscription payment histories.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/subscriptions` | Yes | List all active subscriptions |
| GET | `/api/v1/subscriptions/payments` | Yes | List all historical subscription payments |
| GET | `/api/v1/subscriptions/:id` | Yes | Get a single subscription |
| POST | `/api/v1/subscriptions` | Yes | Create a recurring subscription |
| PATCH | `/api/v1/subscriptions/:id` | Yes | Update subscription details |
| DELETE | `/api/v1/subscriptions/:id` | Yes | Delete a subscription |
| POST | `/api/v1/subscriptions/:id/payments` | Yes | Record a subscription payment & advance due date |

---

## Endpoint Details

### 1. List Subscriptions
`GET /api/v1/subscriptions`

Retrieves all active subscriptions ordered by upcoming due date.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "sub-netflix-1234",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "name": "Netflix Premium",
      "amount": 19.99,
      "frequency": "Monthly",
      "nextDueDate": "2026-09-01T00:00:00.000Z",
      "startDate": "2026-01-01T00:00:00.000Z",
      "categoryId": "cat-entertainment-123",
      "category": {
        "id": "cat-entertainment-123",
        "name": "Entertainment",
        "icon": "Film",
        "color": "purple",
        "type": "expense",
        "subCategories": "Streaming, Movies"
      },
      "createdAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

---

### 2. Create Subscription
`POST /api/v1/subscriptions`

Creates a new recurring subscription.

#### Request Body
```json
{
  "name": "Spotify Family",
  "amount": 16.99,
  "frequency": "Monthly",
  "nextDueDate": "2026-09-15T00:00:00.000Z",
  "categoryId": "cat-entertainment-123"
}
```

#### Validation Rules
- `name`: string, required.
- `amount`: positive number, required.
- `frequency`: enum (`"Monthly"`, `"Yearly"`), required.
- `nextDueDate`: ISO 8601 date, required.
- `startDate`: ISO 8601 date, optional.
- `categoryId`: string/UUID, optional.

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "id": "sub-spotify-5678",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "name": "Spotify Family",
    "amount": 16.99,
    "frequency": "Monthly",
    "nextDueDate": "2026-09-15T00:00:00.000Z",
    "startDate": "2026-09-15T00:00:00.000Z",
    "categoryId": "cat-entertainment-123",
    "createdAt": "2026-08-21T07:00:00.000Z"
  }
}
```

---

### 3. Record Subscription Payment
`POST /api/v1/subscriptions/:id/payments`

Logs a payment for the subscription, automatically deducts the payment amount from `availableBalance`, and advances `nextDueDate` forward by 1 interval (1 month for Monthly, 1 year for Yearly).

#### Request Body
```json
{
  "amount": 16.99,
  "paymentDate": "2026-08-21T08:00:00.000Z",
  "notes": "Autopay executed"
}
```

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "payment": {
      "id": "subpay-9988",
      "subscriptionId": "sub-spotify-5678",
      "name": "Spotify Family",
      "amount": 16.99,
      "paymentDate": "2026-08-21T08:00:00.000Z"
    },
    "nextDueDate": "2026-09-21T08:00:00.000Z"
  }
}
```

---

### 4. List Subscription Payments
`GET /api/v1/subscriptions/payments`

Retrieves full payment transaction history across all subscriptions.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "subpay-9988",
      "subscriptionId": "sub-spotify-5678",
      "subscriptionName": "Spotify Family",
      "amount": 16.99,
      "paymentDate": "2026-08-21T08:00:00.000Z",
      "transactionId": null,
      "createdAt": "2026-08-21T08:00:00.000Z"
    }
  ]
}
```

---

## Frontend Integration Notes

1. **Auto-Advancement**:
   - Marking a subscription as paid automatically updates `nextDueDate` on the server.
2. **Cashflow and Balance**:
   - Each payment deducts from available balance and is included in the monthly cashflow calculation.
