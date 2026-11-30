import { Schema, model, Types } from 'mongoose';
import type { TransferAccountKey } from './Transfer';

export interface ISetAside {
  periodId: Types.ObjectId;
  date: Date;
  sourceAccount: TransferAccountKey;
  amountPaise: number;
  note?: string;
  status: 'recorded' | 'void';
  createdBy: Types.ObjectId;
  createdByName: string;
  voidedAt?: Date;
  voidReason?: string;
  voidedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const setAsideSchema = new Schema<ISetAside>(
  {
    periodId: { type: Schema.Types.ObjectId, ref: 'SharingPeriod', required: true, index: true },
    date: { type: Date, required: true, index: true },
    sourceAccount: { type: String, enum: ['cash', 'upi', 'bank'], required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    note: { type: String, trim: true, maxlength: 200 },
    status: { type: String, enum: ['recorded', 'void'], default: 'recorded', required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, required: true },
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

setAsideSchema.index({ date: -1, createdAt: -1 });

export const SetAside = model<ISetAside>('SetAside', setAsideSchema);
