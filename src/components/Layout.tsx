import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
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
  Menu,
  X,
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
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const fullWidth = location.pathname.startsWith('/pos');

  // Phone / tablet: close the menu after choosing a page.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-dvh flex flex-col xl:flex-row">
      {/* Top bar - phone and tablet (menu button) */}
      <header className="xl:hidden sticky top-0 z-30 flex items-center gap-3 px-4 py-3 bg-slate-900/95 border-b border-slate-700/50 backdrop-blur-sm">
        <button
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          className="w-11 h-11 -ml-1 flex items-center justify-center rounded-xl bg-slate-800 text-white hover:bg-slate-700"
        >
          <Menu className="w-6 h-6" />
        </button>
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center">
          <Flame className="w-5 h-5 text-white" />
        </div>
        <div className="leading-tight">
          <h1 className="font-bold text-white">Orlando&apos;s</h1>
          <p className="text-[11px] text-slate-400">Grill Tracker</p>
        </div>
      </header>

      {/* Dark overlay behind the menu on phone / tablet */}
      {open && (
        <div
          className="xl:hidden fixed inset-0 z-40 bg-black/60"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sidebar: slides in on phone/tablet, always visible on big screens */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] flex flex-col overflow-y-auto bg-slate-900 border-r border-slate-700/50 transition-transform duration-200 xl:static xl:z-auto xl:w-64 xl:max-w-none xl:translate-x-0 xl:sticky xl:top-0 xl:h-screen xl:bg-slate-900/90 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-slate-700/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-lg shadow-orange-500/20">
              <Flame className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-white leading-tight">Orlando&apos;s</h1>
              <p className="text-xs text-slate-400">Grill Tracker</p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="xl:hidden w-10 h-10 flex items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all ${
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
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-700 hover:bg-red-500/30 hover:text-red-300 text-xs font-semibold text-white"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
        </div>

        <div className="mt-auto p-4 text-xs text-slate-500 text-center">
          Open 7:00 AM – 12:00 MN
        </div>
      </aside>

      {/* Main content */}
      {/* overflow-x-clip (not hidden): "hidden" turns <main> into a scroll container and silently breaks position: sticky inside it */}
      <main className="flex-1 min-w-0 overflow-x-clip">
        {/* POS uses the full width (menu + cart); other pages stay in a centered column */}
        <div className={`p-3 sm:p-5 xl:p-6 ${fullWidth ? '' : 'max-w-6xl mx-auto xl:p-8'}`}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
