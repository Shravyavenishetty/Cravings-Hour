import { Schema, model, Types } from 'mongoose';

export type TransferAccountKey = 'cash' | 'upi' | 'bank';
export type CashBankAccountKey = TransferAccountKey | 'savings' | 'electricity';
export type AccountKey = CashBankAccountKey | 'sharing';

export interface ITransfer {
  date: Date;
  fromAccount: CashBankAccountKey;
  toAccount: CashBankAccountKey;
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

const transferSchema = new Schema<ITransfer>(
  {
    date: { type: Date, required: true, index: true },
    fromAccount: {
      type: String,
      enum: ['cash', 'upi', 'bank', 'savings', 'electricity'],
      required: true,
      index: true,
    },
    toAccount: {
      type: String,
      enum: ['cash', 'upi', 'bank', 'savings', 'electricity'],
      required: true,
      index: true,
    },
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

transferSchema.index({ date: -1, createdAt: -1 });

export const Transfer = model<ITransfer>('Transfer', transferSchema);
