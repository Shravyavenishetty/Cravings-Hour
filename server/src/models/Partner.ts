import { Schema, model, Types } from 'mongoose';

export interface IPartner {
  code: string;
  fullName: string;
  phone: string;
  email?: string;
  joiningDate: Date;
  status: 'active' | 'inactive';
  notes?: string;
  userId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const partnerSchema = new Schema<IPartner>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true, sparse: true, unique: true },
    joiningDate: { type: Date, required: true, default: () => new Date() },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true, index: true },
    notes: { type: String, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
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

export const Partner = model<IPartner>('Partner', partnerSchema);
