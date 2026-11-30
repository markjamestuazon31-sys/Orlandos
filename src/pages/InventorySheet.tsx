import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Search, Download, RefreshCw } from 'lucide-react';
import { format, parseISO, subDays } from 'date-fns';
import { ensureDailyRecord, getDailyRecord, getTodayDate } from '../lib/dailyService';
import { INVENTORY_SECTIONS, ALL_INVENTORY_ITEMS, INVENTORY_ITEM_BY_ID } from '../lib/inventoryItems';
import type { InventoryItem } from '../lib/inventoryItems';
import {
  saveInventoryField,
  computeEnding,
  computeVariance,
  carryOverBeginning,
  ensureBeginning,
  LOW_STOCK_LIMIT,
} from '../lib/inventoryService';
import type { InventoryField } from '../lib/inventoryService';
import type { InventoryMap } from '../types';

interface NumCellProps {
  value: number | undefined;
  onChange: (raw: string) => void;
  onBlur: () => void;
}

// Defined outside the page component so inputs keep focus while typing.
function NumCell({ value, onChange, onBlur }: NumCellProps) {
  return (
    <input
      type="number"
      inputMode="decimal"
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      className="w-20 px-2 py-1 bg-slate-900 border border-slate-700 rounded-md text-right text-sm text-white focus:outline-none focus:ring-2 focus:ring-orange-500/50"
    />
  );
}

