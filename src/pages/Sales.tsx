import { useEffect, useState } from 'react';
import { ShoppingCart, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import ItemSelector from '../components/ItemSelector';
import {
  getTodayDate,
  ensureDailyRecord,
  subscribeToDaily,
  addSale,
  removeSale,
} from '../lib/dailyService';
import type { DailyRecord, MenuItem, SaleEntry } from '../types';

export default function Sales() {
  const [record, setRecord] = useState<DailyRecord | null>(null);
  const [message, setMessage] = useState('');
  const date = getTodayDate();

  useEffect(() => {
    let unsub = () => {};
    (async () => {
      await ensureDailyRecord(date);
      unsub = subscribeToDaily(date, (data) => {
        setRecord(data);
      });
    })();
    return () => unsub();
  }, [date]);

  const handleSelect = async (item: MenuItem, quantity: number) => {
    if (item.price <= 0) {
      setMessage('This item has variable price (per gram). Enter manually later.');
      return;
    }
    try {
      await addSale(date, {
        itemId: item.id,
        itemName: item.name,
        quantity,
        unitPrice: item.price,
        total: item.price * quantity,
        timestamp: Date.now(),
      });
      setMessage(`Added ${quantity}× ${item.name}`);
      setTimeout(() => setMessage(''), 2000);
    } catch {
      setMessage('Error adding sale. Check Firebase.');
    }
  };

  const handleRemove = async (saleId: string) => {
    try {
      await removeSale(date, saleId);
    } catch {
      setMessage('Error removing sale.');
    }
  };

  const sales = record?.sales
    ? Object.values(record.sales).filter(Boolean) as SaleEntry[]
    : [];

  // Sort newest first
  const sortedSales = [...sales].sort((a, b) => b.timestamp - a.timestamp);

  const totalAmount = sortedSales.reduce((sum, s) => sum + s.total, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <ShoppingCart className="w-7 h-7 text-orange-400" />
          Sales Entry
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          Record every sale. Total today: ₱{totalAmount.toLocaleString()}
        </p>
      </div>

      {message && (
        <div className="p-3 rounded-xl text-sm bg-emerald-500/20 text-emerald-300">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Add Sale */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
          <h3 className="font-semibold text-white mb-4">Add Sale</h3>
          <ItemSelector onSelect={handleSelect} buttonLabel="Sell" />
        </div>

        {/* Recent Sales */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
          <h3 className="font-semibold text-white mb-4">
            Recent Sales ({sortedSales.length})
          </h3>
          <div className="space-y-2 max-h-[520px] overflow-y-auto">
            {sortedSales.length === 0 ? (
              <p className="text-slate-500 text-sm text-center py-8">
                No sales yet today
              </p>
            ) : (
              sortedSales.map((sale) => (
                <div
                  key={sale.id}
                  className="flex items-center justify-between p-3 bg-slate-900/50 rounded-xl"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      {sale.quantity}× {sale.itemName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {format(sale.timestamp, 'h:mm a')} • ₱
                      {sale.unitPrice.toLocaleString()} each
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-emerald-400">
                      ₱{sale.total.toLocaleString()}
                    </span>
                    <button
                      onClick={() => handleRemove(sale.id)}
                      className="p-1.5 text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
