import { Schema, model, InferSchemaType, Types } from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new Schema(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    // Never returned by default: must be explicitly selected for login comparison.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'cashier'], required: true },
    name: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

// Email is unique per-tenant, not globally (the same email may exist in two businesses).
userSchema.index({ tenantId: 1, email: 1 }, { unique: true });

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export const User = model('User', userSchema);
