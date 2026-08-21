# Loans & Debt Management API

## Overview
The Loans module manages both borrowed and lent funds. It incorporates a mathematical loan engine that supports both **Amortized (EMI)** and **Interest-Only** modes, calculates accrued interest, generates periodic repayment schedules, and synchronizes with the user's available balance.

## Base URL
`/api/v1/loans`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users have isolated CRUD and payment recording permissions over their own loans.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/loans` | Yes | List all loans with calculated states (outstanding, interest, due) |
| GET | `/api/v1/loans/summary` | Yes | Portfolio summary (total owed, total owing, net position) |
| GET | `/api/v1/loans/:id` | Yes | Get a single loan with detailed repayment history & schedule |
| GET | `/api/v1/loans/:id/schedule` | Yes | Get calculated amortization/interest schedule |
| POST | `/api/v1/loans` | Yes | Create a loan & adjust available balance |
| PATCH | `/api/v1/loans/:id` | Yes | Update loan metadata |
| DELETE | `/api/v1/loans/:id` | Yes | Delete a loan & revert outstanding balance |
| POST | `/api/v1/loans/:id/payments` | Yes | Record a repayment & adjust available balance |

---

## Endpoint Details

### 1. List Loans
`GET /api/v1/loans`

Retrieves all loans with real-time calculated debt metrics.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "loan-1234-5678",
      "personName": "David Chen",
      "direction": "Borrowed",
      "loanMode": "AMORTIZED",
      "principalAmount": 10000.00,
      "interestRate": 5.0,
      "interestFrequency": "Monthly",
      "startDate": "2026-08-01T00:00:00.000Z",
      "dueDate": "2027-08-01T00:00:00.000Z",
      "notes": "Car loan from uncle",
      "status": "Active",
      "principalOutstanding": 9180.25,
      "accruedInterest": 38.25,
      "totalDue": 9218.50,
      "totalRepaid": 856.00,
      "monthlyPayment": 856.00,
      "totalAmountWithInterest": 10272.00,
      "nextPaymentDueDate": "2026-09-01T00:00:00.000Z",
      "payments": [
        {
          "id": "pay-01",
          "amount": 856.00,
          "date": "2026-08-15T00:00:00.000Z",
          "type": "AMORTIZATION",
          "notes": "First installment"
        }
      ]
    }
  ]
}
```

---

### 2. Portfolio Summary
`GET /api/v1/loans/summary`

Computes net debt position across all active loans.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "totalOwed": 9180.25,
    "totalOwing": 3500.00,
    "netPosition": -5680.25,
    "interestPaid": 38.25,
    "interestEarned": 17.50,
    "totalMonthlyPayments": 856.00
  }
}
```

---

### 3. Create Loan
`POST /api/v1/loans`

Creates a loan and applies the initial cashflow to `availableBalance`:
- `Borrowed`: +`principalAmount` (Cash received)
- `Lent`: -`principalAmount` (Cash disbursed)

#### Request Body
```json
{
  "personName": "Sarah Connor",
  "direction": "Lent",
  "loanMode": "INTEREST_ONLY",
  "principalAmount": 2000.00,
  "interestRate": 6.0,
  "interestFrequency": "Monthly",
  "startDate": "2026-08-21T00:00:00.000Z",
  "dueDate": "2027-08-21T00:00:00.000Z",
  "notes": "Emergency loan to friend"
}
```

#### Validation Rules
- `personName`: string, required.
- `direction`: enum (`"Borrowed"`, `"Lent"`), required.
- `loanMode`: enum (`"AMORTIZED"`, `"INTEREST_ONLY"`), required.
- `principalAmount`: positive number, required.
- `interestRate`: non-negative number, required.
- `interestFrequency`: enum (`"Monthly"`, `"Yearly"`), required.
- `startDate`: ISO 8601 date, required.

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "id": "loan-sarah-9988",
    "personName": "Sarah Connor",
    "direction": "Lent",
    "loanMode": "INTEREST_ONLY",
    "principalAmount": 2000.00,
    "interestRate": 6.0,
    "interestFrequency": "Monthly",
    "startDate": "2026-08-21T00:00:00.000Z",
    "dueDate": "2027-08-21T00:00:00.000Z",
    "status": "Active",
    "principalOutstanding": 2000.00,
    "accruedInterest": 0.00,
    "totalDue": 2000.00,
    "totalRepaid": 0.00,
    "monthlyPayment": 10.00
  }
}
```

---

### 4. Record Loan Payment
`POST /api/v1/loans/:id/payments`

Records an installment / interest payment and adjusts the user's available balance:
- Borrowed loan repayment: -`amount`
- Lent loan repayment: +`amount`

#### Request Body
```json
{
  "amount": 856.00,
  "type": "AMORTIZATION",
  "date": "2026-08-21T00:00:00.000Z",
  "notes": "August installment"
}
```

#### Validation Rules
- `amount`: positive number, required.
- `type`: enum (`"INTEREST"`, `"PRINCIPAL"`, `"AMORTIZATION"`), required.
- `date`: ISO 8601 date, optional.

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "id": "loan-1234-5678",
    "principalOutstanding": 8345.50,
    "totalRepaid": 1712.00,
    "status": "Active"
  }
}
```

---

## Business Rules

1. **Amortized EMI Calculation**:
   $$EMI = \frac{P \times r \times (1+r)^n}{(1+r)^n - 1}$$
   where $P$ is principal, $r$ is periodic interest rate, $n$ is number of periods.
2. **Accrued Interest**:
   Calculated daily using 365-day conventions and payment interval tracking.
3. **Status Transitions**:
   - `Settled`: Principal outstanding $\le 0.01$.
   - `Overdue`: Past final `dueDate`.
   - `Interest Pending`: Past next installment `nextPaymentDueDate`.
   - `Active`: Normal standing.
