export type LanguageCode = 'en' | 'te' | 'hi';

export type UserRole = 'customer' | 'owner' | 'admin' | 'kitchen' | 'waiter' | 'cashier';

export type KitchenStation =
  | 'Tea & Coffee'
  | 'Tiffins'
  | 'Chaat'
  | 'Snacks'
  | 'Fast Food'
  | 'Cold Beverages'
  | 'Desserts';

export type OrderStatus =
  | 'Pending Payment'
  | 'Order Placed'
  | 'Accepted'
  | 'Preparing'
  | 'Partially Ready'
  | 'Ready'
  | 'Served'
  | 'Completed'
  | 'Cancelled'
  | 'Refund Pending'
  | 'Refunded';

export type TableStatus =
  | 'Available'
  | 'Occupied'
  | 'Order Placed'
  | 'Preparing'
  | 'Food Ready'
  | 'Served'
  | 'Bill Requested'
  | 'Cleaning'
  | 'Reserved'
  | 'Inactive';

export type PaymentMethod = 'cash' | 'razorpay' | 'upi_counter' | 'card_counter' | 'split';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refund_pending' | 'refunded';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  loyaltyPoints: number;
  preferredLanguage: LanguageCode;
  acceptedTermsAt?: string;
  deletionRequested?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WorkShift = 'Morning' | 'Evening' | 'Full Day' | 'Night';

export type StaffPermission =
  | 'manage_orders'
  | 'manage_menu'
  | 'manage_inventory'
  | 'manage_tables'
  | 'manage_billing'
  | 'manage_staff'
  | 'view_reports';

