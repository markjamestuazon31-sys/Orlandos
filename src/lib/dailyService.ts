import { ref, get, set, update, push, onValue, off } from 'firebase/database';
import { db } from './firebase';
import type { DailyRecord, SaleEntry, StaffMember, StockEntry, DashboardStats } from '../types';
import { format } from 'date-fns';
import { MENU_ITEMS } from './menu';
import { computeEnding, LOW_STOCK_LIMIT } from './inventoryService';
import { endShift } from './shiftReport';
import { ALL_INVENTORY_ITEMS } from './inventoryItems';
import { stockRowFor } from './posMenu';

export function getTodayDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function getDailyRef(date: string) {
  return ref(db, `daily/${date}`);
}

export async function getDailyRecord(date: string): Promise<DailyRecord | null> {
  const snapshot = await get(getDailyRef(date));
  if (snapshot.exists()) {
    return snapshot.val() as DailyRecord;
  }
  return null;
}

export async function ensureDailyRecord(date: string): Promise<DailyRecord> {
  const existing = await getDailyRecord(date);
  if (existing) return existing;

  const newRecord: DailyRecord = {
    date,
    openingStock: {},
    production: {},
    sales: [],
    staff: [],
    closed: false,
  };
  await set(getDailyRef(date), newRecord);
  return newRecord;
}

export async function saveOpeningStock(date: string, stock: StockEntry): Promise<void> {
  await update(getDailyRef(date), { openingStock: stock });
}

export async function saveProduction(date: string, production: StockEntry): Promise<void> {
  await update(getDailyRef(date), { production });
}

export async function addSale(date: string, sale: Omit<SaleEntry, 'id'>): Promise<string> {
  const salesRef = ref(db, `daily/${date}/sales`);
  const newRef = push(salesRef);
  const fullSale: SaleEntry = { ...sale, id: newRef.key! };
  await set(newRef, fullSale);
  return newRef.key!;
}

export async function removeSale(date: string, saleId: string): Promise<void> {
  await set(ref(db, `daily/${date}/sales/${saleId}`), null);
}

export async function saveStaff(date: string, staff: StaffMember[]): Promise<void> {
  await update(getDailyRef(date), { staff });
}

export async function closeDay(date: string, notes?: string, closedBy?: string): Promise<void> {
  const record = await getDailyRecord(date);
  if (!record) return;

  const salesList = normalizeSales(record.sales);
  const totalSalesAmount = salesList.reduce((sum, s) => sum + s.total, 0);
  const totalItemsSold = salesList.reduce((sum, s) => sum + s.quantity, 0);

  await update(getDailyRef(date), {
    closed: true,
    closedAt: Date.now(),
    notes: notes || '',
    totalSalesAmount,
    totalItemsSold,
  });

  // Ends the shift: saves the paper-style inventory form AND
  // carries today's closing stock to tomorrow's Beginning.
  await endShift(date, closedBy ?? '');
}

export function subscribeToDaily(
  date: string,
  callback: (record: DailyRecord | null) => void
): () => void {
  const dailyRef = getDailyRef(date);
  const listener = onValue(dailyRef, (snapshot) => {
    if (snapshot.exists()) {
      callback(snapshot.val() as DailyRecord);
    } else {
      callback(null);
    }
  });
  return () => off(dailyRef, 'value', listener);
}

function normalizeSales(sales: any): SaleEntry[] {
  if (!sales) return [];
  if (Array.isArray(sales)) return sales.filter(Boolean);
  return Object.values(sales).filter(Boolean) as SaleEntry[];
}

export function calculateRemaining(
  opening: StockEntry,
  production: StockEntry,
  sales: SaleEntry[] | Record<string, SaleEntry>
): StockEntry {
  const remaining: StockEntry = { ...opening };
  const salesList = normalizeSales(sales);

  // Add production
  Object.entries(production || {}).forEach(([id, qty]) => {
    remaining[id] = (remaining[id] || 0) + qty;
  });

  // Subtract sales
  salesList.forEach((sale) => {
    remaining[sale.itemId] = (remaining[sale.itemId] || 0) - sale.quantity;
  });

  return remaining;
}

