import { ref, set, get, update, increment } from 'firebase/database';
import { format, parseISO, addDays, subDays } from 'date-fns';
import { db } from './firebase';
import type { InventoryLine, InventoryMap } from '../types';
import { INVENTORY_ITEM_BY_ID, INITIAL_STOCK } from './inventoryItems';
import type { InventoryItem } from './inventoryItems';

export type InventoryField = keyof InventoryLine;

/** Save one row of the sheet. Empty rows are removed from the database. */
export async function saveInventoryLine(
  date: string,
  itemId: string,
  line: InventoryLine
): Promise<void> {
  const clean: InventoryLine = {};
  (Object.keys(line) as InventoryField[]).forEach((k) => {
    const v = line[k];
    if (typeof v === 'number' && !Number.isNaN(v)) clean[k] = v;
  });
  const hasData = Object.keys(clean).length > 0;
  await set(ref(db, `daily/${date}/inventory/${itemId}`), hasData ? clean : null);
}

/** Save ONE cell. Safer than saving the whole row, because the POS may have
 *  added to the Sales cell while this page was open. */
export async function saveInventoryField(
  date: string,
  itemId: string,
  field: InventoryField,
  value: number | undefined
): Promise<void> {
  const v = typeof value === 'number' && !Number.isNaN(value) ? value : null;
  await set(ref(db, `daily/${date}/inventory/${itemId}/${field}`), v);
}

/** Every row on the form (including the indented ones) is counted on its own. */
export function totalSales(item: InventoryItem, map: InventoryMap): number {
  return map[item.id]?.sales ?? 0;
}

/** Ending = Beginning + Deliveries - Sales - Pullout. Null when nothing is entered yet. */
export function computeEnding(item: InventoryItem, map: InventoryMap): number | null {
  const line = map[item.id] ?? {};
  const sales = totalSales(item, map);
  const touched =
    line.beginning !== undefined ||
    line.deliveries !== undefined ||
    line.pullout !== undefined ||
    sales > 0;
  if (!touched) return null;
  return (line.beginning ?? 0) + (line.deliveries ?? 0) - sales - (line.pullout ?? 0);
}

/** Actual Count - Ending. 0 = tally matches. Negative = missing stock. */
export function computeVariance(item: InventoryItem, map: InventoryMap): number | null {
  const actual = map[item.id]?.actual;
  const ending = computeEnding(item, map);
  if (actual === undefined || ending === null) return null;
  return actual - ending;
}

/** Tomorrow's Beginning = yesterday's Actual Count (or its Ending if no count was made). */
export function carryOverBeginning(prev: InventoryMap): Record<string, number> {
  const out: Record<string, number> = {};
  Object.keys(prev).forEach((id) => {
    const item = INVENTORY_ITEM_BY_ID[id];
    if (!item) return;
    const value = prev[id]?.actual ?? computeEnding(item, prev);
    if (value !== null && value !== undefined) out[id] = value;
  });
  // Rows with a starting stock that have no history yet begin with that stock.
  Object.entries(INITIAL_STOCK).forEach(([id, qty]) => {
    if (!(id in prev) && !(id in out)) out[id] = qty;
  });
  return out;
}

const dayAfter = (date: string) => format(addDays(parseISO(date), 1), 'yyyy-MM-dd');
const dayBefore = (date: string, n = 1) => format(subDays(parseISO(date), n), 'yyyy-MM-dd');

async function readInventory(date: string): Promise<InventoryMap> {
  const snap = await get(ref(db, `daily/${date}/inventory`));
  return snap.exists() ? (snap.val() as InventoryMap) : {};
}

/**
 * END OF SHIFT: today's closing stock (Actual Count, or Ending if no count was made)
 * becomes tomorrow's Beginning. Overwrites tomorrow's Beginning on purpose - the
 * latest shift end is the truth. Returns how many rows were carried.
 */
export async function carryToNextDay(date: string): Promise<number> {
  const today = await readInventory(date);
  const carried = carryOverBeginning(today);
  const ids = Object.keys(carried);

  const next = dayAfter(date);
  const updates: Record<string, unknown> = {};
  // The Inventory Folders page shows this day as "Shift ended".
  updates[`daily/${date}/shiftEndedAt`] = Date.now();

  // If the next shift was already verified (and maybe already selling), never overwrite it.
  const verifiedSnap = await get(ref(db, `daily/${next}/openingVerified`));
  const alreadyVerified = verifiedSnap.exists() && verifiedSnap.val() === true;

  if (!alreadyVerified) {
    ids.forEach((id) => {
      updates[`daily/${next}/inventory/${id}/beginning`] = carried[id];
      updates[`daily/${next}/inventory/${id}/carried`] = carried[id];
    });
    if (ids.length > 0) {
      updates[`daily/${next}/date`] = next;
      // New record: the opening stock must be checked before the first sale.
      updates[`daily/${next}/openingVerified`] = false;
      updates[`daily/${next}/openingVerifiedBy`] = null;
      updates[`daily/${next}/openingVerifiedAt`] = null;
    }
  }
  await update(ref(db), updates);
  return alreadyVerified ? 0 : ids.length;
}

/**
 * Safety net: if a day has no Beginning numbers yet (shift was never ended),
 * pull them from the most recent earlier day (looks back up to 7 days).
 * Only fills Beginning cells that are still empty. Returns rows filled.
 */
