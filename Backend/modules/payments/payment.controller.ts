import { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors/AppError';
import { verifySignature } from './signature';
import * as paymentService from './payment.service';

const SIGNATURE_HEADER = 'x-payment-signature';

const eventSchema = z.object({
  eventId: z.string().min(1),
  type: z.string().min(1),
  orderId: z.string().min(1),
  tenantId: z.string().min(1),
});

/**
 * Payment webhook entry point. Mounted with a RAW body parser so we can verify the HMAC
 * over the exact bytes the provider signed before trusting any field.
 */
export async function paymentWebhookHandler(req: Request, res: Response): Promise<void> {
  const raw = req.rawBody;
  if (!raw || raw.length === 0) {
    throw AppError.badRequest('Empty webhook body');
  }

  // 1) Authenticity FIRST — reject forgeries before parsing/acting.
  const signature = req.header(SIGNATURE_HEADER);
  if (!verifySignature(raw, signature)) {
    throw AppError.unauthorized('Invalid webhook signature');
  }

  // 2) Parse and validate the now-trusted payload.
  let json: unknown;
  try {
    json = JSON.parse(raw.toString('utf8'));
  } catch {
    throw AppError.badRequest('Webhook body is not valid JSON');
  }
  const event = eventSchema.parse(json);

  // 3) Apply idempotently.
  const result = await paymentService.processPaymentEvent(event);

  // Always 200 for accepted/duplicate so the provider stops retrying.
  res.status(200).json({ received: true, ...result });
}
