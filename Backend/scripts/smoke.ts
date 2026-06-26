/* eslint-disable no-console */
import crypto from 'crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';

const SECRET = 'whsec_test_secret';

function sign(body: string): string {
  return crypto.createHmac('sha256', SECRET).update(body).digest('hex');
}

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra?: unknown): void {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}`, extra ?? '');
  }
}

async function main(): Promise<void> {
  console.log('Booting in-memory MongoDB replica set...');
  const replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replset.getUri();

  // env must be set BEFORE the app/config modules are imported.
  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = 'test-secret';
  process.env.PAYMENT_WEBHOOK_SECRET = SECRET;
  process.env.NODE_ENV = 'test';
  process.env.REPORT_CACHE_TTL_MS = '60000';

  const { connectDB, disconnectDB } = await import('../config/db');
  const { createApp } = await import('../app');
  const { runSeed } = await import('../seed/seed');

  await connectDB();
  await runSeed({ onlyIfEmpty: false });

  const app = createApp();
  const api = request(app);

  // --- Stage 1: login (cashier) ---
  const cashierLogin = await api
    .post('/api/auth/login')
    .send({ email: 'cashier@acme-coffee.test', password: 'Password123!' });
  check('cashier login 200', cashierLogin.status === 200, cashierLogin.body);
  const cashier = cashierLogin.body.token as string;
  const tenantId = cashierLogin.body.user.tenantId as string;

  // --- Stage 2: catalog search, no costPrice leak ---
  const search = await api
    .get('/api/products?search=&page=1&limit=50')
    .set('Authorization', `Bearer ${cashier}`);
  check('product search 200', search.status === 200);
  const raw = JSON.stringify(search.body);
  check('search hides costPrice', !raw.includes('costPrice'), raw);

  const products: Array<{ id: string; name: string; price: number; stock: number }> =
    search.body.data;
  const latte = products.find((p) => p.name === 'Latte')!;
  const croissant = products.find((p) => p.name === 'Croissant')!;
  check('latte present', !!latte);
  check('croissant stock = 1 (oversell fixture)', croissant.stock === 1, croissant);

  // --- Stage 3+4: place order at SERVER prices ---
  const order = await api
    .post('/api/orders')
    .set('Authorization', `Bearer ${cashier}`)
    .send({ items: [{ productId: latte.id, quantity: 2 }] });
  check('order created 201', order.status === 201, order.body);
  check('order pending_payment', order.body.status === 'pending_payment');
  check('order total = server price (9)', order.body.total === 9, order.body.total);
  check('order hides unitCost', !JSON.stringify(order.body).includes('unitCost'));
  const orderId = order.body._id as string;

  // client-supplied price is ignored (we never accept price; prove server total stands)
  check('line unitPrice is server price 4.5', order.body.items[0].unitPrice === 4.5);

  // --- Stage 5: webhook (signed + idempotent) ---
  const body = JSON.stringify({
    eventId: 'evt_smoke_1',
    type: 'payment.succeeded',
    orderId,
    tenantId,
  });

  const forged = await api
    .post('/api/webhooks/payment')
    .set('Content-Type', 'application/json')
    .set('X-Payment-Signature', 'deadbeef')
    .send(body);
  check('forged signature rejected 401', forged.status === 401, forged.body);

  const paid1 = await api
    .post('/api/webhooks/payment')
    .set('Content-Type', 'application/json')
    .set('X-Payment-Signature', sign(body))
    .send(body);
  check('webhook processed 200', paid1.status === 200 && paid1.body.status === 'processed', paid1.body);

  const paid2 = await api
    .post('/api/webhooks/payment')
    .set('Content-Type', 'application/json')
    .set('X-Payment-Signature', sign(body))
    .send(body);
  check('replay is idempotent (duplicate)', paid2.body.status === 'duplicate', paid2.body);

  // --- Stage 6: receipt, paid, no cost ---
  const receipt = await api
    .get(`/api/orders/${orderId}`)
    .set('Authorization', `Bearer ${cashier}`);
  check('receipt paid', receipt.body.status === 'paid', receipt.body);
  check('receipt hides cost', !JSON.stringify(receipt.body).includes('unitCost'));

  // --- Stage 7: admin report (margin) ---
  const adminLogin = await api
    .post('/api/auth/login')
    .send({ email: 'admin@acme-coffee.test', password: 'Password123!' });
  const admin = adminLogin.body.token as string;

  const report = await api
    .get('/api/reports/sales?from=2000-01-01&to=2999-01-01')
    .set('Authorization', `Bearer ${admin}`);
  check('report 200', report.status === 200, report.body);
  check('report revenue = 9', report.body.totals.revenue === 9, report.body.totals);
  // margin = (4.5 - 1.2) * 2 = 6.6
  check('report margin = 6.6', Math.abs(report.body.totals.margin - 6.6) < 1e-9, report.body.totals);

  const cashierReport = await api
    .get('/api/reports/sales')
    .set('Authorization', `Bearer ${cashier}`);
  check('cashier blocked from report 403', cashierReport.status === 403, cashierReport.body);

  // --- Tenant isolation: globex cashier cannot read acme order ---
  const globexLogin = await api
    .post('/api/auth/login')
    .send({ email: 'cashier@globex-mart.test', password: 'Password123!' });
  const globex = globexLogin.body.token as string;
  const crossTenant = await api
    .get(`/api/orders/${orderId}`)
    .set('Authorization', `Bearer ${globex}`);
  check('cross-tenant order read 404', crossTenant.status === 404, crossTenant.body);

  // --- Concurrency: two simultaneous orders for the last croissant ---
  const [r1, r2] = await Promise.all([
    api
      .post('/api/orders')
      .set('Authorization', `Bearer ${cashier}`)
      .send({ items: [{ productId: croissant.id, quantity: 1 }] }),
    api
      .post('/api/orders')
      .set('Authorization', `Bearer ${cashier}`)
      .send({ items: [{ productId: croissant.id, quantity: 1 }] }),
  ]);
  const statuses = [r1.status, r2.status].sort();
  check('exactly one order succeeds (201) the other 409', statuses[0] === 201 && statuses[1] === 409, statuses);

  const after = await api
    .get('/api/products?search=Croissant')
    .set('Authorization', `Bearer ${cashier}`);
  const croAfter = after.body.data.find((p: { name: string }) => p.name === 'Croissant');
  check('no oversell: croissant stock = 0 (never negative)', croAfter.stock === 0, croAfter);

  await disconnectDB();
  await replset.stop();

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('smoke run crashed', err);
  process.exit(1);
});
