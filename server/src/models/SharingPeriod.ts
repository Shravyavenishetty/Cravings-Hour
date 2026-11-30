import { Schema, model, Types } from 'mongoose';

export interface ISharingShare {
  partnerId: Types.ObjectId;
  fullName: string;
  percentageBasisPoints: number;
}

export interface ISharingPeriod {
  startDate: Date;
  endDate?: Date;
  status: 'open' | 'closed';
  shares: ISharingShare[];
  createdBy: Types.ObjectId;
  closedAt?: Date;
  closedBy?: Types.ObjectId;
  closeReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const sharingShareSchema = new Schema<ISharingShare>(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: 'Partner', required: true },
    fullName: { type: String, required: true },
    percentageBasisPoints: { type: Number, required: true, min: 0, max: 10_000 },
  },
  { _id: false },
);

const sharingPeriodSchema = new Schema<ISharingPeriod>(
  {
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    status: { type: String, enum: ['open', 'closed'], default: 'open', required: true },
    shares: { type: [sharingShareSchema], required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    closedAt: { type: Date },
    closedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    closeReason: { type: String, trim: true },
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

sharingPeriodSchema.index(
  { status: 1 },
  { unique: true, partialFilterExpression: { status: 'open' } },
);

export const SharingPeriod = model<ISharingPeriod>('SharingPeriod', sharingPeriodSchema);
