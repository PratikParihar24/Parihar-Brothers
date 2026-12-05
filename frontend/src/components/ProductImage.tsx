import React from 'react';
import {
  Cigarette,
  Sparkles,
  CupSoda,
  Cookie,
  Package,
  Flame,
  Droplets,
  Candy,
  Leaf,
  Nut,
  Box,
} from 'lucide-react';
import { NeuSurface } from './neu';

interface ProductImageProps {
  image?: string | null;
  categoryName?: string;
  productName: string;
  size?: 'sm' | 'md' | 'lg' | 'grid';
  className?: string;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  image,
  categoryName = '',
  productName,
  size = 'grid',
  className = '',
}) => {
  const getDimension = () => {
    switch (size) {
      case 'sm':
        return 'w-10 h-10';
      case 'md':
        return 'w-14 h-14';
      case 'lg':
        return 'w-20 h-20';
      case 'grid':
      default:
        return 'w-16 h-16 sm:w-20 sm:h-20';
    }
  };

  const getIcon = () => {
    const cat = categoryName.toLowerCase();
    const iconSize = size === 'grid' ? 32 : 24;

    if (cat.includes('cigarette') || cat.includes('bidi')) {
      return <Cigarette className="text-[var(--accent-primary)]" size={iconSize} />;
    }
    if (cat.includes('cold drink') || cat.includes('beverage')) {
      return <CupSoda className="text-[var(--accent-danger)]" size={iconSize} />;
    }
    if (cat.includes('biscuit') || cat.includes('bakery')) {
      return <Cookie className="text-[var(--accent-warning)]" size={iconSize} />;
    }
    if (cat.includes('pan masala')) {
      return <Sparkles className="text-[var(--accent-success)]" size={iconSize} />;
    }
    if (cat.includes('tobacco') || cat.includes('mukhvas')) {
      return <Leaf className="text-[var(--accent-success)]" size={iconSize} />;
    }
    if (cat.includes('supari')) {
      return <Nut className="text-[var(--accent-warning)]" size={iconSize} />;
    }
    if (cat.includes('chuna') || cat.includes('soap')) {
      return <Droplets className="text-[var(--accent-primary)]" size={iconSize} />;
    }
    if (cat.includes('jar')) {
      return <Candy className="text-[var(--accent-danger)]" size={iconSize} />;
    }
    if (cat.includes('machis')) {
      return <Flame className="text-[var(--accent-warning)]" size={iconSize} />;
    }
    if (cat.includes('packet')) {
      return <Box className="text-[var(--text-secondary)]" size={iconSize} />;
    }
    return <Package className="text-[var(--text-secondary)]" size={iconSize} />;
  };

  if (image) {
    return (
      <NeuSurface
        variant="subtle"
        radius="md"
        className={`overflow-hidden flex items-center justify-center ${getDimension()} ${className}`}
      >
        <img
          src={image}
          alt={productName}
          className="w-full h-full object-contain p-1"
          loading="lazy"
        />
      </NeuSurface>
    );
  }

  return (
    <NeuSurface
      variant="inset"
      radius="md"
      className={`flex items-center justify-center shrink-0 ${getDimension()} ${className}`}
    >
      {getIcon()}
    </NeuSurface>
  );
};
