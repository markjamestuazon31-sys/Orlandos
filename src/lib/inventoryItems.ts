// Item list copied from the Orlando's Grill paper inventory form
// (Series No. 012024-1574). Section and row order match the paper.
//
// Rows that are indented on the paper (e.g. "CRISPY PATA - REG") are variants
// of the row above them. They are modelled as `subs`: you only record their
// Sales, and the parent row's Sales is the total of its variants.

export interface InventoryItem {
  id: string;
  name: string;
  parentId?: string;
  childIds?: string[];
}

export interface InventorySection {
  title: string;
  items: InventoryItem[];
}

type Def = string | { id: string; name: string } | { name: string; subs: string[] };

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function buildSection(title: string, defs: Def[]): InventorySection {
  const items: InventoryItem[] = [];
  defs.forEach((d) => {
    if (typeof d === 'string') {
      items.push({ id: slug(d), name: d });
      return;
    }
    if (!('subs' in d)) {
      // Row with a fixed id (the name on the form can change without breaking saved data / POS links).
      items.push({ id: d.id, name: d.name });
      return;
    }
    const parentId = slug(d.name);
    const childIds = d.subs.map((s) => slug(s));
    items.push({ id: parentId, name: d.name, childIds });
    d.subs.forEach((s) => items.push({ id: slug(s), name: s, parentId }));
  });
  return { title, items };
}

// SECTION ORDER = the order of the paper form, page by page:
//   Page 1: Softdrinks, Beer, Liquor, Beverages, Beef, Chicken
//   Page 2: Pork, Seafoods, Silog, Pancit
export const INVENTORY_SECTIONS: InventorySection[] = [
  buildSection('Softdrinks', [
    'Coke 1.5',
    'Coke Mismo',
    'Coke in Can',
    'Royal 1.5',
    'Royal Mismo',
    'Sprite 1.5',
    'Sprite Mismo',
  ]),
  buildSection('Beer', [
    'Cali',
    'Pale Pilsen',
    'Premium Malt',
    'Premium Malt in Can',
    'Red Horse 1L (Super)',
    'Red Horse 1L',
    'RH Stallion',
    'San Mig Apple',
    'San Mig Free',
    'San Mig Light 1L',
    'San Mig Light',
    'San Mig Negra',
    'San Mig Superdry',
    'San Mig Superdry in Can',
  ]),
  buildSection('Liquor', ['Ambrusco', 'Fundador', 'GSM Mojito', 'Primera']),
  buildSection('Beverages', [
    'N.S Mineral Water 1L',
    'N.S Mineral Water 500ML',
    'N.S Mineral Water 350ML',
    'Cucumber Tea Pack',
    'Iced Tea Pack',
    'Calamansi Juice Pitcher',
    'Calamansi Juice',
    'Cucumber Tea Glass',
    'Cucumber Tea Pitcher',
    'Iced Tea Glass',
    'Iced Tea Pitcher',
    'Coffee',
  ]),
  buildSection('Beef', [
    // These two paper rows now hold the snacks (they used to be Beef Ampalaya / Beef Balbacua).
    // ids stay 'cheese-stick' / 'french-fries' so the POS links and saved data keep working.
    { id: 'cheese-stick', name: 'Cheese Sticks' },
    { id: 'french-fries', name: 'French Fries' },
    { id: 'dynamite', name: 'Dynamite' },
    'Beef Brisket',
    { name: 'Beef Nilaga', subs: ['Beef Nilaga with Rice'] },
    'Beef Steak',
    'Bulalo King',
    'Caldereta',
  ]),
  buildSection('Chicken', [
    'Chicken Inasal',
    'Buttered Chicken Whole',
    'Buttered Chicken Half',
    'Chicken Adobo',
    'Fried Chicken Whole',
    'Fried Chicken Half',
    'Lutong Bahay',
    'Dressed Chicken',
  ]),
  buildSection('Pork', [
    'Pork Ampalaya',
    { name: 'Crispy Pata', subs: ['Crispy Pata - Reg', 'Crispy Pata - Large'] },
    { name: 'Crispy Ulo', subs: ['Crispy Ulo - Reg', 'Crispy Ulo - Large', 'Crispy Ulo - XL'] },
    'Fried Ribs',
    'Fried Tungol',
    'Lechon Kawali',
    'Lumpia Shanghai',
    'Pork Nilaga',
    'Pork Humba',
    'Pork Inasal',
    'Pork Dinuguan',
    { name: 'Pork Sisig', subs: ['P. Sisig w/Rice'] },
    'Pork Sweet and Sour',
  ]),
  buildSection('Seafoods', [
    'Adobong Pusit',
    'Belly Malasugi',
    'Belly Tuna',
    'Binga Kinilaw',
    'Calamares',
    { name: 'Fish Kinilaw', subs: ['Fish Kinilaw w/Gata'] },
    'Garlic Shrimp',
    {
      name: 'Grilled Malasugi/Blue Marlin',
      subs: ['Grilled Malasugi w/Rice', '2 PC Grilled Malasugi'],
    },
    'Grilled Squid',
    'Grilled Whole Fish',
    'Kinilaw na Scallops',
    'Kinilaw na Goso',
    'Kuiking',
    {
      name: 'Lapu-Lapu',
      subs: ['Lapu-Lapu - Small', 'Lapu-Lapu - Medium', 'Lapu-Lapu - Large', 'Lapu-Lapu - XL'],
    },
    'Pampano',
    'Sinigang na Pasayan',
    {
      name: 'Spicy Fish Tinola',
      subs: ['1 PC Fish Tinola', '2 PC Fish Tinola', 'Fish Tinola w/Rice'],
    },
    'Panga',
    'Ugat',
  ]),
  buildSection('Silog', ['Longsilog', 'Spamsilog', 'Tapsilog']),
  buildSection('Pancit', ['Bihon', 'Canton', 'Miki', 'Sotanghon', 'Bam-i', 'Lomi', 'Sotanghon Pack']),
];

/** Starting stock for newly added rows. Used once, when a row has no history yet. */
export const INITIAL_STOCK: Record<string, number> = {
  dynamite: 5,
};

export const ALL_INVENTORY_ITEMS: InventoryItem[] = INVENTORY_SECTIONS.flatMap((s) => s.items);

export const INVENTORY_ITEM_BY_ID: Record<string, InventoryItem> = Object.fromEntries(
  ALL_INVENTORY_ITEMS.map((i) => [i.id, i])
);

/** The paper form is 2 pages. The sheet / printed form starts page 2 at this section. */
export const PAGE_2_STARTS_AT = 'Pork';
