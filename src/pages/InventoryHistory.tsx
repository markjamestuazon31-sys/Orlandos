import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Folder, FolderOpen, Search, Lock } from 'lucide-react';
import { format, parseISO, isValid, subDays } from 'date-fns';
import { getDailyRecord, getTodayDate } from '../lib/dailyService';
import { INVENTORY_SECTIONS, INVENTORY_ITEM_BY_ID } from '../lib/inventoryItems';
import type { InventoryItem } from '../lib/inventoryItems';
import { computeEnding, computeVariance, listInventoryDays } from '../lib/inventoryService';
import type { InventoryDay } from '../lib/inventoryService';
import type { DailyRecord } from '../types';

const PAGE_DAYS = 31;
const fmtDate = (d: string) => format(parseISO(d), 'MM/dd/yyyy');
const fmtDay = (d: string) => format(parseISO(d), 'EEEE');
const fmtTime = (ms: number) => format(new Date(ms), 'h:mm a');

// ---------------------------------------------------------------------------
// Folder list: one folder per day, newest first
// ---------------------------------------------------------------------------
function FolderList() {
  const navigate = useNavigate();
  const today = getTodayDate();
  const [days, setDays] = useState<InventoryDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [oldest, setOldest] = useState(today); // start date of the next "older" batch
  const [loadedDays, setLoadedDays] = useState(0);

  const loadBatch = async (from: string, reset = false) => {
    setLoading(true);
    try {
      const batch = await listInventoryDays(from, PAGE_DAYS);
      setDays((prev) => (reset ? batch : [...prev, ...batch]));
      const next = format(subDays(parseISO(from), PAGE_DAYS), 'yyyy-MM-dd');
      setOldest(next);
      setLoadedDays((n) => (reset ? PAGE_DAYS : n + PAGE_DAYS));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBatch(today, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#2b1a0e] flex items-center gap-2">
          <Folder className="w-7 h-7 text-orange-400" />
          Inventory Folders
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          One folder for every day. Open a folder to see that day&apos;s Inventory Sheet.
        </p>
      </div>

      {loading && days.length === 0 ? (
        <p className="text-slate-400">Loading folders...</p>
      ) : days.length === 0 ? (
        <p className="text-slate-400">No inventory saved yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {days.map((d) => (
            <button
              key={d.date}
              onClick={() => navigate(`/inventory-history/${d.date}`)}
              className="text-left flex items-center gap-4 p-4 rounded-2xl border border-slate-700/60 bg-slate-800/50 hover:bg-slate-800 hover:border-orange-500/40 transition-colors"
            >
              <Folder className="w-12 h-12 shrink-0 text-orange-400" fill="currentColor" fillOpacity={0.15} />
              <div className="min-w-0">
                <p className="text-lg font-bold text-[#2b1a0e]">{fmtDate(d.date)}</p>
                <p className="text-xs text-slate-400">
                  {fmtDay(d.date)}
                  {d.date === today ? ' · Today' : ''} · {d.items} items
                </p>
                <p
                  className={`mt-1 text-xs font-semibold ${
                    d.shiftEndedAt ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {d.shiftEndedAt ? `Shift ended ${fmtTime(d.shiftEndedAt)}` : 'Shift not ended'}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {days.length > 0 && (
        <button
          onClick={() => loadBatch(oldest)}
          disabled={loading}
          className="px-4 py-2.5 text-sm font-semibold rounded-xl bg-slate-700 hover:bg-slate-600 text-[#2b1a0e] disabled:opacity-50"
        >
          {loading ? 'Loading...' : `Show older folders (checked ${loadedDays} days so far)`}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One folder opened: read-only Inventory Sheet for that day
// ---------------------------------------------------------------------------
function FolderView({ date }: { date: string }) {
  const [record, setRecord] = useState<DailyRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getDailyRecord(date)
      .then((rec) => {
        if (!cancelled) setRecord(rec);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  const inv = record?.inventory ?? {};

  const matches = (item: InventoryItem): boolean => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const parent = item.parentId ? INVENTORY_ITEM_BY_ID[item.parentId] : undefined;
    const kids = (item.childIds ?? []).map((id) => INVENTORY_ITEM_BY_ID[id]);
    return [item, parent, ...kids].some((i) => i && i.name.toLowerCase().includes(q));
  };

  const th = 'px-2 py-2 text-xs font-semibold text-slate-400 text-right';
  const cell = (v: number | undefined) => (v === undefined ? '' : v);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <Link
            to="/inventory-history"
            className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-[#2b1a0e] mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            All folders
          </Link>
          <h2 className="text-2xl font-bold text-[#2b1a0e] flex items-center gap-2">
            <FolderOpen className="w-7 h-7 text-orange-400" />
            {isValid(parseISO(date)) ? fmtDate(date) : date}
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            {isValid(parseISO(date)) ? fmtDay(date) : ''} ·{' '}
            {record?.shiftEndedAt ? (
              <span className="text-emerald-400 font-semibold">
                Shift ended {fmtTime(record.shiftEndedAt)}
              </span>
            ) : (
              <span className="text-amber-400 font-semibold">Shift not ended</span>
            )}
          </p>
        </div>
        <span className="inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-xs text-slate-300">
          <Lock className="w-3.5 h-3.5" />
          View only
        </span>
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

      {loading ? (
        <p className="text-slate-400">Loading...</p>
      ) : !record?.inventory ? (
        <p className="text-slate-400">No inventory was saved for this day.</p>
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
                    return (
                      <tr key={item.id} className="border-t border-slate-700/40">
                        <td
                          className={`sticky left-0 z-10 bg-slate-800 min-w-[9.5rem] py-2 pr-2 ${
                            isSub ? 'pl-8 text-xs text-slate-400' : 'pl-4 font-medium text-[#2b1a0e]'
                          }`}
                        >
                          {item.name}
                        </td>
                        <td className="px-2 py-2 text-right text-slate-200">{cell(line.beginning)}</td>
                        <td className="px-2 py-2 text-right text-slate-200">{cell(line.deliveries)}</td>
                        <td className="px-2 py-2 text-right text-slate-200">{cell(line.sales)}</td>
                        <td className="px-2 py-2 text-right text-slate-200">{cell(line.pullout)}</td>
                        <td className="px-2 py-2 text-right font-semibold text-orange-300">{ending ?? ''}</td>
                        <td className="px-2 py-2 text-right text-slate-200">{cell(line.actual)}</td>
                        <td
                          className={`px-2 py-2 text-right font-semibold ${
                            variance === null
                              ? 'text-slate-500'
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

export default function InventoryHistory() {
  const { date } = useParams();
  return date ? <FolderView date={date} /> : <FolderList />;
}
