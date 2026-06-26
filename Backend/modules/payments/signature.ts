import crypto from 'crypto';
import { env } from '../../config/env';

/** Computes the hex HMAC-SHA256 of the raw payload using the shared webhook secret. */
export function computeSignature(rawBody: Buffer): string {
  return crypto.createHmac('sha256', env.paymentWebhookSecret).update(rawBody).digest('hex');
}

/**
 * Constant-time comparison of the provided signature against the expected one.
 * Returns false on any length mismatch or malformed input rather than throwing.
 */
export function verifySignature(rawBody: Buffer, providedSignature: string | undefined): boolean {
  if (!providedSignature) return false;

  const expected = computeSignature(rawBody);
  const expectedBuf = Buffer.from(expected, 'hex');

  let providedBuf: Buffer;
  try {
    providedBuf = Buffer.from(providedSignature, 'hex');
  } catch {
    return false;
  }

  if (expectedBuf.length !== providedBuf.length || expectedBuf.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
