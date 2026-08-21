# Users & Profile API

## Overview
The Users / Profile module manages user profiles, personalized display settings, activation state, and user search for cross-user operations such as split expenses and debt tracking.

## Base URL
`/api/v1/users`

## Authentication
All endpoints require authentication via a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
- Users can view and modify **only** their own profile data.
- The `search` endpoint exposes only non-sensitive public user attributes (`id`, `username`, `displayName`, `avatarUrl`) and excludes the caller from search results.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/users/profile` | Yes | Get the authenticated user's profile |
| PATCH | `/api/v1/users/profile` | Yes | Update profile fields (username, names, avatar) |
| GET | `/api/v1/users/search` | Yes | Search other users by username prefix |

---

## Endpoint Details

### 1. Get Profile
`GET /api/v1/users/profile`

Retrieves the authenticated user's profile details.

#### Request Headers
```http
Authorization: Bearer <access_token>
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "username": "alex_morgan",
    "displayName": "Alex Morgan",
    "firstName": "Alex",
    "lastName": "Morgan",
    "avatarUrl": "https://example.com/avatar.jpg",
    "isActivated": true,
    "updatedAt": "2026-08-21T06:00:00.000Z"
  }
}
```

#### Error Responses
```json
// 404 Not Found
{
  "success": false,
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Profile not found"
  }
}
```

---

### 2. Update Profile
`PATCH /api/v1/users/profile`

Updates the authenticated user's profile attributes.

#### Request Headers
```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

#### Request Body
```json
{
  "username": "alex_new",
  "displayName": "Alex M.",
  "firstName": "Alexander",
  "lastName": "Morgan",
  "avatarUrl": "https://example.com/new_avatar.jpg"
}
```

#### Validation Rules
- `username`: string, optional, 3-30 characters.
- `displayName`: string, optional, max 50 characters.
- `firstName`: string, optional, max 50 characters.
- `lastName`: string, optional, max 50 characters.
- `avatarUrl`: string, optional.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "username": "alex_new",
    "displayName": "Alex M.",
    "firstName": "Alexander",
    "lastName": "Morgan",
    "avatarUrl": "https://example.com/new_avatar.jpg",
    "isActivated": true,
    "updatedAt": "2026-08-21T06:15:00.000Z"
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
    "message": "Username is already taken"
  }
}
```

---

### 3. Search Users
`GET /api/v1/users/search?q=alex`

Searches active users by username substring for linking in pending transactions or group splits.

#### Query Parameters
- `q`: string, required, minimum 3 characters.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "7890abcd-1234-5678-9abc-def012345678",
      "username": "alexandra",
      "displayName": "Alexandra Smith",
      "avatarUrl": null
    }
  ]
}
```

---

## Frontend Integration Notes

1. **State Management**:
   - Cache profile on app start after successful authentication.
   - Update locally when `PATCH /api/v1/users/profile` succeeds.
2. **User Search (Splits)**:
   - Debounce search input by 300ms.
   - Only trigger search if input length >= 3 characters.
