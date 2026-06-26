import { Schema, model, InferSchemaType, Types } from 'mongoose';

/**
 * Persisted record of every payment webhook we have already applied.
 * The unique index on `eventId` is the idempotency lock: a replayed event collides
 * on insert and is treated as an already-processed no-op (exactly one effect).
 */
const webhookEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true },
    provider: { type: String, required: true, default: 'mock-payments' },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant' },
    type: { type: String, required: true },
    processedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: true },
);

export type WebhookEventDoc = InferSchemaType<typeof webhookEventSchema> & {
  _id: Types.ObjectId;
};

export const WebhookEvent = model('WebhookEvent', webhookEventSchema);
