import { Schema, model, Types } from 'mongoose';

export interface IProductVariant {
  name: string;
  pricePaise: number;
}

export interface IProductTopping {
  name: string;
  pricePaise: number;
}

export interface IProduct {
  categoryId: Types.ObjectId;
  name: string;
  description?: string;
  variants: IProductVariant[];
  toppings: IProductTopping[];
  sortOrder: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const variantSchema = new Schema<IProductVariant>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    pricePaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const toppingSchema = new Schema<IProductTopping>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    pricePaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const productSchema = new Schema<IProduct>(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 200 },
    variants: {
      type: [variantSchema],
      required: true,
      validate: {
        validator: (value: IProductVariant[]) => value.length > 0,
        message: 'At least one price variant is required',
      },
    },
    toppings: { type: [toppingSchema], default: [] },
    sortOrder: { type: Number, default: 0, required: true },
    active: { type: Boolean, default: true, required: true, index: true },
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

productSchema.index({ categoryId: 1, sortOrder: 1, name: 1 });

export const Product = model<IProduct>('Product', productSchema);
