import { useState, useMemo } from 'react';
import { Search, Plus, Minus } from 'lucide-react';
import { MENU_ITEMS, CATEGORIES } from '../lib/menu';
import type { MenuItem } from '../types';

interface ItemSelectorProps {
  onSelect: (item: MenuItem, quantity: number) => void;
  buttonLabel?: string;
  showPrice?: boolean;
}

export default function ItemSelector({
  onSelect,
  buttonLabel = 'Add',
  showPrice = true,
}: ItemSelectorProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const filtered = useMemo(() => {
    return MENU_ITEMS.filter((item) => {
      const matchSearch =
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.category.toLowerCase().includes(search.toLowerCase());
      const matchCat = category === 'All' || item.category === category;
      return matchSearch && matchCat;
    });
  }, [search, category]);

  const setQty = (id: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      return { ...prev, [id]: next };
    });
  };

  const handleAdd = (item: MenuItem) => {
    const qty = quantities[item.id] || 1;
    if (qty <= 0) return;
    onSelect(item, qty);
    setQuantities((prev) => ({ ...prev, [item.id]: 0 }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search menu items..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-[#2b1a0e] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50"
        >
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[480px] overflow-y-auto pr-1">
        {filtered.map((item) => {
          const qty = quantities[item.id] || 0;
          return (
            <div
              key={item.id}
              className="bg-slate-800/60 border border-slate-700/60 rounded-xl p-4 hover:border-orange-500/40 transition-colors"
            >
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-[#2b1a0e] text-sm truncate">{item.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{item.category}</p>
                  {showPrice && (
                    <p className="text-orange-400 text-sm font-semibold mt-1">
                      {item.price > 0
                        ? `₱${item.price.toLocaleString()}`
                        : item.unit || 'Variable'}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between mt-3 gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setQty(item.id, -1)}
                    className="w-8 h-8 rounded-lg bg-slate-700 hover:bg-slate-600 flex items-center justify-center text-[#2b1a0e]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center font-semibold text-[#2b1a0e]">
                    {qty}
                  </span>
                  <button
                    onClick={() => setQty(item.id, 1)}
                    className="w-8 h-8 rounded-lg bg-slate-700 hover:bg-slate-600 flex items-center justify-center text-[#2b1a0e]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  onClick={() => handleAdd(item)}
                  disabled={qty <= 0}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-orange-500 hover:bg-orange-600 text-white disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {buttonLabel}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="text-center text-slate-500 py-8">No items found</p>
      )}
    </div>
  );
}
