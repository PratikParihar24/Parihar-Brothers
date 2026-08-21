import React from 'react';

interface NeuButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'neutral' | 'primary' | 'subtle';
  radius?: 'sm' | 'md' | 'lg' | 'full';
  children?: React.ReactNode;
}

export const NeuButton: React.FC<NeuButtonProps> = ({
  variant = 'neutral',
  radius = 'md',
  className = '',
  style,
  disabled,
  children,
  ...props
}) => {
  const getRadius = () => {
    switch (radius) {
      case 'sm':
        return 'var(--radius-sm)';
      case 'lg':
        return 'var(--radius-lg)';
      case 'full':
        return 'var(--radius-full)';
      case 'md':
      default:
        return 'var(--radius-md)';
    }
  };

  const isPrimary = variant === 'primary';
  const isSubtle = variant === 'subtle';

  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center font-medium cursor-pointer select-none outline-none transition-all duration-[var(--transition-fast)] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
        isPrimary ? 'text-white' : 'text-[var(--text-primary)]'
      } ${className}`}
      style={{
        backgroundColor: isPrimary ? 'var(--accent-primary)' : 'var(--surface-base)',
        boxShadow: isPrimary
          ? 'var(--shadow-accent-primary)'
          : isSubtle
          ? 'var(--shadow-subtle)'
          : 'var(--shadow-raised)',
        borderRadius: getRadius(),
        ...style,
      }}
      onMouseDown={(e) => {
        if (!disabled) {
          e.currentTarget.style.boxShadow = isPrimary
            ? 'var(--shadow-accent-primary-pressed)'
            : 'var(--shadow-pressed)';
        }
      }}
      onMouseUp={(e) => {
        if (!disabled) {
          e.currentTarget.style.boxShadow = isPrimary
            ? 'var(--shadow-accent-primary)'
            : isSubtle
            ? 'var(--shadow-subtle)'
            : 'var(--shadow-raised)';
        }
      }}
      onTouchStart={(e) => {
        if (!disabled) {
          e.currentTarget.style.boxShadow = isPrimary
            ? 'var(--shadow-accent-primary-pressed)'
            : 'var(--shadow-pressed)';
        }
      }}
      onTouchEnd={(e) => {
        if (!disabled) {
          e.currentTarget.style.boxShadow = isPrimary
            ? 'var(--shadow-accent-primary)'
            : isSubtle
            ? 'var(--shadow-subtle)'
            : 'var(--shadow-raised)';
        }
      }}
      {...props}
    >
      {children}
    </button>
  );
};
