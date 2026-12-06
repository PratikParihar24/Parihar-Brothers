import React from 'react';
import { type DbDailySale, type DbDailyExpense } from '../db/schema';
import { formatCurrency } from '../services/billingService';
import { getUserAttribution } from '../services/dailyBusinessService';
import { NeuSurface } from './neu';
import { Edit2, FileText, ShoppingBag } from 'lucide-react';

interface EntryRowProps {
  type: 'sale' | 'expense';
  entry: DbDailySale | DbDailyExpense;
  onEdit: (entry: any) => void;
  onDelete?: (entry: any) => void;
  variant?: 'row' | 'tile';
}

export const EntryRow: React.FC<EntryRowProps> = ({
  type,
  entry,
  onEdit,
  variant = 'row',
}) => {
  const isSale = type === 'sale';
  const sale = isSale ? (entry as DbDailySale) : null;
  const expense = !isSale ? (entry as DbDailyExpense) : null;

  const creator = getUserAttribution(entry.creator_name);
  const amountNum = parseFloat(entry.amount) || 0;

  const rawName = isSale ? sale?.customer_name?.trim() : expense?.description?.trim();
  const isUnknown = !rawName || rawName.toLowerCase() === 'unknown customer' || rawName === '-';
  const displayName = isUnknown ? '-' : rawName;

  const hasDescription = Boolean(
    isSale ? sale?.description && sale.description.trim() : false
  );

  // ── TILE variant (used for both sales and expenses horizontal cards) ────────
  if (variant === 'tile') {
    return (
      <NeuSurface
        variant="raised"
        radius="md"
        className={`p-2.5 flex flex-col justify-between relative transition-all duration-[var(--transition-fast)] min-h-[92px] select-none ${
          hasDescription
            ? isSale
              ? 'border border-[var(--accent-success)]/40 bg-[var(--surface-base)]'
              : 'border border-[var(--accent-danger)]/40 bg-[var(--surface-base)]'
            : ''
        }`}
      >
        {/* Top: Price and Edit icon on top-right */}
        <div className="flex items-start justify-between gap-1">
          <span
            className={`text-sm font-extrabold tracking-tight leading-none whitespace-nowrap ${
              isSale ? 'text-[var(--accent-success)]' : 'text-[var(--accent-danger)]'
            }`}
          >
            {isSale ? `+${formatCurrency(amountNum)}` : `-${formatCurrency(amountNum)}`}
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(entry);
            }}
            className="w-5 h-5 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title="Edit entry"
            aria-label="Edit entry"
          >
            <Edit2 size={11} />
          </button>
        </div>

        {/* Middle: Customer / Title name (prominent) */}
        <div className="my-1">
          <p
            className={`text-[11px] font-bold truncate leading-tight ${
              isUnknown ? 'text-[var(--text-secondary)]' : 'text-[var(--text-hero)]'
            }`}
          >
            {displayName}
          </p>
          {hasDescription && (
            <p className="text-[9px] text-[var(--text-secondary)] truncate mt-0.5">
              {sale?.description}
            </p>
          )}
        </div>

        {/* Bottom: Creator attribution tag aligned to bottom right */}
        <div className="flex items-center justify-end">
          <span
            className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-tighter"
            style={{
              backgroundColor: 'var(--surface-base)',
              boxShadow: 'var(--shadow-subtle)',
              color: isSale ? 'var(--accent-primary)' : 'var(--accent-warning)',
            }}
            title={`Added by: ${creator.name}`}
          >
            {creator.initials}
          </span>
        </div>
      </NeuSurface>
    );
  }

  // ── ROW variant (list view for expanded detailed modals or legacy list) ─────
  return (
    <NeuSurface
      variant="raised"
      radius="md"
      className={`p-3 mb-2 flex items-center justify-between gap-3 transition-all duration-[var(--transition-fast)] ${
        hasDescription
          ? isSale
            ? 'border-l-4 border-[var(--accent-success)]'
            : 'border-l-4 border-[var(--accent-danger)]'
          : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--surface-base)',
            boxShadow: 'var(--shadow-pressed)',
          }}
        >
          {isSale ? (
            <FileText size={16} className="text-[var(--accent-success)]" />
          ) : (
            <ShoppingBag size={16} className="text-[var(--accent-danger)]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h4 className="text-xs font-bold text-[var(--text-hero)] truncate max-w-[150px]">
              {displayName}
            </h4>
            <span
              className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-tighter"
              style={{
                backgroundColor: 'var(--surface-base)',
                boxShadow: 'var(--shadow-subtle)',
                color: isSale ? 'var(--accent-primary)' : 'var(--accent-warning)',
              }}
              title={`Added by: ${creator.name}`}
            >
              {creator.initials}
            </span>
          </div>

          {(sale?.description || expense?.description) && (
            <p className="text-[10px] text-[var(--text-secondary)] mt-0.5 truncate">
              {isSale ? sale?.description : expense?.description}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span
          className={`text-xs font-black tracking-tight ${
            isSale ? 'text-[var(--accent-success)]' : 'text-[var(--accent-danger)]'
          }`}
        >
          {isSale ? `+${formatCurrency(amountNum)}` : `-${formatCurrency(amountNum)}`}
        </span>

        <button
          type="button"
          onClick={() => onEdit(entry)}
          className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          title="Edit entry"
          aria-label="Edit entry"
        >
          <Edit2 size={12} />
        </button>
      </div>
    </NeuSurface>
  );
};
