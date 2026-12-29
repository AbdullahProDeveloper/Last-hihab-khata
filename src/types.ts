export type Lang = 'bn' | 'en';
export type ViewId =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'inventory'
  | 'purchases'
  | 'expenses'
  | 'due'
  | 'suppliers'
  | 'cashbox'
  | 'invoices'
  | 'barcodes'
  | 'reports'
  | 'search'
  | 'admin'
  | 'settings';

export type PeriodId = 'today' | 'yesterday' | 'week' | 'month' | 'year' | 'all';
export type PaymentMethod = 'CASH' | 'CREDIT' | 'MOBILE_BANKING';
export type AnimLevel = 'off' | 'subtle' | 'smooth' | 'dynamic';
export type DensityMode = 'comfortable' | 'compact';
export type InvoiceImagePosition = 'top' | 'bottom' | 'stamp';

export interface UserPermissions {
  canCreateSales: boolean;
  canCreatePurchases: boolean;
  canManageInventory: boolean;
  canCreateExpenses: boolean;
  canManageCustomers: boolean;
  canRecordDuePayments: boolean;
  canManageCashbox: boolean;
}

export interface UserStats {
  productsCount: number;
  salesCount: number;
  salesTotal: number;
  purchasesCount: number;
  purchasesTotal: number;
  expensesCount: number;
  expensesTotal: number;
  customersCount: number;
  customerDueTotal: number;
  suppliersCount: number;
  supplierDueTotal: number;
  cashboxBalance: number;
}

export interface User {
  id: string;
  fullName: string;
  username: string;
  email: string;
  mobile: string;
  role: 'ADMIN' | 'MANAGER' | 'USER';
  status: string;
  bannedUntil?: string;
  isDeleted?: boolean;
  permissions: UserPermissions;
  lastLoginAt?: string;
  createdAt?: string;
  stats?: UserStats;
}

export interface Category {
  id: string;
  name: string;
  nameBn?: string;
  ownerUserId?: string;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  sku: string;
  barcode: string;
  barcodeFormat?: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  stockQty: number;
  minStockLevel: number;
  isDeleted?: boolean;
}

export interface SaleItem {
  id?: string;
  saleId?: string;
  productId: string;
  productName: string;
  sku?: string;
  qty: number;
  unitPrice: number;
  unitCost?: number;
  discount?: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  invoiceNo: string;
  clientTxId?: string;
  customerId?: string;
  customerName: string;
  customerMobile?: string;
  subtotal: number;
  discount: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  cogsTotal: number;
  grossProfit: number;
  paymentMethod: PaymentMethod;
  initialPayMethod?: string;
  mobileProvider?: string;
  mobileTxId?: string;
  mobileNumber?: string;
  notes?: string;
  items: SaleItem[];
  isDeleted?: boolean;
  ownerUserId?: string;
  ownerName?: string;
  date: string;
  time?: string;
  createdAt?: string;
}

export interface PurchaseItem {
  id?: string;
  purchaseId?: string;
  productId: string;
  productName: string;
  sku?: string;
  qty: number;
  unitCost: number;
  lineTotal: number;
}

export interface Purchase {
  id: string;
  invoiceNo: string;
  clientTxId?: string;
  supplierId: string;
  supplierName: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  initialPayMethod?: string;
  mobileProvider?: string;
  mobileTxId?: string;
  notes?: string;
  items: PurchaseItem[];
  isDeleted?: boolean;
  ownerUserId?: string;
  ownerName?: string;
  date: string;
  time?: string;
  createdAt?: string;
}

export interface Expense {
  id: string;
  clientTxId?: string;
  title: string;
  category: string;
  amount: number;
  paymentMethod: 'CASH' | 'MOBILE_BANKING';
  mobileProvider?: string;
  mobileTxId?: string;
  description?: string;
  isDeleted?: boolean;
  ownerUserId?: string;
  ownerName?: string;
  date: string;
  time?: string;
  createdAt?: string;
}

export interface Customer {
  id: string;
  customerCode?: string;
  name: string;
  mobile?: string;
  address?: string;
  notes?: string;
  totalSales: number;
  totalPaid: number;
  totalDue: number;
  isDeleted?: boolean;
}

export interface Supplier {
  id: string;
  supplierCode?: string;
  name: string;
  businessName?: string;
  mobile?: string;
  address?: string;
  notes?: string;
  totalPurchases: number;
  totalPaid: number;
  totalDue: number;
  isDeleted?: boolean;
}

export interface DuePayment {
  id: string;
  receiptNo: string;
  clientTxId?: string;
  customerId: string;
  customerName: string;
  amount: number;
  paymentMethod: 'CASH' | 'MOBILE_BANKING';
  mobileProvider?: string;
  mobileTxId?: string;
  previousDue: number;
  remainingDue: number;
  notes?: string;
  ownerName?: string;
  date: string;
  time?: string;
  createdAt?: string;
}

