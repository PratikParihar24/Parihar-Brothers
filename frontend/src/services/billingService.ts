/**
 * Pure calculation and validation services for Cart, Billing, and Receipts.
 * Decoupled from React components and usable across Web, Mobile, and Test suites.
 */

import { type DbCartItem, type DbCart, type DbBill, type DbBillItem, db } from '../db/schema';
import { getStoredUser } from '../api/client';
import { createSyncMutation } from './sync/syncQueue';
import { syncEngine } from './sync/syncEngine';

export interface CartTotals {
  itemCount: number;
  totalQuantity: number;
  grandTotal: number;
  formattedGrandTotal: string;
}

/**
 * Calculates a single cart item's line total: Quantity * Selling Price.
 * Safe against NaN, null, negative, or invalid strings.
 */
export const calculateLineTotal = (quantity: number | string, transactionPrice: number | string): number => {
  const qty = typeof quantity === 'number' ? quantity : parseFloat(quantity) || 0;
  const price = typeof transactionPrice === 'number' ? transactionPrice : parseFloat(transactionPrice) || 0;

  if (qty <= 0 || price < 0 || isNaN(qty) || isNaN(price)) {
    return 0;
  }

  // Round to 2 decimal places to avoid floating point precision quirks
  return Math.round(qty * price * 100) / 100;
};

/**
 * Formats a currency amount with ₹ symbol and clean 2 decimals if needed.
 */
