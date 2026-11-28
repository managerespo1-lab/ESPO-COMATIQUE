import {
  Coffee,
  CupSoda,
  Droplets,
  Milk,
  Package,
  ShoppingBag,
  Sparkles,
  Wheat,
} from 'lucide-react';
import React from 'react';
import type { ProductIconKey } from '../types';

const ICON_MAP: Record<ProductIconKey, React.ComponentType<{ className?: string }>> = {
  droplets: Droplets,
  'cup-soda': CupSoda,
  milk: Milk,
  'shopping-bag': ShoppingBag,
  wheat: Wheat,
  sparkles: Sparkles,
  package: Package,
  coffee: Coffee,
};

export const ProductIconBadge: React.FC<{
  iconKey: ProductIconKey;
  category?: string;
  photoDataUrl?: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ iconKey, photoDataUrl, alt = 'Produit', size = 'md' }) => {
  const Icon = ICON_MAP[iconKey] || Package;
  const sizeClass =
    size === 'sm'
      ? 'h-10 w-10 rounded-lg'
      : size === 'lg'
        ? 'h-14 w-14 rounded-xl'
        : 'h-11 w-11 rounded-lg';
  const iconSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  if (photoDataUrl) {
    return (
      <div
        className={`overflow-hidden border border-slate-200 bg-slate-100 shrink-0 ${sizeClass}`}
      >
        <img
          src={photoDataUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center border border-emerald-200 bg-emerald-50 text-emerald-700 shrink-0 ${sizeClass}`}
    >
      <Icon className={iconSize} />
    </div>
  );
};
