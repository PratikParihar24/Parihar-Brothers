import React from 'react';
import { NeuSurface } from './neu';

export const ProductSkeleton: React.FC = () => {
  return (
    <div className="space-y-3 my-3">
      {[1, 2, 3, 4].map((i) => (
        <NeuSurface
          key={i}
          variant="raised"
          radius="md"
          className="p-3 flex items-center justify-between gap-3 animate-pulse"
        >
          <div className="flex items-center gap-3 flex-1">
            <div
              className="w-14 h-14 rounded-[var(--radius-sm)]"
              style={{
                backgroundColor: 'var(--surface-base)',
                boxShadow: 'var(--shadow-pressed)',
              }}
            />
            <div className="space-y-2 flex-1">
              <div className="h-4 bg-black/10 dark:bg-white/10 rounded w-3/4" />
              <div className="h-3 bg-black/5 dark:bg-white/5 rounded w-1/3" />
            </div>
          </div>
          <div className="w-12 h-6 bg-black/10 dark:bg-white/10 rounded-[var(--radius-sm)]" />
        </NeuSurface>
      ))}
    </div>
  );
};
