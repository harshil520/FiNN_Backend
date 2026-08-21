# Financial Goals API

## Overview
The Financial Goals module enables users to create targeted savings pots (e.g., Vacation, Emergency, Down Payment), contribute to or withdraw from them with ledger tracking, and automatically balance transfers against the liquid available balance.

## Base URL
`/api/v1/goals`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users have isolated CRUD and contribution permissions solely over their own financial goals.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/goals` | Yes | List all financial goals with progress percentage |
| GET | `/api/v1/goals/:id` | Yes | Get a single goal by ID |
| POST | `/api/v1/goals` | Yes | Create a new financial goal |
| PATCH | `/api/v1/goals/:id` | Yes | Update goal properties (name, target, date) |
| DELETE | `/api/v1/goals/:id` | Yes | Delete goal and refund saved money to balance |
| POST | `/api/v1/goals/:id/contribute` | Yes | Deposit funds into goal (deducts from balance) |
| POST | `/api/v1/goals/:id/withdraw` | Yes | Withdraw funds from goal (adds to balance) |

---

## Endpoint Details

### 1. List Financial Goals
`GET /api/v1/goals`

Retrieves all financial goals for the authenticated user.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "goal-1234-5678",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "name": "Japan Trip 2027",
      "targetAmount": 5000.00,
      "currentAmount": 1500.00,
      "remainingAmount": 3500.00,
      "percentage": 30,
      "isAchieved": false,
      "targetDate": "2027-04-01T00:00:00.000Z",
      "progressColor": "emerald",
      "createdAt": "2026-08-01T00:00:00.000Z",
      "updatedAt": "2026-08-21T06:00:00.000Z"
    }
  ]
}
```

---

### 2. Create Goal
`POST /api/v1/goals`

Creates a new goal. If `currentAmount` > 0, the initial allocation is subtracted from `availableBalance` and logged in the savings ledger.

#### Request Body
```json
{
  "name": "New Laptop",
  "targetAmount": 2000.00,
  "currentAmount": 200.00,
  "targetDate": "2026-12-31T00:00:00.000Z",
  "progressColor": "sky"
}
```

#### Validation Rules
- `name`: string, required.
- `targetAmount`: positive number, required.
- `currentAmount`: positive number or 0, optional (default: 0).
- `targetDate`: ISO 8601 date, optional.
- `progressColor`: string, optional.

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "id": "goal-laptop-9900",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "name": "New Laptop",
    "targetAmount": 2000.00,
    "currentAmount": 200.00,
    "remainingAmount": 1800.00,
    "percentage": 10,
    "isAchieved": false,
    "targetDate": "2026-12-31T00:00:00.000Z",
    "progressColor": "sky",
    "createdAt": "2026-08-21T07:00:00.000Z",
    "updatedAt": "2026-08-21T07:00:00.000Z"
  }
}
```

---

### 3. Contribute to Goal
`POST /api/v1/goals/:id/contribute`

Adds money into a savings goal, records an audit log entry in `savings_ledger_raw`, and subtracts the contributed amount from the user's available balance.

#### Request Body
```json
{
  "amount": 250.00,
  "date": "2026-08-21T07:30:00.000Z",
  "notes": "Monthly deposit from salary"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "goal-laptop-9900",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "name": "New Laptop",
    "targetAmount": 2000.00,
    "currentAmount": 450.00,
    "remainingAmount": 1550.00,
    "percentage": 23,
    "isAchieved": false,
    "targetDate": "2026-12-31T00:00:00.000Z",
    "progressColor": "sky",
    "createdAt": "2026-08-21T07:00:00.000Z",
    "updatedAt": "2026-08-21T07:30:00.000Z"
  }
}
```

---

### 4. Withdraw from Goal
`POST /api/v1/goals/:id/withdraw`

Withdraws money from a goal, adds it back into the user's available balance, and logs a withdrawal in the savings ledger.

#### Request Body
```json
{
  "amount": 100.00,
  "date": "2026-08-21T08:00:00.000Z",
  "notes": "Early withdrawal for repairs"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "goal-laptop-9900",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "name": "New Laptop",
    "targetAmount": 2000.00,
    "currentAmount": 350.00,
    "remainingAmount": 1650.00,
    "percentage": 18,
    "isAchieved": false,
    "targetDate": "2026-12-31T00:00:00.000Z",
    "progressColor": "sky",
    "createdAt": "2026-08-21T07:00:00.000Z",
    "updatedAt": "2026-08-21T08:00:00.000Z"
  }
}
```

#### Error Responses
```json
// 400 Bad Request (Attempting to withdraw more than saved)
{
  "success": false,
  "error": {
    "code": "BAD_REQUEST",
    "message": "Insufficient goal savings. Available: 350"
  }
}
```

---

### 5. Delete Goal
`DELETE /api/v1/goals/:id`

Deletes a goal. If funds remained in the goal, they are automatically restored to the caller's liquid available balance.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Goal deleted successfully",
    "refundedAmount": 350.00
  }
}
```

---

## Frontend Integration Notes

1. **Balance Impact**:
   - Every contribution or withdrawal immediately alters the user's available balance in the database.
   - Refetch `GET /api/v1/balance` alongside goal updates.
2. **Progress Indicator**:
   - `percentage`: Math.min(100, (currentAmount / targetAmount) * 100).
   - `isAchieved`: Flag indicating completion celebration state.
