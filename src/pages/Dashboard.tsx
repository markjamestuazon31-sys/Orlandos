import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import {
  DollarSign,
  ShoppingBag,
  Users,
  AlertTriangle,
  TrendingUp,
  Lightbulb,
} from 'lucide-react';
import StatCard from '../components/StatCard';
import {
  getTodayDate,
  ensureDailyRecord,
  subscribeToDaily,
  computeDashboardStats,
  getRecommendations,
} from '../lib/dailyService';
import type { DailyRecord } from '../types';

export default function Dashboard() {
  const [record, setRecord] = useState<DailyRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const date = getTodayDate();

  useEffect(() => {
    let unsubscribe = () => {};
    (async () => {
      await ensureDailyRecord(date);
      unsubscribe = subscribeToDaily(date, (data) => {
        setRecord(data);
        setLoading(false);
      });
    })();
    return () => unsubscribe();
  }, [date]);

  const stats = computeDashboardStats(record);
  const recommendations = getRecommendations(record);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#2b1a0e]">Dashboard</h2>
        <p className="text-slate-400 text-sm mt-1">
          {format(new Date(), 'EEEE, MMMM d, yyyy')}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Sales"
          value={`₱${stats.totalSales.toLocaleString()}`}
          subtitle={`${stats.totalItems} items sold`}
          icon={DollarSign}
          color="green"
        />
        <StatCard
          title="Items Sold"
          value={stats.totalItems}
          subtitle="Today"
          icon={ShoppingBag}
          color="blue"
        />
        <StatCard
          title="Staff on Duty"
          value={stats.staffCount}
          subtitle="Active today"
          icon={Users}
          color="purple"
        />
        <StatCard
          title="Low Stock Items"
          value={stats.lowStock.length}
          subtitle="Need attention"
          icon={AlertTriangle}
          color="red"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Sellers */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-5 h-5 text-orange-400" />
            <h3 className="font-semibold text-[#2b1a0e]">Top Selling Items</h3>
          </div>
          {stats.topItems.length === 0 ? (
            <p className="text-slate-500 text-sm py-6 text-center">
              No sales recorded yet today
            </p>
          ) : (
            <div className="space-y-3">
              {stats.topItems.map((item, i) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between py-2 border-b border-slate-700/40 last:border-0"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-orange-500/20 text-orange-400 text-xs font-bold flex items-center justify-center">
                      {i + 1}
                    </span>
                    <span className="text-sm text-[#2b1a0e]">{item.name}</span>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-[#2b1a0e]">{item.qty} sold</p>
                    <p className="text-xs text-slate-500">
                      ₱{item.amount.toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recommendations */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Lightbulb className="w-5 h-5 text-amber-400" />
            <h3 className="font-semibold text-[#2b1a0e]">Recommendations</h3>
          </div>
          <ul className="space-y-3">
            {recommendations.map((rec, i) => (
              <li
                key={i}
                className="flex gap-3 text-sm text-slate-300 bg-slate-900/40 rounded-xl p-3"
              >
                <span className="text-amber-400 font-bold">•</span>
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Low Stock */}
      {stats.lowStock.length > 0 && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-5">
          <h3 className="font-semibold text-red-400 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" />
            Low Stock Alert
          </h3>
          <div className="flex flex-wrap gap-2">
            {stats.lowStock.map((item) => (
              <span
                key={item.name}
                className="px-3 py-1.5 bg-red-500/20 text-red-300 text-sm rounded-lg"
              >
                {item.name}: {item.remaining} left
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
