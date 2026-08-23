/**
 * Pure calculation, aggregation, and atomic transaction services for the Daily Business module.
 * PROJECT_SRS.md §8 (Daily Operations & Cash Ledger).
 */

import { type DbDailySale, type DbDailyExpense, type DbDailyBalance, db } from '../db/schema';
import { getStoredUser } from '../api/client';
import { createSyncMutation } from './sync/syncQueue';
import { syncEngine } from './sync/syncEngine';

export interface DailySummary {
  date: string;
  totalSales: number;
  totalExpenses: number;
  revenue: number;
  previousBalance: number;
  currentBalance: number;
}

/**
 * Returns formatted initials for a user with custom collision overrides.
 * Custom Overrides:
 * - Prakash Parihar -> "PR"
 * - Pratik Parihar -> "PY"
 * - Prince Parihar -> "PC"
 * General:
 * - "Akash Parihar" -> "AP"
 * - First letter of First Name + First letter of Last Name (e.g. "Rohit Sharma" -> "RS")
 */
export const getUserInitials = (fullName?: string, username?: string): string => {
  let name = (fullName || username || '').trim();
  if (!name || name.toLowerCase() === 'staff') {
    const current = getStoredUser();
    if (current?.full_name) {
      name = current.full_name;
    } else {
      return 'PB';
    }
  }

  const normalized = name.toLowerCase();

  // Custom overrides for specific family members to prevent PP collisions
  if (normalized.includes('prakash')) {
    return 'PR';
  }
  if (normalized.includes('pratik')) {
    return 'PY';
  }
  if (normalized.includes('prince')) {
    return 'PC';
  }

  // General rule: Initials of first name and last name/surname
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  } else if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  } else if (parts.length === 1) {
    return parts[0][0].toUpperCase();
  }

  return 'PB';
};

/**
 * Returns formatted initials and display name for a creator.
 */
export const getUserAttribution = (fullName?: string, username?: string): { initials: string; name: string } => {
  let name = (fullName || username || '').trim();
  if (!name || name.toLowerCase() === 'staff') {
    const current = getStoredUser();
    name = current?.full_name || current?.username || 'Staff';
  }

  const initials = getUserInitials(name);
  return { initials, name };
};

/**
 * Formats a local Date into YYYY-MM-DD format (prevents UTC timezone shift errors).
 */
export const formatLocalDate = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Parses YYYY-MM-DD safely into local Date object.
 */
export const parseLocalDate = (dateStr: string): Date => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Computes date string for previous day.
 */
export const getPreviousDateStr = (dateStr: string): string => {
  const current = parseLocalDate(dateStr);
  current.setDate(current.getDate() - 1);
  return formatLocalDate(current);
};

/**
 * Calculates total sales amount from sales list.
 */
export const calculateTotalSales = (sales: DbDailySale[]): number => {
  return sales.reduce((acc, s) => acc + (parseFloat(s.amount) || 0), 0);
};

/**
 * Calculates total expenses amount from expenses list.
 */
export const calculateTotalExpenses = (expenses: DbDailyExpense[]): number => {
  return expenses.reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
};

/**
 * Computes full daily ledger summary (Previous Balance + Sales - Expenses = Current Balance).
 */
export const calculateDailySummary = async (
  dateStr: string,
  sales: DbDailySale[],
  expenses: DbDailyExpense[]
): Promise<DailySummary> => {
  const totalSales = calculateTotalSales(sales);
  const totalExpenses = calculateTotalExpenses(expenses);
  const revenue = totalSales - totalExpenses;

  // Retrieve previous day's current balance
  const prevDateStr = getPreviousDateStr(dateStr);
  const prevBalanceRecord = await db.dailyBalances.get(prevDateStr);

  const previousBalance = prevBalanceRecord
    ? parseFloat(prevBalanceRecord.current_balance) || 0
    : 0;

  const currentBalance = previousBalance + totalSales - totalExpenses;

  return {
    date: dateStr,
    totalSales,
    totalExpenses,
    revenue,
    previousBalance,
    currentBalance,
  };
};

