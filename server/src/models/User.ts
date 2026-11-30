import { Schema, model, Types } from 'mongoose';

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  partnerId: Types.ObjectId;
  role: 'partner';
  status: 'active' | 'inactive';
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    partnerId: { type: Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
    role: { type: String, enum: ['partner'], default: 'partner', required: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
    lastLoginAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

export const User = model<IUser>('User', userSchema);
