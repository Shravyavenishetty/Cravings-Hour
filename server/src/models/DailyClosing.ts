import { Schema, model, Types } from 'mongoose';

export interface IBalanceSnapshot {
  cashPaise: number;
  upiPaise: number;
  bankPaise: number;
  sharingPaise: number;
}

export interface IDailyClosing {
  date: Date;
  expected: IBalanceSnapshot;
  actual: IBalanceSnapshot;
  variance: IBalanceSnapshot;
  setAsidePaise: number;
  notes?: string;
  status: 'draft' | 'confirmed';
  reason?: string;
  createdBy: Types.ObjectId;
  confirmedBy?: Types.ObjectId;
  confirmedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const balanceSnapshotSchema = new Schema<IBalanceSnapshot>(
  {
    cashPaise: { type: Number, required: true },
    upiPaise: { type: Number, required: true },
    bankPaise: { type: Number, required: true },
    sharingPaise: { type: Number, required: true },
  },
  { _id: false },
);

const dailyClosingSchema = new Schema<IDailyClosing>(
  {
    date: { type: Date, required: true, unique: true, index: true },
    expected: { type: balanceSnapshotSchema, required: true },
    actual: { type: balanceSnapshotSchema, required: true },
    variance: { type: balanceSnapshotSchema, required: true },
    setAsidePaise: { type: Number, required: true, default: 0 },
    notes: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: ['draft', 'confirmed'], default: 'draft', required: true },
    reason: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    confirmedAt: { type: Date },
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

dailyClosingSchema.index({ date: -1 });

export const DailyClosing = model<IDailyClosing>('DailyClosing', dailyClosingSchema);
