# Categories API

## Overview
The Categories module provides standardized and custom categorization for transactions, budgets, and subscriptions. It supports predefined global categories (read-only) and user-defined custom categories with sub-category breakdowns.

## Base URL
`/api/v1/categories`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
- All users have read access to both default global categories (`user_id = null`) and their own custom categories (`user_id = <caller_id>`).
- Users can create, edit, or delete **only** their own custom categories. Global categories are immutable.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/categories` | Yes | List all available categories (global + user's custom) |
| POST | `/api/v1/categories` | Yes | Create a new custom category |
| PATCH | `/api/v1/categories/:id` | Yes | Update an existing user category |
| DELETE | `/api/v1/categories/:id` | Yes | Delete a custom category |

---

## Endpoint Details

### 1. List Categories
`GET /api/v1/categories`

Fetches all global categories and user-created custom categories.

#### Request Headers
```http
Authorization: Bearer <access_token>
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "c101-food",
      "name": "Food & Dining",
      "icon": "Utensils",
      "color": "orange",
      "type": "expense",
      "subCategories": "Groceries, Restaurants, Coffee",
      "userId": null,
      "isGlobal": true
    },
    {
      "id": "c202-salary",
      "name": "Salary",
      "icon": "Wallet",
      "color": "emerald",
      "type": "income",
      "subCategories": null,
      "userId": null,
      "isGlobal": true
    },
    {
      "id": "custom-303",
      "name": "Freelance Design",
      "icon": "Palette",
      "color": "purple",
      "type": "income",
      "subCategories": "UI Design, Consulting",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "isGlobal": false
    }
  ]
}
```

---

### 2. Create Category
`POST /api/v1/categories`

Creates a new custom category assigned to the caller.

#### Request Headers
```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

#### Request Body
```json
{
  "name": "Gym & Fitness",
  "icon": "Dumbbell",
  "color": "blue",
  "type": "expense",
  "subCategories": "Membership, Supplements, Gear"
}
```

#### Validation Rules
- `name`: string, required.
- `icon`: string, required (valid Lucide icon identifier).
- `color`: string, required.
- `type`: string, required, enum: `"income"` or `"expense"`.
- `subCategories`: string, optional.

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "id": "cat-8899aabb",
    "name": "Gym & Fitness",
    "icon": "Dumbbell",
    "color": "blue",
    "type": "expense",
    "subCategories": "Membership, Supplements, Gear",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "isGlobal": false
  }
}
```

---

### 3. Update Category
`PATCH /api/v1/categories/:id`

Updates the properties of a custom category owned by the user.

#### Path Parameters
- `id`: string, required (Category UUID).

#### Request Body
```json
{
  "name": "Fitness & Training",
  "color": "sky"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "cat-8899aabb",
    "name": "Fitness & Training",
    "icon": "Dumbbell",
    "color": "sky",
    "type": "expense",
    "subCategories": "Membership, Supplements, Gear",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "isGlobal": false
  }
}
```

#### Error Responses
```json
// 403 Forbidden (Attempting to modify a global category or someone else's)
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Global categories cannot be modified"
  }
}
```

---

### 4. Delete Category
`DELETE /api/v1/categories/:id`

Deletes a custom category owned by the user.

#### Path Parameters
- `id`: string, required (Category UUID).

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Category deleted successfully"
  }
}
```

---

## Frontend Integration Notes

1. **Category Filtering**:
   - Filter category dropdowns by `type === 'income'` or `type === 'expense'` depending on the form mode.
2. **Icons and Colors**:
   - Icons map to Lucide Flutter / React icon libraries.
3. **Deletability**:
   - Do not display delete/edit options for items where `isGlobal === true`.