export const formatCurrency = (amount: number | string): string => {
  const val = typeof amount === 'number' ? amount : parseFloat(amount) || 0;
  return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

/**
 * Computes overall totals across an array of cart items.
 */
export const calculateCartTotals = (items: DbCartItem[]): CartTotals => {
  let grandTotal = 0;
  let totalQuantity = 0;

  for (const item of items) {
    const lineTotal = calculateLineTotal(item.quantity, item.transaction_price);
    const qty = parseFloat(item.quantity) || 0;
    grandTotal += lineTotal;
    totalQuantity += qty;
  }

  grandTotal = Math.round(grandTotal * 100) / 100;

  return {
    itemCount: items.length,
    totalQuantity,
    grandTotal,
    formattedGrandTotal: formatCurrency(grandTotal),
  };
};

/**
 * Validates whether a cart is eligible for bill generation.
 */
export const validateCartForBilling = (items: DbCartItem[]): { isValid: boolean; error?: string } => {
  if (!items || items.length === 0) {
    return { isValid: false, error: 'Cart is empty. Add products before generating a bill.' };
  }

  for (const item of items) {
    const qty = parseFloat(item.quantity);
    const price = parseFloat(item.transaction_price);

    if (isNaN(qty) || qty <= 0) {
      return { isValid: false, error: `Invalid quantity for item "${item.product_name_snapshot}".` };
    }
    if (isNaN(price) || price < 0) {
      return { isValid: false, error: `Invalid selling price for item "${item.product_name_snapshot}".` };
    }
  }

  return { isValid: true };
};

/**
 * Generates an immutable Bill and BillItem snapshots atomically in Dexie IndexedDB.
 * Marks the active cart as CHECKED_OUT and creates a fresh open Cart.
 */
export const generateBillSnapshot = async (
  cart: DbCart,
  items: DbCartItem[]
): Promise<{ bill: DbBill; billItems: DbBillItem[] }> => {
  const validation = validateCartForBilling(items);
  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const { grandTotal } = calculateCartTotals(items);
  const nowIso = new Date().toISOString();
  const billId = crypto.randomUUID();
  const user = getStoredUser();

  const customerName = cart.customer_name?.trim() || 'Unknown Customer';

  const billRecord: DbBill = {
    id: billId,
    cart: cart.id,
    customer_name: customerName,
    total_amount: grandTotal.toFixed(2),
    status: 'GENERATED',
    generated_at: nowIso,
    created_by: user?.id || null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const billItemRecords: DbBillItem[] = items.map((item) => {
    const lineTotal = calculateLineTotal(item.quantity, item.transaction_price);
    return {
      id: crypto.randomUUID(),
      bill: billId,
      product_name: item.product_name_snapshot,
      unit_name: item.unit_name_snapshot || 'unit',
      quantity: item.quantity,
      unit_price: parseFloat(item.transaction_price).toFixed(2),
      subtotal: lineTotal.toFixed(2),
      created_at: nowIso,
      updated_at: nowIso,
    };
  });

  // Prepare atomic sync mutations
  const cartMutation = createSyncMutation({
    model_name: 'Cart',
    record_id: cart.id,
    action: 'update',
    payload: {
      customer_name: customerName,
      status: 'checked_out',
    },
    client_timestamp: nowIso,
  });

  const billMutation = createSyncMutation({
    model_name: 'Bill',
    record_id: billId,
    action: 'create',
    payload: {
      id: billRecord.id,
      cart: billRecord.cart,
      customer_name: billRecord.customer_name,
      total_amount: billRecord.total_amount,
      status: billRecord.status,
      generated_at: billRecord.generated_at,
    },
    client_timestamp: nowIso,
  });

  const billItemMutations = billItemRecords.map((bi) =>
    createSyncMutation({
      model_name: 'BillItem',
      record_id: bi.id,
      action: 'create',
      payload: {
        id: bi.id,
        bill: bi.bill,
        product_name: bi.product_name,
        unit_name: bi.unit_name,
        quantity: bi.quantity,
        unit_price: bi.unit_price,
        subtotal: bi.subtotal,
      },
      client_timestamp: nowIso,
    })
  );

  // Execute in Dexie atomic transaction (Domain records + SyncOutbox mutations)
  await db.transaction(
    'rw',
    [db.carts, db.cartItems, db.bills, db.billItems, db.syncOutbox],
    async () => {
      // 1. Save Bill and BillItems
      await db.bills.add(billRecord);
      await db.billItems.bulkAdd(billItemRecords);

      // 2. Mark current Cart as checked_out
      await db.carts.update(cart.id, {
        status: 'checked_out',
        updated_at: nowIso,
      });

      // 3. Create fresh new OPEN Cart for the next customer
      const nextCartId = crypto.randomUUID();
      await db.carts.add({
        id: nextCartId,
        customer_name: 'Unknown Customer',
        status: 'open',
        created_at: nowIso,
        updated_at: nowIso,
      });

      // 4. Atomically enqueue sync mutations
      await db.syncOutbox.put(cartMutation);
      await db.syncOutbox.put(billMutation);
      await db.syncOutbox.bulkPut(billItemMutations);
    }
  );

  // Schedule background sync
  syncEngine.scheduleDebouncedSync(300);

  return { bill: billRecord, billItems: billItemRecords };
};

/**
 * Sanitizes a string for safe filesystem filenames.
 */
export const sanitizeFilename = (name: string): string => {
  return name
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
};

/**
 * Creates formatted clean text representation of receipt for WhatsApp sharing.
 */
export const formatReceiptText = (bill: DbBill, items: DbBillItem[]): string => {
  const lines: string[] = [];
  lines.push('🧾 *PARIHAR BROTHERS*');
  lines.push(`*Customer:* ${bill.customer_name}`);
  if (bill.generated_at) {
    const dateStr = new Date(bill.generated_at).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    lines.push(`*Date:* ${dateStr}`);
  }
  lines.push('────────────────────────');

  items.forEach((item) => {
    lines.push(
      `• ${item.product_name} × ${item.quantity} ${item.unit_name} @ ₹${item.unit_price} = *₹${item.subtotal}*`
    );
  });

  lines.push('────────────────────────');
  lines.push(`*TOTAL AMOUNT:* ₹${bill.total_amount}`);
  lines.push('────────────────────────');
  lines.push('Thank you for your business!');

  return lines.join('\n');
};
