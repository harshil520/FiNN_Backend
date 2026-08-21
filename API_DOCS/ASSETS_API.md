# Assets & Net Worth API

## Overview
The Assets module tracks physical and financial holdings (Savings, Bank Accounts, Real Estate, Investments, Precious Metals, Vehicles, etc.). It calculates portfolio-level Net Worth and historical month-over-month wealth trajectory by reconciling active assets against outstanding debt liabilities.

## Base URL
`/api/v1/assets`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users have private CRUD access strictly to assets registered under their account.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/assets` | Yes | List all user assets |
| GET | `/api/v1/assets/net-worth` | Yes | Calculate Net Worth, total assets, liabilities, and monthly growth |
| GET | `/api/v1/assets/:id` | Yes | Get single asset details |
| POST | `/api/v1/assets` | Yes | Create an asset (optionally deduct liquid balance) |
| PATCH | `/api/v1/assets/:id` | Yes | Update asset details or record liquidation/sale |
| DELETE | `/api/v1/assets/:id` | Yes | Delete an asset record |

---

## Endpoint Details

### 1. Calculate Net Worth
`GET /api/v1/assets/net-worth`

Computes total active assets, borrowed debt liabilities, net worth, and month-over-month change.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "totalAssets": 125000.00,
    "totalLiabilities": 15000.00,
    "netWorth": 110000.00,
    "monthlyChange": 3500.00,
    "assetCount": 4
  }
}
```

---

### 2. List Assets
`GET /api/v1/assets`

Retrieves all recorded assets.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "ast-gold-1234",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "name": "Gold Sovereign Coins",
      "type": "Investment",
      "value": 12500.00,
      "sellPrice": null,
      "soldDate": null,
      "createdAt": "2026-06-15T00:00:00.000Z"
    }
  ]
}
```

---

### 3. Create Asset
`POST /api/v1/assets`

Creates an asset entry. If `source: 'new'`, the asset purchase price is deducted from the user's liquid available balance.

#### Request Body
```json
{
  "name": "Apple Shares (AAPL)",
  "type": "Investment",
  "value": 5000.00,
  "source": "new"
}
```

#### Validation Rules
- `name`: string, required.
- `type`: enum (`"Cash"`, `"Bank"`, `"Savings"`, `"Investment"`, `"Other"`), required.
- `value`: positive number, required.
- `source`: enum (`"new"`, `"existing"`), optional (default: `"existing"`).

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": {
    "id": "ast-aapl-5678",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "name": "Apple Shares (AAPL)",
    "type": "Investment",
    "value": 5000.00,
    "sellPrice": null,
    "soldDate": null,
    "createdAt": "2026-08-21T07:00:00.000Z"
  }
}
```

---

### 4. Liquidate / Update Asset
`PATCH /api/v1/assets/:id`

Updates asset valuation or logs a sale. When `sellPrice` is provided for an unsold asset, the liquidated proceeds are added directly into `availableBalance`.

#### Request Body
```json
{
  "sellPrice": 5800.00,
  "soldDate": "2026-08-21T10:00:00.000Z"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "id": "ast-aapl-5678",
    "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
    "name": "Apple Shares (AAPL)",
    "type": "Investment",
    "value": 5000.00,
    "sellPrice": 5800.00,
    "soldDate": "2026-08-21T10:00:00.000Z",
    "createdAt": "2026-08-21T07:00:00.000Z"
  }
}
```

---

## Frontend Integration Notes

1. **Net Worth Card**:
   - `GET /api/v1/assets/net-worth` powers the top-level net worth card and monthly trend indicators (+/-).
2. **Liquidations**:
   - Sold assets are excluded from active Net Worth calculation, and their proceeds become part of liquid available balance.
