/* eslint-disable no-console */
import crypto from 'crypto';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

/**
 * DEV/DEMO helper: plays the role of the payment provider.
 * Looks up an order, builds a signed `payment.succeeded` webhook, and posts it to the API
 * so the order flips from `pending_payment` to `paid`.
 *
 * Usage:  npm run pay -- <orderId> [eventId]
 */
async function main(): Promise<void> {
  const orderId = process.argv[2];
  if (!orderId) {
    console.error('Usage: npm run pay -- <orderId> [eventId]');
    process.exit(1);
  }
  // Default eventId is derived from the order so re-running is an idempotent no-op.
  const eventId = process.argv[3] ?? `evt_${orderId}`;

  const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27018/bito?directConnection=true';
  const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? 'whsec_change_me';
  const port = process.env.PORT ?? '4000';

  // Resolve the order's tenant straight from the DB (the provider would already know it).
  await mongoose.connect(uri);
  const order = await mongoose.connection
    .collection('orders')
    .findOne({ _id: new mongoose.Types.ObjectId(orderId) });
  await mongoose.disconnect();

  if (!order) {
    console.error(`Order ${orderId} not found in ${uri}`);
    process.exit(1);
  }

  const body = JSON.stringify({
    eventId,
    type: 'payment.succeeded',
    orderId,
    tenantId: order.tenantId.toString(),
  });
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

  const res = await fetch(`http://localhost:${port}/api/webhooks/payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Payment-Signature': signature },
    body,
  });

  const json = await res.json();
  console.log(`HTTP ${res.status}`, json);
  // Set exit code but let the event loop drain naturally (avoids a libuv assertion on
  // Windows when process.exit races with closing async handles).
  process.exitCode = res.ok ? 0 : 1;
}

main().catch((err) => {
  console.error('simulate-payment failed', err);
  process.exitCode = 1;
});
