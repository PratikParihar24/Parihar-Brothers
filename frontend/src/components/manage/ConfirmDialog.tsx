import React from 'react';
import ReactDOM from 'react-dom';
import { AlertTriangle, Info } from 'lucide-react';
import { NeuButton, NeuSurface } from '../neu';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  const isDanger = variant === 'danger';
  const isWarning = variant === 'warning';

  const iconColor = isDanger
    ? 'text-[var(--accent-danger)]'
    : isWarning
    ? 'text-[var(--accent-warning)]'
    : 'text-[var(--accent-primary)]';

  const borderColor = isDanger
    ? 'border-[var(--accent-danger)]/30'
    : isWarning
    ? 'border-[var(--accent-warning)]/30'
    : 'border-[var(--accent-primary)]/30';

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px] animate-fade-in"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm my-auto animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        <NeuSurface
          variant="raised-lg"
          radius="lg"
          className={`p-5 flex flex-col gap-3 relative border ${borderColor}`}
        >
          {/* Title row */}
          <div className="flex items-center gap-2">
            {isDanger || isWarning ? (
              <AlertTriangle size={18} className={iconColor} />
            ) : (
              <Info size={18} className={iconColor} />
            )}
            <h3 className="text-sm font-extrabold text-[var(--text-hero)]">
              {title}
            </h3>
          </div>

          {/* Message */}
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {message}
          </p>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <NeuButton
              variant="neutral"
              radius="md"
              className="px-4 py-2 text-xs font-semibold"
              onClick={onCancel}
            >
              {cancelLabel}
            </NeuButton>

            <NeuButton
              variant="primary"
              radius="md"
              className={`px-4 py-2 text-xs font-bold ${
                isDanger
                  ? 'bg-[var(--accent-danger)] text-white'
                  : isWarning
                  ? 'bg-[var(--accent-warning)] text-white'
                  : ''
              }`}
              onClick={onConfirm}
            >
              {confirmLabel}
            </NeuButton>
          </div>
        </NeuSurface>
      </div>
    </div>,
    document.body
  );
};
