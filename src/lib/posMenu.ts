import { MENU_ITEMS } from './menu';

// What the cashier sells. Prices come from src/lib/menu.ts - edit them there.
// `inventoryId` links a product to a row on the Inventory Sheet: every sale
// automatically adds to that row's Sales column. Products without a link
// (vegetables, rice, buckets, per-gram fish...) are still sold and reported,
// they just don't touch the inventory sheet.

export interface PosProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  variablePrice: boolean; // cashier types the amount (e.g. fish sold per gram)
  gramRate?: number; // pesos per gram - POS asks for grams and calculates the price
  sizes?: { label: string; product: PosProduct }[]; // POS asks which size, then sells that size's product
  inventoryId?: string; // main row on the Inventory Sheet
  deductions?: Deduction[]; // every row this product takes stock from (includes the main row)
}

export interface Deduction {
  inventoryId: string;
  qty: number; // how much to add to that row's Sales per 1 order
}

const INVENTORY_LINK: Record<string, string> = {
  // Silog
  tapsilog: 'tapsilog',
  spamsilog: 'spamsilog',
  longsilog: 'longsilog',
  // Combo meals
  'chicken-inasal-rice': 'chicken-inasal',
  'pork-inasal-rice': 'pork-inasal',
  'grilled-malasugi-rice': 'grilled-malasugi-w-rice',
  'pork-sisig-rice': 'p-sisig-w-rice',
  'spicy-fish-tinola-rice': 'fish-tinola-w-rice',
  // Pork
  'pork-ampalaya': 'pork-ampalaya',
  'pork-inasal': 'pork-inasal',
  'crispy-pata-reg': 'crispy-pata-reg',
  'crispy-pata-large': 'crispy-pata-large',
  'crispy-ulo-reg': 'crispy-ulo-reg',
  'crispy-ulo-large': 'crispy-ulo-large',
  'lechon-kawali': 'lechon-kawali',
  'sweet-and-sour': 'pork-sweet-and-sour',
  'sizzling-pork-sisig': 'pork-sisig',
  'fried-ribs': 'fried-ribs',
  'lumpia-shanghai': 'lumpia-shanghai',
  'crispy-tungol': 'fried-tungol',
  'pork-dinuguan': 'pork-dinuguan',
  kuiking: 'kuiking',
  // Beef
  'beef-nilaga': 'beef-nilaga',
  bulalo: 'bulalo-king',
  'bistek-tagalog': 'beef-steak',
  'beef-calderita': 'caldereta',
  // Seafood
  'kinilaw-binga': 'binga-kinilaw',
  'garlic-shrimp': 'garlic-shrimp',
  'sinigang-pasayan': 'sinigang-na-pasayan',
  'grilled-squid': 'grilled-squid',
  calamares: 'calamares',
  'adobong-pusit': 'adobong-pusit',
  'spicy-fish-tinola': 'spicy-fish-tinola',
  'fish-tinola-1pc': 'spicy-fish-tinola',
  'grilled-malasugi': 'grilled-malasugi-blue-marlin',
  'grilled-whole-fish': 'grilled-whole-fish',
  'pampano-reg': 'pampano',
  'pampano-med': 'pampano',
  'pampano-large': 'pampano',
  'fish-kinilaw': 'fish-kinilaw',
  // Chicken
  'chicken-inasal': 'chicken-inasal',
  'buttered-chicken-half': 'buttered-chicken-half',
  'buttered-chicken-whole': 'buttered-chicken-whole',
  'lutong-bahay-half': 'lutong-bahay',
  'lutong-bahay-whole': 'lutong-bahay',
  'fried-chicken-half': 'fried-chicken-half',
  'fried-chicken-whole': 'fried-chicken-whole',
  'chicken-adobo': 'chicken-adobo',
  // Pancit
  lomi: 'lomi',
  bihon: 'bihon',
  canton: 'canton',
  miki: 'miki',
  'bam-i': 'bam-i',
  sotanghon: 'sotanghon',
  // Snacks
  'french-fries': 'french-fries',
  'cheese-stick': 'cheese-stick',
  dynamite: 'dynamite',
  // Drinks
  'water-350': 'n-s-mineral-water-350ml',
  'water-500': 'n-s-mineral-water-500ml',
  'water-1l': 'n-s-mineral-water-1l',
  'cucumber-juice': 'cucumber-tea-glass',
  'iced-tea-glass': 'iced-tea-glass',
  'iced-tea-pitcher': 'iced-tea-pitcher',
  'cucumber-pitcher': 'cucumber-tea-pitcher',
  'grilled-tuna-belly': 'belly-tuna',
  // Beer
  'san-mig-light': 'san-mig-light',
  'san-mig-apple': 'san-mig-apple',
  'pale-pilsen': 'pale-pilsen',
  'red-horse-stallion': 'rh-stallion',
  'cerveza-negra': 'san-mig-negra',
  'red-horse-1l': 'red-horse-1l',
  'red-horse-super-1l': 'red-horse-1l-super',
  'san-mig-light-1l': 'san-mig-light-1l',
};

