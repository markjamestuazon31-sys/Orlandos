import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Search, Download, RefreshCw, ShieldAlert, CheckCircle2, Lock } from 'lucide-react';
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
  flagOpeningUnverified,
  LOW_STOCK_LIMIT,
} from '../lib/inventoryService';
import type { InventoryField } from '../lib/inventoryService';
import { useAuth } from '../lib/authContext';
import type { DailyRecord, InventoryMap } from '../types';

// Whole numbers stay whole, halves show as 0.5, no floating-point noise.
const fmt = (n: number | null | undefined): string =>
  n === null || n === undefined ? '' : String(Math.round(n * 100) / 100);

interface NumCellProps {
  value: number | undefined;
  onChange: (raw: string) => void;
  onBlur: () => void;
  readOnly?: boolean;
  warn?: boolean;
  title?: string;
}

// Defined outside the page component so inputs keep focus while typing.
// Looks like a plain paper cell: no box until you click it.
function NumCell({ value, onChange, onBlur, readOnly, warn, title }: NumCellProps) {
  return (
    <input
      type="number"
      inputMode="decimal"
      value={value ?? ''}
      readOnly={readOnly}
      title={title}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      className={`w-full h-full min-h-[26px] px-1 bg-transparent text-center text-[13px] text-black
        focus:outline-none focus:bg-amber-50 focus:ring-2 focus:ring-inset focus:ring-blue-400
        [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none
        ${readOnly ? 'cursor-not-allowed text-slate-500' : ''} ${warn ? 'bg-red-100' : ''}`}
    />
  );
}

