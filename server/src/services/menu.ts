import { Types } from 'mongoose';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { badRequest, conflict, notFound } from '../utils/errors';
import { toPaise } from './cashBank';
import { ensureDefaultMenu } from './menuSeed';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapVariants(variants: { name: string; price: number }[]) {
  const seen = new Set<string>();
  return variants.map((variant) => {
    const key = variant.name.trim().toLowerCase();
    if (seen.has(key)) throw badRequest(`Duplicate variant "${variant.name}"`);
    seen.add(key);
    return {
      name: variant.name.trim(),
      pricePaise: toPaise(variant.price, `${variant.name} price`),
    };
  });
}

function mapToppings(toppings: { name: string; price: number }[]) {
  const seen = new Set<string>();
  return toppings.map((topping) => {
    const key = topping.name.trim().toLowerCase();
    if (seen.has(key)) throw badRequest(`Duplicate topping "${topping.name}"`);
    seen.add(key);
    return {
      name: topping.name.trim(),
      pricePaise: toPaise(topping.price, `${topping.name} price`),
    };
  });
}

export async function getMenu(includeInactive = false) {
  await ensureDefaultMenu();

  const filter = includeInactive ? {} : { active: true };
  const [categories, products] = await Promise.all([
    Category.find(filter).sort({ sortOrder: 1, name: 1 }).lean(),
    Product.find(filter).sort({ sortOrder: 1, name: 1 }).lean(),
  ]);

  return { categories, products };
}

export async function createCategory(input: { name: string; sortOrder: number }) {
  const slug = slugify(input.name);
  if (!slug) throw badRequest('Category name must contain letters or numbers');

  const existing = await Category.findOne({ slug });
  if (existing) throw conflict('A category with this name already exists');

  const category = await Category.create({
    name: input.name.trim(),
    slug,
    sortOrder: input.sortOrder,
    active: true,
  });

  return category.toObject();
}

export async function updateCategory(
  categoryId: string,
  input: { name?: string; sortOrder?: number; active?: boolean },
) {
  if (!Types.ObjectId.isValid(categoryId)) throw notFound('Category not found');
  const category = await Category.findById(categoryId);
  if (!category) throw notFound('Category not found');

  const before = category.toObject() as unknown as Record<string, unknown>;

  if (input.name !== undefined) {
    const slug = slugify(input.name);
    if (!slug) throw badRequest('Category name must contain letters or numbers');
    const duplicate = await Category.findOne({ slug, _id: { $ne: category._id } });
    if (duplicate) throw conflict('Another category with this name already exists');
    category.name = input.name.trim();
    category.slug = slug;
  }

  if (input.sortOrder !== undefined) category.sortOrder = input.sortOrder;
  if (input.active !== undefined) category.active = input.active;

  await category.save();
  return { before, after: category.toObject() as unknown as Record<string, unknown> };
}

export async function createProduct(input: {
  categoryId: string;
  name: string;
  description?: string;
  variants: { name: string; price: number }[];
  toppings: { name: string; price: number }[];
  sortOrder: number;
}) {
  if (!Types.ObjectId.isValid(input.categoryId)) throw notFound('Category not found');
  const category = await Category.findById(input.categoryId);
  if (!category) throw notFound('Category not found');

  const product = await Product.create({
    categoryId: category._id,
    name: input.name.trim(),
    description: input.description?.trim() || undefined,
    variants: mapVariants(input.variants),
    toppings: mapToppings(input.toppings),
    sortOrder: input.sortOrder,
    active: true,
  });

  return product.toObject();
}

export async function updateProduct(
  productId: string,
  input: {
    categoryId?: string;
    name?: string;
    description?: string;
    variants?: { name: string; price: number }[];
    toppings?: { name: string; price: number }[];
    sortOrder?: number;
    active?: boolean;
  },
) {
  if (!Types.ObjectId.isValid(productId)) throw notFound('Product not found');
  const product = await Product.findById(productId);
  if (!product) throw notFound('Product not found');

  const before = product.toObject() as unknown as Record<string, unknown>;

  if (input.categoryId !== undefined) {
    if (!Types.ObjectId.isValid(input.categoryId)) throw notFound('Category not found');
    const category = await Category.findById(input.categoryId);
    if (!category) throw notFound('Category not found');
    product.categoryId = category._id;
  }

  if (input.name !== undefined) product.name = input.name.trim();
  if (input.description !== undefined) product.description = input.description.trim() || undefined;
  if (input.variants !== undefined) product.variants = mapVariants(input.variants);
  if (input.toppings !== undefined) product.toppings = mapToppings(input.toppings);
  if (input.sortOrder !== undefined) product.sortOrder = input.sortOrder;
  if (input.active !== undefined) product.active = input.active;

  await product.save();
  return { before, after: product.toObject() as unknown as Record<string, unknown> };
}
