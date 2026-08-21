# Dashboard API

## Overview
The Dashboard module aggregates financial health metrics for the home screen, including current balance, monthly income/expense cashflow, top category spending distributions, recent transaction activity, and pending debt/receivable counts.

## Base URL
`/api/v1/dashboard`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Metrics are computed dynamically and privately for the calling user.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/dashboard/summary` | Yes | Get comprehensive home dashboard dataset |
| GET | `/api/v1/dashboard/cashflow` | Yes | Monthly income vs. expense totals and net balance |
| GET | `/api/v1/dashboard/category-spending` | Yes | Category spending breakdown with percentages & transaction counts |

---

## Endpoint Details

### 1. Home Dashboard Summary
`GET /api/v1/dashboard/summary`

Consolidates all high-level widgets into a single fast payload.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "balance": {
      "availableBalance": 14250.75,
      "totalSavingAmount": 45000.00
    },
    "cashflow": {
      "monthStart": "2026-08-01T00:00:00.000Z",
      "monthEnd": "2026-08-31T23:59:59.999Z",
      "totalIncome": 5400.00,
      "totalExpense": 2150.50,
      "netBalance": 3249.50
    },
    "categorySpending": [
      {
        "name": "Food & Dining",
        "color": "orange",
        "icon": "Utensils",
        "value": 650.00,
        "count": 14
      },
      {
        "name": "Housing & Rent",
        "color": "blue",
        "icon": "Home",
        "value": 1200.00,
        "count": 1
      }
    ],
    "recentTransactions": [
      {
        "id": "tx-8899aabb",
        "amount": 42.50,
        "type": "expense",
        "date": "2026-08-21T10:00:00.000Z",
        "notes": "Supermarket grocery",
        "paymentMode": "Card",
        "category": {
          "id": "cat-food-123",
          "name": "Food & Dining",
          "icon": "Utensils",
          "color": "orange"
        }
      }
    ],
    "pendingSummary": {
      "activeCount": 3,
      "totalReceivable": 145.00,
      "totalPayable": 50.00
    }
  }
}
```

---

### 2. Monthly Cashflow
`GET /api/v1/dashboard/cashflow?month=2026-08`

Retrieves monthly cashflow aggregates.

#### Query Parameters
- `month`: string, optional (`YYYY-MM`).

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "monthStart": "2026-08-01T00:00:00.000Z",
    "monthEnd": "2026-08-31T23:59:59.999Z",
    "totalIncome": 5400.00,
    "totalExpense": 2150.50,
    "netBalance": 3249.50
  }
}
```

---

### 3. Category Spending Breakdown
`GET /api/v1/dashboard/category-spending?month=2026-08`

Retrieves total spent and transaction counts grouped by category.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "name": "Food & Dining",
      "color": "orange",
      "icon": "Utensils",
      "value": 650.00,
      "count": 14
    }
  ]
}
```

---

## Frontend Integration Notes

1. **Screen Load**:
   - Calling `GET /api/v1/dashboard/summary` populates the entire home view in 1 single HTTP roundtrip.
