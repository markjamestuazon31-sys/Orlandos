import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  color?: 'orange' | 'green' | 'blue' | 'purple' | 'red';
}

const colorMap = {
  orange: 'from-orange-500/20 to-amber-500/10 border-orange-500/30 text-orange-400',
  green: 'from-emerald-500/20 to-green-500/10 border-emerald-500/30 text-emerald-400',
  blue: 'from-blue-500/20 to-cyan-500/10 border-blue-500/30 text-blue-400',
  purple: 'from-purple-500/20 to-violet-500/10 border-purple-500/30 text-purple-400',
  red: 'from-red-500/20 to-rose-500/10 border-red-500/30 text-red-400',
};

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color = 'orange',
}: StatCardProps) {
  return (
    <div
      className={`rounded-2xl border bg-gradient-to-br p-5 ${colorMap[color]}`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-slate-400 font-medium">{title}</p>
          <p className="text-2xl md:text-3xl font-bold text-[#2b1a0e] mt-1">{value}</p>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
          )}
        </div>
        <div className={`p-2.5 rounded-xl bg-slate-900/40`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}