export interface SupplierPayment {
  id: string;
  receiptNo: string;
  clientTxId?: string;
  supplierId: string;
  supplierName: string;
  amount: number;
  paymentMethod: 'CASH' | 'MOBILE_BANKING';
  mobileProvider?: string;
  mobileTxId?: string;
  previousDue: number;
  remainingDue: number;
  notes?: string;
  ownerName?: string;
  date: string;
  time?: string;
  createdAt?: string;
}

export interface Cashbox {
  id: string;
  date: string;
  status: 'OPEN' | 'CLOSED';
  openingBalance: number;
  cashSales: number;
  customerCashPayments: number;
  otherCashIn: number;
  cashDeposits: number;
  cashPurchases: number;
  cashExpenses: number;
  supplierCashPayments: number;
  cashWithdrawals: number;
  otherCashOut: number;
  expectedClosing: number;
  actualCounted?: number | string;
  difference?: number | string;
  closingNote?: string;
  openedBy?: string;
  openedAt?: string;
  closedBy?: string;
  closedAt?: string;
}

export interface CashTransaction {
  id: string;
  cashboxId?: string;
  date: string;
  time?: string;
  type: string;
  direction: 'IN' | 'OUT';
  amount: number;
  referenceId?: string;
  referenceType?: string;
  note?: string;
  ownerName?: string;
  createdAt?: string;
}

export interface AppNotification {
  id: string;
  type?: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  title: string;
  message: string;
  isRead: boolean | string;
  targetRole?: string;
  createdAt?: string;
}

export interface ShopSettings {
  shopName?: string;
  shopNameBn?: string;
  ownerName?: string;
  businessType?: string;
  tagline?: string;
  phone?: string;
  phone2?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  facebook?: string;
  address?: string;
  city?: string;
  licenseNo?: string;
  openingHours?: string;
  shopBio?: string;
  logoDataUrl?: string;
  invoiceTitleEn?: string;
  invoiceTitleBn?: string;
  invoicePrefix?: string;
  invoicePaperSize?: 'A4' | '80mm' | '58mm';
  thermalWidth?: '80mm' | '58mm';
  taxRate?: number | string;
  invoiceAccentColor?: string;
  invoiceTerms?: string;
  invoiceTermsBn?: string;
  invoiceSignatory?: string;
  invoiceFooter?: string;
  invoiceFooterBn?: string;
  invoiceShowLogo?: boolean | string;
  invoiceShowLicense?: boolean | string;
  invoiceShowSeller?: boolean | string;
  invoiceShowCustomerPhone?: boolean | string;
  invoiceShowPaymentDetails?: boolean | string;
  invoiceShowSignatures?: boolean | string;
  invoiceImageDataUrl?: string;
  invoiceImagePosition?: InvoiceImagePosition;
  invoiceShowImage?: boolean | string;
  uiPrefsJson?: string;
  autoApproveUsers?: boolean | string;
}

export interface AppearancePrefs {
  fontSize: number; // 12 to 18 px
  accentColor: string; // hex
  dark: boolean;
  animLevel: AnimLevel;
  density: DensityMode;
  bgImageDataUrl: string;
  bgOpacity: number; // 0.04 to 0.45
  bgBlur: number; // 0 to 14 px
  mobileShortcutBar: boolean;
}

export interface BootstrapData {
  user: User;
  workspaceUserId: string;
  workspaceOwnerName: string;
  workspaceViewAll: boolean;
  settings: ShopSettings;
  categories: Category[];
  products: Product[];
  sales: Sale[];
  purchases: Purchase[];
  expenses: Expense[];
  customers: Customer[];
  suppliers: Supplier[];
  duePayments: DuePayment[];
  supplierPayments: SupplierPayment[];
  stockLedger?: Array<Record<string, unknown>>;
  cashbox: Cashbox | null;
  cashboxHistory?: Cashbox[];
  cashTransactions: CashTransaction[];
  notifications: AppNotification[];
  lastSyncedAt?: string;
}

export interface OfflineQueueItem {
  clientTxId: string;
  action: string;
  ownerUserId: string;
  actorUserId?: string;
  createdAt: string;
  payload: Record<string, unknown>;
  retries?: number;
  lastError?: string;
}

export interface CartItem {
  productId: string;
  name: string;
  sku: string;
  qty: number;
  qtyInput: string;
  unitPrice: number;
  priceInput: string;
  catalogPrice: number;
  costPrice: number;
  maxStock: number;
}

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
}

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

export interface CalcHistoryEntry {
  id: string;
  mode: 'STD' | 'PROFIT' | 'DISC' | 'UNIT';
  expr: string;
  result: string;
  note: string;
  dateLabel: string;
}

export interface ResetRequestItem {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  email: string;
  mobile?: string;
  status: string;
  requestedAt?: string;
}

export interface AuditLogItem {
  id: string;
  username: string;
  actionType: string;
  module: string;
  summary: string;
  result: string;
  timestamp?: string;
}

export interface RecycleBinItem {
  id: string;
  originalModule: string;
  originalRecordId: string;
  label: string;
  deletedByName?: string;
  deletedAt?: string;
}

export interface AdminDataState {
  users: User[];
  resets: ResetRequestItem[];
  audit: AuditLogItem[];
  recycle: RecycleBinItem[];
  loaded: boolean;
}