/** Remaining stock straight from the Inventory Sheet (Ending of every main row that has numbers). */
export function remainingFromInventory(record: DailyRecord | null): { id: string; name: string; qty: number }[] {
  const inv = record?.inventory ?? {};
  const rows: { id: string; name: string; qty: number }[] = [];
  ALL_INVENTORY_ITEMS.forEach((item) => {
    if (item.parentId) return; // indented rows are only a tally
    const ending = computeEnding(item, inv);
    if (ending !== null) rows.push({ id: item.id, name: item.name, qty: ending });
  });
  return rows;
}

export function computeDashboardStats(record: DailyRecord | null): DashboardStats {
  if (!record) {
    return {
      totalSales: 0,
      totalItems: 0,
      topItems: [],
      lowStock: [],
      staffCount: 0,
    };
  }

  const sales = normalizeSales(record.sales);
  const totalSales = sales.reduce((sum, s) => sum + s.total, 0);
  const totalItems = sales.reduce((sum, s) => sum + s.quantity, 0);

  // Aggregate by item
  const itemMap: Record<string, { name: string; qty: number; amount: number }> = {};
  sales.forEach((s) => {
    if (!itemMap[s.itemId]) {
      itemMap[s.itemId] = { name: s.itemName, qty: 0, amount: 0 };
    }
    itemMap[s.itemId].qty += s.quantity;
    itemMap[s.itemId].amount += s.total;
  });

  const topItems = Object.values(itemMap)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  // Low stock now comes from the Inventory Sheet (Ending), so it follows every POS order.
  const lowStock = remainingFromInventory(record)
    .filter((r) => r.qty < LOW_STOCK_LIMIT)
    .sort((a, b) => a.qty - b.qty) // the lowest first
    .map((r) => ({ name: r.name, remaining: r.qty }))
    .slice(0, 20);

  return {
    totalSales,
    totalItems,
    topItems,
    lowStock,
    staffCount: (record.staff || []).length,
  };
}

export function getRecommendations(record: DailyRecord | null): string[] {
  if (!record) return ['Start by recording opening stock for today.'];

  const recommendations: string[] = [];
  const stats = computeDashboardStats(record);
  const sheet = remainingFromInventory(record);
  const endingByRow: Record<string, number> = {};
  sheet.forEach((r) => {
    endingByRow[r.id] = r.qty;
  });

  // Low stock
  if (stats.lowStock.length > 0) {
    recommendations.push(
      `Low stock alert: ${stats.lowStock.map((i) => `${i.name} (${i.remaining} left)`).join(', ')}. Consider cooking more.`
    );
  }

  // Top sellers
  if (stats.topItems.length > 0) {
    const top = stats.topItems[0];
    recommendations.push(
      `Top seller today: ${top.name} (${top.qty} sold). Prepare extra for tomorrow.`
    );
  }

  // No production recorded
  if (Object.keys(record.production || {}).length === 0 && stats.totalItems > 0) {
    recommendations.push('You have sales but no production recorded. Please log what was cooked.');
  }

  // No opening stock
  const hasBeginning = Object.values(record.inventory || {}).some((l) => l?.beginning !== undefined);
  if (!hasBeginning && Object.keys(record.openingStock || {}).length === 0) {
    recommendations.push('No opening stock recorded. Input beginning inventory for accurate remaining stock.');
  }

  // High sales items with low remaining
  stats.topItems.forEach((item) => {
    const menuItem = MENU_ITEMS.find((m) => m.name === item.name);
    const rowId = menuItem ? stockRowFor(menuItem.id) : undefined;
    if (menuItem && rowId && endingByRow[rowId] !== undefined && endingByRow[rowId] < 3) {
      recommendations.push(
        `${item.name} is selling fast and almost out. Restock or cook more immediately.`
      );
    }
  });

  if (recommendations.length === 0) {
    recommendations.push('Everything looks good. Keep tracking sales and production accurately.');
  }

  return recommendations;
}
