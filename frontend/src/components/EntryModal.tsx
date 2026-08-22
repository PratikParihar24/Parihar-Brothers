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
        setAmount(initialData.amount || '');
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
        amount: num.toString(),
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
          className="p-5 flex flex-col gap-3.5 relative border border-white/40 dark:border-black/40"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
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
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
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
                className="py-2 px-3 text-base font-extrabold text-[var(--text-hero)]"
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

            {/* Actions */}
            <div className="flex items-center justify-between pt-2">
              <div>
                {isEditing && onDelete && (
                  <button
                    type="button"
                    className="px-3.5 py-2 text-xs font-bold bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-[var(--radius-md)] flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                    onClick={handleDelete}
                    disabled={isSubmitting || isDeleting}
                  >
                    <Trash2 size={13} />
                    <span>{isDeleting ? 'Deleting...' : 'Delete'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <NeuButton
                  type="button"
                  variant="neutral"
                  radius="md"
                  className="px-4 py-2 text-xs font-semibold"
                  onClick={onClose}
                  disabled={isSubmitting || isDeleting}
                >
                  Cancel
                </NeuButton>

                <NeuButton
                  type="submit"
                  variant="primary"
                  radius="md"
                  className={`px-5 py-2 text-xs font-bold ${
                    !isSale ? 'bg-[var(--accent-danger)] text-white' : ''
                  }`}
                  disabled={isSubmitting || isDeleting}
                >
                  {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : isSale ? '+ Add Sale' : '+ Add Expense'}
                </NeuButton>
              </div>
            </div>
          </form>
        </NeuSurface>
      </div>
    </div>,
    document.body
  );
};