export async function ensureBeginning(date: string): Promise<number> {
  const current = await readInventory(date);
  if (Object.values(current).some((l) => l?.beginning !== undefined)) return 0;

  for (let i = 1; i <= 7; i++) {
    const prev = await readInventory(dayBefore(date, i));
    if (Object.keys(prev).length === 0) continue;
    const carried = carryOverBeginning(prev);
    const updates: Record<string, unknown> = {};
    Object.keys(carried).forEach((id) => {
      updates[`daily/${date}/inventory/${id}/beginning`] = carried[id];
      updates[`daily/${date}/inventory/${id}/carried`] = carried[id];
    });
    const rows = Object.keys(updates).length / 2;
    if (rows === 0) return 0;
    updates[`daily/${date}/openingVerified`] = false;
    await update(ref(db), updates);
    return rows;
  }
  return 0;
}

/** True when Beginning was carried over from the last shift and nobody has checked it yet. */
export async function needsOpeningCheck(date: string): Promise<boolean> {
  const snap = await get(ref(db, `daily/${date}/openingVerified`));
  return snap.exists() && snap.val() === false;
}

export class OpeningNotVerifiedError extends Error {
  constructor() {
    super('Verify the opening stock first (Opening Stock page) before making sales.');
    this.name = 'OpeningNotVerifiedError';
  }
}

/** Used by the manual "copy yesterday" button: carried numbers must be checked again. */
export async function flagOpeningUnverified(date: string): Promise<void> {
  await update(ref(db), {
    [`daily/${date}/openingVerified`]: false,
    [`daily/${date}/openingVerifiedBy`]: null,
    [`daily/${date}/openingVerifiedAt`]: null,
  });
}

/** How many rows differ between what was carried over and what was counted. */
export function openingDifferences(map: InventoryMap): number {
  return Object.values(map).filter(
    (l) => l && l.carried !== undefined && (l.beginning ?? 0) !== l.carried
  ).length;
}

/**
 * VERIFY OPENING STOCK: the person counted the shelf and confirms the Beginning numbers
 * (changed where the count was different). Unlocks the POS for this shift.
 */
export async function verifyOpening(date: string, map: InventoryMap, by: string): Promise<void> {
  const updates: Record<string, unknown> = {};
  Object.keys(INVENTORY_ITEM_BY_ID).forEach((id) => {
    const v = map[id]?.beginning;
    updates[`daily/${date}/inventory/${id}/beginning`] =
      typeof v === 'number' && !Number.isNaN(v) ? v : null;
  });
  updates[`daily/${date}/openingVerified`] = true;
  updates[`daily/${date}/openingVerifiedBy`] = by || '';
  updates[`daily/${date}/openingVerifiedAt`] = Date.now();
  await update(ref(db), updates);
}

/** Opening Stock page: write every Beginning cell in one atomic update. */
export async function saveBeginnings(date: string, map: InventoryMap): Promise<void> {
  const updates: Record<string, unknown> = {};
  Object.keys(INVENTORY_ITEM_BY_ID).forEach((id) => {
    const v = map[id]?.beginning;
    updates[`daily/${date}/inventory/${id}/beginning`] =
      typeof v === 'number' && !Number.isNaN(v) ? v : null;
  });
  await update(ref(db), updates);
}

/**
 * Production -> Inventory Sheet. Adds the produced quantity to the row's Deliveries
 * and logs it under daily/<date>/production so it can be shown and undone.
 */
export async function addProduction(
  date: string,
  menuId: string,
  rowId: string | undefined,
  qty: number
): Promise<void> {
  const updates: Record<string, unknown> = {};
  updates[`daily/${date}/production/${menuId}`] = increment(qty);
  if (rowId) updates[`daily/${date}/inventory/${rowId}/deliveries`] = increment(qty);
  await update(ref(db), updates);
}

/** Undo one production entry: gives the Deliveries back and removes the log line. */
export async function removeProduction(
  date: string,
  menuId: string,
  rowId: string | undefined,
  qty: number
): Promise<void> {
  const updates: Record<string, unknown> = {};
  updates[`daily/${date}/production/${menuId}`] = null;
  if (rowId) updates[`daily/${date}/inventory/${rowId}/deliveries`] = increment(-qty);
  await update(ref(db), updates);
}

export interface InventoryDay {
  date: string; // YYYY-MM-DD
  items: number; // rows that have any number on the sheet
  shiftEndedAt?: number;
}

/**
 * Lists the days that have an inventory sheet, newest first, looking back `count`
 * days from `fromDate` (inclusive). Used by the Inventory Folders page.
 */
export async function listInventoryDays(fromDate: string, count: number): Promise<InventoryDay[]> {
  const dates = Array.from({ length: count }, (_, i) => dayBefore(fromDate, i));
  const results = await Promise.all(
    dates.map(async (date) => {
      const [invSnap, endSnap] = await Promise.all([
        get(ref(db, `daily/${date}/inventory`)),
        get(ref(db, `daily/${date}/shiftEndedAt`)),
      ]);
      if (!invSnap.exists()) return null;
      const map = invSnap.val() as InventoryMap;
      const items = Object.values(map).filter((l) => l && Object.keys(l).length > 0).length;
      if (items === 0) return null;
      return {
        date,
        items,
        shiftEndedAt: endSnap.exists() ? (endSnap.val() as number) : undefined,
      } as InventoryDay;
    })
  );
  return results.filter((r): r is InventoryDay => r !== null);
}

/** Low Stock Alert: a row whose Ending is below this number is flagged everywhere. */
export const LOW_STOCK_LIMIT = 10;
