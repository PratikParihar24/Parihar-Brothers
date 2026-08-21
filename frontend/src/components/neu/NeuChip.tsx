import React from 'react';

interface NeuChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  children: React.ReactNode;
}

export const NeuChip: React.FC<NeuChipProps> = ({
  selected = false,
  children,
  className = '',
  style,
  ...props
}) => {
  return (
    <button
      type="button"
      className={`shrink-0 inline-flex items-center justify-center px-4 py-2 text-xs font-semibold cursor-pointer select-none whitespace-nowrap transition-all duration-[var(--transition-fast)] active:scale-95 ${
        selected
          ? 'text-[var(--accent-primary)] font-bold'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      } ${className}`}
      style={{
        backgroundColor: 'var(--surface-base)',
        borderRadius: 'var(--radius-full)',
        boxShadow: selected ? 'var(--shadow-pressed)' : 'var(--shadow-raised)',
        border: selected
          ? '1.5px solid var(--accent-primary)'
          : '1.5px solid transparent',
        ...style,
      }}
      {...props}
    >
      {children}
    </button>
  );
};
