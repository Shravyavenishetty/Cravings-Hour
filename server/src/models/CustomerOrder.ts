import { Schema, model, Types } from 'mongoose';

export interface IOrderTopping {
  name: string;
  pricePaise: number;
}

export interface IOrderItem {
  productId: Types.ObjectId;
  productName: string;
  categoryName: string;
  variantName: string;
  unitPricePaise: number;
  toppings: IOrderTopping[];
  quantity: number;
  lineTotalPaise: number;
}

export interface ICustomerOrder {
  orderNumber: string;
  date: Date;
  customerName?: string;
  customerPhone?: string;
  items: IOrderItem[];
  itemsTotalPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  cashPaise: number;
  upiPaise: number;
  notes?: string;
  transactionId?: Types.ObjectId;
  status: 'recorded' | 'void';
  createdBy: Types.ObjectId;
  createdByName: string;
  voidedAt?: Date;
  voidReason?: string;
  voidedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const orderToppingSchema = new Schema<IOrderTopping>(
  {
    name: { type: String, required: true, trim: true },
    pricePaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    categoryName: { type: String, required: true },
    variantName: { type: String, required: true },
    unitPricePaise: { type: Number, required: true, min: 0 },
    toppings: { type: [orderToppingSchema], default: [] },
    quantity: { type: Number, required: true, min: 1 },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const customerOrderSchema = new Schema<ICustomerOrder>(
  {
    orderNumber: { type: String, required: true, unique: true },
    date: { type: Date, required: true, index: true },
    customerName: { type: String, trim: true, maxlength: 100 },
    customerPhone: { type: String, trim: true, maxlength: 25 },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (value: IOrderItem[]) => value.length > 0,
        message: 'Order must contain at least one item',
      },
    },
    itemsTotalPaise: { type: Number, default: 0, min: 0 },
    roundOffPaise: { type: Number, default: 0 },
    totalPaise: { type: Number, required: true, min: 1 },
    cashPaise: { type: Number, required: true, min: 0 },
    upiPaise: { type: Number, required: true, min: 0 },
    notes: { type: String, trim: true, maxlength: 200 },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction' },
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

customerOrderSchema.index({ date: -1, createdAt: -1 });

export const CustomerOrder = model<ICustomerOrder>('CustomerOrder', customerOrderSchema);
