import mongoose, { Types } from 'mongoose';
import { AppError } from '../../shared/errors/AppError';
import { Order } from '../orders/order.model';
import { WebhookEvent } from './webhookEvent.model';
import { reportCache } from '../reports/report.cache';

export interface PaymentEvent {
  eventId: string;
  type: string; // e.g. "payment.succeeded"
  orderId: string;
  tenantId: string;
}

export interface ProcessResult {
  status: 'processed' | 'duplicate' | 'ignored';
  orderStatus?: string;
}

/**
 * Applies a verified payment event.
 *
 * - Idempotent: the unique `eventId` insert is the lock. A replay returns `duplicate`
 *   with no second effect.
 * - State machine: only `pending_payment` -> `paid`. An already-`paid` order is a no-op
 *   success; a `cancelled` order is a conflict.
 * - Out-of-order / unknown order / wrong tenant are all handled explicitly.
 */
export async function processPaymentEvent(event: PaymentEvent): Promise<ProcessResult> {
  if (event.type !== 'payment.succeeded') {
    // We still record nothing else changes; unknown types are acknowledged but ignored.
    return { status: 'ignored' };
  }

  if (!Types.ObjectId.isValid(event.orderId) || !Types.ObjectId.isValid(event.tenantId)) {
    throw AppError.badRequest('Malformed orderId or tenantId in event');
  }

  const tenantId = new Types.ObjectId(event.tenantId);
  const orderId = new Types.ObjectId(event.orderId);

  // Fast path: a previously-applied event is a no-op replay. Checking before the
  // transaction keeps the common replay case from ever aborting a transaction (catching a
  // duplicate-key error *inside* a transaction aborts it and cannot be committed).
  const alreadyApplied = await WebhookEvent.exists({ eventId: event.eventId });
  if (alreadyApplied) {
    return { status: 'duplicate' };
  }

  const session = await mongoose.startSession();
  try {
    let result: ProcessResult = { status: 'ignored' };

    await session.withTransaction(async () => {
      // 1) Idempotency lock. The unique index on eventId guarantees exactly-once even if
      //    two identical events race past the fast-path check above: one insert wins, the
      //    other fails with a duplicate key (surfaced as 409) and the provider retries
      //    into the fast path. We deliberately do NOT swallow that error here.
      await WebhookEvent.create(
        [
          {
            eventId: event.eventId,
            provider: 'mock-payments',
            orderId,
            tenantId,
            type: event.type,
          },
        ],
        { session },
      );

      // 2) Load the order, strictly scoped to the event's tenant.
      const order = await Order.findOne({ _id: orderId, tenantId }).session(session);

      // Unknown order OR wrong tenant: we recorded the event but cannot act on it.
      if (!order) {
        throw AppError.notFound('Order not found for this tenant');
      }

      if (order.status === 'paid') {
        // Already paid (e.g. a second distinct event for the same order) → no-op.
        result = { status: 'processed', orderStatus: 'paid' };
        return;
      }

      if (order.status === 'cancelled') {
        throw AppError.conflict('Cannot pay a cancelled order');
      }

      // 3) pending_payment -> paid
      order.status = 'paid';
      order.paidAt = new Date();
      order.paymentEventId = event.eventId;
      await order.save({ session });

      result = { status: 'processed', orderStatus: 'paid' };
    });

    // A new paid order changes report figures → drop this tenant's cached report.
    if (result.status === 'processed' && result.orderStatus === 'paid') {
      reportCache.invalidateTenant(event.tenantId);
    }

    return result;
  } finally {
    await session.endSession();
  }
}
