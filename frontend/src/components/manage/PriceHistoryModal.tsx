import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { History, X, User } from 'lucide-react';
import { type DbProduct, type DbPriceHistory } from '../../db/schema';
import { getProductPriceHistory } from '../../services/productManagementService';
import { formatCurrency } from '../../services/billingService';
import { NeuSurface, NeuButton } from '../neu';

interface PriceHistoryModalProps {
  product: DbProduct | null;
  isOpen: boolean;
  onClose: () => void;
}

export const PriceHistoryModal: React.FC<PriceHistoryModalProps> = ({
  product,
  isOpen,
  onClose,
}) => {
  const [history, setHistory] = useState<DbPriceHistory[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && product?.id) {
      setIsLoading(true);
      getProductPriceHistory(product.id)
        .then((records) => setHistory(records))
        .catch((err) => console.error('Failed to load price history:', err))
        .finally(() => setIsLoading(false));
    } else {
      setHistory([]);
    }
  }, [isOpen, product?.id]);

  if (!isOpen || !product) return null;

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm my-auto animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        <NeuSurface
          variant="raised-lg"
          radius="lg"
          className="p-5 flex flex-col gap-4 relative border border-white/40 dark:border-black/40 max-h-[85vh] overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-black/5 dark:border-white/5 pb-3">
            <div className="flex items-center gap-2">
              <History size={18} className="text-[var(--accent-primary)]" />
              <div>
                <h3 className="text-sm font-extrabold text-[var(--text-hero)] leading-tight">
                  Price History
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {product.name} ({product.category_name || 'Product'})
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X size={16} />
            </button>
          </div>

          {/* Current Master Price Hero Pill */}
          <NeuSurface variant="inset" radius="md" className="p-3 flex items-center justify-between">
            <div>
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] block">
                Current Authoritative Price
              </span>
              <span className="text-lg font-black text-[var(--accent-success)]">
                {formatCurrency(parseFloat(product.current_price) || 0)}
              </span>
              <span className="text-xs text-[var(--text-secondary)] ml-1">
                / {product.unit_name || 'Unit'}
              </span>
            </div>

            <span
              className={`px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider rounded-full ${
                product.is_active
                  ? 'bg-[var(--accent-success)]/15 text-[var(--accent-success)]'
                  : 'bg-[var(--accent-danger)]/15 text-[var(--accent-danger)]'
              }`}
            >
              {product.is_active ? 'Active' : 'Inactive'}
            </span>
          </NeuSurface>

          {/* Timeline List */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 no-scrollbar max-h-60">
            {isLoading ? (
              <p className="text-xs text-center text-[var(--text-secondary)] py-6">
                Loading price history...
              </p>
            ) : history.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-xs font-semibold text-[var(--text-hero)]">
                  No price changes recorded
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Initial price is ₹{product.current_price}.
                </p>
              </div>
            ) : (
              history.map((entry, idx) => {
                const isLatest = idx === 0;
                const formattedDate = new Date(entry.changed_at).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <NeuSurface
                    key={entry.id}
                    variant={isLatest ? 'raised' : 'subtle'}
                    radius="sm"
                    className={`p-2.5 flex items-center justify-between transition-all ${
                      isLatest ? 'border-l-4 border-[var(--accent-primary)]' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-[var(--text-hero)]">
                          ₹{entry.price}
                        </span>
                        {isLatest && (
                          <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
                            Latest
                          </span>
                        )}
                      </div>

                      <span className="text-[10px] text-[var(--text-secondary)] block mt-0.5">
                        {formattedDate}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)] bg-[var(--surface-base)] px-2 py-1 rounded shadow-[var(--shadow-subtle)]">
                      <User size={11} className="text-[var(--accent-primary)]" />
                      <span className="font-semibold">{entry.changed_by_name || 'Admin'}</span>
                    </div>
                  </NeuSurface>
                );
              })
            )}
          </div>

          {/* Footer Close */}
          <div className="pt-2 flex justify-end">
            <NeuButton
              variant="neutral"
              radius="md"
              className="px-5 py-2 text-xs font-bold"
              onClick={onClose}
            >
              Close
            </NeuButton>
          </div>
        </NeuSurface>
      </div>
    </div>,
    document.body
  );
};
