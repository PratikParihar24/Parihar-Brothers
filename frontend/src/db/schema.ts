import Dexie, { type Table } from 'dexie';

/**
 * Dexie.js IndexedDB Schema mirroring backend syncable models (Phases 3, 5, 6, 7 & 8).
 * PROJECT_SRS.md §4, §8, §9 and §13.
 */

export interface DbProduct {
  id: string; // UUID
  name: string;
  category: number;
  category_name?: string;
  unit: number;
  unit_name?: string;
  current_price: string;
  image?: string | null;
  is_active: boolean;
  aliases?: Array<{ id?: number; alias: string }>;
  created_at?: string;
  updated_at?: string;
}

export interface DbCategory {
  id: number;
  name: string;
  slug?: string;
  is_active: boolean;
  updated_at?: string;
}

export interface DbUnit {
  id: number;
  name: string;
}

export interface DbPriceHistory {
  id: string; // UUID or string id
  product_id: string; // Product UUID
  price: string;
  changed_at: string;
  changed_by?: number | null;
  changed_by_name?: string;
}

export interface DbCart {
  id: string; // UUID
  customer_name: string;
  status: 'open' | 'billed' | 'checked_out' | 'voided';
  created_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface DbCartItem {
  id: string; // UUID
  cart: string; // Cart UUID
  product: string; // Product UUID
  product_name_snapshot: string;
  unit_name_snapshot: string;
  quantity: string;
  default_price_at_time: string;
  transaction_price: string;
  created_at?: string;
  updated_at?: string;
}

export interface DbBill {
  id: string; // UUID
  cart: string; // Cart UUID
  customer_name: string;
  total_amount: string;
  status: 'DRAFT' | 'GENERATED';
  generated_at?: string | null;
  created_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface DbBillItem {
  id: string; // UUID
  bill: string; // Bill UUID
  product_name: string;
  unit_name: string;
  quantity: string;
  unit_price: string;
  subtotal: string;
  created_at?: string;
  updated_at?: string;
}

export interface DbDailySale {
  id: string; // UUID
  date: string; // YYYY-MM-DD
  amount: string;
  customer_name: string;
  description: string;
  is_offline_origin: boolean;
  device_id?: string;
  created_by?: number | null;
  creator_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DbDailyExpense {
  id: string; // UUID
  date: string; // YYYY-MM-DD
  amount: string;
  description: string;
  is_offline_origin: boolean;
  device_id?: string;
  created_by?: number | null;
  creator_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DbDailyBalance {
  id: string; // date or UUID
  date: string; // YYYY-MM-DD (unique key)
  previous_balance: string;
  sales_total: string;
  expense_total: string;
  current_balance: string;
  is_reconciled?: boolean;
  updated_at?: string;
}

export interface DbSyncMeta {
  key: string;
  value: string;
}

export type SyncModelName =
  | 'Product'
  | 'Category'
  | 'Cart'
  | 'CartItem'
  | 'Bill'
  | 'BillItem'
  | 'DailySale'
  | 'DailyExpense';

export type SyncAction = 'create' | 'update';

export type SyncMutationStatus = 'pending' | 'in_flight' | 'failed' | 'completed';

export interface DbSyncMutation {
  id: string; // Client UUID (idempotency key)
  model_name: SyncModelName;
  record_id: string; // UUID or string ID of target record
  action: SyncAction;
  payload: Record<string, any>;
  device_id: string;
  client_timestamp: string; // ISO string
  status: SyncMutationStatus;
  retry_count: number;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

export class PariharDatabase extends Dexie {
  products!: Table<DbProduct, string>;
  categories!: Table<DbCategory, number>;
  units!: Table<DbUnit, number>;
  priceHistories!: Table<DbPriceHistory, string>;
  carts!: Table<DbCart, string>;
  cartItems!: Table<DbCartItem, string>;
  bills!: Table<DbBill, string>;
  billItems!: Table<DbBillItem, string>;
  dailySales!: Table<DbDailySale, string>;
  dailyExpenses!: Table<DbDailyExpense, string>;
  dailyBalances!: Table<DbDailyBalance, string>;
  syncMeta!: Table<DbSyncMeta, string>;
  syncOutbox!: Table<DbSyncMutation, string>;
  khataCustomers!: Table<DbKhataCustomer, string>;
  khataEntries!: Table<DbKhataEntry, string>;

  constructor() {
    super('PariharBrothersDB');
    this.version(2).stores({
      products: 'id, name, category, is_active, updated_at',
      categories: 'id, name, slug, is_active, updated_at',
      carts: 'id, status, customer_name, updated_at',
      cartItems: 'id, cart, product, updated_at',
      bills: 'id, cart, customer_name, status, generated_at, updated_at',
      billItems: 'id, bill, updated_at',
      dailySales: 'id, date, customer_name, updated_at',
      dailyExpenses: 'id, date, updated_at',
      dailyBalances: 'date, id, updated_at',
      syncMeta: 'key',
    });

    // Version 3: Added priceHistories and units tables for Phase 8 Product Management
    this.version(3).stores({
      products: 'id, name, category, is_active, updated_at',
      categories: 'id, name, slug, is_active, updated_at',
      units: 'id, name',
      priceHistories: 'id, product_id, changed_at',
      carts: 'id, status, customer_name, updated_at',
      cartItems: 'id, cart, product, updated_at',
      bills: 'id, cart, customer_name, status, generated_at, updated_at',
      billItems: 'id, bill, updated_at',
      dailySales: 'id, date, customer_name, updated_at',
      dailyExpenses: 'id, date, updated_at',
      dailyBalances: 'date, id, updated_at',
      syncMeta: 'key',
    });

    // Version 4: Added syncOutbox table for Phase 9 Offline Synchronization Engine
    this.version(4).stores({
      products: 'id, name, category, is_active, updated_at',
      categories: 'id, name, slug, is_active, updated_at',
      units: 'id, name',
      priceHistories: 'id, product_id, changed_at',
      carts: 'id, status, customer_name, updated_at',
      cartItems: 'id, cart, product, updated_at',
      bills: 'id, cart, customer_name, status, generated_at, updated_at',
      billItems: 'id, bill, updated_at',
      dailySales: 'id, date, customer_name, updated_at',
      dailyExpenses: 'id, date, updated_at',
      dailyBalances: 'date, id, updated_at',
      syncMeta: 'key',
      syncOutbox: 'id, model_name, record_id, status, created_at, retry_count',
    });

    // Version 5: Added khataCustomers and khataEntries for Customer Khata / Due Ledger
    this.version(5).stores({
      products: 'id, name, category, is_active, updated_at',
      categories: 'id, name, slug, is_active, updated_at',
      units: 'id, name',
      priceHistories: 'id, product_id, changed_at',
      carts: 'id, status, customer_name, updated_at',
      cartItems: 'id, cart, product, updated_at',
      bills: 'id, cart, customer_name, status, generated_at, updated_at',
      billItems: 'id, bill, updated_at',
      dailySales: 'id, date, customer_name, updated_at',
      dailyExpenses: 'id, date, updated_at',
      dailyBalances: 'date, id, updated_at',
      syncMeta: 'key',
      syncOutbox: 'id, model_name, record_id, status, created_at, retry_count',
      khataCustomers: 'id, name, is_active, updated_at',
      khataEntries: 'id, customer, date, updated_at',
    });
  }
}

export interface DbKhataCustomer {
  id: string;
  name: string;
  phone?: string;
  notes?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbKhataEntry {
  id: string;
  customer: string;
  date: string; // YYYY-MM-DD
  bill_amount: string;
  paid_amount: string;
  notes?: string;
  photo_urls: string[];
  created_at: string;
  updated_at: string;
}

export const db = new PariharDatabase();

