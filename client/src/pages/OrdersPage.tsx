import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../components/Modal';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { formatCurrency, formatDateTime, toDateInputValue } from '../lib/format';
import type { CustomerOrder, ItemSalesResponse, MenuResponse, OrdersResponse, Product } from '../types';

const PAGE_SIZE = 10;

function formatSignedCurrency(paise: number): string {
  return `${paise > 0 ? '+' : paise < 0 ? '−' : ''}${formatCurrency(Math.abs(paise))}`;
}

interface CartLine {
  key: string;
  productId: string;
  productName: string;
  variantName: string;
  unitPricePaise: number;
  toppings: { name: string; pricePaise: number }[];
  quantity: number;
}

interface EditOrderItemDraft {
  productId: string;
  variantName: string;
  toppingNames: string[];
  quantity: number;
  unitPrice: string;
}

type PaymentMode = 'cash' | 'upi';

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function offsetDateKey(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDateKey(date);
}

export function OrdersPage() {
  const queryClient = useQueryClient();
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [cart, setCart] = useState<CartLine[]>([]);

  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [chosenVariant, setChosenVariant] = useState('');
  const [chosenToppings, setChosenToppings] = useState<string[]>([]);
  const [chosenQty, setChosenQty] = useState(1);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderDate, setOrderDate] = useState(toDateInputValue(undefined));
  const [notes, setNotes] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [receivedAmount, setReceivedAmount] = useState('');
  const [orderError, setOrderError] = useState('');
  const [orderSuccess, setOrderSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState(() => offsetDateKey(0));
  const [toDate, setToDate] = useState(() => offsetDateKey(0));
  const [activePreset, setActivePreset] = useState<string>('Today');
  const [includeVoid, setIncludeVoid] = useState(false);
  const [page, setPage] = useState(0);

  const [voidTarget, setVoidTarget] = useState<CustomerOrder | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');

  const [editingOrder, setEditingOrder] = useState<CustomerOrder | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPaymentMode, setEditPaymentMode] = useState<PaymentMode>('upi');
  const [editReceivedAmount, setEditReceivedAmount] = useState('');
  const [editItems, setEditItems] = useState<EditOrderItemDraft[]>([]);
  const [editError, setEditError] = useState('');

  const menuQuery = useQuery({
    queryKey: ['menu', false],
    queryFn: () => api<MenuResponse>('/menu'),
  });

  const ordersQuery = useQuery({
    queryKey: ['orders', search, fromDate, toDate, includeVoid, page],
    queryFn: () => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        skip: String(page * PAGE_SIZE),
      });
      if (search.trim()) params.set('search', search.trim());
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      if (includeVoid) params.set('includeVoid', 'true');
      return api<OrdersResponse>(`/orders?${params.toString()}`);
    },
  });

  const itemSalesQuery = useQuery({
    queryKey: ['order-item-sales', fromDate, toDate],
    queryFn: () => {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      return api<ItemSalesResponse>(`/orders/item-sales?${params.toString()}`);
    },
  });

  useEffect(() => {
    setPage(0);
  }, [search, fromDate, toDate, includeVoid]);

  const categories = menuQuery.data?.categories ?? [];
  const products = menuQuery.data?.products ?? [];
  const visibleProducts = useMemo(
    () =>
      activeCategoryId === 'all'
        ? products
        : products.filter((product) => product.categoryId === activeCategoryId),
    [activeCategoryId, products],
  );

  const cartTotalPaise = useMemo(
    () =>
      cart.reduce((sum, line) => {
        const toppingsSum = line.toppings.reduce((acc, t) => acc + t.pricePaise, 0);
        return sum + (line.unitPricePaise + toppingsSum) * line.quantity;
      }, 0),
    [cart],
  );

  const receivedPaise =
    receivedAmount.trim() === ''
      ? cartTotalPaise
      : Math.max(0, Math.round((Number(receivedAmount) || 0) * 100));
  const roundOffPaise = receivedPaise - cartTotalPaise;
  const effectiveCash = paymentMode === 'cash' ? receivedPaise / 100 : 0;
  const effectiveUpi = paymentMode === 'upi' ? receivedPaise / 100 : 0;

  const addLineToCart = (
    product: Product,
    variantName: string,
    toppingNames: string[],
    quantity: number,
  ) => {
    const variant = product.variants.find((v) => v.name === variantName) ?? product.variants[0];
    if (!variant) return;

    const selectedToppings = toppingNames
      .map((name) => product.toppings.find((t) => t.name === name))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    const sortedToppingKey = selectedToppings
      .map((t) => t.name)
      .sort()
      .join('|');
    const key = `${product._id}::${variant.name}::${sortedToppingKey}`;

    setCart((prev) => {
      const existing = prev.find((line) => line.key === key);
      if (existing) {
        return prev.map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + quantity } : line,
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product._id,
          productName: product.name,
          variantName: variant.name,
          unitPricePaise: variant.pricePaise,
          toppings: selectedToppings,
          quantity,
        },
      ];
    });
  };

  const getSimpleProductQuantity = (product: Product) => {
    const variant = product.variants[0];
    if (!variant) return 0;
    const key = `${product._id}::${variant.name}::`;
    return cart.find((line) => line.key === key)?.quantity ?? 0;
  };

  const changeSimpleProductQuantity = (product: Product, delta: number) => {
    const variant = product.variants[0];
    if (!variant) return;
    const key = `${product._id}::${variant.name}::`;
    if (delta > 0) {
      addLineToCart(product, variant.name, [], delta);
      return;
    }
    setCart((prev) =>
      prev
        .map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + delta } : line,
        )
        .filter((line) => line.quantity > 0),
    );
  };

  const handleProductClick = (product: Product) => {
    setOrderError('');
    setOrderSuccess('');
    if (product.variants.length === 1 && product.toppings.length === 0) {
      addLineToCart(product, product.variants[0].name, [], 1);
      return;
    }
    setCustomizingProduct(product);
    setChosenVariant(product.variants[0]?.name ?? '');
    setChosenToppings([]);
    setChosenQty(1);
  };

  const createOrderMutation = useMutation({
    mutationFn: () =>
      api<{ order: CustomerOrder }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          date: new Date(`${orderDate}T12:00:00`).toISOString(),
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          items: cart.map((line) => ({
            productId: line.productId,
            variantName: line.variantName,
            toppingNames: line.toppings.map((t) => t.name),
            quantity: line.quantity,
          })),
          cashAmount: effectiveCash,
          upiAmount: effectiveUpi,
          notes: notes.trim() || undefined,
        }),
      }),
    onSuccess: async (data) => {
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
      setReceivedAmount('');
      const orderRoundOff = data.order.roundOffPaise ?? 0;
      setOrderSuccess(
        `Recorded ${data.order.orderNumber} (${formatCurrency(data.order.totalPaise)})` +
          (orderRoundOff === 0 ? '' : ` • Round-off ${formatSignedCurrency(orderRoundOff)}`),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
        queryClient.invalidateQueries({ queryKey: ['item-sales'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['audit'] }),
      ]);
    },
    onError: (err) => {
      setOrderError(err instanceof ApiError ? err.message : 'Unable to record order');
    },
  });

  const productLookup = useMemo(
    () => new Map(products.map((product) => [product._id, product])),
    [products],
  );

  const editItemsTotalPaise = useMemo(
    () =>
      editItems.reduce((sum, item) => {
        const product = productLookup.get(item.productId);
        const unitPaise = Math.round((Number(item.unitPrice) || 0) * 100);
        const toppingsPaise = item.toppingNames.reduce((acc, toppingName) => {
          const found = product?.toppings.find((t) => t.name === toppingName);
          return acc + (found?.pricePaise ?? 0);
        }, 0);
        return sum + (unitPaise + toppingsPaise) * item.quantity;
      }, 0),
    [editItems, productLookup],
  );

  const openEditModal = (order: CustomerOrder) => {
    setEditError('');
    setEditingOrder(order);
    setEditDate(toDateInputValue(order.date));
    setEditCustomerName(order.customerName ?? '');
    setEditCustomerPhone(order.customerPhone ?? '');
    setEditNotes(order.notes ?? '');
    setEditPaymentMode(order.cashPaise > 0 && order.upiPaise === 0 ? 'cash' : 'upi');
    setEditReceivedAmount(String(order.totalPaise / 100));
    setEditItems(
      order.items.map((item) => ({
        productId: item.productId,
        variantName: item.variantName,
        toppingNames: item.toppings.map((t) => t.name),
        quantity: item.quantity,
        unitPrice: String(item.unitPricePaise / 100),
      })),
    );
  };

  const updateOrderMutation = useMutation({
    mutationFn: () => {
      const receivedRupees =
        editReceivedAmount.trim() === ''
          ? editItemsTotalPaise / 100
          : Number(editReceivedAmount);
      return api<{ order: CustomerOrder }>(`/orders/${editingOrder!._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          date: new Date(`${editDate}T12:00:00`).toISOString(),
          customerName: editCustomerName.trim() || undefined,
          customerPhone: editCustomerPhone.trim() || undefined,
          items: editItems.map((item) => ({
            productId: item.productId,
            variantName: item.variantName,
            toppingNames: item.toppingNames,
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice),
          })),
          cashAmount: editPaymentMode === 'cash' ? receivedRupees : 0,
          upiAmount: editPaymentMode === 'upi' ? receivedRupees : 0,
          notes: editNotes.trim() || undefined,
        }),
      });
    },
    onSuccess: async () => {
      setEditingOrder(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
        queryClient.invalidateQueries({ queryKey: ['item-sales'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['audit'] }),
      ]);
    },
    onError: (err) => {
      setEditError(err instanceof ApiError ? err.message : 'Unable to update order');
    },
  });

  const voidOrderMutation = useMutation({
    mutationFn: () =>
      api(`/orders/${voidTarget!._id}/void`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: voidReason }),
      }),
    onSuccess: async () => {
      setVoidTarget(null);
      setVoidReason('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['cash-bank'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['audit'] }),
      ]);
    },
    onError: (err) => {
      setVoidError(err instanceof ApiError ? err.message : 'Unable to void order');
    },
  });

  const handlePlaceOrder = (event: FormEvent) => {
    event.preventDefault();
    setOrderError('');
    setOrderSuccess('');
    if (cart.length === 0) {
      setOrderError('Add at least one item to the order');
      return;
    }
    createOrderMutation.mutate();
  };

  const orders = ordersQuery.data?.orders ?? [];
  const summary = ordersQuery.data?.summary;
  const totalOrders = ordersQuery.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalOrders / PAGE_SIZE));
  const itemSales = itemSalesQuery.data;

  return (
    <>
      <PageHeader
        title="Customer Orders"
        subtitle="Build customer orders from your menu and automatically record them as sales."
      />

      <div className="mb-6 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveCategoryId('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeCategoryId === 'all'
                  ? 'bg-brand-800 text-white'
                  : 'bg-slate-100 text-ink-700 hover:bg-slate-200'
              }`}
            >
              All Menu
            </button>
            {categories.map((cat) => (
              <button
                key={cat._id}
                type="button"
                onClick={() => setActiveCategoryId(cat._id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeCategoryId === cat._id
                    ? 'bg-brand-800 text-white'
                    : 'bg-slate-100 text-ink-700 hover:bg-slate-200'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {visibleProducts.length === 0 ? (
            <EmptyState title="No menu items" description="Add products in Categories & Products first." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleProducts.map((product) => {
                const minPrice = Math.min(...product.variants.map((v) => v.pricePaise));
                const maxPrice = Math.max(...product.variants.map((v) => v.pricePaise));
                const priceLabel =
                  minPrice === maxPrice
                    ? formatCurrency(minPrice)
                    : `${formatCurrency(minPrice)} – ${formatCurrency(maxPrice)}`;
                const isSimple = product.variants.length === 1 && product.toppings.length === 0;
                const quantityInCart = isSimple ? getSimpleProductQuantity(product) : 0;

                return (
                  <div
                    key={product._id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-brand-400 hover:bg-brand-50/40"
                  >
                    <div>
                      <p className="font-semibold text-ink-900">{product.name}</p>
                      {product.variants.length > 1 && (
                        <p className="mt-1 text-xs text-ink-500">
                          {product.variants.map((v) => v.name).join(' / ')}
                        </p>
                      )}
                      {product.toppings.length > 0 && (
                        <p className="mt-0.5 text-xs text-brand-700">
                          +{product.toppings.length} topping options
                        </p>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-brand-800">{priceLabel}</span>
                      {isSimple && quantityInCart > 0 ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => changeSimpleProductQuantity(product, -1)}
                            className="h-7 w-7 rounded-md border border-slate-300 text-sm font-semibold hover:bg-slate-100"
                          >
                            -
                          </button>
                          <span className="w-6 text-center text-xs font-semibold">{quantityInCart}</span>
                          <button
                            type="button"
                            onClick={() => changeSimpleProductQuantity(product, 1)}
                            className="h-7 w-7 rounded-md border border-slate-300 text-sm font-semibold hover:bg-slate-100"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleProductClick(product)}
                          className="rounded-md bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-800 hover:bg-brand-200"
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold text-ink-900">Current Order</h2>
          <form onSubmit={handlePlaceOrder} className="space-y-4">
            {cart.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-ink-500">
                Tap items from the menu to build an order.
              </p>
            ) : (
              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {cart.map((line) => {
                  const toppingsSum = line.toppings.reduce((s, t) => s + t.pricePaise, 0);
                  const lineTotal = (line.unitPricePaise + toppingsSum) * line.quantity;
                  return (
                    <div
                      key={line.key}
                      className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-2.5 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink-900">
                          {line.productName}
                          {line.variantName !== 'Regular' ? ` (${line.variantName})` : ''}
                        </p>
                        {line.toppings.length > 0 && (
                          <p className="text-xs text-ink-500">
                            Toppings: {line.toppings.map((t) => t.name).join(', ')}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs font-semibold text-brand-800">
                          {formatCurrency(lineTotal)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((item) =>
                                  item.key === line.key
                                    ? { ...item, quantity: item.quantity - 1 }
                                    : item,
                                )
                                .filter((item) => item.quantity > 0),
                            )
                          }
                          className="h-7 w-7 rounded-md border border-slate-300 text-sm font-semibold hover:bg-slate-100"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-xs font-semibold">{line.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((item) =>
                                item.key === line.key
                                  ? { ...item, quantity: item.quantity + 1 }
                                  : item,
                              ),
                            )
                          }
                          className="h-7 w-7 rounded-md border border-slate-300 text-sm font-semibold hover:bg-slate-100"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <span className="text-sm font-semibold text-ink-700">Items total</span>
              <span className="text-xl font-bold text-ink-900">{formatCurrency(cartTotalPaise)}</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <Field label="Customer name (optional)">
                <input
                  className={inputClass}
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Walk-in / Customer name"
                />
              </Field>
              <Field label="Phone (optional)">
                <input
                  className={inputClass}
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="e.g. 9876543210"
                />
              </Field>
            </div>

            <Field label="Order date">
              <input
                type="date"
                className={inputClass}
                value={orderDate}
                onChange={(event) => setOrderDate(event.target.value)}
                required
              />
            </Field>

            <div>
              <span className="mb-1.5 block text-sm font-medium text-ink-700">Payment method</span>
              <div className="grid grid-cols-2 gap-2">
                {(['upi', 'cash'] as PaymentMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold uppercase transition ${
                      paymentMode === mode
                        ? 'border-brand-700 bg-brand-100 text-brand-800'
                        : 'border-slate-300 bg-white text-ink-700 hover:bg-slate-50'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <Field label="Amount received (₹)">
              <input
                type="number"
                min="0"
                step="0.01"
                className={inputClass}
                value={receivedAmount === '' ? (cartTotalPaise / 100).toFixed(2) : receivedAmount}
                onChange={(event) => setReceivedAmount(event.target.value)}
                required
              />
            </Field>

            {roundOffPaise !== 0 && (
              <div className="space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <div className="flex items-center justify-between text-ink-600">
                  <span>Items total</span>
                  <span>{formatCurrency(cartTotalPaise)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-600">Round-off</span>
                  <span className={roundOffPaise > 0 ? 'font-semibold text-brand-800' : 'font-semibold text-red-700'}>
                    {formatSignedCurrency(roundOffPaise)}
                  </span>
                </div>
                <div className="flex items-center justify-between font-semibold text-ink-900">
                  <span>Total received</span>
                  <span>{formatCurrency(receivedPaise)}</span>
                </div>
              </div>
            )}

            <Field label="Notes (optional)">
              <input
                className={inputClass}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Parcel, less sugar, etc."
              />
            </Field>

            {orderError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {orderError}
              </p>
            )}
            {orderSuccess && (
              <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm font-medium text-brand-800">
                {orderSuccess}
              </p>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={cart.length === 0 || receivedPaise <= 0 || createOrderMutation.isPending}
            >
              {createOrderMutation.isPending
                ? 'Recording…'
                : `Record Order • ${formatCurrency(receivedPaise)}`}
            </Button>
          </form>
        </Card>
      </div>

      {summary && (
        <div className="mb-5 grid gap-4 sm:grid-cols-4">
          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Orders</p>
            <p className="mt-1 text-2xl font-bold text-ink-900">{summary.count}</p>
          </Card>
          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Total Sales</p>
            <p className="mt-1 text-2xl font-bold text-ink-900">{formatCurrency(summary.totalPaise)}</p>
            {(summary.roundOffPaise ?? 0) !== 0 && (
              <p className="mt-1 text-xs text-ink-500">
                {formatSignedCurrency(summary.roundOffPaise ?? 0)} round-off
              </p>
            )}
          </Card>
          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Cash</p>
            <p className="mt-1 text-2xl font-bold text-ink-900">{formatCurrency(summary.cashPaise)}</p>
          </Card>
          <Card>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-500">UPI</p>
            <p className="mt-1 text-2xl font-bold text-ink-900">{formatCurrency(summary.upiPaise)}</p>
          </Card>
        </div>
      )}

      <Card className="mb-5">
        <div className="mb-4 flex flex-wrap gap-2">
          {[
            { label: 'All', nextFrom: '', nextTo: '' },
            { label: 'Today', nextFrom: offsetDateKey(0), nextTo: offsetDateKey(0) },
            { label: 'Yesterday', nextFrom: offsetDateKey(-1), nextTo: offsetDateKey(-1) },
            { label: 'Last 7 days', nextFrom: offsetDateKey(-6), nextTo: offsetDateKey(0) },
            {
              label: 'This month',
              nextFrom: localDateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
              nextTo: offsetDateKey(0),
            },
          ].map((preset) => {
            const active = activePreset === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setActivePreset(preset.label);
                  setFromDate(preset.nextFrom);
                  setToDate(preset.nextTo);
                  setPage(0);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-brand-800 text-white'
                    : 'bg-slate-100 text-ink-700 hover:bg-slate-200'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Search order or customer">
            <input
              className={inputClass}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
              placeholder="Order #, name, or phone"
            />
          </Field>
          <Field label="From">
            <input
              type="date"
              className={inputClass}
              value={fromDate}
              onChange={(event) => {
                setActivePreset('custom');
                setFromDate(event.target.value);
                setPage(0);
              }}
            />
          </Field>
          <Field label="To">
            <input
              type="date"
              className={inputClass}
              value={toDate}
              onChange={(event) => {
                setActivePreset('custom');
                setToDate(event.target.value);
                setPage(0);
              }}
            />
          </Field>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm text-ink-700">
              <input
                type="checkbox"
                checked={includeVoid}
                onChange={(event) => setIncludeVoid(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Show voided
            </label>
          </div>
        </div>
      </Card>

      <Card className="mb-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink-900">Best sellers</h2>
            <p className="text-xs text-ink-500">
              Units sold per item and size for the selected date range.
            </p>
          </div>
          {itemSales && itemSales.products.length > 0 && (
            <p className="text-sm text-ink-600">
              <span className="font-semibold text-ink-900">{itemSales.totalQuantity}</span> items ·{' '}
              {formatCurrency(itemSales.totalRevenuePaise)}
            </p>
          )}
        </div>
        {!itemSales || itemSales.products.length === 0 ? (
          <EmptyState
            title="No item sales yet"
            description="Record orders to see your best-selling items and sizes."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-3 py-2 font-medium">#</th>
                  <th className="px-3 py-2 font-medium">Item</th>
                  <th className="px-3 py-2 font-medium">Sizes sold</th>
                  <th className="px-3 py-2 text-right font-medium">Qty sold</th>
                  <th className="px-3 py-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {itemSales.products.map((product, index) => (
                  <tr key={product.productName} className="hover:bg-slate-50/60">
                    <td className="px-3 py-2 text-ink-500">{index + 1}</td>
                    <td className="px-3 py-2 font-medium text-ink-900">{product.productName}</td>
                    <td className="px-3 py-2 text-xs text-ink-700">
                      {product.variants.map((variant) => (
                        <span
                          key={variant.variantName}
                          className="mr-2 mb-1 inline-block whitespace-nowrap rounded-md bg-slate-100 px-1.5 py-0.5"
                        >
                          {variant.variantName}:{' '}
                          <span className="font-semibold">{variant.quantity}</span>
                        </span>
                      ))}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-ink-900">
                      {product.totalQuantity}
                    </td>
                    <td className="px-3 py-2 text-right text-ink-700">
                      {formatCurrency(product.totalRevenuePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden p-0">
        {orders.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No customer orders yet"
              description="Orders recorded above will appear here with full item and payment details."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order ID</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Items</th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order._id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-ink-900">{order.orderNumber}</p>
                      <p className="text-xs text-ink-500">{formatDateTime(order.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-900">{order.customerName || 'Walk-in'}</p>
                      {order.customerPhone && (
                        <p className="text-xs text-ink-500">{order.customerPhone}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <ul className="space-y-1 text-xs text-ink-700">
                        {order.items.map((item, idx) => (
                          <li key={idx}>
                            <span className="font-medium">
                              {item.quantity}× {item.productName}
                            </span>
                            {item.variantName !== 'Regular' ? ` (${item.variantName})` : ''}
                            {item.toppings.length > 0 && (
                              <span className="text-ink-500">
                                {' '}
                                + {item.toppings.map((t) => t.name).join(', ')}
                              </span>
                            )}
                          </li>
                        ))}
                        {(order.roundOffPaise ?? 0) !== 0 && (
                          <li
                            className={`font-medium ${
                              (order.roundOffPaise ?? 0) > 0 ? 'text-brand-800' : 'text-red-700'
                            }`}
                          >
                            Round-off {formatSignedCurrency(order.roundOffPaise ?? 0)}
                          </li>
                        )}
                      </ul>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-700">
                      {order.cashPaise > 0 && <p>Cash: {formatCurrency(order.cashPaise)}</p>}
                      {order.upiPaise > 0 && <p>UPI: {formatCurrency(order.upiPaise)}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink-900">
                      <p>{formatCurrency(order.totalPaise)}</p>
                      {(order.roundOffPaise ?? 0) !== 0 && (
                        <p className="text-xs font-normal text-ink-500">
                          Items{' '}
                          {formatCurrency(
                            order.itemsTotalPaise ??
                              order.totalPaise - (order.roundOffPaise ?? 0),
                          )}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={order.status === 'recorded' ? 'green' : 'red'}>
                        {order.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {order.status === 'recorded' && (
                        <div className="inline-flex gap-1">
                          <Button
                            variant="ghost"
                            className="px-2.5 py-1 text-xs"
                            onClick={() => openEditModal(order)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            className="px-2.5 py-1 text-xs text-red-700 hover:bg-red-50"
                            onClick={() => {
                              setVoidError('');
                              setVoidReason('');
                              setVoidTarget(order);
                            }}
                          >
                            Void
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalOrders > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-sm">
            <p className="text-ink-500">
              Showing {Math.min(page * PAGE_SIZE + 1, totalOrders)}–
              {Math.min((page + 1) * PAGE_SIZE, totalOrders)} of {totalOrders} orders
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-xs"
                onClick={() => setPage((current) => Math.max(0, current - 1))}
                disabled={page === 0}
              >
                Previous
              </Button>
              <span className="text-xs text-ink-500">
                Page {page + 1} / {pageCount}
              </span>
              <Button
                variant="secondary"
                className="px-2.5 py-1 text-xs"
                onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                disabled={page >= pageCount - 1}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(customizingProduct)}
        onClose={() => setCustomizingProduct(null)}
        title={customizingProduct?.name ?? 'Customize item'}
      >
        {customizingProduct && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-medium text-ink-700">Choose option / size</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {customizingProduct.variants.map((variant) => (
                  <button
                    key={variant.name}
                    type="button"
                    onClick={() => setChosenVariant(variant.name)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm font-medium ${
                      chosenVariant === variant.name
                        ? 'border-brand-700 bg-brand-100 text-brand-800'
                        : 'border-slate-300 text-ink-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{variant.name}</span>
                    <span>{formatCurrency(variant.pricePaise)}</span>
                  </button>
                ))}
              </div>
            </div>

            {customizingProduct.toppings.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-ink-700">Toppings</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {customizingProduct.toppings.map((topping) => {
                    const checked = chosenToppings.includes(topping.name);
                    return (
                      <label
                        key={topping.name}
                        className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-sm ${
                          checked
                            ? 'border-brand-700 bg-brand-50 text-brand-900'
                            : 'border-slate-300 text-ink-700'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) => {
                              if (event.target.checked) {
                                setChosenToppings((prev) => [...prev, topping.name]);
                              } else {
                                setChosenToppings((prev) => prev.filter((name) => name !== topping.name));
                              }
                            }}
                          />
                          {topping.name}
                        </span>
                        <span className="text-xs font-semibold">
                          {topping.pricePaise > 0 ? `+${formatCurrency(topping.pricePaise)}` : 'Free'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <Field label="Quantity">
              <div className="flex flex-wrap items-center gap-2">
                {[1, 2, 3, 4, 5].map((quantity) => (
                  <button
                    key={quantity}
                    type="button"
                    onClick={() => setChosenQty(quantity)}
                    className={`h-9 w-9 rounded-lg border text-sm font-semibold transition ${
                      chosenQty === quantity
                        ? 'border-brand-700 bg-brand-100 text-brand-800'
                        : 'border-slate-300 bg-white text-ink-700 hover:bg-slate-50'
                    }`}
                  >
                    {quantity}
                  </button>
                ))}
                <div className="w-24">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    className={inputClass}
                    value={chosenQty}
                    onChange={(event) => setChosenQty(Math.max(1, Number(event.target.value) || 1))}
                  />
                </div>
              </div>
            </Field>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setCustomizingProduct(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  addLineToCart(customizingProduct, chosenVariant, chosenToppings, chosenQty);
                  setCustomizingProduct(null);
                }}
              >
                Add to order
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Void order ${voidTarget?.orderNumber ?? ''}`}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setVoidError('');
            voidOrderMutation.mutate();
          }}
          className="space-y-4"
        >
          <p className="text-sm text-ink-700">
            Voiding this order will also void its linked sale transaction and update Cash & Bank balances.
          </p>
          <Field label="Reason for voiding">
            <input
              className={inputClass}
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="e.g. Duplicate entry or customer cancelled"
              required
              minLength={3}
            />
          </Field>
          {voidError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {voidError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={voidOrderMutation.isPending}>
              {voidOrderMutation.isPending ? 'Voiding…' : 'Void order'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingOrder)}
        onClose={() => setEditingOrder(null)}
        title={`Edit order ${editingOrder?.orderNumber ?? ''}`}
        wide
      >
        {editingOrder && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setEditError('');
              updateOrderMutation.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-ink-700">Order items & prices</span>
                <Button
                  type="button"
                  variant="secondary"
                  className="px-2.5 py-1 text-xs"
                  disabled={products.length === 0}
                  onClick={() => {
                    const first = products[0];
                    if (!first) return;
                    const firstVariant = first.variants[0];
                    setEditItems((prev) => [
                      ...prev,
                      {
                        productId: first._id,
                        variantName: firstVariant?.name ?? 'Regular',
                        toppingNames: [],
                        quantity: 1,
                        unitPrice: String((firstVariant?.pricePaise ?? 0) / 100),
                      },
                    ]);
                    setEditReceivedAmount('');
                  }}
                >
                  + Add item
                </Button>
              </div>

              <div className="space-y-3">
                {editItems.map((item, idx) => {
                  const product = productLookup.get(item.productId);
                  const variants = product?.variants ?? [{ name: item.variantName, pricePaise: 0 }];
                  const toppings = product?.toppings ?? [];

                  return (
                    <div key={idx} className="rounded-xl border border-slate-200 p-3 space-y-2.5">
                      <div className="grid gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-5">
                          <label className="mb-1 block text-xs text-ink-500">Item</label>
                          <select
                            className={inputClass}
                            value={item.productId}
                            onChange={(event) => {
                              const nextProduct = productLookup.get(event.target.value);
                              const nextVariant = nextProduct?.variants[0];
                              setEditItems((prev) =>
                                prev.map((entry, i) =>
                                  i === idx
                                    ? {
                                        ...entry,
                                        productId: event.target.value,
                                        variantName: nextVariant?.name ?? 'Regular',
                                        toppingNames: [],
                                        unitPrice: String((nextVariant?.pricePaise ?? 0) / 100),
                                      }
                                    : entry,
                                ),
                              );
                              setEditReceivedAmount('');
                            }}
                          >
                            {products.map((prod) => (
                              <option key={prod._id} value={prod._id}>
                                {prod.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-xs text-ink-500">Size / Option</label>
                          <select
                            className={inputClass}
                            value={item.variantName}
                            onChange={(event) => {
                              const chosen = variants.find((v) => v.name === event.target.value);
                              setEditItems((prev) =>
                                prev.map((entry, i) =>
                                  i === idx
                                    ? {
                                        ...entry,
                                        variantName: event.target.value,
                                        unitPrice:
                                          chosen !== undefined
                                            ? String(chosen.pricePaise / 100)
                                            : entry.unitPrice,
                                      }
                                    : entry,
                                ),
                              );
                              setEditReceivedAmount('');
                            }}
                          >
                            {variants.map((variant) => (
                              <option key={variant.name} value={variant.name}>
                                {variant.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs text-ink-500">Price (₹)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className={inputClass}
                            value={item.unitPrice}
                            onChange={(event) => {
                              setEditItems((prev) =>
                                prev.map((entry, i) =>
                                  i === idx ? { ...entry, unitPrice: event.target.value } : entry,
                                ),
                              );
                              setEditReceivedAmount('');
                            }}
                            required
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs text-ink-500">Qty</label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="1"
                              max="100"
                              className={inputClass}
                              value={item.quantity}
                              onChange={(event) => {
                                const nextQty = Math.max(1, Number(event.target.value) || 1);
                                setEditItems((prev) =>
                                  prev.map((entry, i) =>
                                    i === idx ? { ...entry, quantity: nextQty } : entry,
                                  ),
                                );
                                setEditReceivedAmount('');
                              }}
                              required
                            />
                            {editItems.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                className="px-2 text-red-700"
                                onClick={() => {
                                  setEditItems((prev) => prev.filter((_, i) => i !== idx));
                                  setEditReceivedAmount('');
                                }}
                              >
                                ×
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>

                      {toppings.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {toppings.map((topping) => {
                            const checked = item.toppingNames.includes(topping.name);
                            return (
                              <label
                                key={topping.name}
                                className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${
                                  checked
                                    ? 'border-brand-700 bg-brand-50 text-brand-900'
                                    : 'border-slate-200 text-ink-700'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(event) => {
                                    setEditItems((prev) =>
                                      prev.map((entry, i) =>
                                        i === idx
                                          ? {
                                              ...entry,
                                              toppingNames: event.target.checked
                                                ? [...entry.toppingNames, topping.name]
                                                : entry.toppingNames.filter((n) => n !== topping.name),
                                            }
                                          : entry,
                                      ),
                                    );
                                    setEditReceivedAmount('');
                                  }}
                                />
                                {topping.name}
                                {topping.pricePaise > 0 ? ` (+${formatCurrency(topping.pricePaise)})` : ''}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Order date">
                <input
                  type="date"
                  className={inputClass}
                  value={editDate}
                  onChange={(event) => setEditDate(event.target.value)}
                  required
                />
              </Field>
              <Field label="Customer name">
                <input
                  className={inputClass}
                  value={editCustomerName}
                  onChange={(event) => setEditCustomerName(event.target.value)}
                  placeholder="Walk-in"
                />
              </Field>
              <Field label="Phone">
                <input
                  className={inputClass}
                  value={editCustomerPhone}
                  onChange={(event) => setEditCustomerPhone(event.target.value)}
                />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-sm font-medium text-ink-700">Payment method</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['upi', 'cash'] as PaymentMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setEditPaymentMode(mode)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold uppercase transition ${
                        editPaymentMode === mode
                          ? 'border-brand-700 bg-brand-100 text-brand-800'
                          : 'border-slate-300 bg-white text-ink-700 hover:bg-slate-50'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <Field
                label="Amount received (₹)"
                hint={`Items subtotal: ${formatCurrency(editItemsTotalPaise)}`}
              >
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  className={inputClass}
                  value={editReceivedAmount}
                  placeholder={String(editItemsTotalPaise / 100)}
                  onChange={(event) => setEditReceivedAmount(event.target.value)}
                />
              </Field>
            </div>

            <Field label="Notes (optional)">
              <input
                className={inputClass}
                value={editNotes}
                onChange={(event) => setEditNotes(event.target.value)}
              />
            </Field>

            {editError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {editError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingOrder(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateOrderMutation.isPending}>
                {updateOrderMutation.isPending ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
