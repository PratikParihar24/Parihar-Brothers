import React, { useState, useEffect } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { type DbCartItem, db } from '../db/schema';
import { calculateLineTotal, formatNumberClean } from '../services/billingService';
import { NeuSurface, NeuButton, NeuInput } from './neu';
import { ProductImage } from './ProductImage';

interface CartItemRowProps {
  item: DbCartItem;
  readOnly?: boolean;
  onRemoveToast?: (productName: string) => void;
}

export const CartItemRow: React.FC<CartItemRowProps> = ({ item, readOnly = false, onRemoveToast }) => {
  const [sellingPriceInput, setSellingPriceInput] = useState<string>(item.transaction_price);

  useEffect(() => {
    setSellingPriceInput(item.transaction_price);
  }, [item.transaction_price]);

  const qty = parseFloat(item.quantity) || 0;
  const defaultPrice = parseFloat(item.default_price_at_time) || 0;
  const currentPrice = parseFloat(sellingPriceInput) || 0;
  const isOverridden = Math.abs(currentPrice - defaultPrice) > 0.001;
  const lineTotal = calculateLineTotal(qty, currentPrice);

  const handleIncrement = async () => {
    const newQty = qty + 1;
    await db.cartItems.update(item.id, {
      quantity: newQty.toString(),
      updated_at: new Date().toISOString(),
    });
  };

  const handleDecrement = async () => {
    if (qty > 1) {
      const newQty = qty - 1;
      await db.cartItems.update(item.id, {
        quantity: newQty.toString(),
        updated_at: new Date().toISOString(),
      });
    } else {
      await handleDelete();
    }
  };

  const handleDelete = async () => {
    await db.cartItems.delete(item.id);
    onRemoveToast?.(item.product_name_snapshot);
  };

  const handlePriceBlur = async () => {
    let parsedPrice = parseFloat(sellingPriceInput);
    if (isNaN(parsedPrice) || parsedPrice < 0) {
      parsedPrice = defaultPrice;
      setSellingPriceInput(defaultPrice.toString());
    }
    await db.cartItems.update(item.id, {
      transaction_price: parsedPrice.toString(),
      updated_at: new Date().toISOString(),
    });
  };

  return (
    <NeuSurface
      variant="raised"
      radius="md"
      className="p-3.5 mb-3.5 flex flex-col gap-3 transition-all duration-[var(--transition-fast)]"
    >
      {/* Top Header: Image, Product Name, Master Price & Delete */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ProductImage
            productName={item.product_name_snapshot}
            categoryName={item.unit_name_snapshot}
            size="md"
          />

          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-[var(--text-hero)] truncate">
              {item.product_name_snapshot}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Default ₹{formatNumberClean(item.default_price_at_time)} / {item.unit_name_snapshot || 'unit'}
            </p>
          </div>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={handleDelete}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-danger)] transition-colors"
            title="Remove from cart"
            aria-label={`Remove ${item.product_name_snapshot}`}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>

      {/* Mid Controls: Quantity Stepper + Selling Price — hidden in readOnly (billed) view */}
      {!readOnly && (
        <div className="grid grid-cols-2 gap-3 items-center pt-1 border-t border-black/5 dark:border-white/5">
          {/* Quantity Stepper */}
          <div>
            <label className="text-[11px] font-medium text-[var(--text-secondary)] block mb-1">
              Quantity
            </label>
            <div className="flex items-center gap-1.5">
              <NeuButton
                variant="neutral"
                radius="full"
                className="w-8 h-8 p-0 shrink-0 text-[var(--text-primary)]"
                onClick={handleDecrement}
                aria-label="Decrease quantity"
              >
                <Minus size={13} />
              </NeuButton>

              <div
                className="flex-1 h-8 flex items-center justify-center font-bold text-sm text-[var(--text-hero)]"
                style={{
                  backgroundColor: 'var(--surface-base)',
                  borderRadius: 'var(--radius-sm)',
                  boxShadow: 'var(--shadow-pressed)',
                }}
              >
                {qty}
              </div>

              <NeuButton
                variant="neutral"
                radius="full"
                className="w-8 h-8 p-0 shrink-0 text-[var(--text-primary)]"
                onClick={handleIncrement}
                aria-label="Increase quantity"
              >
                <Plus size={13} />
              </NeuButton>
            </div>
          </div>

          {/* Selling Price Input with Override Indicator */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                Selling Price
              </label>
              {isOverridden && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--accent-warning)]">
                  Overridden
                </span>
              )}
            </div>
            <NeuInput
              radius="sm"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              placeholder="0"
              value={sellingPriceInput}
              onChange={(e) => setSellingPriceInput(e.target.value)}
              onBlur={handlePriceBlur}
              className="py-1.5 px-3 text-sm font-semibold text-[var(--text-hero)]"
            />
          </div>
        </div>
      )}

      {/* Bottom Subtotal */}
      <div className="flex items-center justify-between pt-1 border-t border-black/5 dark:border-white/5">
        <span className="text-xs text-[var(--text-secondary)]">
          {qty} × ₹{formatNumberClean(currentPrice)}
        </span>
        <div className="text-right">
          <span className="text-base font-extrabold text-[var(--text-hero)]">
            ₹{formatNumberClean(lineTotal)}
          </span>
        </div>
      </div>
    </NeuSurface>
  );
};
