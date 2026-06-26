# BITO POS — Backend (Modular Monolith)

Multi-tenant point-of-sale backend. **Node.js + Express + MongoDB + TypeScript**, organised
as a modular monolith: each domain (`auth`, `tenants`, `products`, `orders`, `payments`,
`reports`) is a self-contained module under `modules/*` with its own model / service /
controller / routes, wired together in `app.ts`.

## Run with Docker (recommended)

```bash
docker compose up --build
```

This starts MongoDB as a **single-node replica set** (required for transactions) and the
API on `http://localhost:4000`. On first boot the API **auto-seeds** two tenants
(`SEED_ON_START=true`).

Health check: `GET http://localhost:4000/health`.

## Run locally (without Docker)

Transactions require a **replica set**, so a plain standalone `mongod` will fail order
placement with `Transaction numbers are only allowed on a replica set member or mongos`.
Use a local single-node replica set (separate from any standalone you already run):

```bash
cp .env.example .env          # MONGODB_URI points to 127.0.0.1:27018?directConnection=true

# 1. Start a single-node replica-set mongod (keep this terminal open).
#    `npm run db` uses the installed mongod with --replSet rs0 on port 27018,
#    storing data in ./.mongo-rs. Adjust the mongod path in package.json if needed.
npm run db

# 2. In another terminal, initialise the replica set ONCE.
npm run db:init

# 3. Seed + run the API.
npm install
npm run seed                  # populate demo data
npm run dev                   # ts-node-dev with reload
```

> Already have a standalone MongoDB on 27017? Leave it; the dev DB runs on **27018** so
> the two don't conflict. Alternatively, enable replication on your existing instance by
> adding `replication: { replSetName: rs0 }` to `mongod.cfg`, restarting it, and running
> `rs.initiate()` once — then point `MONGODB_URI` back to 27017.

## Seed credentials

Password for every seeded user: `Password123!`

| Tenant       | Admin                       | Cashier                       |
| ------------ | --------------------------- | ----------------------------- |
| Acme Coffee  | `admin@acme-coffee.test`    | `cashier@acme-coffee.test`    |
| Globex Mart  | `admin@globex-mart.test`    | `cashier@globex-mart.test`    |

`Croissant` (`CRO-001`) is seeded with **stock = 1** so you can demo the no-oversell path.

## The full flow (end to end)

### 1. Login (cashier)

```bash
curl -s -X POST http://localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"cashier@acme-coffee.test","password":"Password123!"}'
```

Save the `token`. All calls below send `Authorization: Bearer <token>`.

### 2. Search the catalog

```bash
curl -s 'http://localhost:4000/api/products?search=latte&page=1&limit=20' \
  -H "Authorization: Bearer $CASHIER"
```

Note the response never contains `costPrice`.

### 3 & 4. Place the order (server re-prices, atomic, no oversell)

```bash
curl -s -X POST http://localhost:4000/api/orders \
  -H "Authorization: Bearer $CASHIER" -H 'Content-Type: application/json' \
  -d '{"items":[{"productId":"<LATTE_ID>","quantity":2}]}'
```

Returns a `pending_payment` order at **server** prices. Save the order `_id`.

### 5. Confirm payment (signed, idempotent webhook)

The body must be signed with HMAC-SHA256 using `PAYMENT_WEBHOOK_SECRET`. Generate the
signature with Node:

```bash
BODY='{"eventId":"evt_1","type":"payment.succeeded","orderId":"<ORDER_ID>","tenantId":"<TENANT_ID>"}'
SIG=$(node -e "console.log(require('crypto').createHmac('sha256','whsec_change_me').update(process.argv[1]).digest('hex'))" "$BODY")

curl -s -X POST http://localhost:4000/api/webhooks/payment \
  -H 'Content-Type: application/json' -H "X-Payment-Signature: $SIG" \
  -d "$BODY"
```

Send the **same** request again → `{"received":true,"status":"duplicate"}` (exactly-once).
A tampered body or wrong signature → `401`.

### 6. Receipt (cashier-safe)

```bash
curl -s http://localhost:4000/api/orders/<ORDER_ID> -H "Authorization: Bearer $CASHIER"
```

Status is now `paid`. No `costPrice` / `unitCost` anywhere in the JSON.

### 7. Admin sales report (margin — admin only)

```bash
ADMIN=... # login as admin@acme-coffee.test
curl -s 'http://localhost:4000/api/reports/sales?from=2020-01-01&to=2999-01-01' \
  -H "Authorization: Bearer $ADMIN"
```

Returns top products, total revenue, and **total margin** in one aggregation.
The same endpoint with a **cashier** token returns `403`.

## Proving the security boundaries

- **Margin never leaks:** every cashier-reachable endpoint (`/products`, `/orders/:id`)
  is served with `costPrice` / `unitCost` excluded at the data layer (`select: false` +
  `toJSON` strip). Hit them with a cashier token and inspect the raw JSON.
- **Tenant isolation:** an Acme token requesting a Globex order id gets `404`.
- **Missing/unknown tenant:** a token with no/invalid tenant is rejected `401`.

## API surface

| Method | Path                      | Auth            | Purpose                          |
| ------ | ------------------------- | --------------- | -------------------------------- |
| POST   | `/api/auth/login`         | public          | Issue JWT (tenant + role)        |
| GET    | `/api/auth/me`            | any user        | Echo trusted auth context        |
| GET    | `/api/products`           | cashier/admin   | Catalog search (paginated)       |
| POST   | `/api/orders`             | cashier/admin   | Place order (atomic, re-priced)  |
| GET    | `/api/orders/:id`         | cashier/admin   | Receipt (cost-free)              |
| POST   | `/api/webhooks/payment`   | HMAC signature  | Confirm payment (idempotent)     |
| GET    | `/api/reports/sales`      | **admin only**  | Aggregated revenue + margin      |

See `DECISIONS.md` for the reasoning behind every boundary.

## Scripts

| Command            | Description                          |
| ------------------ | ------------------------------------ |
| `npm run dev`      | Dev server with reload               |
| `npm run build`    | Compile to `dist/`                   |
| `npm start`        | Run compiled server                  |
| `npm run seed`     | Reseed demo data (wipes + recreates) |
| `npm run typecheck`| Type-check without emitting          |
