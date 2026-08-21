# Transactions API

## Overview
The Transactions module manages all cash inflows (income) and outflows (expenses). Every completed transaction automatically and atomically synchronizes the user's available balance in the database.

## Base URL
`/api/v1/transactions`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users have full CRUD access strictly to transactions that belong to their own authenticated account. Accessing or altering another user's transaction returns `403 Forbidden` or `404 Not Found`.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/transactions` | Yes | List transactions with filtering, search, sorting & pagination |
| GET | `/api/v1/transactions/:id` | Yes | Get single transaction by ID |
| POST | `/api/v1/transactions` | Yes | Create a new transaction & update balance |
| PATCH | `/api/v1/transactions/:id` | Yes | Update a transaction & recalculate balance diff |
| DELETE | `/api/v1/transactions/:id` | Yes | Delete a transaction & revert balance effect |

---

## Endpoint Details

### 1. List Transactions
`GET /api/v1/transactions`

Retrieves a paginated list of transactions with extensive filtering options.

#### Query Parameters
- `page`: integer, optional (default: 1).
- `limit`: integer, optional (default: 20, max: 100).
- `type`: enum, optional (`"income"` or `"expense"`).
- `categoryId`: UUID string, optional.
- `paymentMode`: enum, optional (`"Cash"`, `"Card"`, `"UPI"`, `"Bank Transfer"`).
- `status`: enum, optional (`"PENDING"`, `"PAID"`).
- `startDate`: ISO 8601 string, optional.
- `endDate`: ISO 8601 string, optional.
- `search`: string, optional (filters notes/description).
- `sortBy`: string, optional (default: `"date"`).
- `sortOrder`: string, optional (`"ASC"` or `"DESC"`, default: `"DESC"`).

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "tx-8899aabb-1234",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "amount": 250.00,
      "type": "expense",
      "categoryId": "cat-food-123",
      "category": {
        "id": "cat-food-123",
        "name": "Food & Dining",
        "icon": "Utensils",
        "color": "orange",
        "type": "expense",
        "subCategories": "Restaurants, Coffee"
      },
      "date": "2026-08-21T10:30:00.000Z",
      "notes": "Dinner with team",
      "paymentMode": "UPI",
      "status": "PAID",
      "loanId": null
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

---

### 2. Get Transaction
`GET /api/v1/transactions/:id`

Retrieves a single transaction by its UUID.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "tx-8899aabb-1234",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "amount": 250.00,
    "type": "expense",
    "categoryId": "cat-food-123",
    "category": {
      "id": "cat-food-123",
      "name": "Food & Dining",
      "icon": "Utensils",
      "color": "orange",
      "type": "expense",
      "subCategories": "Restaurants, Coffee"
    },
    "date": "2026-08-21T10:30:00.000Z",
    "notes": "Dinner with team",
    "paymentMode": "UPI",
    "status": "PAID",
    "loanId": null
  }
}
```

---

### 3. Create Transaction
`POST /api/v1/transactions`

Creates a new transaction and adjusts the user's available balance in the database.

#### Request Body
```json
{
  "amount": 3500.00,
  "type": "income",
  "categoryId": "cat-salary-123",
  "date": "2026-08-21T09:00:00.000Z",
  "notes": "Consulting project fee",
  "paymentMode": "Bank Transfer",
  "status": "PAID"
}
```

#### Validation Rules
- `amount`: positive number, max 2 decimal places, required.
- `type`: enum (`"income"`, `"expense"`), required.
- `categoryId`: string/UUID, required.
- `date`: ISO 8601 format, required.
- `paymentMode`: enum (`"Cash"`, `"Card"`, `"UPI"`, `"Bank Transfer"`), required.
- `status`: enum (`"PAID"`, `"PENDING"`), optional (default: `"PAID"`).
- `notes`: string, optional.
- `loanId`: UUID, optional.

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "id": "tx-new-uuid-5678",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "amount": 3500.00,
    "type": "income",
    "categoryId": "cat-salary-123",
    "category": {
      "id": "cat-salary-123",
      "name": "Salary",
      "icon": "Wallet",
      "color": "emerald",
      "type": "income",
      "subCategories": null
    },
    "date": "2026-08-21T09:00:00.000Z",
    "notes": "Consulting project fee",
    "paymentMode": "Bank Transfer",
    "status": "PAID",
    "loanId": null
  }
}
```

---

### 4. Update Transaction
`PATCH /api/v1/transactions/:id`

Updates transaction fields. If the amount or type is modified, the differential is applied to the balance.

#### Request Body
```json
{
  "amount": 4000.00,
  "notes": "Consulting fee + bonus"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "tx-new-uuid-5678",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "amount": 4000.00,
    "type": "income",
    "categoryId": "cat-salary-123",
    "category": {
      "id": "cat-salary-123",
      "name": "Salary",
      "icon": "Wallet",
      "color": "emerald",
      "type": "income",
      "subCategories": null
    },
    "date": "2026-08-21T09:00:00.000Z",
    "notes": "Consulting fee + bonus",
    "paymentMode": "Bank Transfer",
    "status": "PAID",
    "loanId": null
  }
}
```

---

### 5. Delete Transaction
`DELETE /api/v1/transactions/:id`

Deletes a transaction and reverses its contribution to the balance.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Transaction deleted successfully"
  }
}
```

---

## Frontend Integration Notes

1. **Infinite Scrolling / Pagination**:
   - Provide `page` and `limit` (e.g., `limit: 20`).
   - Use `meta.hasNextPage` to determine if more items can be fetched.
2. **Balance Auto-refresh**:
   - When a transaction is created, updated, or deleted, refetch `GET /api/v1/balance` to update local balance cards.
