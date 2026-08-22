import React, { useState } from 'react';
import { X } from 'lucide-react';

interface NeuInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  radius?: 'sm' | 'md' | 'lg' | 'full';
  icon?: React.ReactNode;
}

export const NeuInput: React.FC<NeuInputProps> = ({
  radius = 'full',
  icon,
  className = '',
  style,
  onFocus,
  onBlur,
  ...props
}) => {
  const [isFocused, setIsFocused] = useState(false);

  const getRadius = () => {
    switch (radius) {
      case 'sm':
        return 'var(--radius-sm)';
      case 'md':
        return 'var(--radius-md)';
      case 'lg':
        return 'var(--radius-lg)';
      case 'full':
      default:
        return 'var(--radius-full)';
    }
  };

  return (
    <div
      className={`flex items-center px-4 py-2.5 transition-all duration-[var(--transition-fast)] ${className}`}
      style={{
        backgroundColor: 'var(--surface-base)',
        boxShadow: isFocused ? 'var(--shadow-pressed)' : 'var(--shadow-pressed)',
        borderRadius: getRadius(),
        border: isFocused ? '1px solid rgba(79, 117, 227, 0.5)' : '1px solid transparent',
        ...style,
      }}
    >
      {icon && <span className="mr-2.5 text-[var(--text-secondary)] shrink-0">{icon}</span>}
      <input
        className="w-full bg-transparent outline-none text-[var(--text-primary)] placeholder-[var(--text-secondary)] font-normal text-xs sm:text-sm"
        onFocus={(e) => {
          setIsFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          onBlur?.(e);
        }}
        {...props}
      />
      {props.value && typeof props.value === 'string' && props.value.length > 0 && props.onChange && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const event = {
              target: { value: '' },
              currentTarget: { value: '' },
            } as React.ChangeEvent<HTMLInputElement>;
            props.onChange!(event);
          }}
          className="ml-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors focus:outline-none flex-shrink-0"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
};
