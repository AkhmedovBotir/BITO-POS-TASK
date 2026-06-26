import { Schema, model, InferSchemaType, Types } from 'mongoose';

const productSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    sku: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },

    // The price the customer pays — safe to expose to everyone.
    price: { type: Number, required: true, min: 0 },

    // The privileged number. `select: false` means it is EXCLUDED from every
    // `.find()` / `.findOne()` projection unless a caller explicitly opts in with
    // `.select('+costPrice')`. This is the data-layer guarantee that a cashier-facing
    // query can never accidentally leak cost/margin. See DECISIONS.md.
    costPrice: { type: Number, required: true, min: 0, select: false },

    stock: { type: Number, required: true, min: 0, default: 0 },

    // Optimistic-concurrency guard for the order path (incremented on every stock change).
    stockVersion: { type: Number, required: true, default: 0 },
  },
  {
    timestamps: true,
    // Defence in depth: even if costPrice is ever selected, strip it from JSON output.
    toJSON: {
      transform(_doc, ret) {
        delete (ret as Record<string, unknown>).costPrice;
        return ret;
      },
    },
  },
);

// SKU is unique within a tenant.
productSchema.index({ tenantId: 1, sku: 1 }, { unique: true });

// Primary search/listing index: tenant first (every query is tenant-scoped), then the
// fields we sort/paginate on. Justified in DECISIONS.md.
productSchema.index({ tenantId: 1, name: 1 });
productSchema.index({ tenantId: 1, categoryId: 1 });

// Text index to support `search=` term matching efficiently.
productSchema.index({ name: 'text', sku: 'text' });

export type ProductDoc = InferSchemaType<typeof productSchema> & { _id: Types.ObjectId };

export const Product = model('Product', productSchema);