export default function InventorySheet() {
  const { user } = useAuth();
  const preparedBy = user?.email?.split('@')[0] ?? '';
  const [date, setDate] = useState(getTodayDate());
  const [inv, setInv] = useState<InventoryMap>({});
  const [meta, setMeta] = useState<Pick<DailyRecord, 'openingVerified' | 'openingVerifiedBy' | 'shiftEndedAt'>>({});
  const [countedBy, setCountedBy] = useState('');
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
        setMeta({
          openingVerified: rec.openingVerified,
          openingVerifiedBy: rec.openingVerifiedBy,
          shiftEndedAt: rec.shiftEndedAt,
        });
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

  // Carried-over Beginning is locked here until it is verified on the Opening Stock page.
  const beginningLocked = meta.openingVerified === false;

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
    if (!confirm(`Copy ${prevDate}'s Actual Count (or Ending) into today's Beginning? It will need to be verified again.`)) return;

    const carried = carryOverBeginning(prev.inventory);
    const next: InventoryMap = { ...inv };
    for (const id of Object.keys(carried)) {
      next[id] = { ...next[id], beginning: carried[id], carried: carried[id] };
      await saveInventoryField(date, id, 'beginning', carried[id]);
      await saveInventoryField(date, id, 'carried', carried[id]);
    }
    await flagOpeningUnverified(date);
    setInv(next);
    setMeta((m) => ({ ...m, openingVerified: false }));
    setMessage(`Beginning stock copied from ${prevDate} (${Object.keys(carried).length} items). Verify it on the Opening Stock page.`);
  };

  const matches = (item: InventoryItem): boolean => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const parent = item.parentId ? INVENTORY_ITEM_BY_ID[item.parentId] : undefined;
    const kids = (item.childIds ?? []).map((id) => INVENTORY_ITEM_BY_ID[id]);
    return [item, parent, ...kids].some((i) => i && i.name.toLowerCase().includes(q));
  };

  const summary = useMemo(() => {
    let counted = 0;
    let withVariance = 0;
    ALL_INVENTORY_ITEMS.forEach((i) => {
      if (inv[i.id]?.actual !== undefined) counted++;
      const v = computeVariance(i, inv);
      if (v !== null && v !== 0) withVariance++;
    });
    return { total: ALL_INVENTORY_ITEMS.length, counted, withVariance };
  }, [inv]);

  // Paper-form look (same as the printed End Shift form)
  const thCls = 'border border-[#6b5444] px-1 py-1.5 text-center text-xs font-semibold text-white';
  const tdCls = 'border border-[#b9a78f] p-0 text-center align-middle';

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#2b1a0e] flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-orange-400" />
            Inventory Sheet
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Same as the paper form. Ending = Beginning + Deliveries − Sales − Pullout. POS sales fill the Sales column
            automatically (press Refresh to see new ones).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="px-3 py-2 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          />
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-700 hover:bg-slate-600 text-[#2b1a0e]"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            onClick={handleCarryOver}
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-700 hover:bg-slate-600 text-[#2b1a0e]"
          >
            <Download className="w-4 h-4" />
            Copy yesterday&apos;s count to Beginning
          </button>
        </div>
      </div>

      {/* Opening-stock status for this shift */}
      {!loading && meta.openingVerified === false && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
          <p className="flex items-center gap-2 text-sm text-amber-300">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            Opening stock is carried over from the last shift and not verified yet. Count the shelf and verify it before
            the first sale.
          </p>
          <Link
            to="/opening"
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-amber-500 hover:bg-amber-600 text-black"
          >
            Verify opening stock
          </Link>
        </div>
      )}
      {!loading && meta.openingVerified === true && (
        <p className="flex items-center gap-2 text-xs text-emerald-400">
          <CheckCircle2 className="w-4 h-4" />
          Opening stock verified{meta.openingVerifiedBy ? ` by ${meta.openingVerifiedBy}` : ''}.
        </p>
      )}
      {!loading && meta.shiftEndedAt && (
        <p className="flex items-center gap-2 text-xs text-slate-400">
          <Lock className="w-4 h-4" />
          Shift ended {format(meta.shiftEndedAt, 'h:mm a')}. The closing stock is already the next shift&apos;s Beginning,
          so changes made here will not update it.
        </p>
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
        <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
          <p className="text-xs text-slate-500">Items</p>
          <p className="text-xl font-bold text-[#2b1a0e]">{summary.total}</p>
        </div>
        <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
          <p className="text-xs text-slate-500">Actual counted</p>
          <p className="text-xl font-bold text-[#2b1a0e]">{summary.counted}</p>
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
          className="w-full pl-10 pr-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-[#2b1a0e] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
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
        /* ---------- the paper form ---------- */
        <div className="bg-white text-black rounded-xl shadow-xl p-4 sm:p-6">
          <div className="text-center">
            <h1 className="text-xl font-extrabold tracking-wide">ORLANDO&apos;S GRILL</h1>
            <p className="text-[11px] text-[#6b5444]">Diversion Road, Brgy. Socorro Catbalogan City</p>
          </div>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-2 text-xs mt-3 mb-3">
            <p>
              Prepared by:{' '}
              <span className="inline-block min-w-[9rem] border-b border-black px-1 font-semibold">
                {preparedBy || '\u00A0'}
              </span>
            </p>
            <p>
              Counted by:{' '}
              <input
                value={countedBy}
                onChange={(e) => setCountedBy(e.target.value)}
                className="inline-block w-40 border-b border-black bg-transparent px-1 font-semibold focus:outline-none focus:bg-amber-50"
              />
            </p>
            <p>
              Date: <span className="font-semibold text-red-700">{format(parseISO(date), 'MM/dd/yy')}</span>
              {meta.shiftEndedAt ? (
                <span className="text-slate-500"> · ended {format(meta.shiftEndedAt, 'h:mm a')}</span>
              ) : null}
            </p>
          </div>

          <div className="space-y-3 overflow-x-auto">
            {INVENTORY_SECTIONS.map((section) => {
              const rows = section.items.filter(matches);
              if (rows.length === 0) return null;
              return (
                <table key={section.title} className="w-full min-w-[640px] border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[#4a3425]">
                      <th className={`${thCls} !text-left uppercase w-[34%] pl-1.5`}>{section.title}</th>
                      <th className={thCls}>Beginning</th>
                      <th className={thCls}>Deliveries</th>
                      <th className={thCls}>Sales</th>
                      <th className={thCls}>Pullout</th>
                      <th className={thCls}>Ending</th>
                      <th className={thCls}>Actual Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item) => {
                      const line = inv[item.id] ?? {};
                      const isSub = !!item.parentId;
                      const ending = computeEnding(item, inv);
                      const variance = computeVariance(item, inv);
                      const low = ending !== null && ending < LOW_STOCK_LIMIT && !isSub;
                      const save = (field: InventoryField) => () => persist(item.id, field);
                      const cell = (field: InventoryField, locked = false) => (
                        <td className={tdCls}>
                          <NumCell
                            value={line[field]}
                            onChange={(v) => setField(item.id, field, v)}
                            onBlur={save(field)}
                            readOnly={locked}
                            title={locked ? 'Verify the opening stock to change Beginning' : undefined}
                          />
                        </td>
                      );
                      return (
                        <tr key={item.id}>
                          <td
                            className={`border border-[#b9a78f] py-[3px] pr-1 uppercase ${
                              isSub ? 'pl-5 text-[#6b5444]' : 'pl-1.5 font-medium'
                            }`}
                          >
                            {item.name}
                          </td>
                          {cell('beginning', beginningLocked)}
                          {cell('deliveries')}
                          {cell('sales')}
                          {cell('pullout')}
                          <td
                            className={`border border-[#b9a78f] px-1 text-center font-bold ${low ? 'text-red-600' : ''}`}
                            title={low ? 'Low stock' : undefined}
                          >
                            {fmt(ending)}
                          </td>
                          <td className={`${tdCls} ${variance !== null && variance !== 0 ? 'bg-red-100' : ''}`}>
                            <NumCell
                              value={line.actual}
                              onChange={(v) => setField(item.id, 'actual', v)}
                              onBlur={save('actual')}
                              title={
                                variance !== null && variance !== 0
                                  ? `Variance ${variance > 0 ? '+' : ''}${fmt(variance)} (Actual − Ending)`
                                  : undefined
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
