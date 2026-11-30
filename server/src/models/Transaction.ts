import { Schema, model, Types } from 'mongoose';

export type TransactionType = 'sale' | 'purchase' | 'expense';

export interface ITransactionItem {
  name: string;
  quantity?: string;
  amountPaise: number;
}

export interface ITransaction {
  type: TransactionType;
  date: Date;
  amountPaise: number;
  cashPaise: number;
  upiPaise: number;
  category?: string;
  supplier?: string;
  description?: string;
  items?: ITransactionItem[];
  status: 'recorded' | 'void';
  createdBy: Types.ObjectId;
  createdByName: string;
  voidedAt?: Date;
  voidReason?: string;
  voidedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const transactionItemSchema = new Schema<ITransactionItem>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    quantity: { type: String, trim: true, maxlength: 40 },
    amountPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const transactionSchema = new Schema<ITransaction>(
  {
    type: { type: String, enum: ['sale', 'purchase', 'expense'], required: true, index: true },
    date: { type: Date, required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1 },
    cashPaise: { type: Number, required: true, min: 0 },
    upiPaise: { type: Number, required: true, min: 0 },
    category: { type: String, trim: true, maxlength: 60 },
    supplier: { type: String, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 200 },
    items: { type: [transactionItemSchema], default: undefined },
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

transactionSchema.index({ date: -1, createdAt: -1 });
transactionSchema.index({ type: 1, date: -1 });

export const Transaction = model<ITransaction>('Transaction', transactionSchema);
