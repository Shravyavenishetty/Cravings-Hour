import { Schema, model, Types } from 'mongoose';

export interface IOwnershipShare {
  partnerId: Types.ObjectId;
  percentageBasisPoints: number;
}

export type OwnershipStatus = 'draft' | 'active' | 'superseded';

export interface IOwnershipPeriod {
  effectiveDate: Date;
  shares: IOwnershipShare[];
  status: OwnershipStatus;
  reason?: string;
  createdBy: Types.ObjectId;
  previousPeriodId?: Types.ObjectId;
  activatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const shareSchema = new Schema<IOwnershipShare>(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: 'Partner', required: true },
    percentageBasisPoints: { type: Number, required: true, min: 0, max: 10_000 },
  },
  { _id: false },
);

const ownershipPeriodSchema = new Schema<IOwnershipPeriod>(
  {
    effectiveDate: { type: Date, required: true },
    shares: { type: [shareSchema], required: true, validate: { validator: (v: unknown[]) => v.length > 0, message: 'At least one share is required' } },
    status: { type: String, enum: ['draft', 'active', 'superseded'], required: true },
    reason: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    previousPeriodId: { type: Schema.Types.ObjectId, ref: 'OwnershipPeriod' },
    activatedAt: { type: Date },
  },
  { timestamps: true },
);

ownershipPeriodSchema.index(
  { status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } },
);

export const OwnershipPeriod = model<IOwnershipPeriod>('OwnershipPeriod', ownershipPeriodSchema);
