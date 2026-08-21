import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  UserCheck,
  FileText,
  Trash,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  Eye,
} from 'lucide-react';
import { db, type DbBill, type DbBillItem } from '../db/schema';
import { AppHeader } from '../components/AppHeader';
import { NeuSurface, NeuButton, NeuInput } from '../components/neu';
import { CartItemRow } from '../components/CartItemRow';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';
import {
  calculateCartTotals,
  generateBillSnapshot,
  validateCartForBilling,
} from '../services/billingService';

export const CartScreen: React.FC = () => {
  const navigate = useNavigate();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  // Active Receipt Preview State
  const [previewBill, setPreviewBill] = useState<DbBill | null>(null);
  const [previewItems, setPreviewItems] = useState<DbBillItem[]>([]);
  const [isDraftPreview, setIsDraftPreview] = useState<boolean>(false);

  // 1. Reactively query active open cart
  const openCart = useLiveQuery(async () => {
    let cart = await db.carts.filter((c) => c.status === 'open').first();
    if (!cart) {
      // Lazy create on screen mount if none exists
      const newCartId = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      await db.carts.add({
        id: newCartId,
        customer_name: 'Unknown Customer',
        status: 'open',
        created_at: nowIso,
        updated_at: nowIso,
      });
      cart = await db.carts.get(newCartId);
    }
    return cart;
  }, []);

  // 2. Reactively query items in this active open cart
  const cartItems = useLiveQuery(
    () => {
      if (!openCart) return [];
      return db.cartItems.filter((item) => item.cart === openCart.id).toArray();
    },
    [openCart?.id]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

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
    <div className="flex-1 flex flex-col pb-28 max-w-lg mx-auto w-full px-4 animate-fade-in">
      <AppHeader title="Cart & Billing" subtitle="Customer Workspace" />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 animate-fade-in">
          <NeuSurface
            variant="raised-lg"
            radius="full"
            className="px-4 py-2 flex items-center gap-2 text-xs font-semibold text-[var(--accent-success)] border border-[var(--accent-success)]/30"
          >
            <CheckCircle size={15} />
            <span>{toastMessage}</span>
          </NeuSurface>
        </div>
      )}

      {/* Customer Name Input (SRS §6, §2) */}
      <div className="my-2">
        <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block mb-1 px-1">
          Customer Name
        </label>
        <NeuInput
          radius="md"
          icon={<UserCheck size={18} />}
          placeholder="Customer Name (defaults to 'Unknown Customer')"
          value={openCart?.customer_name || ''}
          onChange={handleCustomerNameChange}
        />
      </div>

      {/* Clear Cart Confirmation Dialog */}
      {showClearConfirm && (
        <div className="my-3 p-4 rounded-[var(--radius-md)] bg-[var(--surface-base)] shadow-[var(--shadow-pressed)] border border-[var(--accent-danger)]/30 animate-fade-in">
          <div className="flex items-center gap-2 text-[var(--accent-danger)] font-bold text-xs mb-1">
            <AlertTriangle size={16} />
            <span>Clear all items from this cart?</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mb-3">
            This will remove all lines from the current transaction workspace.
          </p>
          <div className="flex justify-end gap-2">
            <NeuButton
              variant="neutral"
              radius="sm"
              className="px-3 py-1.5 text-xs font-medium"
              onClick={() => setShowClearConfirm(false)}
            >
              Cancel
            </NeuButton>
            <NeuButton
              variant="primary"
              radius="sm"
              className="px-3 py-1.5 text-xs font-bold bg-[var(--accent-danger)] text-white"
              onClick={handleClearCart}
            >
              Clear Cart
            </NeuButton>
          </div>
        </div>
      )}

      {/* Cart Content: Empty State vs Line Items */}
      {isCartEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center my-10 text-center">
          <NeuSurface
            variant="raised"
            radius="lg"
            className="p-8 max-w-xs flex flex-col items-center gap-3 w-full"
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
        <div className="flex-1 flex flex-col my-2">
          {/* Header Bar with Count & Clear Action */}
          <div className="flex items-center justify-between px-1 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Cart Items ({totals.itemCount})
            </span>
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="text-xs font-semibold text-[var(--accent-danger)] hover:underline flex items-center gap-1"
            >
              <Trash size={12} /> Clear Cart
            </button>
          </div>

          {/* List of Cart Items */}
          <div className="space-y-1">
            {cartItems.map((item) => (
              <CartItemRow
                key={item.id}
                item={item}
                onRemoveToast={(name) => showToast(`Removed ${name}`)}
              />
            ))}
          </div>

          {/* Prominent Hero Grand Total Card (DESIGN_SYSTEM.md §2.2) */}
          <NeuSurface
            variant="raised-lg"
            radius="md"
            className="p-4 my-4 flex items-center justify-between"
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                Grand Total ({totals.totalQuantity} items)
              </span>
              <span className="text-2xl font-extrabold text-[var(--accent-success)] tracking-tight">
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
          </NeuSurface>

          {/* Primary Generate Bill Button */}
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
