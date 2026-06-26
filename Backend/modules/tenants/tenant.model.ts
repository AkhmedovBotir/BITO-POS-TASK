import { Schema, model, InferSchemaType, Types } from 'mongoose';

const tenantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type TenantDoc = InferSchemaType<typeof tenantSchema> & { _id: Types.ObjectId };

export const Tenant = model('Tenant', tenantSchema);