export default function InventorySheet() {
  const [date, setDate] = useState(getTodayDate());
  const [inv, setInv] = useState<InventoryMap>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMessage('');
    ensureDailyRecord(date)
      .then(async (rec) => {
        // Beginning fills itself from the last closed shift when it's still empty.
        let filled = 0;
        try {
          filled = await ensureBeginning(date);
        } catch {
          // ignore - manual button still works
        }
        if (filled > 0) rec = (await getDailyRecord(date)) ?? rec;
        if (cancelled) return;
        if (filled > 0) setMessage(`Beginning stock filled automatically from the last shift (${filled} items).`);
        setInv(rec.inventory ?? {});
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setMessage('Could not load the sheet. Check your Firebase connection.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, reloadKey]);

  const setField = (id: string, field: InventoryField, raw: string) => {
    setInv((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: raw === '' ? undefined : Number(raw) },
    }));
  };

  // Save a single cell when the user leaves it.
  const persist = async (id: string, field: InventoryField) => {
    try {
      await saveInventoryField(date, id, field, inv[id]?.[field]);
    } catch {
      setMessage('Save failed. Check your connection and try again.');
    }
  };

  const handleCarryOver = async () => {
    const prevDate = format(subDays(parseISO(date), 1), 'yyyy-MM-dd');
    const prev = await getDailyRecord(prevDate);
    if (!prev?.inventory) {
      setMessage(`No inventory sheet found for ${prevDate}.`);
      return;
    }
    if (!confirm(`Copy ${prevDate}'s Actual Count (or Ending) into today's Beginning?`)) return;

    const carried = carryOverBeginning(prev.inventory);
    const next: InventoryMap = { ...inv };
    for (const id of Object.keys(carried)) {
      next[id] = { ...next[id], beginning: carried[id] };
      await saveInventoryField(date, id, 'beginning', carried[id]);
    }
    setInv(next);
    setMessage(`Beginning stock copied from ${prevDate} (${Object.keys(carried).length} items).`);
  };

  const matches = (item: InventoryItem): boolean => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const parent = item.parentId ? INVENTORY_ITEM_BY_ID[item.parentId] : undefined;
    const kids = (item.childIds ?? []).map((id) => INVENTORY_ITEM_BY_ID[id]);
    return [item, parent, ...kids].some((i) => i && i.name.toLowerCase().includes(q));
  };

  const summary = useMemo(() => {
    const mainItems = ALL_INVENTORY_ITEMS;
    let counted = 0;
    let withVariance = 0;
    mainItems.forEach((i) => {
      if (inv[i.id]?.actual !== undefined) counted++;
      const v = computeVariance(i, inv);
      if (v !== null && v !== 0) withVariance++;
    });
    return { total: mainItems.length, counted, withVariance };
  }, [inv]);

  const th = 'px-2 py-2 text-xs font-semibold text-slate-400 text-right';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-orange-400" />
            Inventory Sheet
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Same layout as the paper form - every row, including the indented ones, has all the columns. Ending = Beginning + Deliveries − Sales − Pullout. POS sales fill in the Sales column automatically (press Refresh to see new ones).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="px-3 py-2 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          />
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-700 hover:bg-slate-600 text-white"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            onClick={handleCarryOver}
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-700 hover:bg-slate-600 text-white"
          >
            <Download className="w-4 h-4" />
            Copy yesterday&apos;s count to Beginning
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
        <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
          <p className="text-xs text-slate-500">Items</p>
          <p className="text-xl font-bold text-white">{summary.total}</p>
        </div>
        <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
          <p className="text-xs text-slate-500">Actual counted</p>
          <p className="text-xl font-bold text-white">{summary.counted}</p>
        </div>
        <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
          <p className="text-xs text-slate-500">With variance</p>
          <p className={`text-xl font-bold ${summary.withVariance > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
            {summary.withVariance}
          </p>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          type="text"
          placeholder="Search items..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
        />
      </div>

      {message && (
        <p className="text-sm text-orange-300 bg-orange-500/10 border border-orange-500/30 rounded-xl px-4 py-2">
          {message}
        </p>
      )}

      {loading ? (
        <p className="text-slate-400">Loading sheet...</p>
      ) : (
        INVENTORY_SECTIONS.map((section) => {
          const rows = section.items.filter(matches);
          if (rows.length === 0) return null;
          return (
            <div
              key={section.title}
              className="rounded-2xl border border-slate-700/60 bg-slate-800/40 overflow-x-auto"
            >
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="bg-slate-700/40">
                    <th className="sticky left-0 z-10 bg-slate-700 min-w-[9.5rem] px-4 py-2 text-left text-xs font-bold uppercase tracking-wide text-orange-400">
                      {section.title}
                    </th>
                    <th className={th}>Beginning</th>
                    <th className={th}>Deliveries</th>
                    <th className={th}>Sales</th>
                    <th className={th}>Pullout</th>
                    <th className={th}>Ending</th>
                    <th className={th}>Actual Count</th>
                    <th className={th}>Variance</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => {
                    const line = inv[item.id] ?? {};
                    const isSub = !!item.parentId;
                    const ending = computeEnding(item, inv);
                    const variance = computeVariance(item, inv);
                    const save = (field: InventoryField) => () => persist(item.id, field);

                    return (
                      <tr key={item.id} className="border-t border-slate-700/40">
                        <td
                          className={`sticky left-0 z-10 bg-slate-800 min-w-[9.5rem] py-1.5 pr-2 ${
                            isSub ? 'pl-8 text-xs text-slate-400' : 'pl-4 font-medium text-white'
                          }`}
                        >
                          {item.name}
                        </td>

                        <td className="px-2 py-1 text-right">
                          <NumCell
                            value={line.beginning}
                            onChange={(v) => setField(item.id, 'beginning', v)}
                            onBlur={save('beginning')}
                          />
                        </td>
                        <td className="px-2 py-1 text-right">
                          <NumCell
                            value={line.deliveries}
                            onChange={(v) => setField(item.id, 'deliveries', v)}
                            onBlur={save('deliveries')}
                          />
                        </td>
                        <td className="px-2 py-1 text-right">
                          <NumCell
                            value={line.sales}
                            onChange={(v) => setField(item.id, 'sales', v)}
                            onBlur={save('sales')}
                          />
                        </td>
                        <td className="px-2 py-1 text-right">
                          <NumCell
                            value={line.pullout}
                            onChange={(v) => setField(item.id, 'pullout', v)}
                            onBlur={save('pullout')}
                          />
                        </td>
                        <td
                          className={`px-2 py-1 text-right font-semibold ${
                            ending !== null && ending < LOW_STOCK_LIMIT && !isSub
                              ? 'text-red-400'
                              : 'text-orange-300'
                          }`}
                          title={ending !== null && ending < LOW_STOCK_LIMIT && !isSub ? 'Low stock' : undefined}
                        >
                          {ending ?? ''}
                        </td>
                        <td className="px-2 py-1 text-right">
                          <NumCell
                            value={line.actual}
                            onChange={(v) => setField(item.id, 'actual', v)}
                            onBlur={save('actual')}
                          />
                        </td>
                        <td
                          className={`px-2 py-1 text-right font-semibold ${
                            variance === null
                              ? 'text-slate-600'
                              : variance === 0
                              ? 'text-emerald-400'
                              : 'text-red-400'
                          }`}
                        >
                          {variance === null ? '' : variance > 0 ? `+${variance}` : variance}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })
      )}
    </div>
  );
}
