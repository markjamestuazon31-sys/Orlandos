import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ChefHat,
  ShoppingCart,
  Users,
  FileText,
  ClipboardList,
  Receipt,
  LogOut,
  FolderOpen,
  Menu,
  X,
  Bell,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { useInbox, useAlertSound } from '../lib/useInbox';
import { LOGO_SRC } from '../lib/logo';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', short: 'Home', adminOnly: true },
  { to: '/pos', icon: Receipt, label: 'POS / Cashier', short: 'POS', adminOnly: false },
  { to: '/online', icon: Bell, label: 'Online Orders', short: 'Online', adminOnly: false },
  { to: '/inventory', icon: ClipboardList, label: 'Inventory Sheet', short: 'Sheet', adminOnly: false },
  { to: '/inventory-history', icon: FolderOpen, label: 'Inventory Folders', short: 'Folders', adminOnly: true },
  { to: '/opening', icon: Package, label: 'Opening Stock', short: 'Stock', adminOnly: true },
  { to: '/production', icon: ChefHat, label: 'Production', short: 'Kitchen', adminOnly: true },
  { to: '/sales', icon: ShoppingCart, label: 'Sales', short: 'Sales', adminOnly: true },
  { to: '/staff', icon: Users, label: 'Staff', short: 'Staff', adminOnly: true },
  { to: '/report', icon: FileText, label: 'End of Day', short: 'End day', adminOnly: true },
];

export default function Layout() {
  const { user, isAdmin, signOut } = useAuth();
  const visibleItems = navItems.filter((item) => isAdmin || !item.adminOnly);
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { waiting } = useInbox();
  useAlertSound(waiting);

  // Phone / tablet: close the menu after choosing a page.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-dvh flex flex-col xl:flex-row">
      {/* Top bar - phone and tablet only (menu button) */}
      <header className="xl:hidden sticky top-0 z-30 flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-700">
        <button
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          className="w-11 h-11 -ml-1 flex items-center justify-center rounded-xl bg-orange-100 text-orange-700 hover:bg-orange-200"
        >
          <Menu className="w-6 h-6" />
        </button>
        <img src={LOGO_SRC} alt="" className="w-10 h-10 rounded-full" />
        <div className="leading-tight">
          <h1 className="font-display text-xl uppercase tracking-wide text-[#7c2d12]">Orlando&apos;s Grill</h1>
          <p className="text-[11px] text-slate-500">Tracker &amp; POS</p>
        </div>
        {waiting > 0 && <NavLink to="/online" className="ml-auto px-3 py-1 rounded-full bg-red-600 text-white text-sm font-bold">{waiting} new</NavLink>}
      </header>

      {/* Dark overlay behind the menu on phone / tablet */}
      {open && (
        <div className="xl:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setOpen(false)} />
      )}

      {/* Left menu: slides in on phone/tablet, slim bar on the left of big screens */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] flex flex-col overflow-y-auto bg-white border-r border-slate-700 transition-transform duration-200 xl:static xl:z-auto xl:w-24 xl:max-w-none xl:translate-x-0 xl:sticky xl:top-0 xl:h-screen ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 flex items-center justify-between xl:flex-col xl:px-0 xl:pt-5 xl:pb-3">
          <div className="flex items-center gap-3 xl:flex-col xl:gap-0">
            <img
              src={LOGO_SRC}
              alt="Orlando's Grill"
              className="w-14 h-14 rounded-full shadow-md shadow-orange-500/30"
            />
            <div className="xl:hidden">
              <h2 className="font-display text-2xl uppercase tracking-wide text-[#7c2d12] leading-none">
                Orlando&apos;s Grill
              </h2>
              <p className="text-xs text-slate-500 mt-1">Tracker &amp; POS</p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="xl:hidden w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:bg-orange-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1 xl:flex xl:flex-col xl:items-center xl:space-y-0 xl:gap-1.5 xl:px-2">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3.5 rounded-2xl text-sm font-semibold transition-all xl:w-[76px] xl:flex-col xl:gap-1 xl:px-1 xl:py-2.5 xl:text-[11px] ${
                  isActive
                    ? 'bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-md shadow-orange-500/30'
                    : 'text-slate-400 hover:bg-orange-50 hover:text-orange-700'
                }`
              }
            >
              <item.icon className="w-5 h-5 xl:w-[22px] xl:h-[22px]" />
              <span className="xl:hidden">{item.label}</span>
              <span className="hidden xl:inline">{item.short}</span>
              {item.to === '/online' && waiting > 0 && <b className="px-2 rounded-full bg-red-600 text-white text-xs">{waiting}</b>}
            </NavLink>
          ))}
        </nav>

        <div className="mx-3 mt-3 p-3 rounded-2xl bg-orange-50 border border-slate-700 xl:mx-2 xl:p-2 xl:bg-transparent xl:border-0">
          <p className="text-xs text-slate-400 truncate xl:hidden">{user?.email}</p>
          <p className="text-[11px] font-semibold text-orange-600 mb-2 xl:mb-1 xl:text-center">
            {isAdmin ? 'Admin' : 'Staff'}
          </p>
          <button
            onClick={() => signOut()}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white border border-slate-700 hover:bg-red-100 hover:text-red-700 text-xs font-semibold text-slate-400 xl:flex-col xl:gap-1 xl:text-[11px] xl:border-0 xl:bg-transparent"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
        </div>

        <div className="mt-auto p-4 text-xs text-slate-500 text-center xl:hidden">
          Open 7:00 AM – 12:00 MN
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0 overflow-x-hidden">
        <div
          className="hidden xl:block h-[7px]"
          style={{ background: 'repeating-linear-gradient(115deg,#8a4b1f 0 8px,#d9a066 8px 16px)' }}
        />
        <div className="p-3 sm:p-5 xl:px-7 xl:py-5 max-w-[1600px] mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
