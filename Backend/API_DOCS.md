# BITO POS — API Documentation (for Frontend)

Complete reference for the BITO multi-tenant POS backend. Everything a frontend needs:
base URL, auth, error shapes, every endpoint with exact request/response JSON, status
codes, and integration notes.

- **Base URL (local / Docker):** `http://localhost:4000`
- **Content type:** `application/json` for all endpoints except the payment webhook.
- **Auth:** stateless **JWT** Bearer token. The token encodes the user's `tenantId` and
  `role`; the frontend never sends tenant/role explicitly.

---

## Table of contents

1. [Authentication model](#1-authentication-model)
2. [Error format](#2-error-format)
3. [Roles & access matrix](#3-roles--access-matrix)
4. [Endpoints](#4-endpoints)
   - [GET /health](#get-health)
   - [POST /api/auth/login](#post-apiauthlogin)
   - [GET /api/auth/me](#get-apiauthme)
   - [GET /api/products](#get-apiproducts)
   - [POST /api/orders](#post-apiorders)
   - [GET /api/orders/:id](#get-apiordersid)
   - [POST /api/webhooks/payment](#post-apiwebhookspayment)
   - [GET /api/reports/sales](#get-apireportssales)
5. [The checkout flow (frontend sequence)](#5-the-checkout-flow-frontend-sequence)
6. [Frontend integration notes](#6-frontend-integration-notes)
7. [TypeScript types](#7-typescript-types-copypaste)
8. [Demo credentials](#8-demo-credentials)

---

## 1. Authentication model

1. Call `POST /api/auth/login` with email + password → receive a `token`.
2. Store the token (see [integration notes](#6-frontend-integration-notes)).
3. Send it on every protected request:

```
Authorization: Bearer <token>
```

The token payload is `{ sub: userId, tenantId, role }`. It expires (default **12h**).
On `401` responses, treat the session as expired → clear token and redirect to login.

> The tenant is **inside the token**. There is no `X-Tenant-Id` header and no tenant in
> the URL. Two businesses are fully isolated; an Acme token can never read Globex data.

---

## 2. Error format

Every error (validation, auth, business rule, server) uses one consistent envelope:

```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "Human-readable explanation",
    "details": { "optional": "structured info" }
  }
}
```

| HTTP | `code`         | When                                                            |
| ---- | -------------- | --------------------------------------------------------------- |
| 400  | `BAD_REQUEST`  | Validation failed (`details` holds field errors), malformed input |
| 401  | `UNAUTHORIZED` | Missing/invalid/expired token, bad credentials, unknown tenant  |
| 403  | `FORBIDDEN`    | Authenticated but wrong role (e.g. cashier hitting reports)     |
| 404  | `NOT_FOUND`    | Resource not found / not in your tenant / unknown route         |
| 409  | `CONFLICT`     | Business conflict (e.g. **insufficient stock**, duplicate)      |
| 422  | `UNPROCESSABLE`| Semantically invalid (e.g. product not in tenant)               |
| 500  | `INTERNAL`     | Unexpected server error                                         |

**Validation `details`** (Zod `flatten()` shape) for `400`:

```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "Validation failed",
    "details": {
      "formErrors": [],
      "fieldErrors": { "email": ["Invalid email"] }
    }
  }
}
```

---

## 3. Roles & access matrix

| Endpoint                       | Public | Cashier | Admin |
| ------------------------------ | :----: | :-----: | :---: |
| `POST /api/auth/login`         |   ✅   |   ✅    |  ✅   |
| `GET /api/auth/me`             |        |   ✅    |  ✅   |
| `GET /api/products`            |        |   ✅    |  ✅   |
| `POST /api/orders`             |        |   ✅    |  ✅   |
| `GET /api/orders/:id`          |        |   ✅    |  ✅   |
| `GET /api/reports/sales`       |        |   ❌    |  ✅   |
| `POST /api/webhooks/payment`   | HMAC only (server-to-server) | | |

> `costPrice` / `margin` is **never** returned on any cashier-reachable endpoint. The
> report (admin-only) is the single place margin appears.

---

## 4. Endpoints

### GET /health

Liveness check. No auth.

**200**
```json
{ "status": "ok", "uptime": 123.45 }
```

---

### POST /api/auth/login

Authenticate and receive a JWT.

**Request body**
```json
{ "email": "cashier@acme-coffee.test", "password": "Password123!" }
```

| Field      | Type   | Rules            |
| ---------- | ------ | ---------------- |
| `email`    | string | valid email      |
| `password` | string | non-empty        |

**200**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "6a3d789e772124b7fcfbd834",
    "name": "Acme Coffee Cashier",
    "email": "cashier@acme-coffee.test",
    "role": "cashier",
    "tenantId": "6a3d789e772124b7fcfbd833"
  }
}
```

**Errors**
- `400 BAD_REQUEST` — bad email format / empty password.
- `401 UNAUTHORIZED` — `Invalid credentials` (same message whether email or password is
  wrong — do not reveal which).

---

### GET /api/auth/me

Echo the trusted identity decoded from the token. Useful to bootstrap the UI after a
page reload (verify token still valid + know the role).

**Headers:** `Authorization: Bearer <token>`

**200**
```json
{ "auth": { "userId": "6a3d...834", "tenantId": "6a3d...833", "role": "cashier" } }
```

**Errors:** `401 UNAUTHORIZED` (no/invalid token).

---

### GET /api/products

Catalog search — the read path for the cashier's product picker. Paginated.

**Headers:** `Authorization: Bearer <token>`

**Query params**

| Param    | Type    | Default | Rules            | Notes                                   |
| -------- | ------- | ------- | ---------------- | --------------------------------------- |
| `search` | string  | —       | optional         | case-insensitive match on `name` or `sku` |
| `page`   | integer | `1`     | ≥ 1              | 1-based                                 |
| `limit`  | integer | `20`    | 1–100            | page size                               |

**Example:** `GET /api/products?search=lat&page=1&limit=20`

**200**
```json
{
  "data": [
    {
      "id": "6a3d789e772124b7fcfbd840",
      "sku": "LAT-001",
      "name": "Latte",
      "price": 4.5,
      "stock": 50,
      "category": { "id": "6a3d789e772124b7fcfbd83e", "name": "Beverages" }
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "pages": 1 }
}
```

- `category` may be `null` if a product has no resolvable category.
- **No `costPrice`** is ever present.

**Errors:** `400` (bad query), `401`.

---

### POST /api/orders

Create an order from the cart. The server **re-reads prices and stock from the DB** — it
ignores any price the client might send. Atomic: if any line lacks stock, nothing is
written. Order is created as `pending_payment`.

**Headers:** `Authorization: Bearer <token>`

**Request body** — send **only** `productId` + `quantity` per line:
```json
{
  "items": [
    { "productId": "6a3d789e772124b7fcfbd840", "quantity": 2 },
    { "productId": "6a3d789e772124b7fcfbd842", "quantity": 1 }
  ]
}
```

| Field             | Type    | Rules                    |
| ----------------- | ------- | ------------------------ |
| `items`           | array   | min length 1             |
| `items[].productId` | string | non-empty (ObjectId)   |
| `items[].quantity`  | integer | ≥ 1                    |

> Sending a `price` field is harmless — it is ignored. The server price always wins.

**201 Created**
```json
{
  "_id": "6a3d78aa772124b7fcfbd860",
  "tenantId": "6a3d789e772124b7fcfbd833",
  "cashierId": "6a3d789e772124b7fcfbd834",
  "status": "pending_payment",
  "items": [
    {
      "productId": "6a3d789e772124b7fcfbd840",
      "sku": "LAT-001",
      "name": "Latte",
      "quantity": 2,
      "unitPrice": 4.5,
      "lineTotal": 9
    }
  ],
  "total": 9,
  "createdAt": "2026-06-26T05:00:00.000Z",
  "updatedAt": "2026-06-26T05:00:00.000Z",
  "__v": 0
}
```

- `unitCost` is **stripped** from every item.
- `paidAt` / `paymentEventId` are absent until payment confirms.

**Errors**
- `400 BAD_REQUEST` — empty cart, bad quantity / productId.
- `401 UNAUTHORIZED`.
- `409 CONFLICT` — **insufficient stock**. The `details` tell the UI exactly which line
  failed so you can highlight it:
  ```json
  {
    "error": {
      "code": "CONFLICT",
      "message": "Insufficient stock",
      "details": {
        "productId": "6a3d789e772124b7fcfbd842",
        "name": "Croissant",
        "requested": 2,
        "available": 1
      }
    }
  }
  ```
- `422 UNPROCESSABLE` — a productId doesn't exist in this tenant.

---

### GET /api/orders/:id

Fetch a single order = the **receipt**. Tenant-scoped: you can only read orders that
belong to your tenant.

**Headers:** `Authorization: Bearer <token>`

**Path params:** `id` — order id.

**200** (after payment)
```json
{
  "_id": "6a3d78aa772124b7fcfbd860",
  "tenantId": "6a3d789e772124b7fcfbd833",
  "cashierId": "6a3d789e772124b7fcfbd834",
  "status": "paid",
  "items": [
    { "productId": "6a3d...840", "sku": "LAT-001", "name": "Latte", "quantity": 2, "unitPrice": 4.5, "lineTotal": 9 }
  ],
  "total": 9,
  "paidAt": "2026-06-26T05:01:00.000Z",
  "paymentEventId": "evt_1",
  "createdAt": "2026-06-26T05:00:00.000Z",
  "updatedAt": "2026-06-26T05:01:00.000Z",
  "__v": 0
}
```

`status` is one of `pending_payment` | `paid` | `cancelled`. Build the receipt UI from
`items`, `total`, and `status`. **No cost/margin fields are present.**

**Errors:** `400` (bad id), `401`, `404` (not found or not your tenant).

---

### POST /api/webhooks/payment

> **Server-to-server only — the frontend does NOT call this.** Documented so you
> understand how an order becomes `paid`. The payment provider calls it with an HMAC
> signature. After a successful payment, poll/refetch `GET /api/orders/:id` to see
> `status: "paid"` (see [polling note](#6-frontend-integration-notes)).

**Headers:** `X-Payment-Signature: <hex hmac-sha256 of the raw body>`

**Body**
```json
{ "eventId": "evt_1", "type": "payment.succeeded", "orderId": "6a3d...860", "tenantId": "6a3d...833" }
```

**200**
```json
{ "received": true, "status": "processed", "orderStatus": "paid" }
```
`status` ∈ `processed` | `duplicate` (idempotent replay) | `ignored` (unhandled type).

**Errors:** `401` (bad signature), `400` (malformed), `404` (unknown order/tenant),
`409` (order already cancelled).

---

### GET /api/reports/sales

**Admin only.** Aggregated sales for the current tenant, including **margin** — the
privileged number cashiers never see. Cached server-side and refreshed when a new paid
order lands.

**Headers:** `Authorization: Bearer <admin token>`

**Query params**

| Param  | Type           | Default | Notes                                |
| ------ | -------------- | ------- | ------------------------------------ |
| `from` | ISO date/datetime | —    | optional lower bound on `paidAt`     |
| `to`   | ISO date/datetime | —    | optional upper bound on `paidAt`     |

**Example:** `GET /api/reports/sales?from=2026-01-01&to=2026-12-31`

**200**
```json
{
  "range": { "from": "2026-01-01T00:00:00.000Z", "to": "2026-12-31T00:00:00.000Z" },
  "totals": { "revenue": 9, "margin": 6.6, "orders": 1 },
  "topProducts": [
    { "productId": "6a3d...840", "name": "Latte", "sku": "LAT-001", "quantitySold": 2, "revenue": 9 }
  ],
  "cached": false,
  "generatedAt": "2026-06-26T05:02:00.000Z"
}
```

- `range.from` / `range.to` are `null` when the corresponding param is omitted.
- `cached` indicates the response came from the server cache.

**Errors**
- `401 UNAUTHORIZED`.
- `403 FORBIDDEN` — a cashier token. Hide the reports UI for cashiers; also handle 403
  defensively.

---

## 5. The checkout flow (frontend sequence)

```
1. POST /api/auth/login                 → store token, read user.role
2. GET  /api/products?search=&page=     → render product list (price, stock)
3. (client) build cart [{productId, quantity}]
4. POST /api/orders                      → 201 pending_payment  (handle 409 insufficient stock)
5. (payment provider → webhook)          → order becomes "paid" server-side
6. GET  /api/orders/:id                  → poll until status === "paid", render receipt
7. [admin only] GET /api/reports/sales   → dashboard with revenue + margin
```

---

## 6. Frontend integration notes

- **Token storage:** in-memory + `localStorage` is fine for this task. For production
  prefer memory + httpOnly refresh cookie. On app load, call `GET /api/auth/me` to
  validate the stored token and hydrate role.
- **Axios/fetch interceptor:** attach `Authorization` automatically; on any `401`, clear
  the token and route to `/login`.
- **Showing errors:** read `error.message` for a toast; for `400` use
  `error.details.fieldErrors` to mark form fields; for the order `409` use
  `error.details` (`name`, `requested`, `available`) to flag the offending cart line.
- **Role gating:** use `user.role` to show/hide the Reports area, but never rely on it for
  security — the API enforces `403` regardless.
- **Stock UX:** `stock` from `GET /api/products` is a snapshot; the authoritative check
  happens at `POST /api/orders`. Always be ready to handle the `409` even if the listed
  stock looked sufficient.
- **Waiting for payment:** after creating the order, the receipt becomes `paid` only once
  the webhook arrives. Poll `GET /api/orders/:id` (e.g. every 1–2s, with a timeout) until
  `status === "paid"`, or until you add a realtime channel later.
- **Money:** all amounts are plain numbers in the tenant's currency unit (no minor-unit
  conversion); render with 2 decimals.
- **CORS:** enabled for all origins in this build.

---

## 7. TypeScript types (copy-paste)

```ts
export type UserRole = 'admin' | 'cashier';
export type OrderStatus = 'pending_payment' | 'paid' | 'cancelled';

export interface ApiError {
  error: { code: string; message: string; details?: unknown };
}

export interface LoginResponse {
  token: string;
  user: { id: string; name: string; email: string; role: UserRole; tenantId: string };
}

export interface ProductListItem {
  id: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
  category: { id: string; name: string } | null;
}

export interface Paginated<T> {
  data: T[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Order {
  _id: string;
  tenantId: string;
  cashierId: string;
  status: OrderStatus;
  items: OrderItem[];
  total: number;
  paidAt?: string;
  paymentEventId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlaceOrderRequest {
  items: Array<{ productId: string; quantity: number }>;
}

export interface SalesReport {
  range: { from: string | null; to: string | null };
  totals: { revenue: number; margin: number; orders: number };
  topProducts: Array<{
    productId: string;
    name: string;
    sku: string;
    quantitySold: number;
    revenue: number;
  }>;
  cached: boolean;
  generatedAt: string;
}
```

---

## 8. Demo credentials

Password for all seeded users: `Password123!`

| Tenant       | Admin                       | Cashier                       |
| ------------ | --------------------------- | ----------------------------- |
| Acme Coffee  | `admin@acme-coffee.test`    | `cashier@acme-coffee.test`    |
| Globex Mart  | `admin@globex-mart.test`    | `cashier@globex-mart.test`    |

`Croissant` (`CRO-001`) is seeded with **stock = 1** — handy to demo the `409 Insufficient
stock` UX.
