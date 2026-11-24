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
} from 'lucide-react';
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

  // 2. Reactively query: prefer open cart, fall back to most recent billed cart
  const openCart = useLiveQuery(async () => {
    const open = await db.carts.filter((c) => c.status === 'open').first();
    if (open) return open;
    return db.carts.filter((c) => c.status === 'billed').last();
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

      {/* Customer Name Input */}
      <div className="my-2 md:my-4 max-w-xl">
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
