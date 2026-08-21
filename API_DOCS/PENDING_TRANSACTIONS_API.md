# Pending Transactions & Group Splits API

## Overview
The Pending Transactions module manages informal IOUs, shared bill splits, and pending receivables/payables between individuals. It supports batch group-expense splitting, full or partial settlement tracking with linked payment records, and atomic synchronization with available balance upon settlement.

## Base URL
`/api/v1/pending-transactions`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
- Users can view and settle any pending transaction where they are the creator (`user_id`) or designated recipient (`recipient_user_id`).
- Modification and group-deletion are restricted to the item creator.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/pending-transactions` | Yes | List all pending transactions involving the caller |
| GET | `/api/v1/pending-transactions/:id` | Yes | Get a single pending item by ID |
| POST | `/api/v1/pending-transactions` | Yes | Create single or batch group-split transactions |
| PATCH | `/api/v1/pending-transactions/:id` | Yes | Update pending transaction details |
| DELETE | `/api/v1/pending-transactions/:id` | Yes | Delete a single pending transaction |
| DELETE | `/api/v1/pending-transactions/groups/:groupId` | Yes | Delete all shares in a group split |
| POST | `/api/v1/pending-transactions/:id/settle` | Yes | Record a full or partial settlement & adjust balance |

---

## Endpoint Details

### 1. List Pending Transactions
`GET /api/v1/pending-transactions`

Returns all pending, partially paid, and settled transactions involving the caller.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": [
    {
      "id": "ptx-1234-5678",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "amount": 45.00,
      "type": "income",
      "date": "2026-08-20T18:00:00.000Z",
      "notes": "Dinner share",
      "paymentMode": "UPI",
      "status": "PENDING",
      "personName": "Emma Watson",
      "parentId": null,
      "recipientUserId": "8899aabb-1234-5678-9abc-def012345678",
      "splitGroupId": "grp-dinner-9900",
      "createdAt": "2026-08-20T18:00:00.000Z"
    }
  ]
}
```

---

### 2. Create Group Split / Pending Items (Batch or Single)
`POST /api/v1/pending-transactions`

Creates one or more pending items. For group splits, share records include a common `splitGroupId`.

#### Request Body
```json
{
  "transactions": [
    {
      "amount": 25.00,
      "type": "income",
      "personName": "Alice",
      "date": "2026-08-21T12:00:00.000Z",
      "notes": "Movie ticket",
      "splitGroupId": "f3b2d187-578f-4cf0-bb46-a4c3f5909999"
    },
    {
      "amount": 25.00,
      "type": "income",
      "personName": "Bob",
      "date": "2026-08-21T12:00:00.000Z",
      "notes": "Movie ticket",
      "splitGroupId": "f3b2d187-578f-4cf0-bb46-a4c3f5909999"
    }
  ]
}
```

#### Validation Rules
- `transactions`: array of objects, required.
- `amount`: positive number, required.
- `type`: enum (`"income"`, `"expense"`), required.
- `personName`: string, required.
- `date`: ISO 8601 date, required.
- `splitGroupId`: UUID string, optional.
- `recipientUserId`: UUID string, optional.

#### Successful Response (`201 Created`)
```json
{
  "success": true,
  "data": [
    {
      "id": "ptx-alice-11",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "amount": 25.00,
      "type": "income",
      "personName": "Alice",
      "status": "PENDING",
      "splitGroupId": "f3b2d187-578f-4cf0-bb46-a4c3f5909999",
      "createdAt": "2026-08-21T12:00:00.000Z"
    },
    {
      "id": "ptx-bob-22",
      "userId": "e4b2d187-578f-4cf0-bb46-a4c3f5901234",
      "amount": 25.00,
      "type": "income",
      "personName": "Bob",
      "status": "PENDING",
      "splitGroupId": "f3b2d187-578f-4cf0-bb46-a4c3f5909999",
      "createdAt": "2026-08-21T12:00:00.000Z"
    }
  ]
}
```

---

### 3. Settle Pending Payment (Full or Partial)
`POST /api/v1/pending-transactions/:id/settle`

Records a settlement against a pending debt or receivable:
- Inserts a child payment record with `status: PAID` and `parentId: id`.
- Updates parent item status to `PAID` (if full) or `PARTIAL_PAID` (if partial).
- Atomically synchronizes the liquid available balance:
  - If settling an incoming receivable (`type: income`): `+amount` added to balance.
  - If settling an outgoing debt (`type: expense`): `-amount` deducted from balance.

#### Request Body
```json
{
  "amount": 25.00,
  "paymentMode": "UPI",
  "paymentDate": "2026-08-21T14:00:00.000Z",
  "notes": "Paid via GooglePay"
}
```

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "settlement": {
      "id": "ptx-child-settle-33",
      "amount": 25.00,
      "type": "income",
      "status": "PAID",
      "personName": "Alice",
      "parentId": "ptx-alice-11",
      "paymentMode": "UPI"
    },
    "parentStatus": "PAID",
    "remainingAmount": 0.00
  }
}
```

---

### 4. Delete Split Group
`DELETE /api/v1/pending-transactions/groups/:groupId`

Deletes all pending transaction shares associated with a group split.

#### Path Parameters
- `groupId`: string / UUID.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "message": "Split group deleted successfully"
  }
}
```

---

## Frontend Integration Notes

1. **Split Grouping**:
   - Items sharing the same `splitGroupId` can be aggregated in the UI to display total bill cost vs. individual participant shares.
2. **Partial Settlements**:
   - If `status === 'PARTIAL_PAID'`, display remaining amount and allow follow-up settlements.
