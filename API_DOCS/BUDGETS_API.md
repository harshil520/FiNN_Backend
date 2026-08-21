# Budgets API

## Overview
The Budgets module enables users to set monthly spending limits per category, track expenditures in real-time with computed spending progress and percentage, and record modification counts.

## Base URL
`/api/v1/budgets`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users have CRUD permissions restricted solely to budgets that they have created.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/budgets` | Yes | List budgets (optionally filtered by month `YYYY-MM`) with spent calculation |
| POST | `/api/v1/budgets` | Yes | Create a budget for a category and month |
| PATCH | `/api/v1/budgets/:id` | Yes | Update a budget limit (increments edit count) |
| DELETE | `/api/v1/budgets/:id` | Yes | Delete a budget |

---

## Endpoint Details

### 1. List Budgets
`GET /api/v1/budgets?month=2026-08`

Returns all budgets with dynamic calculations of `spent`, `remaining`, `percentage`, and `isExceeded`.

#### Query Parameters
- `month`: string, optional, format: `YYYY-MM` (e.g. `2026-08`).

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "bgt-1234-5678",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "categoryId": "cat-food-123",
      "month": "2026-08",
      "limit": 500.00,
      "spent": 350.00,
      "remaining": 150.00,
      "percentage": 70,
      "isExceeded": false,
      "editCount": 1,
      "category": {
        "id": "cat-food-123",
        "name": "Food & Dining",
        "icon": "Utensils",
        "color": "orange",
        "type": "expense",
        "subCategories": "Restaurants, Coffee"
      },
      "createdAt": "2026-08-01T00:00:00.000Z"
    }
  ]
}
```

---

### 2. Create Budget
`POST /api/v1/budgets`

Creates a new budget for a specific category and month.

#### Request Body
```json
{
  "categoryId": "cat-food-123",
  "limitAmount": 500.00,
  "monthYear": "2026-08"
}
```

#### Validation Rules
- `categoryId`: string, required.
- `limitAmount`: positive number, required.
- `monthYear`: string in format `YYYY-MM`, required.

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "id": "bgt-1234-5678",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "categoryId": "cat-food-123",
    "month": "2026-08",
    "limit": 500.00,
    "spent": 0.00,
    "remaining": 500.00,
    "percentage": 0,
    "isExceeded": false,
    "editCount": 0,
    "category": {
      "id": "cat-food-123",
      "name": "Food & Dining",
      "icon": "Utensils",
      "color": "orange",
      "type": "expense",
      "subCategories": "Restaurants, Coffee"
    },
    "createdAt": "2026-08-21T00:00:00.000Z"
  }
}
```

#### Error Responses
```json
// 409 Conflict
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "A budget already exists for this category in 2026-08"
  }
}
```

---

### 3. Update Budget
`PATCH /api/v1/budgets/:id`

Updates the budget spending limit. Automatically increments the budget's edit counter via RPC `increment_budget_edit_count`.

#### Request Body
```json
{
  "limitAmount": 650.00
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "bgt-1234-5678",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "categoryId": "cat-food-123",
    "month": "2026-08",
    "limit": 650.00,
    "spent": 350.00,
    "remaining": 300.00,
    "percentage": 54,
    "isExceeded": false,
    "editCount": 2,
    "category": {
      "id": "cat-food-123",
      "name": "Food & Dining",
      "icon": "Utensils",
      "color": "orange",
      "type": "expense",
      "subCategories": "Restaurants, Coffee"
    },
    "createdAt": "2026-08-01T00:00:00.000Z"
  }
}
```

---

### 4. Delete Budget
`DELETE /api/v1/budgets/:id`

Deletes a budget.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Budget deleted successfully"
  }
}
```

---

## Frontend Integration Notes

1. **Progress Bar Visuals**:
   - `percentage`: 0 - 100 for linear progress indicator.
   - `isExceeded`: `true` indicates over-budget warning state.
2. **Current Month Default**:
   - Query `GET /api/v1/budgets?month=yyyy-MM` using the currently active calendar month.