/**
 * Recalculates and persists DailyBalance record in Dexie atomically.
 */
export const syncDailyBalance = async (dateStr: string): Promise<DbDailyBalance> => {
  const sales = await db.dailySales.where('date').equals(dateStr).toArray();
  const expenses = await db.dailyExpenses.where('date').equals(dateStr).toArray();
  const summary = await calculateDailySummary(dateStr, sales, expenses);

  const balanceRecord: DbDailyBalance = {
    id: dateStr,
    date: dateStr,
    previous_balance: summary.previousBalance.toFixed(2),
    sales_total: summary.totalSales.toFixed(2),
    expense_total: summary.totalExpenses.toFixed(2),
    current_balance: summary.currentBalance.toFixed(2),
    updated_at: new Date().toISOString(),
  };

  await db.dailyBalances.put(balanceRecord);
  return balanceRecord;
};

/**
 * Creates a new DailySale entry in Dexie and updates DailyBalance.
 */
export const createDailySale = async (payload: {
  date: string;
  amount: string | number;
  customer_name?: string;
  description?: string;
}): Promise<DbDailySale> => {
  const user = getStoredUser();
  const numAmount = typeof payload.amount === 'number' ? payload.amount : parseFloat(payload.amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    throw new Error('Sale amount must be a positive number.');
  }

  const nowIso = new Date().toISOString();
  const newSale: DbDailySale = {
    id: crypto.randomUUID(),
    date: payload.date,
    amount: numAmount.toFixed(2),
    customer_name: payload.customer_name?.trim() || 'Unknown Customer',
    description: payload.description?.trim() || '',
    is_offline_origin: true,
    created_by: user?.id || null,
    creator_name: user?.full_name || user?.username || 'Staff',
    created_at: nowIso,
    updated_at: nowIso,
  };

  const syncMutation = createSyncMutation({
    model_name: 'DailySale',
    record_id: newSale.id,
    action: 'create',
    payload: {
      id: newSale.id,
      date: newSale.date,
      amount: newSale.amount,
      customer_name: newSale.customer_name,
      description: newSale.description,
      is_offline_origin: true,
    },
    client_timestamp: nowIso,
  });

  await db.transaction('rw', [db.dailySales, db.dailyExpenses, db.dailyBalances, db.syncOutbox], async () => {
    await db.dailySales.add(newSale);
    await db.syncOutbox.put(syncMutation);
    await syncDailyBalance(payload.date);
  });

  syncEngine.scheduleDebouncedSync(300);

  return newSale;
};

/**
 * Updates an existing DailySale entry.
 */
export const updateDailySale = async (
  saleId: string,
  payload: {
    amount?: string | number;
    customer_name?: string;
    description?: string;
  }
): Promise<void> => {
  const existing = await db.dailySales.get(saleId);
  if (!existing) throw new Error('Sale record not found.');

  const nowIso = new Date().toISOString();
  const updates: Partial<DbDailySale> = {
    updated_at: nowIso,
  };

  if (payload.amount !== undefined) {
    const num = typeof payload.amount === 'number' ? payload.amount : parseFloat(payload.amount);
    if (isNaN(num) || num <= 0) throw new Error('Amount must be a positive number.');
    updates.amount = num.toFixed(2);
  }

  if (payload.customer_name !== undefined) {
    updates.customer_name = payload.customer_name.trim() || 'Unknown Customer';
  }

  if (payload.description !== undefined) {
    updates.description = payload.description.trim();
  }

  const syncMutation = createSyncMutation({
    model_name: 'DailySale',
    record_id: saleId,
    action: 'update',
    payload: {
      date: existing.date,
      amount: updates.amount ?? existing.amount,
      customer_name: updates.customer_name ?? existing.customer_name,
      description: updates.description ?? existing.description,
    },
    client_timestamp: nowIso,
  });

  await db.transaction('rw', [db.dailySales, db.dailyExpenses, db.dailyBalances, db.syncOutbox], async () => {
    await db.dailySales.update(saleId, updates);
    await db.syncOutbox.put(syncMutation);
    await syncDailyBalance(existing.date);
  });

  syncEngine.scheduleDebouncedSync(300);
};

