/**
 * Pull Engine for Phase 9 Synchronization.
 * Fetches incremental server delta from GET /api/v1/sync/pull/ and safely upserts into Dexie.
 */

import {
  db,
  type DbProduct,
  type DbCategory,
  type DbCart,
  type DbCartItem,
  type DbBill,
  type DbBillItem,
  type DbDailySale,
  type DbDailyExpense,
} from '../../db/schema';
import { apiClient, getAuthToken, getStoredUser } from '../../api/client';
import { getLastPullTimestamp, setLastPullTimestamp } from './syncUtils';
import { syncDailyBalance } from '../dailyBusinessService';
import { type SyncPullResponse } from './syncTypes';

export interface PullResult {
  serverTime: string;
  totalReceived: number;
  breakdown: Record<string, number>;
}

/**
 * Pulls incremental remote changes from Django backend and merges them into Dexie.
 */
export const syncPull = async (deviceId: string): Promise<PullResult> => {
  const token = getAuthToken();
  if (!token) {
    throw new Error('Authentication required for sync pull.');
  }

  const lastPullAt = await getLastPullTimestamp();
  let url = `/sync/pull/?device_id=${encodeURIComponent(deviceId)}`;
  if (lastPullAt) {
    url += `&since=${encodeURIComponent(lastPullAt)}`;
  }

  const response = await apiClient<SyncPullResponse>(url);
  const { server_time, changes } = response;

  const datesToReconcile = new Set<string>();
  const breakdown: Record<string, number> = {
    products: 0,
    categories: 0,
    carts: 0,
    cart_items: 0,
    bills: 0,
    bill_items: 0,
    daily_sales: 0,
    daily_expenses: 0,
  };

  // Perform Dexie transactions table by table for clean atomic boundaries
  if (changes.categories && changes.categories.length > 0) {
    await db.transaction('rw', db.categories, async () => {
      for (const c of changes.categories) {
        const catRecord: DbCategory = {
          id: c.id,
          name: c.name,
          slug: c.slug,
          is_active: c.is_active ?? true,
          updated_at: c.updated_at,
        };
        await db.categories.put(catRecord);
      }
    });
    breakdown.categories = changes.categories.length;
  }

  if (changes.products && changes.products.length > 0) {
    await db.transaction('rw', [db.products, db.priceHistories], async () => {
      for (const p of changes.products) {
        const productRecord: DbProduct = {
          id: p.id,
          name: p.name,
          category: typeof p.category === 'object' && p.category !== null ? p.category.id : p.category,
          category_name: p.category_name || '',
          unit: typeof p.unit === 'object' && p.unit !== null ? p.unit.id : p.unit,
          unit_name: p.unit_name || '',
          current_price: p.current_price?.toString() || '0.00',
          image: p.image || null,
          is_active: p.is_active ?? true,
          aliases: p.aliases || [],
          created_at: p.created_at,
          updated_at: p.updated_at,
        };
        await db.products.put(productRecord);
      }
    });
    breakdown.products = changes.products.length;
  }

  if (changes.carts && changes.carts.length > 0) {
    await db.transaction('rw', db.carts, async () => {
      for (const c of changes.carts) {
        const cartRecord: DbCart = {
          id: c.id,
          customer_name: c.customer_name || 'Unknown Customer',
          status: c.status || 'open',
          created_by: c.created_by || null,
          created_at: c.created_at,
          updated_at: c.updated_at,
        };
        await db.carts.put(cartRecord);
      }
    });
    breakdown.carts = changes.carts.length;
  }

  if (changes.cart_items && changes.cart_items.length > 0) {
    await db.transaction('rw', db.cartItems, async () => {
      for (const ci of changes.cart_items) {
        const cartItemRecord: DbCartItem = {
          id: ci.id,
          cart: typeof ci.cart === 'object' && ci.cart !== null ? ci.cart.id : ci.cart,
          product: typeof ci.product === 'object' && ci.product !== null ? ci.product.id : ci.product,
          product_name_snapshot: ci.product_name_snapshot || '',
          unit_name_snapshot: ci.unit_name_snapshot || '',
          quantity: ci.quantity?.toString() || '1',
          default_price_at_time: ci.default_price_at_time?.toString() || '0.00',
          transaction_price: ci.transaction_price?.toString() || '0.00',
          created_at: ci.created_at,
          updated_at: ci.updated_at,
        };
        await db.cartItems.put(cartItemRecord);
      }
    });
    breakdown.cart_items = changes.cart_items.length;
  }

  if (changes.bills && changes.bills.length > 0) {
    await db.transaction('rw', db.bills, async () => {
      for (const b of changes.bills) {
        const billRecord: DbBill = {
          id: b.id,
          cart: typeof b.cart === 'object' && b.cart !== null ? b.cart.id : b.cart,
          customer_name: b.customer_name || 'Unknown Customer',
          total_amount: b.total_amount?.toString() || '0.00',
          status: b.status || 'GENERATED',
          generated_at: b.generated_at,
          created_by: b.created_by || null,
          created_at: b.created_at,
          updated_at: b.updated_at,
        };
        await db.bills.put(billRecord);
      }
    });
    breakdown.bills = changes.bills.length;
  }

  if (changes.bill_items && changes.bill_items.length > 0) {
    await db.transaction('rw', db.billItems, async () => {
      for (const bi of changes.bill_items) {
        const billItemRecord: DbBillItem = {
          id: bi.id,
          bill: typeof bi.bill === 'object' && bi.bill !== null ? bi.bill.id : bi.bill,
          product_name: bi.product_name || '',
          unit_name: bi.unit_name || '',
          quantity: bi.quantity?.toString() || '1',
          unit_price: bi.unit_price?.toString() || '0.00',
          subtotal: bi.subtotal?.toString() || '0.00',
          created_at: bi.created_at,
          updated_at: bi.updated_at,
        };
        await db.billItems.put(billItemRecord);
      }
    });
    breakdown.bill_items = changes.bill_items.length;
  }

  const currentUser = getStoredUser();
  const fallbackCreatorName = currentUser?.full_name || currentUser?.username || 'Staff';

  if (changes.daily_sales && changes.daily_sales.length > 0) {
    await db.transaction('rw', db.dailySales, async () => {
      for (const s of changes.daily_sales) {
        const saleRecord: DbDailySale = {
          id: s.id,
          date: s.date,
          amount: s.amount?.toString() || '0.00',
          customer_name: s.customer_name || 'Unknown Customer',
          description: s.description || '',
          is_offline_origin: s.is_offline_origin ?? false,
          device_id: s.device_id,
          created_by: s.created_by || null,
          creator_name: s.created_by_name || s.creator_name || fallbackCreatorName,
          created_at: s.created_at,
          updated_at: s.updated_at,
        };
        await db.dailySales.put(saleRecord);
        if (s.date) datesToReconcile.add(s.date);
      }
    });
    breakdown.daily_sales = changes.daily_sales.length;
  }

  if (changes.daily_expenses && changes.daily_expenses.length > 0) {
    await db.transaction('rw', db.dailyExpenses, async () => {
      for (const e of changes.daily_expenses) {
        const expenseRecord: DbDailyExpense = {
          id: e.id,
          date: e.date,
          amount: e.amount?.toString() || '0.00',
          description: e.description || '',
          is_offline_origin: e.is_offline_origin ?? false,
          device_id: e.device_id,
          created_by: e.created_by || null,
          creator_name: e.created_by_name || e.creator_name || fallbackCreatorName,
          created_at: e.created_at,
          updated_at: e.updated_at,
        };
        await db.dailyExpenses.put(expenseRecord);
        if (e.date) datesToReconcile.add(e.date);
      }
    });
    breakdown.daily_expenses = changes.daily_expenses.length;
  }

  // Recalculate daily balances for affected dates
  for (const d of datesToReconcile) {
    try {
      await syncDailyBalance(d);
    } catch (err) {
      console.warn(`Failed to reconcile daily balance for date ${d}:`, err);
    }
  }

  // Safely advance pull cursor only after everything was processed into Dexie
  if (server_time) {
    await setLastPullTimestamp(server_time);
  }

  const totalReceived = Object.values(breakdown).reduce((sum, n) => sum + n, 0);

  return {
    serverTime: server_time,
    totalReceived,
    breakdown,
  };
};
