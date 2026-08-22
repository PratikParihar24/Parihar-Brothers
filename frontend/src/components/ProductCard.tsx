import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { Minus, Plus, ShoppingCart, RotateCcw, X } from 'lucide-react';
import { type DbProduct, db } from '../db/schema';
import { formatNumberClean } from '../services/billingService';
import { NeuSurface, NeuButton, NeuInput } from './neu';
import { ProductImage } from './ProductImage';

interface ProductCardProps {
  product: DbProduct;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onAddToCartSuccess?: (productName: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isExpanded,
  onToggleExpand,
  onAddToCartSuccess,
}) => {
  const defaultPriceNum = parseFloat(product.current_price) || 0;
  const [quantity, setQuantity] = useState<number>(1);
  const [sellingPrice, setSellingPrice] = useState<string>(product.current_price);
  const [isAdding, setIsAdding] = useState<boolean>(false);

  useEffect(() => {
    if (!isExpanded) {
      setQuantity(1);
      setSellingPrice(product.current_price);
    }
  }, [isExpanded, product.current_price]);

  const currentPriceNum = parseFloat(sellingPrice) || 0;
  const isOverridden = Math.abs(currentPriceNum - defaultPriceNum) > 0.001;
  const totalAmount = formatNumberClean(quantity * currentPriceNum);

  const handleMinus = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (quantity > 1) {
      setQuantity(quantity - 1);
    }
  };

  const handlePlus = (e: React.MouseEvent) => {
    e.stopPropagation();
    setQuantity(quantity + 1);
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    setQuantity(1);
    setSellingPrice(product.current_price);
  };

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsAdding(true);
    try {
      let openCart = await db.carts.filter((c) => c.status === 'open').first();
      if (!openCart) {
        const newCartId = crypto.randomUUID();
        await db.carts.add({
          id: newCartId,
          customer_name: 'Unknown Customer',
          status: 'open',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        openCart = await db.carts.get(newCartId);
      }

      if (openCart) {
        const existingItem = await db.cartItems
          .filter((item) => item.cart === openCart.id && item.product === product.id)
          .first();

        if (existingItem) {
          const newQty = (parseFloat(existingItem.quantity) || 0) + quantity;
          await db.cartItems.update(existingItem.id, {
            quantity: newQty.toString(),
            transaction_price: sellingPrice,
            updated_at: new Date().toISOString(),
          });
        } else {
          await db.cartItems.add({
            id: crypto.randomUUID(),
            cart: openCart.id,
            product: product.id,
            product_name_snapshot: product.name,
            unit_name_snapshot: product.unit_name || 'unit',
            quantity: quantity.toString(),
            default_price_at_time: product.current_price,
            transaction_price: sellingPrice,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
        }
      }

      onAddToCartSuccess?.(product.name);
      onToggleExpand();
    } catch (err) {
      console.error('Failed to add to Dexie cart:', err);
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <>
      {/* 1. Base 2-Column Grid Card */}
      <NeuSurface
        variant="raised"
        radius="lg"
        className="p-3 flex flex-col items-center justify-between text-center cursor-pointer transition-all duration-[var(--transition-base)] active:scale-[0.98] select-none min-h-[148px]"
        onClick={onToggleExpand}
      >
        <div className="w-full flex justify-center my-1">
          <ProductImage
            image={product.image}
            categoryName={product.category_name}
            productName={product.name}
            size="grid"
          />
        </div>

        <div className="w-full mt-1">
          <h3 className="text-xs font-bold text-[var(--text-hero)] truncate leading-tight">
            {product.name}
          </h3>
          <p className="text-[11px] font-semibold text-[var(--text-secondary)] mt-0.5">
            ₹{formatNumberClean(product.current_price)} / {product.unit_name || 'Box'}
          </p>
        </div>
      </NeuSurface>

      {isExpanded && ReactDOM.createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/20 backdrop-blur-[2px] animate-fade-in"
          onClick={onToggleExpand}
        >
          <div
            className="w-full max-w-xs animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <NeuSurface
              variant="raised-lg"
              radius="lg"
              className="p-5 flex flex-col gap-3 relative border border-white/40 dark:border-black/40"
            >
              {/* Header: Title, Default Price & Close */}
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--text-hero)]">
                    {product.name}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Default ₹{formatNumberClean(product.current_price)} / {product.unit_name || 'Box'}
                  </p>
                </div>

                <button
                  type="button"
                  className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                  onClick={onToggleExpand}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Quantity Stepper */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Quantity
                </span>
                <div className="flex items-center gap-2">
                  <NeuButton
                    variant="neutral"
                    radius="sm"
                    className="w-7 h-7 p-0 text-[var(--text-primary)]"
                    onClick={handleMinus}
                    disabled={quantity <= 1}
                  >
                    <Minus size={13} />
                  </NeuButton>

                  <span className="w-6 text-center font-bold text-sm text-[var(--text-hero)]">
                    {quantity}
                  </span>

                  <NeuButton
                    variant="neutral"
                    radius="sm"
                    className="w-7 h-7 p-0 text-[var(--text-primary)]"
                    onClick={handlePlus}
                  >
                    <Plus size={13} />
                  </NeuButton>
                </div>
              </div>

              {/* Selling Price Field */}
              <div className="flex items-center justify-between pt-1">
                <div>
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Selling Price
                  </span>
                  {isOverridden && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--accent-warning)]">
                      Overridden
                    </span>
                  )}
                </div>

                <div className="w-24">
                  <NeuInput
                    radius="sm"
                    type="number"
                    step="any"
                    min="0"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="py-1.5 px-2.5 text-xs font-bold text-right text-[var(--text-hero)]"
                  />
                </div>
              </div>

              {/* Total Row */}
              <div className="flex items-center justify-between pt-2 border-t border-black/5 dark:border-white/5">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Total
                </span>
                <span className="text-xl font-extrabold text-[var(--text-hero)]">
                  ₹{totalAmount}
                </span>
              </div>

              {/* Actions: Reset & Add to Cart */}
              <div className="flex items-center gap-2 pt-1">
                {(quantity > 1 || isOverridden) && (
                  <NeuButton
                    variant="neutral"
                    radius="md"
                    className="py-2.5 px-3 text-xs font-semibold"
                    onClick={handleReset}
                    title="Reset to default"
                  >
                    <RotateCcw size={13} />
                  </NeuButton>
                )}

                <NeuButton
                  variant="primary"
                  radius="md"
                  className="flex-1 py-2.5 px-4 text-xs font-bold flex items-center justify-center gap-2"
                  onClick={handleAddToCart}
                  disabled={isAdding || currentPriceNum <= 0}
                >
                  <ShoppingCart size={15} />
                  <span>{isAdding ? 'Adding...' : 'Add to Cart'}</span>
                </NeuButton>
              </div>
            </NeuSurface>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
