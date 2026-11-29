import { ref, get, update } from 'firebase/database';
import { db } from './firebase';
import type { InventoryMap } from '../types';
import { INVENTORY_SECTIONS } from './inventoryItems';
import { carryToNextDay, computeEnding } from './inventoryService';

// ---------------------------------------------------------------------------
// SHIFT END FORM
// When the shift ends, a snapshot of the Inventory Sheet is saved under
// daily/<date>/shiftReport and shown as the same form as the paper
// (Beginning / Deliveries / Sales / Pullout / Ending / Actual Count),
// in the same order: page 1 = Softdrinks...Chicken, page 2 = Pork...Pancit.
// ---------------------------------------------------------------------------

export interface ShiftSnapshot {
  endedAt: number;
  endedBy: string;
  carried: number; // rows carried to tomorrow's Beginning
  inventory: InventoryMap; // frozen copy of the sheet at the moment the shift ended
}

export interface ShiftFormRow {
  id: string;
  name: string;
  isSub: boolean; // indented row on the paper
  beginning?: number;
  deliveries?: number;
  sales?: number;
  pullout?: number;
  ending: number | null;
  actual?: number;
}

export interface ShiftFormSection {
  title: string;
  rows: ShiftFormRow[];
}

/** Every row of the paper form, in paper order, with its numbers. */
export function buildShiftForm(inv: InventoryMap): ShiftFormSection[] {
  return INVENTORY_SECTIONS.map((section) => ({
    title: section.title,
    rows: section.items.map((item) => {
      const line = inv[item.id] ?? {};
      return {
        id: item.id,
        name: item.name,
        isSub: !!item.parentId,
        beginning: line.beginning,
        deliveries: line.deliveries,
        sales: line.sales,
        pullout: line.pullout,
        ending: computeEnding(item, inv),
        actual: line.actual,
      };
    }),
  }));
}

/**
 * END OF SHIFT (one call does everything):
 *  1. saves a snapshot of today's sheet -> daily/<date>/shiftReport (the form)
 *  2. carries today's closing stock to tomorrow's Beginning
 * Returns the snapshot so the screen can show the form right away.
 */
export async function endShift(date: string, endedBy: string): Promise<ShiftSnapshot> {
  const snap = await get(ref(db, `daily/${date}/inventory`));
  const inventory = snap.exists() ? (snap.val() as InventoryMap) : {};

  const carried = await carryToNextDay(date);

  const snapshot: ShiftSnapshot = {
    endedAt: Date.now(),
    endedBy: endedBy || '',
    carried,
    inventory,
  };
  // RealtimeDatabase rejects `undefined`, so make sure nothing undefined goes in.
  const clean = JSON.parse(JSON.stringify(snapshot)) as ShiftSnapshot;
  await update(ref(db), { [`daily/${date}/shiftReport`]: clean });
  return snapshot;
}

/** The saved form of a past shift (null if the shift was never ended). */
export async function getShiftSnapshot(date: string): Promise<ShiftSnapshot | null> {
  const snap = await get(ref(db, `daily/${date}/shiftReport`));
  if (!snap.exists()) return null;
  const v = snap.val() as ShiftSnapshot;
  return { ...v, inventory: v.inventory ?? {} };
}