/**
 * Deletes a DailySale entry.
 */
export const deleteDailySale = async (saleId: string): Promise<void> => {
  const existing = await db.dailySales.get(saleId);
  if (!existing) return;

  await db.transaction('rw', [db.dailySales, db.dailyExpenses, db.dailyBalances], async () => {
    await db.dailySales.delete(saleId);
    await syncDailyBalance(existing.date);
  });
};

/**
 * Creates a new DailyExpense entry in Dexie and updates DailyBalance.
 */
export const createDailyExpense = async (payload: {
  date: string;
  amount: string | number;
  description: string;
}): Promise<DbDailyExpense> => {
  const user = getStoredUser();
  const numAmount = typeof payload.amount === 'number' ? payload.amount : parseFloat(payload.amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    throw new Error('Expense amount must be a positive number.');
  }
  if (!payload.description || !payload.description.trim()) {
    throw new Error('Expense description is required.');
  }

  const nowIso = new Date().toISOString();
  const newExpense: DbDailyExpense = {
    id: crypto.randomUUID(),
    date: payload.date,
    amount: numAmount.toFixed(2),
    description: payload.description.trim(),
    is_offline_origin: true,
    created_by: user?.id || null,
    creator_name: user?.full_name || user?.username || 'Staff',
    created_at: nowIso,
    updated_at: nowIso,
  };

  const syncMutation = createSyncMutation({
    model_name: 'DailyExpense',
    record_id: newExpense.id,
    action: 'create',
    payload: {
      id: newExpense.id,
      date: newExpense.date,
      amount: newExpense.amount,
      description: newExpense.description,
      is_offline_origin: true,
    },
    client_timestamp: nowIso,
  });

  await db.transaction('rw', [db.dailySales, db.dailyExpenses, db.dailyBalances, db.syncOutbox], async () => {
    await db.dailyExpenses.add(newExpense);
    await db.syncOutbox.put(syncMutation);
    await syncDailyBalance(payload.date);
  });

  syncEngine.scheduleDebouncedSync(300);

  return newExpense;
};

/**
 * Updates an existing DailyExpense entry.
 */
export const updateDailyExpense = async (
  expenseId: string,
  payload: {
    amount?: string | number;
    description?: string;
  }
): Promise<void> => {
  const existing = await db.dailyExpenses.get(expenseId);
  if (!existing) throw new Error('Expense record not found.');

  const nowIso = new Date().toISOString();
  const updates: Partial<DbDailyExpense> = {
    updated_at: nowIso,
  };

  if (payload.amount !== undefined) {
    const num = typeof payload.amount === 'number' ? payload.amount : parseFloat(payload.amount);
    if (isNaN(num) || num <= 0) throw new Error('Amount must be a positive number.');
    updates.amount = num.toFixed(2);
  }

  if (payload.description !== undefined) {
    if (!payload.description.trim()) throw new Error('Expense description cannot be empty.');
    updates.description = payload.description.trim();
  }

  const syncMutation = createSyncMutation({
    model_name: 'DailyExpense',
    record_id: expenseId,
    action: 'update',
    payload: {
      date: existing.date,
      amount: updates.amount ?? existing.amount,
      description: updates.description ?? existing.description,
    },
    client_timestamp: nowIso,
  });

  await db.transaction('rw', [db.dailySales, db.dailyExpenses, db.dailyBalances, db.syncOutbox], async () => {
    await db.dailyExpenses.update(expenseId, updates);
    await db.syncOutbox.put(syncMutation);
    await syncDailyBalance(existing.date);
  });

  syncEngine.scheduleDebouncedSync(300);
};

/**
 * Deletes a DailyExpense entry.
 */
export const deleteDailyExpense = async (expenseId: string): Promise<void> => {
  const existing = await db.dailyExpenses.get(expenseId);
  if (!existing) return;

  await db.transaction('rw', [db.dailySales, db.dailyExpenses, db.dailyBalances], async () => {
    await db.dailyExpenses.delete(expenseId);
    await syncDailyBalance(existing.date);
  });
};
