import { Schema, model, InferSchemaType, Types } from 'mongoose';

const categorySchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    name: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

categorySchema.index({ tenantId: 1, name: 1 }, { unique: true });

export type CategoryDoc = InferSchemaType<typeof categorySchema> & { _id: Types.ObjectId };

export const Category = model('Category', categorySchema);
