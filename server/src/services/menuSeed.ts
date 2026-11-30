import { Category } from '../models/Category';
import { Product } from '../models/Product';

interface SeedProduct {
  name: string;
  description?: string;
  variants: { name: string; pricePaise: number }[];
  toppings?: { name: string; pricePaise: number }[];
}

interface SeedCategory {
  name: string;
  slug: string;
  products: SeedProduct[];
}

const DEFAULT_MENU: SeedCategory[] = [
  {
    name: 'Tiramisu',
    slug: 'tiramisu',
    products: [
      { name: 'Choco Bliss Tiramisu', variants: [{ name: 'Regular', pricePaise: 9900 }] },
      { name: 'Oreo Dream Tiramisu', variants: [{ name: 'Regular', pricePaise: 10900 }] },
      { name: 'Biscoff Bliss Tiramisu', variants: [{ name: 'Regular', pricePaise: 11900 }] },
    ],
  },
  {
    name: 'Cake Treats',
    slug: 'cake-treats',
    products: [
      {
        name: 'Choco Fudge Cake Treat',
        variants: [
          { name: 'Small', pricePaise: 7000 },
          { name: 'Large', pricePaise: 10900 },
        ],
      },
      {
        name: 'Choco Trio Cake Treat',
        variants: [
          { name: 'Small', pricePaise: 7500 },
          { name: 'Large', pricePaise: 11900 },
        ],
      },
      {
        name: 'Oreo Cream Cake Treat',
        variants: [
          { name: 'Small', pricePaise: 8000 },
          { name: 'Large', pricePaise: 12900 },
        ],
      },
      {
        name: 'Kitkat Melt Cake Treat',
        variants: [
          { name: 'Small', pricePaise: 8500 },
          { name: 'Large', pricePaise: 13900 },
        ],
      },
      {
        name: 'Biscoff Gold Cake Treat',
        variants: [
          { name: 'Small', pricePaise: 9000 },
          { name: 'Large', pricePaise: 14900 },
        ],
      },
    ],
  },
  {
    name: 'Milk Shakes',
    slug: 'milk-shakes',
    products: [
      { name: 'Banana Smooth Shake', variants: [{ name: 'Regular', pricePaise: 9900 }] },
      { name: 'Choco Cream Shake', variants: [{ name: 'Regular', pricePaise: 10500 }] },
      { name: 'Oreo Cream Shake', variants: [{ name: 'Regular', pricePaise: 11500 }] },
      { name: 'Kitkat Melt Shake', variants: [{ name: 'Regular', pricePaise: 12000 }] },
    ],
  },
  {
    name: 'Choose Your Cup',
    slug: 'choose-your-cup',
    products: [
      {
        name: 'Basic Kunafa Cup',
        variants: [{ name: 'Regular', pricePaise: 10000 }],
        toppings: [
          { name: 'Oreo', pricePaise: 1000 },
          { name: 'Kitkat', pricePaise: 1500 },
          { name: 'Biscoff', pricePaise: 2000 },
          { name: 'Dry Fruits', pricePaise: 2500 },
        ],
      },
      {
        name: 'Basic Red Velvet Cup',
        variants: [{ name: 'Regular', pricePaise: 8000 }],
        toppings: [
          { name: 'Oreo', pricePaise: 1000 },
          { name: 'Biscoff', pricePaise: 2000 },
        ],
      },
    ],
  },
  {
    name: 'Creamy Chips',
    slug: 'creamy-chips',
    products: [
      {
        name: 'Creamy Chips',
        description: 'Choose Lay’s flavor and included toppings',
        variants: [
          { name: 'Classic', pricePaise: 11000 },
          { name: 'Spanish Tomato Tangy', pricePaise: 11000 },
          { name: 'American Style Cream & Onion', pricePaise: 11000 },
        ],
        toppings: [
          { name: 'Onion', pricePaise: 0 },
          { name: 'Tomato', pricePaise: 0 },
          { name: 'Corn', pricePaise: 0 },
          { name: 'Coriander', pricePaise: 0 },
          { name: 'Chana', pricePaise: 0 },
          { name: 'Chilli', pricePaise: 0 },
        ],
      },
    ],
  },
  {
    name: 'Seasonal',
    slug: 'seasonal',
    products: [
      { name: 'Strawberry with Cake', variants: [{ name: 'Regular', pricePaise: 16000 }] },
      { name: 'Strawberry Cup', variants: [{ name: 'Regular', pricePaise: 12000 }] },
      { name: 'Strawberry Bowl', variants: [{ name: 'Regular', pricePaise: 18000 }] },
    ],
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureDefaultMenu(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const existingCount = await Category.countDocuments();
    if (existingCount > 0) return;

    for (const [catIndex, catData] of DEFAULT_MENU.entries()) {
      const category = await Category.create({
        name: catData.name,
        slug: catData.slug,
        sortOrder: catIndex,
        active: true,
      });

      const productDocs = catData.products.map((prod, prodIndex) => ({
        categoryId: category._id,
        name: prod.name,
        description: prod.description,
        variants: prod.variants,
        toppings: prod.toppings ?? [],
        sortOrder: prodIndex,
        active: true,
      }));

      await Product.insertMany(productDocs);
    }
  })().finally(() => {
    seedPromise = null;
  });

  return seedPromise;
}
