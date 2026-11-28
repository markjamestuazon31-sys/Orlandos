import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ChefHat,
  ShoppingCart,
  Users,
  FileText,
  Flame,
  ClipboardList,
  Receipt,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', adminOnly: true },
  { to: '/pos', icon: Receipt, label: 'POS / Cashier', adminOnly: false },
  { to: '/inventory', icon: ClipboardList, label: 'Inventory Sheet', adminOnly: false },
  { to: '/opening', icon: Package, label: 'Opening Stock', adminOnly: true },
  { to: '/production', icon: ChefHat, label: 'Production', adminOnly: true },
  { to: '/sales', icon: ShoppingCart, label: 'Sales', adminOnly: true },
  { to: '/staff', icon: Users, label: 'Staff', adminOnly: true },
  { to: '/report', icon: FileText, label: 'End of Day', adminOnly: true },
];

export default function Layout() {
  const { user, isAdmin, signOut } = useAuth();
  const visibleItems = navItems.filter((item) => isAdmin || !item.adminOnly);

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-slate-900/90 border-b md:border-b-0 md:border-r border-slate-700/50 backdrop-blur-sm">
        <div className="p-5 border-b border-slate-700/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-lg shadow-orange-500/20">
              <Flame className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-white leading-tight">Orlando's</h1>
              <p className="text-xs text-slate-400">Grill Tracker</p>
            </div>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="mx-3 mt-2 p-3 rounded-xl bg-slate-800/60 border border-slate-700/50">
          <p className="text-xs text-slate-300 truncate">{user?.email}</p>
          <p className="text-[11px] font-semibold text-orange-400 mb-2">
            {isAdmin ? 'Admin' : 'Staff'}
          </p>
          <button
            onClick={() => signOut()}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-slate-700 hover:bg-red-500/30 hover:text-red-300 text-xs font-semibold text-white"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
        </div>

        <div className="hidden md:block absolute bottom-4 left-4 right-4 p-3">
          <div className="text-xs text-slate-500 text-center">
            Open 7:00 AM – 12:00 MN
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        <div className="p-4 md:p-8 max-w-6xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
