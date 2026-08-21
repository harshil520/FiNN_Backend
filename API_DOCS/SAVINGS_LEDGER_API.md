# Savings Ledger API

## Overview
The Savings Ledger module provides an immutable audit log tracking every deposit, contribution, and withdrawal affecting target savings goals and emergency reserves.

## Base URL
`/api/v1/savings-ledger`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users have read access exclusively to their own historical savings movements.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/savings-ledger` | Yes | List historical savings contributions and withdrawals |

---

## Endpoint Details

### 1. List Savings Ledger Entries
`GET /api/v1/savings-ledger`

Retrieves all savings ledger logs ordered by date descending.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "led-1234-5678",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "goalId": "goal-japan-01",
      "goalName": "Japan Trip 2027",
      "isEmergencyFund": false,
      "amount": 250.00,
      "type": "CONTRIBUTION",
      "date": "2026-08-21T07:30:00.000Z",
      "notes": "Monthly deposit from salary",
      "createdAt": "2026-08-21T07:30:00.000Z"
    },
    {
      "id": "led-8899-aabb",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "goalId": null,
      "goalName": "Emergency Fund",
      "isEmergencyFund": true,
      "amount": 500.00,
      "type": "CONTRIBUTION",
      "date": "2026-08-21T08:30:00.000Z",
      "notes": "Emergency cushion savings",
      "createdAt": "2026-08-21T08:30:00.000Z"
    }
  ]
}
```

---

## Frontend Integration Notes

1. **Velocity Calculation**:
   - The ledger feeds directly into the monthly savings rate and wealth trajectory calculations.
