import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  UserCheck,
  FileText,
  Trash,
  ArrowRight,
  Eye,
  History,
  TrendingUp,
  BookOpen,
  X,
} from 'lucide-react';
import { createDailySale, formatLocalDate } from '../services/dailyBusinessService';
import { saveKhataEntry } from '../services/khataService';
import { db, type DbBill, type DbBillItem } from '../db/schema';
import { AppHeader } from '../components/AppHeader';
import { NeuSurface, NeuButton, NeuInput } from '../components/neu';
import { CartItemRow } from '../components/CartItemRow';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';
import { ConfirmDialog } from '../components/manage/ConfirmDialog';
import { useToast } from '../context/ToastContext';
import {
  calculateCartTotals,
  generateBillSnapshot,
  validateCartForBilling,
} from '../services/billingService';

export const CartScreen: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  // Active Receipt Preview State
  const [previewBill, setPreviewBill] = useState<DbBill | null>(null);
  const [previewItems, setPreviewItems] = useState<DbBillItem[]>([]);
  const [isDraftPreview, setIsDraftPreview] = useState<boolean>(false);
  const [showPastBills, setShowPastBills] = useState<boolean>(false);
  const [showKhataPicker, setShowKhataPicker] = useState<boolean>(false);
  const [billSearch, setBillSearch] = useState<string>('');
  const [billToDeleteId, setBillToDeleteId] = useState<string | null>(null);
  const [addedToDailyIds, setAddedToDailyIds] = useState<Record<string, boolean>>({});
  const [addedToKhataIds, setAddedToKhataIds] = useState<Record<string, boolean>>({});

  const pastBills = useLiveQuery(
    () => db.bills.orderBy('generated_at').reverse().toArray(),
    []
  );
  const khataCustomers = useLiveQuery(
    () => db.khataCustomers.filter((c) => c.is_active).sortBy('name'),
    []
  );

  // 1. Ensure an open cart exists on mount (only if none and no billed cart to show)
  React.useEffect(() => {
    const ensureActiveCart = async () => {
      const open = await db.carts.filter((c) => c.status === 'open').first();
      const billed = await db.carts.filter((c) => c.status === 'billed').last();
      if (!open && !billed) {
        const newCartId = crypto.randomUUID();
        const nowIso = new Date().toISOString();
        await db.carts.add({
          id: newCartId,
          customer_name: '',
          status: 'open',
          created_at: nowIso,
          updated_at: nowIso,
        });
      }
    };
    ensureActiveCart();
  }, []);

  // Start New Cart — resets the billed cart and creates a fresh open one
  const handleStartNewCart = async () => {
    const nowIso = new Date().toISOString();
    // Mark all billed carts as checked_out so they don't appear again
    const billedCarts = await db.carts.filter((c) => c.status === 'billed').toArray();
    for (const c of billedCarts) {
      await db.carts.update(c.id, { status: 'checked_out', updated_at: nowIso });
    }
    // Create fresh open cart
    await db.carts.add({
      id: crypto.randomUUID(),
      customer_name: '',
      status: 'open',
      created_at: nowIso,
      updated_at: nowIso,
    });
    showToast('New cart started!');
  };

  // 2. Reactively query: if an open cart has items, show it; otherwise keep showing billed cart until "New Cart"
  const openCart = useLiveQuery(async () => {
    const openCarts = await db.carts.filter((c) => c.status === 'open').toArray();
    for (const c of openCarts) {
      const count = await db.cartItems.where('cart').equals(c.id).count();
      if (count > 0) return c;
    }
    const billed = await db.carts.filter((c) => c.status === 'billed').last();
    if (billed) return billed;
    return openCarts[0];
  }, []);

  const isBilledView = openCart?.status === 'billed';

  // 3. Reactively query items in this active open cart
  const cartItems = useLiveQuery(
    () => {
      if (!openCart) return [];
      return db.cartItems.filter((item) => item.cart === openCart.id).toArray();
    },
    [openCart?.id]
  );

  const handleCustomerNameChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!openCart) return;
    const name = e.target.value;
    await db.carts.update(openCart.id, {
      customer_name: name,
      updated_at: new Date().toISOString(),
    });
  };

  const handleClearCart = async () => {
    if (!openCart) return;
    await db.cartItems.filter((item) => item.cart === openCart.id).delete();
    setShowClearConfirm(false);
    showToast('Cart cleared');
  };

  // Draft preview before finalizing
  const handleOpenDraftPreview = () => {
    if (!openCart || !cartItems || cartItems.length === 0) return;
    const { grandTotal } = calculateCartTotals(cartItems);
    const dummyBill: DbBill = {
      id: crypto.randomUUID(),
      cart: openCart.id,
      customer_name: openCart.customer_name?.trim() || 'Unknown Customer',
      total_amount: grandTotal.toFixed(2),
      status: 'DRAFT',
      generated_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const dummyItems: DbBillItem[] = cartItems.map((item) => {
      const lineTotal = (parseFloat(item.quantity) || 0) * (parseFloat(item.transaction_price) || 0);
      return {
        id: crypto.randomUUID(),
        bill: dummyBill.id,
        product_name: item.product_name_snapshot,
        unit_name: item.unit_name_snapshot || 'unit',
        quantity: item.quantity,
        unit_price: parseFloat(item.transaction_price).toFixed(2),
        subtotal: lineTotal.toFixed(2),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    });

    setPreviewBill(dummyBill);
    setPreviewItems(dummyItems);
    setIsDraftPreview(true);
  };

  // Final Generate Bill & Snapshot
  const handleGenerateBill = async () => {
    if (!openCart || !cartItems || isGenerating) return;

    const validation = validateCartForBilling(cartItems);
    if (!validation.isValid) {
      showToast(validation.error || 'Cannot generate bill');
      return;
    }

    setIsGenerating(true);
    try {
      const { bill, billItems } = await generateBillSnapshot(openCart, cartItems);
      setPreviewBill(bill);
      setPreviewItems(billItems);
      setIsDraftPreview(false);
      showToast('Bill generated successfully!');
    } catch (err: any) {
      console.error('Failed to generate bill:', err);
      showToast(err.message || 'Failed to generate bill');
    } finally {
      setIsGenerating(false);
    }
  };

  const totals = calculateCartTotals(cartItems || []);
  const isCartEmpty = !cartItems || cartItems.length === 0;

  return (
    <div className="flex-1 flex flex-col pb-[calc(env(safe-area-inset-bottom)+7rem)] md:pb-8 max-w-lg md:max-w-6xl mx-auto w-full px-4 md:px-8 animate-fade-in">
      <AppHeader title="Cart & Billing" subtitle="Create customer orders and generate instant bills" />

      {/* Customer Name Input + Past Bills Button */}
      <div className="my-2 md:my-4 flex items-end gap-2 max-w-2xl">
        <div className="flex-1 min-w-0">
          <label className="text-[11px] md:text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] block mb-1 px-1">
            Customer Name
          </label>
          <NeuInput
            radius="md"
            icon={<UserCheck size={18} />}
            placeholder="Enter Customer Name (e.g. Rahul, Shop 12)"
            value={openCart?.customer_name === 'Unknown Customer' ? '' : openCart?.customer_name || ''}
            onChange={handleCustomerNameChange}
          />
        </div>
        <NeuButton
          type="button"
          variant="neutral"
          radius="md"
          className="px-3 py-2.5 text-xs font-bold flex items-center gap-1.5 shrink-0"
          onClick={() => setShowPastBills(true)}
          title="View Past Bills"
        >
          <History size={15} />
          <span>Past Bills</span>
        </NeuButton>
      </div>


      {/* Cart Content: Empty State vs Line Items */}
      {isCartEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center my-10 text-center">
          <NeuSurface
            variant="raised"
            radius="lg"
            className="p-8 max-w-sm flex flex-col items-center gap-3 w-full"
          >
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
              style={{
                backgroundColor: 'var(--surface-base)',
                boxShadow: 'var(--shadow-pressed)',
              }}
            >
              <ShoppingCart size={28} />
            </div>
            <h3 className="text-sm font-bold text-[var(--text-hero)]">
              Your cart is empty
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Add products from the catalogue to start building this customer's bill.
            </p>
            <NeuButton
              variant="primary"
              radius="md"
              className="px-5 py-2.5 text-xs font-bold flex items-center gap-1.5 mt-2"
              onClick={() => navigate('/products')}
            >
              <span>Browse Products</span>
              <ArrowRight size={14} />
            </NeuButton>
          </NeuSurface>
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 lg:gap-8 my-2 items-start">
          {/* Left Column on Desktop (Items List) */}
          <div className="w-full lg:col-span-7 flex flex-col">
            {/* Header Bar with Count & Clear Action */}
            <div className="flex items-center justify-between px-1 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {isBilledView ? 'Billed Items' : 'Cart Items'} ({totals.itemCount})
              </span>
              {!isBilledView && (
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(true)}
                  className="text-xs font-semibold text-[var(--accent-danger)] hover:underline flex items-center gap-1"
                >
                  <Trash size={12} /> Clear Cart
                </button>
              )}
            </div>

            {/* List of Cart Items (read-only when billed) */}
            <div className="space-y-1">
              {cartItems?.map((item) => (
                <CartItemRow
                  key={item.id}
                  item={item}
                  readOnly={isBilledView}
                  onRemoveToast={(name) => showToast(`Removed ${name}`)}
                />
              ))}
            </div>
          </div>

          {/* Right Column on Desktop (Sticky Summary & Checkout Card) */}
          <div className="w-full lg:col-span-5 lg:sticky lg:top-6 flex flex-col mt-4 lg:mt-0">
            {/* Grand Total Card */}
            <NeuSurface
              variant="raised-lg"
              radius="md"
              className="p-5 flex flex-col gap-4 mb-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                    Grand Total ({totals.totalQuantity} items)
                  </span>
                  <span className="text-2xl lg:text-3xl font-extrabold text-[var(--accent-success)] tracking-tight">
                    {totals.formattedGrandTotal}
                  </span>
                </div>

                <NeuButton
                  variant="neutral"
                  radius="sm"
                  className="px-3 py-2 text-xs font-bold flex items-center gap-1"
                  onClick={handleOpenDraftPreview}
                  title="Quick Preview Receipt"
                >
                  <Eye size={14} />
                  <span>Preview</span>
                </NeuButton>
              </div>

              {/* Generate Bill — always visible */}
              <NeuButton
                variant="primary"
                radius="md"
                className="w-full py-3.5 text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg"
                onClick={handleGenerateBill}
                disabled={isGenerating || isCartEmpty}
              >
                <FileText size={18} />
                <span>{isGenerating ? 'Generating Bill...' : 'Generate Bill'}</span>
              </NeuButton>
            </NeuSurface>

            {/* Compact post-bill strip — only shown after bill is generated */}
            {isBilledView && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[var(--accent-success)]/10 border border-[var(--accent-success)]/25">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-[var(--accent-success)] flex items-center justify-center shrink-0">
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <path d="M2 5l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </div>
                    <div>
                      <span className="text-xs font-bold text-[var(--accent-success)]">Bill Generated</span>
                      <span className="text-[10px] text-[var(--text-secondary)] ml-1.5">Ready for next customer</span>
                    </div>
                  </div>
                  <NeuButton
                    variant="primary"
                    radius="md"
                    className="px-3 py-1.5 text-xs font-bold flex items-center gap-1 shrink-0"
                    onClick={handleStartNewCart}
                  >
                    <ShoppingCart size={12} />
                    <span>New Cart</span>
                  </NeuButton>
                </div>

                {/* One-Tap Add to Daily Sales or Khata (once per bill) */}
                <div className="flex items-center gap-2">
                  <NeuButton
                    type="button"
                    variant="neutral"
                    radius="md"
                    className="flex-1 py-2 text-[11px] font-bold flex items-center justify-center gap-1 text-[var(--accent-success)]"
                    onClick={async () => {
                      if (!openCart) return;
                      if (addedToDailyIds[openCart.id]) {
                        showToast("Already added to Today's Sales");
                        return;
                      }
                      await createDailySale({
                        date: formatLocalDate(new Date()),
                        amount: totals.grandTotal.toFixed(2),
                        customer_name:
                          openCart.customer_name && openCart.customer_name !== 'Unknown Customer'
                            ? openCart.customer_name
                            : '',
                      });
                      setAddedToDailyIds((prev) => ({ ...prev, [openCart.id]: true }));
                      showToast("Added to Today's Sales!");
                    }}
                  >
                    <TrendingUp size={13} />
                    <span>{openCart && addedToDailyIds[openCart.id] ? 'Added to Daily' : '+ Daily Sale'}</span>
                  </NeuButton>
                  <NeuButton
                    type="button"
                    variant="neutral"
                    radius="md"
                    className="flex-1 py-2 text-[11px] font-bold flex items-center justify-center gap-1 text-[var(--accent-primary)]"
                    onClick={() => {
                      if (!openCart) return;
                      if (addedToKhataIds[openCart.id]) {
                        showToast('Already added to Khata');
                        return;
                      }
                      setShowKhataPicker(true);
                    }}
                  >
                    <BookOpen size={13} />
                    <span>{openCart && addedToKhataIds[openCart.id] ? 'Added to Khata' : '+ Add to Khata'}</span>
                  </NeuButton>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Clear Cart Confirmation Dialog — rendered in viewport center */}
      <ConfirmDialog
        isOpen={showClearConfirm}
        title="Clear all items from cart?"
        message="This will remove all line items from the current customer transaction workspace."
        confirmLabel="Clear Cart"
        variant="danger"
        onConfirm={handleClearCart}
        onCancel={() => setShowClearConfirm(false)}
      />

      {/* Delete Past Bill Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(billToDeleteId)}
        title="Delete this past bill?"
        message="This will permanently remove this bill from your local history."
        confirmLabel="Delete Bill"
        variant="danger"
        onConfirm={async () => {
          if (!billToDeleteId) return;
          const id = billToDeleteId;
          setBillToDeleteId(null);
          await db.transaction('rw', db.bills, db.billItems, async () => {
            await db.billItems.where('bill').equals(id).delete();
            await db.bills.delete(id);
          });
          showToast('Bill deleted');
        }}
        onCancel={() => setBillToDeleteId(null)}
      />

      {/* Past Bills History Modal */}
      {showPastBills && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pb-28 md:pb-4 bg-black/40 backdrop-blur-xs">
          <NeuSurface variant="raised-lg" radius="lg" className="w-full max-w-md p-5 max-h-[75vh] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--text-hero)] flex items-center gap-2">
                <History size={16} className="text-[var(--accent-primary)]" />
                <span>Past Bills ({pastBills?.length || 0})</span>
              </h2>
              <button type="button" onClick={() => setShowPastBills(false)} className="text-[var(--text-secondary)]">
                <X size={18} />
              </button>
            </div>
            <NeuInput
              radius="full"
              placeholder="Search by customer name..."
              value={billSearch}
              onChange={(e) => setBillSearch(e.target.value)}
            />
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {(pastBills || [])
                .filter((b) =>
                  !billSearch.trim() ||
                  (b.customer_name || '').toLowerCase().includes(billSearch.trim().toLowerCase())
                )
                .map((b) => (
                  <div
                    key={b.id}
                    className="w-full p-3 rounded-xl bg-[var(--surface-base)] border border-black/5 dark:border-white/5 flex items-center justify-between gap-2"
                    style={{ boxShadow: 'var(--shadow-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        const items = await db.billItems.where('bill').equals(b.id).toArray();
                        setShowPastBills(false);
                        setPreviewBill(b);
                        setPreviewItems(items);
                        setIsDraftPreview(false);
                      }}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p className="text-xs font-bold text-[var(--text-hero)] truncate">
                        {b.customer_name || 'Unknown Customer'}
                      </p>
                      <p className="text-[10px] text-[var(--text-secondary)]">
                        {new Date(b.generated_at || b.created_at || Date.now()).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </button>
                    <span className="text-sm font-black text-[var(--accent-success)] shrink-0">
                      ₹{b.total_amount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBillToDeleteId(b.id)}
                      className="p-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--accent-danger)]"
                      title="Delete bill"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                ))}
            </div>
          </NeuSurface>
        </div>
      )}

      {/* Khata Customer Picker Modal */}
      {showKhataPicker && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <NeuSurface variant="raised-lg" radius="lg" className="w-full max-w-xs p-5 max-h-[75vh] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--text-hero)]">
                Add ₹{totals.grandTotal} to Khata
              </h2>
              <button type="button" onClick={() => setShowKhataPicker(false)} className="text-[var(--text-secondary)]">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {(khataCustomers || []).length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] text-center py-4">
                  No Khata customers yet. Add one in the Khata tab first.
                </p>
              ) : (
                (khataCustomers || []).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={async () => {
                      await saveKhataEntry({
                        customer: c.id,
                        date: formatLocalDate(new Date()),
                        bill_amount: totals.grandTotal.toFixed(2),
                        paid_amount: '0',
                        notes: `Bill #${openCart?.id.slice(0, 6).toUpperCase()}`,
                        photo_urls: [],
                        source: 'Bill',
                      });
                      if (openCart) {
                        setAddedToKhataIds((prev) => ({ ...prev, [openCart.id]: true }));
                      }
                      showToast(`Added ₹${totals.grandTotal} to ${c.name}'s Khata`);
                      setShowKhataPicker(false);
                    }}
                    className="w-full p-2.5 rounded-lg bg-[var(--surface-base)] text-left text-xs font-bold text-[var(--text-hero)] hover:text-[var(--accent-primary)]"
                    style={{ boxShadow: 'var(--shadow-subtle)' }}
                  >
                    {c.name}
                  </button>
                ))
              )}
            </div>
          </NeuSurface>
        </div>
      )}

      {/* Digital-Paper Receipt Preview Modal */}
      {previewBill && (
        <ReceiptPreviewModal
          bill={previewBill}
          items={previewItems}
          isDraftPreview={isDraftPreview}
          onClose={() => {
            setPreviewBill(null);
            setPreviewItems([]);
          }}
        />
      )}
    </div>
  );
};
