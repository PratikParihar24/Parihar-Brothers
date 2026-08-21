import React, { createContext, useContext, useState, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, ArrowRight, ShoppingCart } from 'lucide-react';
import { NeuSurface } from '../components/neu';

export type ToastType = 'success' | 'error' | 'info' | 'warning' | 'cart';

export interface ToastAction {
  label: string;
  onClick: () => void;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}

export interface ToastOptions {
  message: string;
  type?: ToastType;
  duration?: number;
  action?: ToastAction;
  subtitle?: string;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType, duration?: number, action?: ToastAction, subtitle?: string) => void;
  showCartToast: (productName: string, onViewCart: () => void) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    type: ToastType;
    action?: ToastAction;
    subtitle?: string;
  } | null>(null);

  const showToast = useCallback(
    (
      message: string,
      type: ToastType = 'success',
      duration = 3200,
      action?: ToastAction,
      subtitle?: string
    ) => {
      const id = Date.now();
      setToast({ id, message, type, action, subtitle });
      setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
      }, duration);
    },
    []
  );

  const showCartToast = useCallback(
    (productName: string, onViewCart: () => void) => {
      showToast(
        'Added to Cart',
        'cart',
        3800,
        {
          label: 'View Cart',
          onClick: onViewCart,
          icon: ArrowRight,
        },
        productName
      );
    },
    [showToast]
  );

  const getIcon = (type: ToastType) => {
    switch (type) {
      case 'cart':
        return <ShoppingCart size={20} className="text-[var(--accent-primary)] shrink-0" />;
      case 'error':
        return <AlertCircle size={20} className="text-[var(--accent-danger)] shrink-0" />;
      case 'warning':
        return <AlertTriangle size={20} className="text-[var(--accent-warning)] shrink-0" />;
      case 'info':
        return <Info size={20} className="text-[var(--accent-primary)] shrink-0" />;
      case 'success':
      default:
        return <CheckCircle2 size={20} className="text-[var(--accent-success)] shrink-0" />;
    }
  };

  const getBorderColor = (type: ToastType) => {
    switch (type) {
      case 'cart':
        return 'border-[var(--accent-primary)]/50 shadow-2xl';
      case 'error':
        return 'border-[var(--accent-danger)]/50 text-[var(--accent-danger)] shadow-2xl';
      case 'warning':
        return 'border-[var(--accent-warning)]/50 text-[var(--accent-warning)] shadow-2xl';
      case 'info':
        return 'border-[var(--accent-primary)]/50 text-[var(--accent-primary)] shadow-2xl';
      case 'success':
      default:
        return 'border-[var(--accent-success)]/50 text-[var(--accent-success)] shadow-2xl';
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, showCartToast }}>
      {children}
      {toast &&
        ReactDOM.createPortal(
          <div className="fixed bottom-[92px] inset-x-0 z-[9999] pointer-events-none flex justify-center px-4">
            <div className="animate-slide-up-toast pointer-events-auto max-w-md w-full">
              <NeuSurface
                variant="raised-lg"
                radius="full"
                className={`py-3 px-5 flex items-center justify-between gap-3 text-sm font-extrabold bg-[var(--surface-base)] border ${getBorderColor(
                  toast.type
                )} backdrop-blur-md`}
              >
                <div className="flex items-center gap-3 min-w-0 pr-2">
                  <div className="w-9 h-9 rounded-full bg-[var(--surface-base)] shadow-[var(--shadow-subtle)] flex items-center justify-center shrink-0">
                    {getIcon(toast.type)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[var(--text-hero)] tracking-tight leading-tight truncate">
                      {toast.message}
                    </p>
                    {toast.subtitle && (
                      <p className="text-xs font-semibold text-[var(--text-secondary)] mt-0.5 truncate leading-none">
                        {toast.subtitle}
                      </p>
                    )}
                  </div>
                </div>

                {toast.action && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.action?.onClick();
                      setToast(null);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black text-white bg-[var(--accent-primary)] shadow-md hover:scale-105 active:scale-95 transition-transform shrink-0 cursor-pointer"
                  >
                    <span>{toast.action.label}</span>
                    {toast.action.icon && <toast.action.icon size={13} className="shrink-0" />}
                  </button>
                )}
              </NeuSurface>
            </div>
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

