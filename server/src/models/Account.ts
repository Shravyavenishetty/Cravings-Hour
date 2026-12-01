import { Schema, model } from 'mongoose';
import type { AccountKey } from './Transfer';

export interface IAccount {
  key: AccountKey;
  name: string;
  type: AccountKey;
  openingBalancePaise: number;
  createdAt: Date;
  updatedAt: Date;
}

const accountSchema = new Schema<IAccount>(
  {
    key: {
      type: String,
      enum: ['cash', 'upi', 'bank', 'sharing', 'savings', 'electricity'],
      required: true,
      unique: true,
    },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['cash', 'upi', 'bank', 'sharing', 'savings', 'electricity'],
      required: true,
    },
    openingBalancePaise: { type: Number, required: true, min: 0, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

export const Account = model<IAccount>('Account', accountSchema);