export const ALL_PERMISSIONS: { id: StaffPermission; label: string }[] = [
  { id: 'manage_orders', label: 'Orders & KDS' },
  { id: 'manage_menu', label: 'Menu & Pricing' },
  { id: 'manage_inventory', label: 'Inventory' },
  { id: 'manage_tables', label: 'Tables & QR' },
  { id: 'manage_billing', label: 'Billing & POS' },
  { id: 'manage_staff', label: 'Staff & Attendance' },
  { id: 'view_reports', label: 'Reports & Export' },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<Exclude<UserRole, 'customer'>, StaffPermission[]> = {
  owner: ['manage_orders', 'manage_menu', 'manage_inventory', 'manage_tables', 'manage_billing', 'manage_staff', 'view_reports'],
  admin: ['manage_orders', 'manage_menu', 'manage_inventory', 'manage_tables', 'manage_billing', 'manage_staff', 'view_reports'],
  kitchen: ['manage_orders', 'manage_inventory'],
  waiter: ['manage_orders', 'manage_tables'],
  cashier: ['manage_orders', 'manage_billing', 'view_reports'],
};

export interface StaffRole {
  uid: string;
  email: string;
  name: string;
  mobile?: string;
  role: Exclude<UserRole, 'customer'>;
  branchId: string;
  station?: string;
  shift?: WorkShift;
  permissions?: StaffPermission[];
  inviteId?: string;
  active: boolean;
  updatedAt: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  name: string;
  mobile: string;
  role: Exclude<UserRole, 'customer'>;
  branchId: string;
  shift: WorkShift;
  permissions: StaffPermission[];
  active: boolean;
  claimedByUid?: string;
  invitedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  employeeKey: string;
  employeeUid?: string;
  employeeEmail: string;
  employeeName: string;
  branchId: string;
  shift: WorkShift;
  date: string;
  status: 'present' | 'late' | 'absent' | 'half_day';
  checkInAt: string;
  checkOutAt?: string;
  recordedBy: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  branchId?: string;
  summary: string;
  createdAt: string;
}

export interface Branch {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  hours: string;
  gstNumber?: string;
  taxRatePercent: number;
  active: boolean;
}

export interface CafeTable {
  id: string;
  branchId: string;
  number: string;
  capacity: number;
  status: TableStatus;
  qrVersion: number;
  qrActive: boolean;
  section?: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  nameTe?: string;
  nameHi?: string;
  sortOrder: number;
  station: KitchenStation;
  image?: string;
  active: boolean;
}

export interface ProductVariant {
  label: string;
  priceDelta: number;
}

export interface ProductAddon {
  label: string;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  nameTe?: string;
  nameHi?: string;
  description?: string;
  categoryId: string;
  station: KitchenStation;
  image?: string;
  price: number;
  prepCost: number;
  prepTimeMins: number;
  available: boolean;
  isVeg: boolean;
  allergens?: string[];
  discountPercent?: number;
  hsnCode?: string;
  featured?: boolean;
  variants?: ProductVariant[];
  addons?: ProductAddon[];
}

export interface OrderItem {
  productId: string;
  name: string;
  station: KitchenStation;
  qty: number;
  unitPrice: number;
  variant?: string;
  addons?: string[];
  addonTotal?: number;
  instructions?: string;
  itemStatus: 'Queued' | 'Preparing' | 'Ready' | 'Served';
  prepCost?: number;
}

export interface CafeOrder {
  id: string;
  orderNumber: string;
  invoiceNumber?: string;
  branchId: string;
  tableId?: string;
  tableNumber?: string;
  orderType: 'dine_in' | 'takeaway' | 'counter';
  customerId: string;
  customerName: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef?: string;
  subtotal: number;
  discountAmount?: number;
  taxAmount: number;
  totalAmount: number;
  couponCode?: string;
  loyaltyRedeemed?: number;
  notes?: string;
  idempotencyKey?: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRequest {
  id: string;
  branchId: string;
  tableNumber: string;
  type: 'water' | 'tissue' | 'assistance' | 'bill' | 'cleaning';
  note?: string;
  status: 'open' | 'resolved';
  createdBy: string;
  createdAt: string;
}

export interface Offer {
  id: string;
  code: string;
  title: string;
  discountType: 'percentage' | 'fixed';
  value: number;
  minOrderAmount: number;
  branchId?: string;
  active: boolean;
  expiresAt?: string;
}

export interface Ingredient {
  id: string;
  branchId: string;
  name: string;
  unit: string;
  currentStock: number;
  minThreshold: number;
  costPerUnit: number;
  supplier?: string;
  expiryDate?: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  branchId: string;
  ingredientId: string;
  ingredientName: string;
  delta: number;
  reason: 'restock' | 'order_deduction' | 'wastage' | 'adjustment';
  note?: string;
  recordedBy: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  branchId: string;
  category: string;
  description: string;
  amount: number;
  recordedBy: string;
  createdAt: string;
}

export interface FeedbackEntry {
  id: string;
  branchId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface CashRegister {
  id: string;
  branchId: string;
  cashierUid: string;
  openingBalance: number;
  closingBalance?: number;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt?: string;
}

export interface Reservation {
  id: string;
  branchId: string;
  customerId: string;
  customerName: string;
  partySize: number;
  reservedFor: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  createdAt: string;
}

export interface CartItem {
  key: string;
  product: Product;
  qty: number;
  variant?: ProductVariant;
  addons: ProductAddon[];
  instructions: string;
}

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  'Pending Payment': ['Order Placed', 'Cancelled'],
  'Order Placed': ['Accepted', 'Preparing', 'Cancelled'],
  Accepted: ['Preparing', 'Cancelled'],
  Preparing: ['Partially Ready', 'Ready', 'Cancelled'],
  'Partially Ready': ['Ready', 'Served', 'Cancelled'],
  Ready: ['Served', 'Completed'],
  Served: ['Completed', 'Refund Pending'],
  Completed: ['Refund Pending'],
  Cancelled: ['Refund Pending'],
  'Refund Pending': ['Refunded'],
  Refunded: [],
};

export const KITCHEN_STATIONS: KitchenStation[] = [
  'Tea & Coffee',
  'Tiffins',
  'Chaat',
  'Snacks',
  'Fast Food',
  'Cold Beverages',
  'Desserts',
];

export const BOOTSTRAP_OWNER_EMAIL = 'keerthiprudvi599@gmail.com';

