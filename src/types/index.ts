export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  unit?: string; // e.g. "pcs", "per gram"
  gramRate?: number; // pesos per gram: the POS asks for grams and works out the price
}

export interface StockEntry {
  [itemId: string]: number;
}

export interface SaleEntry {
  id: string;
  itemId: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  timestamp: number;
  recordedBy?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: 'Cashier' | 'Cook' | 'Server' | 'Manager' | 'Other';
  timeIn?: string;
  timeOut?: string;
}

export interface InventoryLine {
  beginning?: number;
  carried?: number; // what the last shift left behind (kept so the opening check can show differences)
  deliveries?: number;
  sales?: number;
  pullout?: number;
  actual?: number; // physical "Actual Count"
}

export type InventoryMap = Record<string, InventoryLine>;

export type PaymentMethod = 'Cash' | 'GCash' | 'Card';
export type OrderType = 'Dine-in' | 'Take-out';

export interface OrderLine {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number; // before discount
  inventoryId?: string;
  deductions?: { inventoryId: string; qty: number }[]; // exact stock taken, used to reverse on void
  saleId?: string;
}

export interface Order {
  id: string;
  number: number; // running number for the day
  date: string;
  timestamp: number;
  cashier: string;
  orderType: OrderType;
  table?: string;
  lines: OrderLine[];
  subtotal: number;
  discount: number;
  discountNote?: string; // e.g. "Senior/PWD: 2 of 6 customers"
  total: number;
  payment: PaymentMethod;
  tendered?: number;
  change?: number;
  voided?: boolean;
  ownerCharge?: boolean; // taken by the owner: stock is deducted but it is NOT money in (total is 0)
  ownerValue?: number; // what the order would have cost at menu price (for reference only)
}

export interface DailyRecord {
  date: string; // YYYY-MM-DD
  openingStock: StockEntry;
  production: StockEntry;
  sales: SaleEntry[];
  staff: StaffMember[];
  inventory?: InventoryMap; // paper-form style stock sheet
  orders?: Record<string, Order>; // POS orders
  orderCount?: number;
  notes?: string;
  closed: boolean;
  closedAt?: number;
  shiftEndedAt?: number; // set when the cashier presses End Shift
  openingVerified?: boolean; // false = Beginning was carried over and still has to be checked against the shelf
  openingVerifiedBy?: string;
  openingVerifiedAt?: number;
  totalSalesAmount?: number;
  totalItemsSold?: number;
}

export interface DashboardStats {
  totalSales: number;
  totalItems: number;
  topItems: { name: string; qty: number; amount: number }[];
  lowStock: { name: string; remaining: number }[];
  staffCount: number;
}
