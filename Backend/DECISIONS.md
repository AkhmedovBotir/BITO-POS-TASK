# DECISIONS.md

A point-of-sale checkout in a multi-tenant SaaS. One backend, many businesses (tenants),
two roles (`admin`, `cashier`). Below are the load-bearing decisions, in the order the
spec asks for them.

## 1. How tenant + role flow from token to data layer

Login issues a JWT whose payload is `{ sub: userId, tenantId, role }`. The `tenantId` is
baked into the **token**, never taken from a header, query param, or body — a request
cannot ask to act as another tenant. `authenticate` verifies the signature and builds a
trusted `req.auth = { userId, tenantId, role }`. `resolveTenant` then confirms the tenant
exists and is active. Every service method takes `tenantId` as its first argument and
**every** query/aggregation is filtered by `tenantId`. Role is enforced by `requireRole`
at the route layer. Because tenant scoping lives in the data access layer (not in
controllers), it is uniform and hard to forget.

## 2. N+1 fix and the indexes

The naive catalog read resolved each product's category with a separate query (1 + N).
`GET /api/products` now runs a **single aggregation**: `$match` (tenant + search) →
`$sort` → `$facet { data: [$skip, $limit, $lookup category, $project], totalCount }`.
One round trip returns the page and the total.

Indexes (field order matters — equality first, then sort/range):

- `{ tenantId: 1, name: 1 }` — every query is tenant-scoped (equality on `tenantId`),
  results are sorted/paginated by `name`. Tenant first lets one index serve both the
  filter and the sort.
- `{ tenantId: 1, sku: 1 }` unique — SKU uniqueness is per-tenant, not global.
- `{ tenantId: 1, categoryId: 1 }` — category-filtered listings.
- text index on `name, sku` for term search.

## 3. What we trust from the client cart vs. re-derive on the server

From the client we trust **only `productId` + `quantity`**. Everything that touches money
or stock — `unitPrice`, `unitCost`, `lineTotal`, `total`, and stock availability — is
**re-read from the DB inside the order transaction**. A client that posts a $0 price is
ignored; the server price wins. This is the single most important POS invariant.

## 4. The no-oversell guarantee under concurrency, and where it breaks

`POST /api/orders` runs inside a MongoDB **multi-document transaction**. For each line we
issue a **conditional atomic update**: `updateOne({ _id, tenantId, stock: { $gte: qty } },
{ $inc: { stock: -qty, stockVersion: 1 } })`. If `modifiedCount !== 1`, stock was
insufficient and we throw — the transaction aborts and the DB is left unchanged (all-or-
nothing across every line).

Two cashiers buying the last unit: the `$gte` guard makes the decrement itself
oversell-proof, and the transaction adds snapshot isolation — the loser either fails the
guard (clean `409 Insufficient stock`) or hits a `WriteConflict`
(`TransientTransactionError`), which we retry up to 3× before surfacing the error.

**Where it breaks:** transactions require a replica set (provided in `docker-compose`).
The retry budget is finite, so pathological contention on one SKU could still surface a
transient error to the client rather than silently succeeding — that's a deliberate
fail-loud choice, never an oversell. The `409` body carries `productId`, `requested`, and
`available` so Stage 3's UI can explain *why* checkout failed.

## 5. How margin is blocked at the data layer for cashiers

`Product.costPrice` and `OrderItem.unitCost` are `select: false`: Mongoose **excludes them
from every `find`/`findOne` projection** unless a caller explicitly does
`.select('+costPrice')`. The only place that opts in is the order transaction (to snapshot
cost) and the admin report aggregation. Cashier-facing reads (search, receipt) never opt
in, and the catalog aggregation `$project`s an explicit allow-list. As defence in depth,
`toJSON` transforms strip cost fields even if a projection ever leaks. Result: hitting the
raw API with a cashier token returns no `costPrice`/`unitCost`/`margin`.

## 6. Webhook idempotency + out-of-order handling

`POST /api/webhooks/payment` verifies an **HMAC-SHA256** signature over the raw body
(constant-time compare) before parsing — forgeries are rejected with `401`. Processing runs
in a transaction that first inserts a `WebhookEvent` with a **unique `eventId`**; a replay
collides on that index and returns `duplicate` with no second effect (exactly-once). The
state machine only allows `pending_payment → paid`; an already-`paid` order is a no-op
success, a `cancelled` order is a `409`. Unknown order / wrong tenant → `404` (tenant is
taken from the signed payload and the order lookup is tenant-scoped). An event that arrives
"early" simply finds the order in `pending_payment` and pays it; if it truly precedes order
creation, it's an unknown order and is rejected so the provider retries.

## 7. The missing/unknown tenant decision

**Decision: reject, never default.** A token with no `tenantId` fails in `authenticate`
(`401`); a well-formed token whose tenant doesn't exist or is inactive fails in
`resolveTenant` (`401`, not `404`, so we don't reveal which tenant ids exist). One
sentence: *an unscoped request to a multi-tenant datastore is a security hole, not a
convenience, so the safe default is to deny.*

## 8. Time trade-offs + one push-back

**Prioritised:** the coherent end-to-end spine (auth → tenant-scoped search → server-trusted
order → idempotent signed webhook → cashier-safe receipt → admin aggregation) and the two
"automatic concern" invariants (server prices, no margin leak, no oversell).

**Cut:** refresh tokens, product CRUD endpoints, order cancellation/refunds, and Redis — the
report cache is in-process (fine for one instance; would move to Redis + pub/sub
invalidation for horizontal scale).

**Push-back:** the report cache being invalidated "when a new paid order lands" is at odds
with arbitrary `from`/`to` ranges and *time-based* report windows (a report ending
"yesterday" doesn't change when a new sale arrives, yet we'd evict it; a report with no
upper bound can also go stale as wall-clock time passes). I'd ask the PM to define the
caching contract (per-range TTL vs. event invalidation) instead of "invalidate on new paid
order," which only cleanly fits the all-time report.
