import { useEffect, useState } from 'react';
import { Save, Package, Search, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import ItemSelector from '../components/ItemSelector';
import { MENU_ITEMS } from '../lib/menu';
import {
  getTodayDate,
  ensureDailyRecord,
  getDailyRecord,
  saveOpeningStock,
} from '../lib/dailyService';
import { INVENTORY_SECTIONS, INVENTORY_ITEM_BY_ID } from '../lib/inventoryItems';
import type { InventoryItem } from '../lib/inventoryItems';
import { stockRowFor } from '../lib/posMenu';
import {
  ensureBeginning,
  saveBeginnings,
  saveInventoryField,
  verifyOpening,
  openingDifferences,
} from '../lib/inventoryService';
import { useAuth } from '../lib/authContext';
import type { InventoryMap, MenuItem, StockEntry } from '../types';

// Same rows, same order as the Inventory Sheet (and the paper form).
// Whatever is typed here is the BEGINNING column of today's Inventory Sheet.
export default function OpeningStock() {
  const date = getTodayDate();
  const { user } = useAuth();
  const verifier = user?.email?.split('@')[0] ?? '';
  const [verified, setVerified] = useState<boolean | undefined>(undefined);
  const [verifiedBy, setVerifiedBy] = useState('');
  const [inv, setInv] = useState<InventoryMap>({});
  const [legacy, setLegacy] = useState<StockEntry>({}); // items that have no row on the sheet
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        await ensureDailyRecord(date);
        // Beginning is pre-filled from the last shift's closing stock when still empty.
        await ensureBeginning(date).catch(() => 0);
        const rec = await getDailyRecord(date);
        if (cancelled) return;
        setInv(rec?.inventory ?? {});
        setLegacy(rec?.openingStock ?? {});
        setVerified(rec?.openingVerified);
        setVerifiedBy(rec?.openingVerifiedBy ?? '');
      } catch {
        if (!cancelled) setMessage('Error loading. Check Firebase connection.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [date, reloadKey]);

  const flash = (text: string) => {
    setMessage(text);
    setTimeout(() => setMessage(''), 3000);
  };

  const setBeginning = (id: string, raw: string) => {
    setInv((prev) => ({
      ...prev,
      [id]: { ...prev[id], beginning: raw === '' ? undefined : Number(raw) },
    }));
  };

  // Save a single cell when the cashier leaves it (same as the Inventory Sheet).
  const persist = async (id: string) => {
    try {
      await saveInventoryField(date, id, 'beginning', inv[id]?.beginning);
    } catch {
      setMessage('Error saving. Check Firebase connection.');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveBeginnings(date, inv);
      await saveOpeningStock(date, legacy);
      flash('Opening stock saved - it is now the Beginning of the Inventory Sheet.');
    } catch {
      setMessage('Error saving. Check Firebase connection.');
    } finally {
      setSaving(false);
    }
  };

  // VERIFY: the person counted the shelf; what is typed in Beginning is the confirmed opening stock.
  const handleVerify = async () => {
    const diff = openingDifferences(inv);
    const text =
      diff > 0
        ? `${diff} item(s) are different from what the last shift left. Confirm that the Beginning numbers match the shelf and start the shift?`
        : 'Confirm that the Beginning numbers match what is on the shelf and start the shift?';
    if (!confirm(text)) return;
    setSaving(true);
    try {
      await verifyOpening(date, inv, verifier);
      await saveOpeningStock(date, legacy);
      setVerified(true);
      setVerifiedBy(verifier);
      flash('Opening stock verified. The POS is ready for sales.');
    } catch {
      setMessage('Error saving. Check Firebase connection.');
    } finally {
      setSaving(false);
    }
  };

  const differences = openingDifferences(inv);

  // "Add Items": adds to the Beginning of the matching sheet row.
  // Menu items with no row on the sheet (vegetables, rice...) stay in the old list.
  const handleSelect = async (item: MenuItem, quantity: number) => {
    const rowId = stockRowFor(item.id);
    if (rowId && INVENTORY_ITEM_BY_ID[rowId]) {
      const next = (inv[rowId]?.beginning ?? 0) + quantity;
      setInv((prev) => ({ ...prev, [rowId]: { ...prev[rowId], beginning: next } }));
      try {
        await saveInventoryField(date, rowId, 'beginning', next);
        flash(`${INVENTORY_ITEM_BY_ID[rowId].name}: Beginning is now ${next}.`);
      } catch {
        setMessage('Error saving. Check Firebase connection.');
      }
    } else {
      const next = { ...legacy, [item.id]: (legacy[item.id] || 0) + quantity };
      setLegacy(next);
      try {
        await saveOpeningStock(date, next);
      } catch {
        setMessage('Error saving. Check Firebase connection.');
      }
    }
  };

  const removeLegacy = async (id: string) => {
    const next = { ...legacy };
    delete next[id];
    setLegacy(next);
    await saveOpeningStock(date, next).catch(() => undefined);
  };

  const matches = (item: InventoryItem): boolean => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const parent = item.parentId ? INVENTORY_ITEM_BY_ID[item.parentId] : undefined;
    const kids = (item.childIds ?? []).map((id) => INVENTORY_ITEM_BY_ID[id]);
    return [item, parent, ...kids].some((i) => i && i.name.toLowerCase().includes(q));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Package className="w-7 h-7 text-orange-400" />
            Opening Stock
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Same rows and order as the Inventory Sheet. What you enter here is today&apos;s Beginning.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-xl bg-slate-700 hover:bg-slate-600 text-white"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Opening Stock'}
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`p-3 rounded-xl text-sm ${
            message.includes('Error')
              ? 'bg-red-500/20 text-red-300'
              : 'bg-emerald-500/20 text-emerald-300'
          }`}
        >
          {message}
        </div>
      )}

      {!loading && verified === false && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
          <p className="flex items-start gap-2 text-sm text-amber-300">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <span>
              New shift. The numbers below were carried over from the last shift&apos;s closing stock. Count the shelf,
              fix any row that is different, then verify. Sales stay locked until you do.
              {differences > 0 && <strong className="text-white"> {differences} row(s) changed so far.</strong>}
            </span>
          </p>
          <button
            onClick={handleVerify}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-black font-semibold rounded-xl disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            {saving ? 'Verifying...' : 'Verify opening stock & start shift'}
          </button>
        </div>
      )}
      {!loading && verified === true && (
        <p className="flex items-center gap-2 text-sm text-emerald-400">
          <ShieldCheck className="w-4 h-4" />
          Opening stock verified{verifiedBy ? ` by ${verifiedBy}` : ''}.
        </p>
      )}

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

      {loading ? (
        <p className="text-slate-400">Loading...</p>
      ) : (
        INVENTORY_SECTIONS.map((section) => {
          const rows = section.items.filter(matches);
          if (rows.length === 0) return null;
          return (
            <div
              key={section.title}
              className="rounded-2xl border border-slate-700/60 bg-slate-800/40 overflow-hidden"
            >
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-700/40">
                    <th className="px-4 py-2 text-left text-xs font-bold uppercase tracking-wide text-orange-400">
                      {section.title}
                    </th>
                    {verified === false && (
                      <th className="px-2 py-2 text-xs font-semibold text-slate-400 text-right w-28">
                        Last shift
                      </th>
                    )}
                    <th className="px-2 py-2 text-xs font-semibold text-slate-400 text-right w-32">
                      {verified === false ? 'Counted' : 'Beginning'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => {
                    const isSub = !!item.parentId;
                    return (
                      <tr key={item.id} className="border-t border-slate-700/40">
                        <td
                          className={`py-1.5 pr-2 ${
                            isSub ? 'pl-10 text-xs text-slate-400' : 'pl-4 font-medium text-white'
                          }`}
                        >
                          {item.name}
                        </td>
                        {verified === false && (
                          <td className="px-2 py-1 text-right text-slate-400">
                            {inv[item.id]?.carried ?? ''}
                          </td>
                        )}
                        <td className="px-2 py-1 text-right">
                          <input
                            type="number"
                            inputMode="decimal"
                            value={inv[item.id]?.beginning ?? ''}
                            onChange={(e) => setBeginning(item.id, e.target.value)}
                            onBlur={() => persist(item.id)}
                            className={`w-24 px-2 py-1 bg-slate-900 border rounded-md text-right text-sm text-white focus:outline-none focus:ring-2 focus:ring-orange-500/50 ${
                              inv[item.id]?.carried !== undefined &&
                              (inv[item.id]?.beginning ?? 0) !== inv[item.id]?.carried
                                ? 'border-amber-500'
                                : 'border-slate-700'
                            }`}
                          />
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

      {Object.keys(legacy).length > 0 && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
          <h3 className="font-semibold text-white mb-3">Other items (not on the Inventory Sheet)</h3>
          <div className="flex flex-wrap gap-2">
            {Object.entries(legacy).map(([id, qty]) => {
              const name = MENU_ITEMS.find((m) => m.id === id)?.name || id;
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-700/60 rounded-lg text-sm"
                >
                  <span className="text-white">{name}</span>
                  <span className="text-orange-400 font-bold">×{qty}</span>
                  <button
                    onClick={() => removeLegacy(id)}
                    className="text-slate-400 hover:text-red-400 ml-1"
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
        <h3 className="font-semibold text-white mb-1">Add Items</h3>
        <p className="text-xs text-slate-500 mb-4">
          Quick add: the quantity is added to that item&apos;s Beginning on the sheet above.
        </p>
        <ItemSelector onSelect={handleSelect} buttonLabel="Add to Stock" showPrice={false} />
      </div>
    </div>
  );
}
