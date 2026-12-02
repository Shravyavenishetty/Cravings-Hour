import { Types } from 'mongoose';
import { Category } from '../models/Category';
import { CustomerOrder, type IOrderItem } from '../models/CustomerOrder';
import { Product } from '../models/Product';
import { buildDateRange } from '../utils/dateRange';
import { badRequest, conflict, notFound } from '../utils/errors';
import { toPaise, type LedgerActor } from './cashBank';
import { createTransaction, updateTransaction, voidTransaction } from './transaction';

export interface OrderItemInput {
  productId: string;
  variantName: string;
  toppingNames: string[];
  quantity: number;
  unitPrice?: number;
}

export interface CreateOrderInput {
  date: Date;
  customerName?: string;
  customerPhone?: string;
  items: OrderItemInput[];
  cashAmount: number;
  upiAmount: number;
  notes?: string;
}

export function resolveOrderTotals(
  itemsTotalPaise: number,
  cashPaise: number,
  upiPaise: number,
): { totalPaise: number; roundOffPaise: number } {
  const totalPaise = cashPaise + upiPaise;
  if (totalPaise <= 0) {
    throw badRequest('Amount received must be greater than zero');
  }
  return { totalPaise, roundOffPaise: totalPaise - itemsTotalPaise };
}

async function generateOrderNumber(date: Date): Promise<string> {
  const dayPrefix = date.toISOString().slice(0, 10).replace(/-/g, '');
  const prefix = `CH-${dayPrefix}-`;
  const latest = await CustomerOrder.findOne({ orderNumber: { $regex: `^${prefix}` } })
    .sort({ orderNumber: -1 })
    .select('orderNumber')
    .lean();

  const lastSeq = latest ? Number(latest.orderNumber.slice(prefix.length)) || 0 : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, '0')}`;
}

async function buildOrderItems(
  items: OrderItemInput[],
  allowInactive = false,
): Promise<{ orderItems: IOrderItem[]; itemsTotalPaise: number }> {
  const productIds = items.map((item) => item.productId);
  if (productIds.some((id) => !Types.ObjectId.isValid(id))) {
    throw badRequest('Invalid product in order');
  }

  const products = await Product.find({ _id: { $in: productIds } }).lean();
  const productMap = new Map(products.map((product) => [String(product._id), product]));

  const categoryIds = [...new Set(products.map((product) => String(product.categoryId)))];
  const categories = await Category.find({ _id: { $in: categoryIds } }).lean();
  const categoryMap = new Map(categories.map((cat) => [String(cat._id), cat.name]));

  const orderItems: IOrderItem[] = [];
  let itemsTotalPaise = 0;

  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product || (!allowInactive && !product.active)) {
      throw badRequest('One of the selected products is unavailable');
    }

    const variant = product.variants.find(
      (v) => v.name.toLowerCase() === item.variantName.trim().toLowerCase(),
    );
    if (!variant) {
      throw badRequest(`Invalid option "${item.variantName}" for ${product.name}`);
    }

    const chosenToppings = item.toppingNames.map((name) => {
      const found = product.toppings.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
      if (!found) {
        throw badRequest(`Invalid topping "${name}" for ${product.name}`);
      }
      return { name: found.name, pricePaise: found.pricePaise };
    });

    const unitPricePaise =
      item.unitPrice !== undefined ? toPaise(item.unitPrice, `${product.name} price`) : variant.pricePaise;
    const toppingsTotal = chosenToppings.reduce((sum, topping) => sum + topping.pricePaise, 0);
    const unitWithToppings = unitPricePaise + toppingsTotal;
    const lineTotalPaise = unitWithToppings * item.quantity;
    itemsTotalPaise += lineTotalPaise;

    orderItems.push({
      productId: product._id,
      productName: product.name,
      categoryName: categoryMap.get(String(product.categoryId)) ?? 'Menu',
      variantName: variant.name,
      unitPricePaise,
      toppings: chosenToppings,
      quantity: item.quantity,
      lineTotalPaise,
    });
  }

  return { orderItems, itemsTotalPaise };
}

function buildSaleDescription(
  orderNumber: string,
  customerName: string | undefined,
  orderItems: IOrderItem[],
  roundOffPaise: number,
): string {
  const summaryLabel = orderItems
    .map((item) => `${item.quantity}x ${item.productName}${item.variantName !== 'Regular' ? ` (${item.variantName})` : ''}`)
    .join(', ')
    .slice(0, 160);
  const roundOffLabel =
    roundOffPaise === 0
      ? ''
      : ` • Round-off ${roundOffPaise > 0 ? '+' : '-'}₹${(Math.abs(roundOffPaise) / 100).toFixed(2)}`;

  return `${orderNumber}${customerName ? ` • ${customerName.trim()}` : ''}: ${summaryLabel}${roundOffLabel}`.slice(0, 200);
}

export async function createCustomerOrder(input: CreateOrderInput, actor: LedgerActor) {
  const { orderItems, itemsTotalPaise } = await buildOrderItems(input.items);

  const cashPaise = toPaise(input.cashAmount, 'Cash amount');
  const upiPaise = toPaise(input.upiAmount, 'UPI amount');
  const { totalPaise, roundOffPaise } = resolveOrderTotals(itemsTotalPaise, cashPaise, upiPaise);

  const orderNumber = await generateOrderNumber(input.date);

  const transaction = await createTransaction(
    {
      type: 'sale',
      date: input.date,
      amount: totalPaise / 100,
      cashAmount: cashPaise / 100,
      upiAmount: upiPaise / 100,
      category: 'Customer Order',
      description: buildSaleDescription(orderNumber, input.customerName, orderItems, roundOffPaise),
    },
    actor,
  );

  try {
    const order = await CustomerOrder.create({
      orderNumber,
      date: input.date,
      customerName: input.customerName?.trim() || undefined,
      customerPhone: input.customerPhone?.trim() || undefined,
      items: orderItems,
      itemsTotalPaise,
      roundOffPaise,
      totalPaise,
      cashPaise,
      upiPaise,
      notes: input.notes?.trim() || undefined,
      transactionId: transaction._id as Types.ObjectId,
      status: 'recorded',
      createdBy: new Types.ObjectId(actor.id),
      createdByName: actor.name,
    });

    return order.toObject();
  } catch (err) {
    await voidTransaction(String(transaction._id), 'Order creation failed rollback', actor).catch(() => {});
    throw err;
  }
}

export async function updateCustomerOrder(orderId: string, input: CreateOrderInput) {
  if (!Types.ObjectId.isValid(orderId)) throw notFound('Order not found');
  const order = await CustomerOrder.findById(orderId);
  if (!order) throw notFound('Order not found');
  if (order.status === 'void') throw conflict('Void orders cannot be edited');

  const before = order.toObject() as unknown as Record<string, unknown>;
  const { orderItems, itemsTotalPaise } = await buildOrderItems(input.items, true);

  const cashPaise = toPaise(input.cashAmount, 'Cash amount');
  const upiPaise = toPaise(input.upiAmount, 'UPI amount');
  const { totalPaise, roundOffPaise } = resolveOrderTotals(itemsTotalPaise, cashPaise, upiPaise);

  if (order.transactionId) {
    await updateTransaction(String(order.transactionId), {
      type: 'sale',
      date: input.date,
      amount: totalPaise / 100,
      cashAmount: cashPaise / 100,
      upiAmount: upiPaise / 100,
      category: 'Customer Order',
      description: buildSaleDescription(order.orderNumber, input.customerName, orderItems, roundOffPaise),
    });
  }

  order.date = input.date;
  order.customerName = input.customerName?.trim() || undefined;
  order.customerPhone = input.customerPhone?.trim() || undefined;
  order.items = orderItems;
  order.itemsTotalPaise = itemsTotalPaise;
  order.roundOffPaise = roundOffPaise;
  order.totalPaise = totalPaise;
  order.cashPaise = cashPaise;
  order.upiPaise = upiPaise;
  order.notes = input.notes?.trim() || undefined;
  await order.save();

  return { before, after: order.toObject() as unknown as Record<string, unknown> };
}

export async function listCustomerOrders(query: {
  from?: Date;
  to?: Date;
  search?: string;
  includeVoid?: 'true' | 'false';
  limit: number;
  skip: number;
}) {
  const filter: Record<string, unknown> = { ...buildDateRange(query.from, query.to) };
  if (query.includeVoid !== 'true') filter.status = 'recorded';

  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { orderNumber: { $regex: escaped, $options: 'i' } },
      { customerName: { $regex: escaped, $options: 'i' } },
      { customerPhone: { $regex: escaped, $options: 'i' } },
    ];
  }

  const [orders, total] = await Promise.all([
    CustomerOrder.find(filter).sort({ date: -1, createdAt: -1 }).skip(query.skip).limit(query.limit).lean(),
    CustomerOrder.countDocuments(filter),
  ]);

  const recordedFilter = { ...filter, status: 'recorded' };
  const totalsAgg = await CustomerOrder.aggregate<{
    totalPaise: number;
    itemsTotalPaise: number;
    roundOffPaise: number;
    cashPaise: number;
    upiPaise: number;
    count: number;
  }>([
    { $match: recordedFilter },
    {
      $group: {
        _id: null,
        totalPaise: { $sum: '$totalPaise' },
        itemsTotalPaise: { $sum: '$itemsTotalPaise' },
        roundOffPaise: { $sum: '$roundOffPaise' },
        cashPaise: { $sum: '$cashPaise' },
        upiPaise: { $sum: '$upiPaise' },
        count: { $sum: 1 },
      },
    },
  ]);

  const summary = totalsAgg[0] ?? {
    totalPaise: 0,
    itemsTotalPaise: 0,
    roundOffPaise: 0,
    cashPaise: 0,
    upiPaise: 0,
    count: 0,
  };

  return { orders, total, summary, skip: query.skip, limit: query.limit };
}

export interface ItemSaleVariant {
  variantName: string;
  quantity: number;
  revenuePaise: number;
}

export interface ItemSaleProduct {
  productName: string;
  totalQuantity: number;
  totalRevenuePaise: number;
  variants: ItemSaleVariant[];
}

export interface ItemSalesResult {
  products: ItemSaleProduct[];
  totalQuantity: number;
  totalRevenuePaise: number;
}

export async function getItemSales(query: { from?: Date; to?: Date }): Promise<ItemSalesResult> {
  const filter = { ...buildDateRange(query.from, query.to), status: 'recorded' };

  const rows = await CustomerOrder.aggregate<{
    _id: { productName: string; variantName: string };
    quantity: number;
    revenuePaise: number;
  }>([
    { $match: filter },
    { $unwind: '$items' },
    {
      $group: {
        _id: { productName: '$items.productName', variantName: '$items.variantName' },
        quantity: { $sum: '$items.quantity' },
        revenuePaise: { $sum: '$items.lineTotalPaise' },
      },
    },
  ]);

  const products = new Map<string, ItemSaleProduct>();
  for (const row of rows) {
    const product = products.get(row._id.productName) ?? {
      productName: row._id.productName,
      totalQuantity: 0,
      totalRevenuePaise: 0,
      variants: [],
    };
    product.totalQuantity += row.quantity;
    product.totalRevenuePaise += row.revenuePaise;
    product.variants.push({
      variantName: row._id.variantName,
      quantity: row.quantity,
      revenuePaise: row.revenuePaise,
    });
    products.set(row._id.productName, product);
  }

  const list = [...products.values()].map((product) => ({
    ...product,
    variants: product.variants.sort((left, right) => right.quantity - left.quantity),
  }));
  list.sort(
    (left, right) =>
      right.totalQuantity - left.totalQuantity ||
      right.totalRevenuePaise - left.totalRevenuePaise ||
      left.productName.localeCompare(right.productName),
  );

  return {
    products: list,
    totalQuantity: list.reduce((sum, product) => sum + product.totalQuantity, 0),
    totalRevenuePaise: list.reduce((sum, product) => sum + product.totalRevenuePaise, 0),
  };
}

export async function voidCustomerOrder(orderId: string, reason: string, actor: LedgerActor) {
  if (!Types.ObjectId.isValid(orderId)) throw notFound('Order not found');
  const order = await CustomerOrder.findById(orderId);
  if (!order) throw notFound('Order not found');
  if (order.status === 'void') throw conflict('Order is already void');

  const before = order.toObject() as unknown as Record<string, unknown>;

  if (order.transactionId) {
    await voidTransaction(String(order.transactionId), `Order ${order.orderNumber} voided: ${reason}`, actor).catch(
      (err) => {
        if ((err as { status?: number }).status !== 409) throw err;
      },
    );
  }

  order.status = 'void';
  order.voidedAt = new Date();
  order.voidReason = reason.trim();
  order.voidedBy = new Types.ObjectId(actor.id);
  await order.save();

  return { before, after: order.toObject() as unknown as Record<string, unknown> };
}