// menu.ts has one combined "Coke / Royal / Sprite" item. The cashier needs to pick
// the brand (the inventory form counts each brand separately), so split them here.
const SPLIT_IDS = new Set(['coke-1.5', 'coke-mismo']);

const SOFTDRINK_EXTRAS: PosProduct[] = [
  { id: 'coke-1-5', name: 'Coke 1.5L', category: 'Drinks', price: 117 },
  { id: 'royal-1-5', name: 'Royal 1.5L', category: 'Drinks', price: 117 },
  { id: 'sprite-1-5', name: 'Sprite 1.5L', category: 'Drinks', price: 117 },
  { id: 'coke-mismo', name: 'Coke Mismo', category: 'Drinks', price: 38 },
  { id: 'royal-mismo', name: 'Royal Mismo', category: 'Drinks', price: 38 },
  { id: 'sprite-mismo', name: 'Sprite Mismo', category: 'Drinks', price: 38 },
].map((p) => ({
  ...p,
  variablePrice: false,
  inventoryId: p.id,
  deductions: [{ inventoryId: p.id, qty: 1 }],
}));

// ---------------------------------------------------------------------------
// STOCK RULES - "when this is ordered, take stock from these rows".
// Anything not listed here simply takes 1 from its own linked row (INVENTORY_LINK).
// Edit the numbers here if the recipe changes.
// ---------------------------------------------------------------------------
const DRESSED = 'dressed-chicken';

