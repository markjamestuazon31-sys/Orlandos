import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';
import AuthProvider from './components/AuthProvider';
import { RequireAdmin, RequireAuth } from './components/RouteGuards';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import OpeningStock from './pages/OpeningStock';
import Production from './pages/Production';
import Sales from './pages/Sales';
import Staff from './pages/Staff';
import Report from './pages/Report';
import InventorySheet from './pages/InventorySheet';
import InventoryHistory from './pages/InventoryHistory';
import POS from './pages/POS';
import CustomerOrder from './pages/CustomerOrder';
import OnlineOrders from './pages/OnlineOrders';
import { useAuth } from './lib/authContext';

// "/" shows the Dashboard for the admin, and the POS for everyone else.
function Home() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Dashboard /> : <Navigate to="/pos" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/order" element={<CustomerOrder />} />
          <Route path="/login" element={<Login />} />

          <Route element={<RequireAuth />}>
            <Route path="/" element={<Layout />}>
              <Route index element={<Home />} />

              {/* admin + staff */}
              <Route path="pos" element={<POS />} />
              <Route path="online" element={<OnlineOrders />} />
              <Route path="inventory" element={<InventorySheet />} />

              {/* admin only */}
              <Route element={<RequireAdmin />}>
                <Route path="inventory-history" element={<InventoryHistory />} />
                <Route path="inventory-history/:date" element={<InventoryHistory />} />
                <Route path="opening" element={<OpeningStock />} />
                <Route path="production" element={<Production />} />
                <Route path="sales" element={<Sales />} />
                <Route path="staff" element={<Staff />} />
                <Route path="report" element={<Report />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
