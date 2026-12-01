import { useEffect, useState } from 'react';
import { FileText, CheckCircle, AlertTriangle, ClipboardList } from 'lucide-react';
import { format } from 'date-fns';
import {
  getTodayDate,
  ensureDailyRecord,
  subscribeToDaily,
  closeDay,
  remainingFromInventory,
  computeDashboardStats,
  getRecommendations,
} from '../lib/dailyService';
import { getShiftSnapshot } from '../lib/shiftReport';
import { LOW_STOCK_LIMIT } from '../lib/inventoryService';
import type { ShiftSnapshot } from '../lib/shiftReport';
import ShiftEndForm from '../components/ShiftEndForm';
import { useAuth } from '../lib/authContext';
import type { DailyRecord } from '../types';

export default function Report() {
  const [record, setRecord] = useState<DailyRecord | null>(null);
  const [notes, setNotes] = useState('');
  const [closing, setClosing] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState<{ snapshot: ShiftSnapshot; preparedBy: string } | null>(null);
  const { user } = useAuth();
  const preparedBy = user?.email?.split('@')[0] ?? '';
  const date = getTodayDate();

  useEffect(() => {
    let unsub = () => {};
    (async () => {
      await ensureDailyRecord(date);
      unsub = subscribeToDaily(date, (data) => {
        setRecord(data);
        if (data?.notes) setNotes(data.notes);
      });
    })();
    return () => unsub();
  }, [date]);

  const handleClose = async () => {
    if (!confirm('Close the day? This will finalize the report.')) return;
    setClosing(true);
    try {
      await closeDay(date, notes, preparedBy);
      setMessage('Day closed successfully!');
      // Show the end-of-shift inventory form right away.
      const snapshot = await getShiftSnapshot(date);
      if (snapshot) setForm({ snapshot, preparedBy });
    } catch {
      setMessage('Error closing day.');
    } finally {
      setClosing(false);
    }
  };

  // Open the saved form (Beginning / Deliveries / Sales / Pullout / Ending / Actual Count).
  // If the shift was not ended yet, show today's live sheet instead.
  const openForm = async () => {
    const saved = await getShiftSnapshot(date);
    setForm({
      snapshot: saved ?? { endedAt: Date.now(), endedBy: preparedBy, carried: 0, inventory: record?.inventory ?? {} },
      preparedBy: saved?.endedBy || preparedBy,
    });
  };

  if (!record) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  const stats = computeDashboardStats(record);
  const remaining = remainingFromInventory(record);
  const recommendations = getRecommendations(record);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#2b1a0e] flex items-center gap-2">
          <FileText className="w-7 h-7 text-orange-400" />
          End of Day Report
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          {format(new Date(date), 'EEEE, MMMM d, yyyy')}
          {record.closed && (
            <span className="ml-2 text-emerald-400">• Closed</span>
          )}
        </p>
      </div>

      {message && (
        <div className="p-3 rounded-xl text-sm bg-emerald-500/20 text-emerald-300">
          {message}
        </div>
      )}

      <button
        onClick={openForm}
        className="flex items-center gap-2 px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-[#2b1a0e] text-sm font-semibold rounded-xl"
      >
        <ClipboardList className="w-4 h-4" />
        View / Print Inventory Form
      </button>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5">
          <p className="text-sm text-emerald-400">Total Sales</p>
          <p className="text-3xl font-bold text-[#2b1a0e] mt-1">
            ₱{stats.totalSales.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">{stats.totalItems} items</p>
        </div>
        <div className="bg-blue-500/10 border border-blue-500/30 rounded-2xl p-5">
          <p className="text-sm text-blue-400">Staff on Duty</p>
          <p className="text-3xl font-bold text-[#2b1a0e] mt-1">{stats.staffCount}</p>
        </div>
        <div className="bg-orange-500/10 border border-orange-500/30 rounded-2xl p-5">
          <p className="text-sm text-orange-400">Top Item</p>
          <p className="text-xl font-bold text-[#2b1a0e] mt-1">
            {stats.topItems[0]?.name || '—'}
          </p>
          {stats.topItems[0] && (
            <p className="text-xs text-slate-500 mt-1">
              {stats.topItems[0].qty} sold
            </p>
          )}
        </div>
      </div>

      {/* Remaining Stock */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
        <h3 className="font-semibold text-[#2b1a0e] mb-4">Remaining Stock</h3>
        {remaining.length === 0 ? (
          <p className="text-slate-500 text-sm">No stock data recorded</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {remaining
              .filter((r) => r.qty !== 0)
              .map(({ id, name, qty }) => {
                const isLow = qty < LOW_STOCK_LIMIT;
                return (
                  <div
                    key={id}
                    className={`p-3 rounded-xl ${
                      isLow
                        ? 'bg-red-500/15 border border-red-500/30'
                        : 'bg-slate-900/50'
                    }`}
                  >
                    <p className="text-sm text-[#2b1a0e] truncate">{name}</p>
                    <p
                      className={`text-lg font-bold ${
                        isLow ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {qty}
                    </p>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Recommendations */}
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5">
        <h3 className="font-semibold text-amber-400 mb-3 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5" />
          Recommendations for Tomorrow
        </h3>
        <ul className="space-y-2">
          {recommendations.map((rec, i) => (
            <li key={i} className="text-sm text-slate-300 flex gap-2">
              <span className="text-amber-400">•</span>
              {rec}
            </li>
          ))}
        </ul>
      </div>

      {/* Notes + Close */}
      {!record.closed && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Closing Notes (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Any issues, special events, or notes for tomorrow..."
              className="w-full px-4 py-3 bg-slate-900/60 border border-slate-700 rounded-xl text-[#2b1a0e] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 resize-none"
            />
          </div>
          <button
            onClick={handleClose}
            disabled={closing}
            className="flex items-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl disabled:opacity-50"
          >
            <CheckCircle className="w-5 h-5" />
            {closing ? 'Closing...' : 'Close Day & Finalize Report'}
          </button>
        </div>
      )}

      {record.closed && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 text-center">
          <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
          <p className="text-emerald-300 font-semibold">Day has been closed</p>
          {record.closedAt && (
            <p className="text-sm text-slate-500 mt-1">
              Closed at {format(record.closedAt, 'h:mm a')}
            </p>
          )}
          {record.notes && (
            <p className="text-sm text-slate-400 mt-3 italic">"{record.notes}"</p>
          )}
        </div>
      )}

      {form && (
        <ShiftEndForm
          date={date}
          inventory={form.snapshot.inventory}
          preparedBy={form.preparedBy}
          endedAt={form.snapshot.endedAt}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}