const STOCK_RULES: Record<string, Deduction[]> = {
  // Chicken: every chicken dish (except Chicken Inasal) takes stock ONLY from Dressed Chicken,
  // so the cashier sees one number. (whole = 1 dressed chicken, half = 1/2)
  'buttered-chicken-whole': [{ inventoryId: DRESSED, qty: 1 }],
  'buttered-chicken-half': [{ inventoryId: DRESSED, qty: 0.5 }],
  'chicken-adobo': [{ inventoryId: DRESSED, qty: 1 }],
  'fried-chicken-whole': [{ inventoryId: DRESSED, qty: 1 }],
  'fried-chicken-half': [{ inventoryId: DRESSED, qty: 0.5 }],
  'lutong-bahay-whole': [{ inventoryId: DRESSED, qty: 1 }],
  'lutong-bahay-half': [{ inventoryId: DRESSED, qty: 0.5 }],

  // Pancit
  // 1 Sotanghon order uses 5 pcs of sotanghon stock
  sotanghon: [{ inventoryId: 'sotanghon', qty: 5 }],
  // 1 Bam-i order = 3 pcs Sotanghon + 1/2 pc Canton (nothing shows on the Bam-i row)
  'bam-i': [
    { inventoryId: 'sotanghon', qty: 3 },
    { inventoryId: 'canton', qty: 0.5 },
  ],

  // Chicken Inasal w/ Rice = 1 pc of Chicken Inasal stock
  'chicken-inasal-rice': [{ inventoryId: 'chicken-inasal', qty: 1 }],
  // Pork Inasal w/ Rice = 2 pcs of Pork Inasal stock
  'pork-inasal-rice': [{ inventoryId: 'pork-inasal', qty: 2 }],

  // These take stock from another row and show NOTHING on their own row
  'beef-linaga-rice': [{ inventoryId: 'beef-nilaga', qty: 1 }], // Beef Nilaga w/ Rice -> Beef Nilaga
  'sinigang-pasayan': [{ inventoryId: 'garlic-shrimp', qty: 1 }], // Sinigang Pasayan -> Garlic Shrimp
  'pata-nilaga': [{ inventoryId: 'pork-nilaga', qty: 1 }], // Pata Nilaga -> Pork Nilaga

  // P. Yangchow (rice) = 2 pcs of Spamsilog stock
  'p-yangchow': [{ inventoryId: 'spamsilog', qty: 2 }],

  // Crispy Pata / Crispy Ulo: every size takes 1 from the main row
  // (Reg / Large are also tallied on their indented size row)
  'crispy-pata-reg': [
    { inventoryId: 'crispy-pata-reg', qty: 1 },
    { inventoryId: 'crispy-pata', qty: 1 },
  ],
  'crispy-pata-large': [
    { inventoryId: 'crispy-pata-large', qty: 1 },
    { inventoryId: 'crispy-pata', qty: 1 },
  ],
  'crispy-pata-xl': [{ inventoryId: 'crispy-pata', qty: 1 }],
  'crispy-ulo-xl': [{ inventoryId: 'crispy-ulo', qty: 1 }],
  'crispy-ulo-reg': [
    { inventoryId: 'crispy-ulo-reg', qty: 1 },
    { inventoryId: 'crispy-ulo', qty: 1 },
  ],
  'crispy-ulo-large': [
    { inventoryId: 'crispy-ulo-large', qty: 1 },
    { inventoryId: 'crispy-ulo', qty: 1 },
  ],

  // Grilled Tuna Belly is sold by the gram, but each order line takes 1 pc from the Belly Tuna row
  'grilled-tuna-belly': [{ inventoryId: 'belly-tuna', qty: 1 }],

  // Buckets: 1 bucket = 6 bottles taken from the bottle's row
  'san-mig-light-bucket': [{ inventoryId: 'san-mig-light', qty: 6 }],
  'san-mig-apple-bucket': [{ inventoryId: 'san-mig-apple', qty: 6 }],
  'pale-pilsen-bucket': [{ inventoryId: 'pale-pilsen', qty: 6 }],

  // 1 Lomi order = 1 pc Canton (nothing shows on the Lomi row)
  lomi: [{ inventoryId: 'canton', qty: 1 }],

  // Seafoods
  // Grilled Malasugi w/Rice also comes off the Grilled Malasugi/Blue Marlin stock
  'grilled-malasugi-rice': [{ inventoryId: 'grilled-malasugi-blue-marlin', qty: 1 }], // nothing shows on the w/Rice row
  // Spicy Fish Tinola (P310) = 2 pcs of fish tinola stock
  'spicy-fish-tinola': [{ inventoryId: 'spicy-fish-tinola', qty: 2 }],
  // Spicy Fish Tinola w/ Rice = 1 pc of fish tinola stock
  // 1 PC Fish Tinola = 1 pc of fish tinola stock
  // (nothing shows on the 1 PC / 2 PC / w/Rice rows - everything comes off Spicy Fish Tinola)
  'spicy-fish-tinola-rice': [{ inventoryId: 'spicy-fish-tinola', qty: 1 }],
  'fish-tinola-1pc': [{ inventoryId: 'spicy-fish-tinola', qty: 1 }],
  'grilled-whole-fish': [{ inventoryId: 'grilled-whole-fish', qty: 1 }],
  'pampano-reg': [{ inventoryId: 'pampano', qty: 1 }],
  'pampano-med': [{ inventoryId: 'pampano', qty: 1 }],
  'pampano-large': [{ inventoryId: 'pampano', qty: 1 }],
};

