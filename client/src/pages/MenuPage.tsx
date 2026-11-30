import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../components/Modal';
import { Badge, Button, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { formatCurrency } from '../lib/format';
import type { Category, MenuResponse, Product } from '../types';

interface VariantDraft {
  name: string;
  price: string;
}

interface ToppingDraft {
  name: string;
  price: string;
}

export function MenuPage() {
  const queryClient = useQueryClient();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [showInactive, setShowInactive] = useState(false);

  const [categoryModal, setCategoryModal] = useState<{ open: boolean; editing: Category | null }>({
    open: false,
    editing: null,
  });
  const [catName, setCatName] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('0');
  const [catError, setCatError] = useState('');

  const [productModal, setProductModal] = useState<{ open: boolean; editing: Product | null }>({
    open: false,
    editing: null,
  });
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodSortOrder, setProdSortOrder] = useState('0');
  const [variants, setVariants] = useState<VariantDraft[]>([{ name: 'Regular', price: '' }]);
  const [toppings, setToppings] = useState<ToppingDraft[]>([]);
  const [prodError, setProdError] = useState('');

  const menuQuery = useQuery({
    queryKey: ['menu', showInactive],
    queryFn: () => api<MenuResponse>(`/menu?includeInactive=${showInactive ? 'true' : 'false'}`),
  });

  const categories = menuQuery.data?.categories ?? [];
  const products = menuQuery.data?.products ?? [];
  const categoryMap = new Map(categories.map((cat) => [cat._id, cat]));

  const filteredProducts =
    selectedCategoryId === 'all'
      ? products
      : products.filter((product) => product.categoryId === selectedCategoryId);

  const invalidateMenu = async () => {
    await queryClient.invalidateQueries({ queryKey: ['menu'] });
  };

  const saveCategoryMutation = useMutation({
    mutationFn: () => {
      const payload = { name: catName, sortOrder: Number(catSortOrder) || 0 };
      if (categoryModal.editing) {
        return api<{ category: Category }>(`/menu/categories/${categoryModal.editing._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return api<{ category: Category }>('/menu/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      await invalidateMenu();
      setCategoryModal({ open: false, editing: null });
    },
    onError: (err) => {
      setCatError(err instanceof ApiError ? err.message : 'Unable to save category');
    },
  });

  const toggleCategoryMutation = useMutation({
    mutationFn: (cat: Category) =>
      api(`/menu/categories/${cat._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !cat.active }),
      }),
    onSuccess: invalidateMenu,
  });

  const saveProductMutation = useMutation({
    mutationFn: () => {
      const payload = {
        categoryId: prodCategoryId,
        name: prodName,
        description: prodDescription || undefined,
        sortOrder: Number(prodSortOrder) || 0,
        variants: variants.map((v) => ({ name: v.name, price: Number(v.price) })),
        toppings: toppings
          .filter((t) => t.name.trim())
          .map((t) => ({ name: t.name, price: Number(t.price) || 0 })),
      };
      if (productModal.editing) {
        return api<{ product: Product }>(`/menu/products/${productModal.editing._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return api<{ product: Product }>('/menu/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      await invalidateMenu();
      setProductModal({ open: false, editing: null });
    },
    onError: (err) => {
      setProdError(err instanceof ApiError ? err.message : 'Unable to save product');
    },
  });

  const toggleProductMutation = useMutation({
    mutationFn: (product: Product) =>
      api(`/menu/products/${product._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !product.active }),
      }),
    onSuccess: invalidateMenu,
  });

  const openCategoryModal = (cat: Category | null = null) => {
    setCatError('');
    setCatName(cat?.name ?? '');
    setCatSortOrder(String(cat?.sortOrder ?? categories.length));
    setCategoryModal({ open: true, editing: cat });
  };

  const openProductModal = (product: Product | null = null) => {
    setProdError('');
    setProdCategoryId(
      product?.categoryId ??
        (selectedCategoryId !== 'all' ? selectedCategoryId : categories[0]?._id ?? ''),
    );
    setProdName(product?.name ?? '');
    setProdDescription(product?.description ?? '');
    setProdSortOrder(String(product?.sortOrder ?? filteredProducts.length));
    setVariants(
      product?.variants.length
        ? product.variants.map((v) => ({ name: v.name, price: String(v.pricePaise / 100) }))
        : [{ name: 'Regular', price: '' }],
    );
    setToppings(
      product?.toppings.map((t) => ({ name: t.name, price: String(t.pricePaise / 100) })) ?? [],
    );
    setProductModal({ open: true, editing: product });
  };

  const handleCategorySubmit = (event: FormEvent) => {
    event.preventDefault();
    setCatError('');
    saveCategoryMutation.mutate();
  };

  const handleProductSubmit = (event: FormEvent) => {
    event.preventDefault();
    setProdError('');
    saveProductMutation.mutate();
  };

  return (
    <>
      <PageHeader
        title="Categories & Products"
        subtitle="Manage your menu categories, item sizes/variants, prices, and toppings."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => openCategoryModal(null)}>
              Add category
            </Button>
            <Button onClick={() => openProductModal(null)} disabled={categories.length === 0}>
              Add product
            </Button>
          </div>
        }
      />

      <Card className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategoryId === 'all'
                  ? 'bg-brand-800 text-white'
                  : 'bg-slate-100 text-ink-700 hover:bg-slate-200'
              }`}
            >
              All ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat._id}
                type="button"
                onClick={() => setSelectedCategoryId(cat._id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategoryId === cat._id
                    ? 'bg-brand-800 text-white'
                    : 'bg-slate-100 text-ink-700 hover:bg-slate-200'
                }`}
              >
                {cat.name}
                {!cat.active && ' (Inactive)'}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink-700">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(event) => setShowInactive(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Show inactive
          </label>
        </div>
      </Card>

      <Card className="mb-5 overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-ink-900">Categories</h2>
        </div>
        {categories.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No categories" description="Add your first menu category to get started." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Products</th>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat) => {
                  const count = products.filter((p) => p.categoryId === cat._id).length;
                  return (
                    <tr key={cat._id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-semibold text-ink-900">{cat.name}</td>
                      <td className="px-4 py-3 text-ink-700">
                        {count} {count === 1 ? 'product' : 'products'}
                      </td>
                      <td className="px-4 py-3 text-ink-700">{cat.sortOrder}</td>
                      <td className="px-4 py-3">
                        <Badge tone={cat.active ? 'green' : 'slate'}>
                          {cat.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button
                            variant="ghost"
                            onClick={() => openCategoryModal(cat)}
                            className="px-2.5 py-1 text-xs"
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => toggleCategoryMutation.mutate(cat)}
                            className="px-2.5 py-1 text-xs"
                          >
                            {cat.active ? 'Hide' : 'Show'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-ink-900">Products</h2>
        </div>
        {filteredProducts.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No products in this view"
              description="Add a product or switch the category filter above."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Sizes / Variants</th>
                  <th className="px-4 py-3 font-medium">Toppings</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((product) => (
                  <tr key={product._id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink-900">{product.name}</p>
                      {product.description && (
                        <p className="mt-0.5 text-xs text-ink-500">{product.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-700">
                      {categoryMap.get(product.categoryId)?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {product.variants.map((variant) => (
                          <span
                            key={variant.name}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-ink-800"
                          >
                            {variant.name}: {formatCurrency(variant.pricePaise)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {product.toppings.length === 0 ? (
                        <span className="text-xs text-ink-500">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {product.toppings.map((topping) => (
                            <span
                              key={topping.name}
                              className="rounded-md bg-brand-50 px-2 py-0.5 text-xs text-brand-800"
                            >
                              {topping.name}
                              {topping.pricePaise > 0 ? ` (+${formatCurrency(topping.pricePaise)})` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={product.active ? 'green' : 'slate'}>
                        {product.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          variant="ghost"
                          onClick={() => openProductModal(product)}
                          className="px-2.5 py-1 text-xs"
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => toggleProductMutation.mutate(product)}
                          className="px-2.5 py-1 text-xs"
                        >
                          {product.active ? 'Hide' : 'Show'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={categoryModal.open}
        onClose={() => setCategoryModal({ open: false, editing: null })}
        title={categoryModal.editing ? 'Edit category' : 'Add category'}
      >
        <form onSubmit={handleCategorySubmit} className="space-y-4">
          <Field label="Category name">
            <input
              className={inputClass}
              value={catName}
              onChange={(event) => setCatName(event.target.value)}
              placeholder="e.g. Tiramisu"
              required
            />
          </Field>
          <Field label="Display order" hint="Lower numbers appear first in the menu.">
            <input
              type="number"
              min="0"
              className={inputClass}
              value={catSortOrder}
              onChange={(event) => setCatSortOrder(event.target.value)}
            />
          </Field>
          {catError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {catError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCategoryModal({ open: false, editing: null })}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saveCategoryMutation.isPending}>
              {saveCategoryMutation.isPending ? 'Saving…' : 'Save category'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={productModal.open}
        onClose={() => setProductModal({ open: false, editing: null })}
        title={productModal.editing ? 'Edit product' : 'Add product'}
        wide
      >
        <form onSubmit={handleProductSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <select
                className={inputClass}
                value={prodCategoryId}
                onChange={(event) => setProdCategoryId(event.target.value)}
                required
              >
                {categories.map((cat) => (
                  <option key={cat._id} value={cat._id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Product name">
              <input
                className={inputClass}
                value={prodName}
                onChange={(event) => setProdName(event.target.value)}
                placeholder="e.g. Choco Bliss Tiramisu"
                required
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="Description (optional)">
                <input
                  className={inputClass}
                  value={prodDescription}
                  onChange={(event) => setProdDescription(event.target.value)}
                  placeholder="Short note about this item"
                />
              </Field>
            </div>
            <Field label="Display order">
              <input
                type="number"
                min="0"
                className={inputClass}
                value={prodSortOrder}
                onChange={(event) => setProdSortOrder(event.target.value)}
              />
            </Field>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-ink-700">Sizes / Variants & Prices (₹)</span>
              <Button
                type="button"
                variant="secondary"
                className="px-2.5 py-1 text-xs"
                onClick={() => setVariants((prev) => [...prev, { name: '', price: '' }])}
              >
                + Add variant
              </Button>
            </div>
            <div className="space-y-2">
              {variants.map((variant, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    className={inputClass}
                    value={variant.name}
                    onChange={(event) =>
                      setVariants((prev) =>
                        prev.map((item, idx) =>
                          idx === index ? { ...item, name: event.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Variant (e.g. Regular, Small, Large)"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={`${inputClass} w-36`}
                    value={variant.price}
                    onChange={(event) =>
                      setVariants((prev) =>
                        prev.map((item, idx) =>
                          idx === index ? { ...item, price: event.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Price ₹"
                    required
                  />
                  {variants.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setVariants((prev) => prev.filter((_, idx) => idx !== index))}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-ink-700">
                Optional Toppings / Add-ons (₹0 if included)
              </span>
              <Button
                type="button"
                variant="secondary"
                className="px-2.5 py-1 text-xs"
                onClick={() => setToppings((prev) => [...prev, { name: '', price: '0' }])}
              >
                + Add topping
              </Button>
            </div>
            {toppings.length === 0 ? (
              <p className="text-xs text-ink-500">No toppings configured for this product.</p>
            ) : (
              <div className="space-y-2">
                {toppings.map((topping, index) => (
                  <div key={index} className="flex gap-2">
                    <input
                      className={inputClass}
                      value={topping.name}
                      onChange={(event) =>
                        setToppings((prev) =>
                          prev.map((item, idx) =>
                            idx === index ? { ...item, name: event.target.value } : item,
                          ),
                        )
                      }
                      placeholder="Topping name (e.g. Oreo, Biscoff)"
                      required
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={`${inputClass} w-36`}
                      value={topping.price}
                      onChange={(event) =>
                        setToppings((prev) =>
                          prev.map((item, idx) =>
                            idx === index ? { ...item, price: event.target.value } : item,
                          ),
                        )
                      }
                      placeholder="Extra ₹"
                      required
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setToppings((prev) => prev.filter((_, idx) => idx !== index))}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {prodError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {prodError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setProductModal({ open: false, editing: null })}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saveProductMutation.isPending}>
              {saveProductMutation.isPending ? 'Saving…' : 'Save product'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
