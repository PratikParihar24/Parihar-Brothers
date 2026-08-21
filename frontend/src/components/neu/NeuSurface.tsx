import React from 'react';

interface NeuSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'raised' | 'raised-lg' | 'inset' | 'subtle';
  radius?: 'sm' | 'md' | 'lg' | 'full';
  children?: React.ReactNode;
}

export const NeuSurface: React.FC<NeuSurfaceProps> = ({
  variant = 'raised',
  radius = 'md',
  className = '',
  style,
  children,
  ...props
}) => {
  const getShadow = () => {
    switch (variant) {
      case 'raised-lg':
        return 'var(--shadow-raised-lg)';
      case 'inset':
        return 'var(--shadow-pressed)';
      case 'subtle':
        return 'var(--shadow-subtle)';
      case 'raised':
      default:
        return 'var(--shadow-raised)';
    }
  };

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

  return (
    <div
      className={`transition-all duration-[var(--transition-base)] ${className}`}
      style={{
        backgroundColor: 'var(--surface-base)',
        boxShadow: getShadow(),
        borderRadius: getRadius(),
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
};
