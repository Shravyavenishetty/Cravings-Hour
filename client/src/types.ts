export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'partner';
  partnerId: string;
}

export interface PartnerAccount {
  name: string;
  email: string;
  role: 'partner';
  status: 'active' | 'inactive';
  lastLoginAt?: string;
}

export interface Partner {
  _id: string;
  code: string;
  fullName: string;
  phone: string;
  email?: string;
  joiningDate: string;
  status: 'active' | 'inactive';
  notes?: string;
  userId?: string | null;
  ownershipPercentage: number | null;
  account?: PartnerAccount | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface OwnershipShare {
  partnerId: string | Partner;
  percentageBasisPoints: number;
}

export interface OwnershipPeriod {
  _id: string;
  effectiveDate: string;
  shares: OwnershipShare[];
  status: 'draft' | 'active' | 'superseded';
  reason?: string;
  previousPeriodId?: string;
  activatedAt?: string;
  createdBy?: { name: string; email: string } | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OwnershipOverview {
  active: OwnershipPeriod | null;
  history: OwnershipPeriod[];
}

export interface AuditEntry {
  _id: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  ip?: string;
  createdAt: string;
}

export interface AuditResponse {
  entries: AuditEntry[];
  total: number;
  skip: number;
  limit: number;
}

export interface PartnersResponse {
  partners: Partner[];
  effectiveDate: string | null;
}

export type TransactionType = 'sale' | 'purchase' | 'expense';

export interface TransactionItem {
  name: string;
  quantity?: string;
  amountPaise: number;
}

export interface Transaction {
  _id: string;
  type: TransactionType;
  date: string;
  amountPaise: number;
  cashPaise: number;
  upiPaise: number;
  category?: string;
  supplier?: string;
  description?: string;
  items?: TransactionItem[];
  status: 'recorded' | 'void';
  createdBy: string;
  createdByName: string;
  voidedAt?: string;
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionSummary {
  salePaise: number;
  purchasePaise: number;
  expensePaise: number;
  cashInPaise: number;
  cashOutPaise: number;
  upiInPaise: number;
  upiOutPaise: number;
  netPaise: number;
  count: number;
}

export interface TransactionsResponse {
  transactions: Transaction[];
  total: number;
  skip: number;
  limit: number;
  summary: TransactionSummary;
}

export interface DailySalesBucket {
  date: string;
  salePaise: number;
  cashPaise: number;
  upiPaise: number;
  count: number;
}

export interface DailySalesResponse {
  days: DailySalesBucket[];
}

export type TransferAccountKey = 'cash' | 'upi' | 'bank';
export type CashBankAccountKey = TransferAccountKey | 'savings' | 'electricity';
export type AccountKey = CashBankAccountKey | 'sharing';

export interface CashBankAccount {
  key: AccountKey;
  name: string;
  type: AccountKey;
  openingBalancePaise: number;
  balancePaise: number;
}

export interface Transfer {
  _id: string;
  date: string;
  fromAccount: CashBankAccountKey;
  toAccount: CashBankAccountKey;
  amountPaise: number;
  note?: string;
  status: 'recorded' | 'void';
  createdBy: string;
  createdByName: string;
  voidedAt?: string;
  voidReason?: string;
  createdAt: string;
}

export interface Movement {
  _id: string;
  kind: 'transaction' | 'transfer' | 'set-aside' | 'advance' | 'distribution';
  type: string;
  date: string;
  amountPaise: number;
  summary: string;
  account: string;
  status: 'recorded' | 'draft' | 'confirmed' | 'void';
  createdByName: string;
  createdAt: string;
}

export interface MovementsResponse {
  movements: Movement[];
  total: number;
  skip: number;
  limit: number;
}

export interface SharingShare {
  partnerId: string;
  fullName: string;
  percentageBasisPoints: number;
}

export interface SharingSummary {
  setAsidePaise: number;
  advancePaise: number;
  distributedPaise: number;
  reservedPaise: number;
}

export interface SharingPeriod {
  _id: string;
  startDate: string;
  endDate?: string;
  status: 'open' | 'closed';
  shares: SharingShare[];
  summary?: SharingSummary;
  closedAt?: string;
  closeReason?: string;
  createdAt?: string;
}

export interface SharingOverview {
  open: SharingPeriod | null;
  summary: SharingSummary;
  sharingBalancePaise: number;
}

export interface SetAside {
  _id: string;
  periodId: string;
  date: string;
  sourceAccount: 'cash' | 'upi';
  amountPaise: number;
  note?: string;
  status: 'recorded' | 'void';
  createdByName: string;
  createdAt: string;
}

export interface SetAsidesResponse {
  setAsides: SetAside[];
  total: number;
  skip: number;
  limit: number;
  totalPaise: number;
}

export interface Advance {
  _id: string;
  periodId: string;
  date: string;
  partnerId: string;
  partnerName: string;
  amountPaise: number;
  note?: string;
  status: 'recorded' | 'void';
  overAdvancePaise?: number;
  warning?: string;
  createdByName: string;
  createdAt: string;
}

export interface AdvancesResponse {
  advances: Advance[];
  total: number;
  skip: number;
  limit: number;
  totalPaise: number;
}

export interface PartnerDistributionPreview {
  partnerId: string;
  partnerName: string;
  percentageBasisPoints: number;
  sharePaise: number;
  advancePaise: number;
  distributedPaise: number;
  remainingPaise: number;
  overAdvancePaise: number;
}

export interface DistributionPreview {
  periodId: string;
  setAsidePaise: number;
  advancePaise: number;
  distributedPaise: number;
  reservedPaise: number;
  partners: PartnerDistributionPreview[];
}

export interface Distribution {
  _id: string;
  periodId: string;
  date: string;
  partnerId: string;
  partnerName: string;
  amountPaise: number;
  payoutAccount: TransferAccountKey;
  note?: string;
  status: 'draft' | 'confirmed' | 'void';
  createdByName: string;
  createdAt: string;
  confirmedAt?: string;
}

export interface DistributionsResponse {
  distributions: Distribution[];
  total: number;
  skip: number;
  limit: number;
  totalPaise: number;
}

export interface BalanceSnapshot {
  cashPaise: number;
  upiPaise: number;
  bankPaise: number;
  sharingPaise: number;
}

export interface ClosingPreview {
  date: string;
  expected: BalanceSnapshot;
  setAsidePaise: number;
}

export interface DailyClosing {
  _id: string;
  date: string;
  expected: BalanceSnapshot;
  actual: BalanceSnapshot;
  variance: BalanceSnapshot;
  setAsidePaise: number;
  notes?: string;
  status: 'draft' | 'confirmed';
  createdAt: string;
  confirmedAt?: string;
}

export interface ClosingListResponse {
  closings: DailyClosing[];
  total: number;
  skip: number;
  limit: number;
}

export type ReportView = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface ReportRange {
  view: ReportView;
  from: string;
  to: string;
  label: string;
}

export interface ReportTransaction {
  _id: string;
  date: string;
  type: 'sale' | 'purchase' | 'expense';
  amountPaise: number;
  cashPaise: number;
  upiPaise: number;
  category?: string;
  supplier?: string;
  description?: string;
  status: 'recorded' | 'void';
  createdByName: string;
}

export interface ProfitLossSummary {
  salesPaise: number;
  purchasesPaise: number;
  expensesPaise: number;
  grossProfitPaise: number;
  netProfitPaise: number;
  marginBasisPoints: number;
}

export interface ReportBucket {
  key: string;
  salePaise: number;
  purchasePaise: number;
  expensePaise: number;
  netPaise: number;
  count: number;
}

export interface CategoryBreakdown {
  key: string;
  label: string;
  salePaise: number;
  purchasePaise: number;
  expensePaise: number;
  netPaise: number;
  count: number;
}

export interface PaymentModeBreakdown {
  key: 'cash' | 'upi';
  inPaise: number;
  outPaise: number;
  netPaise: number;
}

export interface SharingReportSummary {
  setAsidePaise: number;
  advancePaise: number;
  distributedPaise: number;
}

export interface ReportData {
  range: ReportRange;
  summary: TransactionSummary;
  profitLoss: ProfitLossSummary;
  buckets: ReportBucket[];
  categories: CategoryBreakdown[];
  paymentModes: PaymentModeBreakdown[];
  closings: { total: number; confirmed: number; draft: number };
  sharing: SharingReportSummary;
  transactions: ReportTransaction[];
}

export interface ProfitLossResponse {
  range: ReportRange;
  profitLoss: ProfitLossSummary;
  buckets: ReportBucket[];
  categories: CategoryBreakdown[];
  summary: TransactionSummary;
}

export interface PartnerStatementEntry {
  date: string;
  type: 'allocation' | 'advance' | 'distribution';
  description: string;
  amountPaise: number;
  status: 'recorded' | 'confirmed';
}

export interface PartnerStatement {
  partner: { id: string; fullName: string };
  range: ReportRange;
  summary: {
    allocatedPaise: number;
    advancePaise: number;
    distributedPaise: number;
    remainingPaise: number;
    overAdvancePaise: number;
  };
  entries: PartnerStatementEntry[];
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductVariant {
  name: string;
  pricePaise: number;
}

export interface ProductTopping {
  name: string;
  pricePaise: number;
}

export interface Product {
  _id: string;
  categoryId: string;
  name: string;
  description?: string;
  variants: ProductVariant[];
  toppings: ProductTopping[];
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MenuResponse {
  categories: Category[];
  products: Product[];
}

export interface OrderItem {
  productId: string;
  productName: string;
  categoryName: string;
  variantName: string;
  unitPricePaise: number;
  toppings: ProductTopping[];
  quantity: number;
  lineTotalPaise: number;
}

export interface CustomerOrder {
  _id: string;
  orderNumber: string;
  date: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItem[];
  itemsTotalPaise?: number;
  roundOffPaise?: number;
  totalPaise: number;
  cashPaise: number;
  upiPaise: number;
  notes?: string;
  transactionId?: string;
  status: 'recorded' | 'void';
  createdBy: string;
  createdByName: string;
  voidedAt?: string;
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrdersResponse {
  orders: CustomerOrder[];
  total: number;
  summary: {
    totalPaise: number;
    itemsTotalPaise?: number;
    roundOffPaise?: number;
    cashPaise: number;
    upiPaise: number;
    count: number;
  };
  skip: number;
  limit: number;
}

export interface ItemSaleVariant {
  variantName: string;
  quantity: number;
  revenuePaise: number;
}

export interface ItemSaleProduct {
  productName: string;
  totalQuantity: number;
  totalRevenuePaise: number;
  variants: ItemSaleVariant[];
}

export interface ItemSalesResponse {
  products: ItemSaleProduct[];
  totalQuantity: number;
  totalRevenuePaise: number;
}
