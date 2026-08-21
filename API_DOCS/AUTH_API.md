# Auth API

## Overview
The Authentication module handles passwordless email OTP authentication, session verification, token refreshes, session termination, and fetching current authenticated user state using Supabase Auth.

## Base URL
`/api/v1/auth`

## Authentication
- Public endpoints (`/login`, `/verify-otp`, `/resend-otp`, `/refresh`) do not require authentication headers.
- Protected endpoints (`/logout`, `/me`) require a valid Bearer token in the `Authorization` header.

## Authorization
All authenticated requests verify the Supabase JWT identity. The backend checks caller identity on every protected operation.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| POST | `/api/v1/auth/login` | No | Request email OTP for sign-in / sign-up |
| POST | `/api/v1/auth/verify-otp` | No | Verify 6-digit OTP and obtain session tokens |
| POST | `/api/v1/auth/resend-otp` | No | Resend a fresh OTP to the email address |
| POST | `/api/v1/auth/refresh` | No | Refresh an access token using a refresh token |
| POST | `/api/v1/auth/logout` | Yes | Invalidate the active session |
| GET | `/api/v1/auth/me` | Yes | Get the authenticated user ID and profile info |

---

## Endpoint Details

### 1. Send OTP / Login
`POST /api/v1/auth/login`

Initiates the passwordless login flow by sending a 6-digit OTP to the user's email. If the user does not exist, an account is created automatically (`shouldCreateUser: true`).

#### Request Headers
```http
Content-Type: application/json
```

#### Request Body
```json
{
  "email": "user@example.com"
}
```

#### Validation Rules
- `email`: string, required, valid email format.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Verification code sent successfully to user@example.com",
    "email": "user@example.com"
  }
}
```

#### Error Responses
```json
// 400 Bad Request
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Validation failed",
    "details": {
      "validationErrors": [
        "email must be an email"
      ]
    }
  }
}
```

---

### 2. Verify OTP
`POST /api/v1/auth/verify-otp`

Verifies the 6-digit code sent to the email address. Upon successful verification, creates/activates the user profile and returns access and refresh tokens.

#### Request Headers
```http
Content-Type: application/json
```

#### Request Body
```json
{
  "email": "user@example.com",
  "token": "123456"
}
```

#### Validation Rules
- `email`: string, required, valid email format.
- `token`: string, required, exactly 6 characters.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "email": "user@example.com",
      "role": "authenticated",
      "createdAt": "2026-08-21T06:00:00.000Z"
    },
    "session": {
      "accessToken": "eyJhbGciOiJIUzI1NiIs...",
      "refreshToken": "v1.mc83js92...",
      "expiresIn": 3600,
      "tokenType": "bearer"
    }
  }
}
```

#### Error Responses
```json
// 401 Unauthorized
{
  "success": false,
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Token has expired or is invalid"
  }
}
```

---

### 3. Resend OTP
`POST /api/v1/auth/resend-otp`

Resends an OTP to an existing user's email (`shouldCreateUser: false`).

#### Request Body
```json
{
  "email": "user@example.com"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "New verification code sent to user@example.com",
    "email": "user@example.com"
  }
}
```

---

### 4. Refresh Token
`POST /api/v1/auth/refresh`

Obtains a new access token and refresh token using a valid refresh token.

#### Request Body
```json
{
  "refreshToken": "v1.mc83js92..."
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "email": "user@example.com",
      "role": "authenticated"
    },
    "session": {
      "accessToken": "eyJhbGciOiJIUzI1NiIs...",
      "refreshToken": "v1.nd83ks01...",
      "expiresIn": 3600,
      "tokenType": "bearer"
    }
  }
}
```

---

### 5. Logout
`POST /api/v1/auth/logout`

Invalidates the active session on the authentication server.

#### Request Headers
```http
Authorization: Bearer <access_token>
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Successfully signed out"
  }
}
```

---

### 6. Get Current User / Me
`GET /api/v1/auth/me`

Returns the currently authenticated user's ID and profile.

#### Request Headers
```http
Authorization: Bearer <access_token>
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "profile": {
      "id": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "username": "alex",
      "displayName": "Alex Morgan",
      "firstName": "Alex",
      "lastName": "Morgan",
      "avatarUrl": "https://example.com/avatar.png",
      "isActivated": true,
      "updatedAt": "2026-08-21T06:00:00.000Z"
    }
  }
}
```

---

## Frontend Integration Notes

1. **OTP Flow**:
   - Call `POST /api/v1/auth/login` with email.
   - Navigate to OTP screen.
   - Call `POST /api/v1/auth/verify-otp` with email + token.
   - Store `session.accessToken` securely in Flutter Secure Storage or Web LocalStorage.
2. **Authenticated Requests**:
   - Attach `Authorization: Bearer <accessToken>` header on all subsequent API calls.
3. **Session Refresh**:
   - Intercept `401 AUTH_REQUIRED` or `INVALID_CREDENTIALS` and invoke `POST /api/v1/auth/refresh`.
