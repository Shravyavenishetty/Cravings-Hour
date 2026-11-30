import { Schema, model, Types } from 'mongoose';

export interface IAdvance {
  periodId: Types.ObjectId;
  partnerId: Types.ObjectId;
  partnerName: string;
  date: Date;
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

const advanceSchema = new Schema<IAdvance>(
  {
    periodId: { type: Schema.Types.ObjectId, ref: 'SharingPeriod', required: true, index: true },
    partnerId: { type: Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
    partnerName: { type: String, required: true },
    date: { type: Date, required: true, index: true },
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

advanceSchema.index({ periodId: 1, partnerId: 1 });

export const Advance = model<IAdvance>('Advance', advanceSchema);
