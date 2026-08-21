# Emergency Fund API

## Overview
The Emergency Fund module manages dedicated liquidity reserves set aside for unforeseen events. It provides target tracking, milestone progress percentage, and automatic ledger and liquid balance synchronization upon deposit or withdrawal.

## Base URL
`/api/v1/emergency-fund`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users have private access exclusively to their own emergency reserve.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/emergency-fund` | Yes | Get emergency fund current balance, target, and completion % |
| PUT | `/api/v1/emergency-fund` | Yes | Set / update emergency fund target amount |
| POST | `/api/v1/emergency-fund/contribute` | Yes | Deposit funds into reserve (deducts from available balance) |
| POST | `/api/v1/emergency-fund/withdraw` | Yes | Withdraw funds from reserve (adds to available balance) |

---

## Endpoint Details

### 1. Get Emergency Fund
`GET /api/v1/emergency-fund`

Retrieves the caller's emergency fund metrics.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "currentAmount": 3000.00,
    "targetAmount": 10000.00,
    "remainingAmount": 7000.00,
    "percentage": 30,
    "isFullyFunded": false,
    "lastUpdated": "2026-08-21T07:00:00.000Z"
  }
}
```

---

### 2. Set / Update Emergency Fund Target
`PUT /api/v1/emergency-fund`

Sets or updates the user's emergency fund goal target.

#### Request Body
```json
{
  "targetAmount": 12000.00
}
```

#### Validation Rules
- `targetAmount`: positive number, required.
- `currentAmount`: non-negative number, optional.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "currentAmount": 3000.00,
    "targetAmount": 12000.00,
    "remainingAmount": 9000.00,
    "percentage": 25,
    "isFullyFunded": false,
    "lastUpdated": "2026-08-21T08:00:00.000Z"
  }
}
```

---

### 3. Contribute to Emergency Fund
`POST /api/v1/emergency-fund/contribute`

Deposits money into the emergency reserve, logs an entry in `savings_ledger_raw` (`is_emergency_fund: true`), and deducts the amount from `availableBalance`.

#### Request Body
```json
{
  "amount": 500.00,
  "date": "2026-08-21T08:30:00.000Z",
  "notes": "Emergency cushion savings"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "currentAmount": 3500.00,
    "targetAmount": 12000.00,
    "remainingAmount": 8500.00,
    "percentage": 29,
    "isFullyFunded": false,
    "lastUpdated": "2026-08-21T08:30:00.000Z"
  }
}
```

---

### 4. Withdraw from Emergency Fund
`POST /api/v1/emergency-fund/withdraw`

Withdraws money from the emergency fund, logs a withdrawal in `savings_ledger_raw`, and credits the amount back to `availableBalance`.

#### Request Body
```json
{
  "amount": 200.00,
  "date": "2026-08-21T09:00:00.000Z",
  "notes": "Car repair emergency"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "currentAmount": 3300.00,
    "targetAmount": 12000.00,
    "remainingAmount": 8700.00,
    "percentage": 28,
    "isFullyFunded": false,
    "lastUpdated": "2026-08-21T09:00:00.000Z"
  }
}
```

---

## Frontend Integration Notes

1. **Calculations**:
   - `percentage`: Math.min(100, Math.round((currentAmount / targetAmount) * 100)).
   - `isFullyFunded`: Set to `true` when `currentAmount >= targetAmount`.
2. **Balance Auto-refresh**:
   - Refetch `GET /api/v1/balance` when contributions/withdrawals take place.
