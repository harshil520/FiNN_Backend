# Timeline Activity Feed API

## Overview
The Timeline module aggregates all historical financial activities across transactions, loan installments, settled group splits, asset acquisitions/liquidations, and subscription renewals into a single unified chronological feed.

## Base URL
`/api/v1/timeline`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Users can only retrieve timeline events derived from their own private activity.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/timeline` | Yes | Get unified chronological activity feed with pagination |

---

## Endpoint Details

### 1. Get Timeline Feed
`GET /api/v1/timeline?page=1&limit=20`

Retrieves a merged stream of all financial movements sorted newest-first.

#### Query Parameters
- `page`: integer, optional (default: 1).
- `limit`: integer, optional (default: 20).

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "tx-8899aabb",
      "date": "2026-08-21T10:00:00.000Z",
      "amount": 42.50,
      "type": "expense",
      "title": "Supermarket grocery",
      "description": "Via Card",
      "sourceType": "TRANSACTION",
      "status": "PAID",
      "category": {
        "id": "cat-food-123",
        "name": "Food & Dining",
        "icon": "Utensils",
        "color": "orange"
      }
    },
    {
      "id": "loan-pay-5566",
      "date": "2026-08-20T14:30:00.000Z",
      "amount": 856.00,
      "type": "expense",
      "title": "Loan: David Chen",
      "description": "AMORTIZATION Payment",
      "sourceType": "LOAN_PAYMENT",
      "status": "PAID"
    },
    {
      "id": "ptx-child-33",
      "date": "2026-08-19T09:00:00.000Z",
      "amount": 25.00,
      "type": "income",
      "title": "Split: Alice",
      "description": "Group Expense Share",
      "sourceType": "SPLIT_SETTLED",
      "status": "PAID"
    },
    {
      "id": "ast-gold-buy",
      "date": "2026-08-15T00:00:00.000Z",
      "amount": 12500.00,
      "type": "expense",
      "title": "Asset Purchase: Gold Sovereign Coins",
      "description": "Invested in Investment",
      "sourceType": "ASSET_BUY",
      "status": "PAID"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 4,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

---

## Source Types Reference

| SourceType | Meaning |
|---|---|
| `TRANSACTION` | Regular manual income / expense entry |
| `LOAN_PAYMENT` | Installment / interest paid or received on a loan |
| `PENDING` | Single IOU / receivable payment settled |
| `SPLIT_SETTLED` | Group split share payment received |
| `ASSET_BUY` | Asset acquisition cash outflow |
| `ASSET_SELL` | Asset liquidation cash inflow |
| `SUBSCRIPTION` | Recurring membership payment |
