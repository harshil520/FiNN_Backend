# Insights & Financial Analytics API

## Overview
The Insights module delivers intelligence regarding spending habits, savings rate velocity, discretionary indulgence tracking, month-over-month expenditure drift, and payment method utilization.

## Base URL
`/api/v1/insights`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
All calculations are performed over the caller's private dataset.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/insights` | Yes | Comprehensive spending habits, MoM trends & discretionary analysis |
| GET | `/api/v1/insights/savings-rate` | Yes | Current month savings rate %, total income, and net saved funds |

---

## Endpoint Details

### 1. Full Insights Analysis
`GET /api/v1/insights`

Provides structured analytics across savings velocity, discretionary spending, MoM changes, and payment channels.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "savingsRate": {
      "rate": 32.5,
      "totalIncome": 6000.00,
      "totalSaved": 1950.00
    },
    "discretionarySpending": {
      "amount": 420.00,
      "percentage": 17.5
    },
    "momComparison": {
      "currentExpense": 2400.00,
      "previousExpense": 2200.00,
      "changePercentage": 9.1,
      "isIncreased": true
    },
    "paymentModeDistribution": [
      {
        "name": "UPI",
        "value": 1450.00,
        "percentage": 60.4
      },
      {
        "name": "Card",
        "value": 650.00,
        "percentage": 27.1
      },
      {
        "name": "Cash",
        "value": 300.00,
        "percentage": 12.5
      }
    ]
  }
}
```

---

### 2. Savings Rate Velocity
`GET /api/v1/insights/savings-rate`

Calculates the active month savings rate using the formula:
$$\text{Rate} = \frac{\sum\text{Contributions} - \sum\text{Withdrawals}}{\text{Total Income}} \times 100$$

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "rate": 32.5,
    "totalIncome": 6000.00,
    "totalSaved": 1950.00
  }
}
```

---

## Business Rules

1. **Discretionary Filtering**:
   - Matches keywords: `dining`, `restaurant`, `coffee`, `shopping`, `entertainment`, `travel`, `games`, `movies`, `subscription`, `fun`, `luxury`.
2. **Savings Rate Bounds**:
   - Clamped between $0\%$ and $100\%$.
