# Balance API

## Overview
The Balance module provides real-time access to the user's current liquid available balance and allocated total savings. Balance mutations are executed atomically on the database via stored procedures (`update_user_balance`).

## Base URL
`/api/v1/balance`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users can only retrieve and access their own account balance.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/balance` | Yes | Get the caller's available balance and total savings |

---

## Endpoint Details

### 1. Get Balance
`GET /api/v1/balance`

Returns the current liquid available balance and the total saved amount (goals + emergency fund).

#### Request Headers
```http
Authorization: Bearer <access_token>
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "availableBalance": 14250.75,
    "totalSavingAmount": 45000.00,
    "lastUpdated": "2026-08-21T06:30:00.000Z"
  }
}
```

---

## Business Rules

1. **Atomic Mutations**:
   - Creating an income transaction increases `availableBalance`.
   - Creating an expense transaction decreases `availableBalance`.
   - Goal contributions decrease `availableBalance` and increase goal funds.
   - Goal withdrawals increase `availableBalance` and decrease goal funds.
   - Borrowing cash increases `availableBalance`.
   - Lending cash decreases `availableBalance`.
   - Recording loan repayments adjusts balance based on direction.
2. **Precision**:
   - Values are stored as PostgreSQL `NUMERIC` / `DECIMAL` to prevent floating-point rounding errors.
