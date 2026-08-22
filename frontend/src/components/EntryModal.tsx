import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { X, TrendingUp, TrendingDown, Trash2 } from 'lucide-react';
import { NeuSurface, NeuButton, NeuInput } from './neu';

interface EntryModalProps {
  isOpen: boolean;
  type: 'sale' | 'expense';
  initialData?: {
    id?: string;
    amount: string;
    customer_name?: string;
    description?: string;
  } | null;
  onClose: () => void;
  onSave: (payload: { amount: string; customer_name?: string; description?: string }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const EntryModal: React.FC<EntryModalProps> = ({
  isOpen,
  type,
  initialData,
  onClose,
  onSave,
  onDelete,
}) => {
  const isSale = type === 'sale';
  const isEditing = Boolean(initialData?.id);

  const [amount, setAmount] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        const rawAmt = initialData.amount || '';
        const cleanAmt = rawAmt.endsWith('.00') ? rawAmt.slice(0, -3) : rawAmt;
        setAmount(cleanAmt);
        setCustomerName(initialData.customer_name || '');
        setDescription(initialData.description || '');
      } else {
        setAmount('');
        setCustomerName('');
        setDescription('');
      }
      setError(null);
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (isNaN(num) || num <= 0) {
      setError('Please enter a valid positive amount.');
      return;
    }
    if (!isSale && !description.trim()) {
      setError('Expense description is required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSave({
        amount: num % 1 === 0 ? num.toString() : num.toFixed(2),
        customer_name: isSale ? customerName.trim() || 'Unknown Customer' : undefined,
        description: description.trim(),
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save entry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!initialData?.id || !onDelete) return;
    setIsDeleting(true);
    setError(null);
    try {
      await onDelete(initialData.id);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to delete entry.');
    } finally {
      setIsDeleting(false);
    }
  };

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
          className="p-5 flex flex-col gap-4 relative border border-white/40 dark:border-black/40 shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-1 border-b border-black/5 dark:border-white/5">
            <div className="flex items-center gap-2">
              {isSale ? (
                <TrendingUp size={18} className="text-[var(--accent-success)]" />
              ) : (
                <TrendingDown size={18} className="text-[var(--accent-danger)]" />
              )}
              <h3 className="text-sm font-extrabold text-[var(--text-hero)]">
                {isEditing ? `Edit ${isSale ? 'Sale' : 'Expense'}` : `Add ${isSale ? 'Sale' : 'Expense'}`}
              </h3>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X size={16} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {/* Amount Field */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
                Amount (₹) *
              </label>
              <NeuInput
                radius="sm"
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                autoFocus
                required
                className="py-2.5 px-3.5 text-base font-extrabold text-[var(--text-hero)]"
              />
            </div>

            {/* Customer Name Field (Sales only) */}
            {isSale && (
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
                  Customer Name
                </label>
                <NeuInput
                  radius="sm"
                  placeholder="Defaults to 'Unknown Customer'"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="py-2 px-3 text-xs"
                />
              </div>
            )}

            {/* Description Field */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
                {isSale ? 'Note / Description' : 'Expense Description *'}
              </label>
              <NeuInput
                radius="sm"
                placeholder={isSale ? 'e.g. Retail sale' : 'e.g. Tobacco stock purchase'}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required={!isSale}
                className="py-2 px-3 text-xs"
              />
            </div>

            {/* Error message */}
            {error && (
              <p className="text-xs font-semibold text-[var(--accent-danger)] animate-fade-in">
                {error}
              </p>
            )}

            {/* Action Buttons Section */}
            <div className="flex flex-col gap-2 pt-2 border-t border-black/5 dark:border-white/5">
              {/* Primary Actions Row: Cancel & Save */}
              <div className="flex items-center gap-2.5">
                <NeuButton
                  type="button"
                  variant="neutral"
                  radius="md"
                  className="flex-1 py-2.5 text-xs font-bold text-[var(--text-secondary)]"
                  onClick={onClose}
                  disabled={isSubmitting || isDeleting}
                >
                  Cancel
                </NeuButton>

                <NeuButton
                  type="submit"
                  variant="primary"
                  radius="md"
                  className={`flex-1 py-2.5 text-xs font-bold ${
                    !isSale ? 'bg-[var(--accent-danger)] text-white' : ''
                  }`}
                  disabled={isSubmitting || isDeleting}
                >
                  {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : isSale ? '+ Add Sale' : '+ Add Expense'}
                </NeuButton>
              </div>

              {/* Dedicated Delete Button (Edit Mode Only) */}
              {isEditing && onDelete && (
                <button
                  type="button"
                  className="w-full py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 active:scale-[0.99] rounded-[var(--radius-md)] flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 mt-0.5 border border-red-500/20"
                  onClick={handleDelete}
                  disabled={isSubmitting || isDeleting}
                >
                  <Trash2 size={13} />
                  <span>{isDeleting ? 'Deleting Entry...' : 'Delete Entry'}</span>
                </button>
              )}
            </div>
          </form>
        </NeuSurface>
      </div>
    </div>,
    document.body
  );
};
