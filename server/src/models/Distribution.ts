import { Schema, model, Types } from 'mongoose';
import type { TransferAccountKey } from './Transfer';

export interface IDistribution {
  periodId: Types.ObjectId;
  partnerId: Types.ObjectId;
  partnerName: string;
  date: Date;
  amountPaise: number;
  payoutAccount: TransferAccountKey;
  note?: string;
  status: 'draft' | 'confirmed' | 'void';
  reason?: string;
  createdBy: Types.ObjectId;
  createdByName: string;
  confirmedBy?: Types.ObjectId;
  confirmedAt?: Date;
  voidedAt?: Date;
  voidReason?: string;
  voidedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const distributionSchema = new Schema<IDistribution>(
  {
    periodId: { type: Schema.Types.ObjectId, ref: 'SharingPeriod', required: true, index: true },
    partnerId: { type: Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
    partnerName: { type: String, required: true },
    date: { type: Date, required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1 },
    payoutAccount: { type: String, enum: ['cash', 'upi', 'bank'], required: true },
    note: { type: String, trim: true, maxlength: 200 },
    status: { type: String, enum: ['draft', 'confirmed', 'void'], default: 'draft', required: true, index: true },
    reason: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, required: true },
    confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    confirmedAt: { type: Date },
    voidedAt: { type: Date },
    voidReason: { type: String, trim: true },
    voidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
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

distributionSchema.index({ periodId: 1, partnerId: 1 });

export const Distribution = model<IDistribution>('Distribution', distributionSchema);