function deductionsFor(productId: string, price: number): Deduction[] {
  const rule = STOCK_RULES[productId];
  if (rule) return rule; // explicit rules win, even for per-gram items
  if (price <= 0) return []; // other per-gram items never touch the sheet
  const link = INVENTORY_LINK[productId];
  return link ? [{ inventoryId: link, qty: 1 }] : [];
}

const BASE_PRODUCTS: PosProduct[] = [
  ...MENU_ITEMS.filter((m) => !SPLIT_IDS.has(m.id)).map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    price: m.price,
    variablePrice: m.price <= 0,
    gramRate: m.gramRate,
    inventoryId: deductionsFor(m.id, m.price)[0]?.inventoryId,
    deductions: deductionsFor(m.id, m.price),
  })),
  ...SOFTDRINK_EXTRAS,
];

// One tile that asks for the size, then sells the real size item (own price + stock rule).
const SIZE_GROUPS: { id: string; name: string; sizes: { id: string; label: string }[] }[] = [
  {
    id: 'pampano',
    name: 'Pampano',
    sizes: [
      { id: 'pampano-reg', label: 'Regular' },
      { id: 'pampano-med', label: 'Medium' },
      { id: 'pampano-large', label: 'Large' },
    ],
  },
];

function buildPosProducts(): PosProduct[] {
  const hidden = new Set(SIZE_GROUPS.flatMap((g) => g.sizes.map((s) => s.id)));
  const out: PosProduct[] = [];
  const placed = new Set<string>();
  BASE_PRODUCTS.forEach((p) => {
    if (!hidden.has(p.id)) {
      out.push(p);
      return;
    }
    const group = SIZE_GROUPS.find((g) => g.sizes.some((s) => s.id === p.id));
    if (!group || placed.has(group.id)) return;
    placed.add(group.id);
    const sizes = group.sizes.map((s) => ({
      label: s.label,
      product: BASE_PRODUCTS.find((b) => b.id === s.id) as PosProduct,
    }));
    out.push({
      id: group.id,
      name: group.name,
      category: p.category,
      price: Math.min(...sizes.map((s) => s.product.price)),
      variablePrice: false,
      sizes,
    });
  });
  return out;
}

export const POS_PRODUCTS: PosProduct[] = buildPosProducts();

export const POS_LINKS = INVENTORY_LINK;

// Where a menu item's STOCK lives on the Inventory Sheet. Used by Opening Stock
// (Beginning) and Production (Deliveries). Items with no stock row return undefined.
const STOCK_ROW_OVERRIDE: Record<string, string | null> = {
  'grilled-malasugi-rice': 'grilled-malasugi-blue-marlin',
  'spicy-fish-tinola-rice': 'spicy-fish-tinola',
  'bam-i': null, // made from Sotanghon + Canton, has no stock of its own
  // chicken dishes are made from Dressed Chicken, they have no stock row of their own
  'buttered-chicken-whole': null,
  'buttered-chicken-half': null,
  'chicken-adobo': null,
  'fried-chicken-whole': null,
  'fried-chicken-half': null,
  'lutong-bahay-whole': null,
  'lutong-bahay-half': null,
  'crispy-pata-reg': 'crispy-pata',
  'crispy-pata-large': 'crispy-pata',
  'crispy-pata-xl': 'crispy-pata',
  'crispy-ulo-reg': 'crispy-ulo',
  'crispy-ulo-large': 'crispy-ulo',
  'crispy-ulo-xl': 'crispy-ulo',
  'beef-linaga-rice': 'beef-nilaga',
  'sinigang-pasayan': 'garlic-shrimp',
  'pata-nilaga': 'pork-nilaga',
};

export function stockRowFor(menuId: string): string | undefined {
  if (menuId in STOCK_ROW_OVERRIDE) return STOCK_ROW_OVERRIDE[menuId] ?? undefined;
  return INVENTORY_LINK[menuId];
}

/** Finds any product by id - also the size items (e.g. pampano-reg) that are grouped on the POS screen. */
export function findPosProduct(id: string): PosProduct | undefined {
  return BASE_PRODUCTS.find((p) => p.id === id);
}
