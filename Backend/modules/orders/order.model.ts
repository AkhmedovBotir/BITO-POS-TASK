import { Schema, model, InferSchemaType, Types } from 'mongoose';

export const ORDER_STATUSES = ['pending_payment', 'paid', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const orderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: { type: String, required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },

    // Server-trusted snapshot of price at the moment the order was placed.
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },

    // Cost snapshot for margin reporting. PRIVILEGED: hidden at the data layer exactly
    // like Product.costPrice so a cashier reading their own receipt never sees it.
    unitCost: { type: Number, required: true, min: 0, select: false },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
    cashierId: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    status: { type: String, enum: ORDER_STATUSES, required: true, default: 'pending_payment' },

    items: { type: [orderItemSchema], required: true },
    total: { type: Number, required: true, min: 0 },

    // Set when a payment webhook moves the order to `paid`. Used for the receipt + reports.
    paidAt: { type: Date },
    // The webhook event that confirmed payment (audit trail for idempotency).
    paymentEventId: { type: String },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        const r = ret as Record<string, unknown>;
        // Defence in depth: strip any cost that slipped through a projection.
        if (Array.isArray(r.items)) {
          r.items = (r.items as Array<Record<string, unknown>>).map((it) => {
            const copy = { ...it };
            delete copy.unitCost;
            return copy;
          });
        }
        return r;
      },
    },
  },
);

orderSchema.index({ tenantId: 1, createdAt: -1 });
orderSchema.index({ tenantId: 1, status: 1, paidAt: -1 });

export type OrderDoc = InferSchemaType<typeof orderSchema> & { _id: Types.ObjectId };

export const Order = model('Order', orderSchema);
