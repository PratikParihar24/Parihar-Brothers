import React, { useState } from 'react';
import { MoreVertical, Edit2, History, PowerOff, Power } from 'lucide-react';
import { type DbProduct } from '../../db/schema';
import { formatCurrency } from '../../services/billingService';
import { NeuSurface } from '../neu';
import { ProductImage } from '../ProductImage';

interface ManageProductCardProps {
  product: DbProduct;
  onEdit: (product: DbProduct) => void;
  onViewPriceHistory: (product: DbProduct) => void;
  onToggleActive: (product: DbProduct) => void;
}

export const ManageProductCard: React.FC<ManageProductCardProps> = ({
  product,
  onEdit,
  onViewPriceHistory,
  onToggleActive,
}) => {
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const priceNum = parseFloat(product.current_price) || 0;
  const aliasList = product.aliases || [];

  return (
    <NeuSurface
      variant="raised"
      radius="md"
      className={`p-3 relative flex items-start gap-3 transition-all select-none ${
        !product.is_active ? 'opacity-70 grayscale-[0.3]' : ''
      }`}
    >
      {/* Product Image / Category fallback */}
      <ProductImage
        image={product.image}
        categoryName={product.category_name}
        productName={product.name}
        size="sm"
        className="shrink-0"
      />

      {/* Main Info */}
      <div className="flex-1 min-w-0 pr-6">
        <div className="flex items-center gap-2 flex-wrap">
          <h4 className="text-xs font-bold text-[var(--text-hero)] truncate leading-tight">
            {product.name}
          </h4>

          {/* Status Badge */}
          <span
            className={`px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider rounded ${
              product.is_active
                ? 'text-[var(--accent-success)]'
                : 'text-[var(--accent-danger)]'
            }`}
            style={{
              backgroundColor: 'var(--surface-base)',
              boxShadow: 'var(--shadow-subtle)',
            }}
          >
            {product.is_active ? 'Active' : 'Inactive'}
          </span>
        </div>

        {/* Price & Unit */}
        <div className="flex items-center gap-1.5 mt-1">
          <span className="text-sm font-extrabold text-[var(--accent-primary)] tracking-tight">
            {formatCurrency(priceNum)}
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] font-medium">
            / {product.unit_name || 'Unit'}
          </span>
          {product.category_name && (
            <span className="text-[10px] text-[var(--text-secondary)]">
              • {product.category_name}
            </span>
          )}
        </div>

        {/* Aliases pill list */}
        {aliasList.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap mt-1.5">
            {aliasList.slice(0, 3).map((a, i) => (
              <span
                key={i}
                className="text-[8px] font-bold text-[var(--text-secondary)] px-1.5 py-0.5 rounded bg-[var(--surface-base)] shadow-[var(--shadow-subtle)]"
              >
                {a.alias}
              </span>
            ))}
            {aliasList.length > 3 && (
              <span className="text-[8px] text-[var(--text-secondary)]">
                +{aliasList.length - 3}
              </span>
            )}
          </div>
        )}
      </div>

      {/* 3-Dot Action Menu Button */}
      <div className="absolute top-2.5 right-2.5">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          title="Product actions"
          aria-label="Product actions"
        >
          <MoreVertical size={15} />
        </button>

        {/* Dropdown Menu */}
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setMenuOpen(false)}
            />
            <div className="absolute right-0 top-8 z-40 w-40 rounded-[var(--radius-sm)] bg-[var(--surface-base)] shadow-[var(--shadow-raised-lg)] border border-white/20 dark:border-black/20 py-1 animate-scale-up">
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit(product);
                }}
              >
                <Edit2 size={13} className="text-[var(--accent-primary)]" />
                <span>Edit Product</span>
              </button>

              <button
                type="button"
                className="w-full px-3 py-2 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                onClick={() => {
                  setMenuOpen(false);
                  onViewPriceHistory(product);
                }}
              >
                <History size={13} className="text-[var(--accent-warning)]" />
                <span>Price History</span>
              </button>

              <button
                type="button"
                className={`w-full px-3 py-2 text-left text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2 ${
                  product.is_active
                    ? 'text-[var(--accent-danger)]'
                    : 'text-[var(--accent-success)]'
                }`}
                onClick={() => {
                  setMenuOpen(false);
                  onToggleActive(product);
                }}
              >
                {product.is_active ? (
                  <>
                    <PowerOff size={13} />
                    <span>Deactivate</span>
                  </>
                ) : (
                  <>
                    <Power size={13} />
                    <span>Reactivate</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </NeuSurface>
  );
};
