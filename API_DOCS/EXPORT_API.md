# Export & Backup API

## Overview
The Export module enables users to download structured CSV reports of their transactions and loans, as well as export full JSON database backups containing their complete profile, goals, budgets, assets, subscriptions, and financial history.

## Base URL
`/api/v1/export`

## Authentication
All requests require a valid Supabase JWT Bearer token:
```http
Authorization: Bearer <access_token>
```

## Authorization
Exports are strictly scoped to the authenticated caller's own records.

## Endpoint Summary

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| GET | `/api/v1/export/transactions` | Yes | Download transactions dataset as a CSV file |
| GET | `/api/v1/export/loans` | Yes | Download loans dataset as a CSV file |
| GET | `/api/v1/export/backup` | Yes | Download complete JSON backup archive |

---

## Endpoint Details

### 1. Export Transactions to CSV
`GET /api/v1/export/transactions`

Streams a CSV file containing date, type, category, amount, payment mode, status, and notes.

#### Response Headers
```http
Content-Type: text/csv
Content-Disposition: attachment; filename="finn_transactions_2026-08-21.csv"
```

#### Sample Response Body
```csv
Date,Type,Category,Amount,PaymentMode,Status,Notes
"2026-08-21","expense","Food & Dining","42.5","Card","PAID","Supermarket grocery"
"2026-08-20","income","Salary","3500","Bank Transfer","PAID","Consulting fee"
```

---

### 2. Export Loans to CSV
`GET /api/v1/export/loans`

Streams a CSV file containing start date, person, direction, principal, status, mode, interest rate, and notes.

#### Response Headers
```http
Content-Type: text/csv
Content-Disposition: attachment; filename="finn_loans_2026-08-21.csv"
```

#### Sample Response Body
```csv
StartDate,Person,Direction,Principal,Status,Type,InterestRate,Notes
"2026-08-01","David Chen","Borrowed","10000","Active","AMORTIZED","5","Car loan from uncle"
```

---

### 3. Export Full JSON Backup
`GET /api/v1/export/backup`

Generates a complete JSON backup archive matching the `BackupData` contract.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "metadata": {
      "version": "1.0.0",
      "exportedAt": "2026-08-21T12:00:00.000Z",
      "app": "FiNN",
      "recordCounts": {
        "transactions": 142,
        "loans": 3,
        "goals": 5,
        "assets": 4,
        "subscriptions": 6,
        "pending": 8,
        "budgets": 6,
        "categories": 12
      }
    },
    "payload": {
      "profile": { ... },
      "categories": [ ... ],
      "transactions": [ ... ],
      "loans": [ ... ],
      "goals": [ ... ],
      "assets": [ ... ],
      "subscriptions": [ ... ],
      "pendingTransactions": [ ... ],
      "budgets": [ ... ],
      "emergencyFund": { ... },
      "savingsLedger": [ ... ]
    }
  }
}
```

---

## Frontend Integration Notes

1. **Direct Download**:
   - In Flutter / Web, trigger a download using the returned headers or blob for the CSV endpoints.
2. **Backup Storage**:
   - Save the `export/backup` JSON response file locally or to iCloud/Google Drive for offline safekeeping.
