import { useEffect, useState } from 'react';
import { ChefHat } from 'lucide-react';
import ItemSelector from '../components/ItemSelector';
import { MENU_ITEMS } from '../lib/menu';
import { getTodayDate, ensureDailyRecord, subscribeToDaily } from '../lib/dailyService';
import { stockRowFor } from '../lib/posMenu';
import { INVENTORY_ITEM_BY_ID } from '../lib/inventoryItems';
import { addProduction, removeProduction } from '../lib/inventoryService';
import type { MenuItem, StockEntry } from '../types';

export default function Production() {
  const [production, setProduction] = useState<StockEntry>({});
  const [message, setMessage] = useState('');
  const date = getTodayDate();

  useEffect(() => {
    let unsub = () => {};
    (async () => {
      await ensureDailyRecord(date);
      unsub = subscribeToDaily(date, (data) => {
        setProduction(data?.production ?? {});
      });
    })();
    return () => unsub();
  }, [date]);

  const flash = (text: string) => {
    setMessage(text);
    setTimeout(() => setMessage(''), 3000);
  };

  // Saved right away: the quantity is added to the Deliveries of the matching Inventory Sheet row.
  const handleSelect = async (item: MenuItem, quantity: number) => {
    const rowId = stockRowFor(item.id);
    try {
      await addProduction(date, item.id, rowId, quantity);
      flash(
        rowId
          ? `+${quantity} ${INVENTORY_ITEM_BY_ID[rowId]?.name ?? item.name} added to Deliveries on the Inventory Sheet.`
          : `+${quantity} ${item.name} recorded (no stock row on the Inventory Sheet).`
      );
    } catch {
      setMessage('Error saving. Check Firebase connection.');
    }
  };

  const removeItem = async (id: string) => {
    try {
      await removeProduction(date, id, stockRowFor(id), production[id] || 0);
    } catch {
      setMessage('Error saving. Check Firebase connection.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#2b1a0e] flex items-center gap-2">
            <ChefHat className="w-7 h-7 text-orange-400" />
            Production
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Record what was cooked / prepared today. It is added to Deliveries on the Inventory Sheet automatically.
          </p>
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

      {Object.keys(production).length > 0 && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
          <h3 className="font-semibold text-[#2b1a0e] mb-3">Today's Production</h3>
          <div className="flex flex-wrap gap-2">
            {Object.entries(production).map(([id, qty]) => {
              const name = MENU_ITEMS.find((m) => m.id === id)?.name || id;
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-700/60 rounded-lg text-sm"
                >
                  <span className="text-[#2b1a0e]">{name}</span>
                  <span className="text-emerald-400 font-bold">+{qty}</span>
                  <button
                    onClick={() => removeItem(id)}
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
        <h3 className="font-semibold text-[#2b1a0e] mb-4">Add Produced Items</h3>
        <ItemSelector onSelect={handleSelect} buttonLabel="Add Production" showPrice={false} />
      </div>
    </div>
  );
}
