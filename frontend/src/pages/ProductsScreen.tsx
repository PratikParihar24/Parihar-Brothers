import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import Fuse from 'fuse.js';
import { Search, PackageOpen, CheckCircle } from 'lucide-react';
import { apiClient } from '../api/client';
import { db, type DbProduct } from '../db/schema';
import { AppHeader } from '../components/AppHeader';
import { NeuInput, NeuChip, NeuSurface } from '../components/neu';
import { ProductCard } from '../components/ProductCard';
import { ProductSkeleton } from '../components/ProductSkeleton';

export const ProductsScreen: React.FC = () => {
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // 1. Debounce Search Input (~180ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 180);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // 2. Fetch Products via TanStack Query & upsert into Dexie
  const { isLoading: isNetworkLoading } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      try {
        const response = await apiClient<{ results?: any[]; data?: any[] } | any[]>('/products/');
        const items = Array.isArray(response)
          ? response
          : response.results || response.data || [];

        if (items.length > 0) {
          await db.transaction('rw', db.products, async () => {
            for (const item of items) {
              const productRecord: DbProduct = {
                id: item.id,
                name: item.name,
                category: typeof item.category === 'object' ? item.category.id : item.category,
                category_name: item.category_name || (typeof item.category === 'object' ? item.category.name : ''),
                unit: typeof item.unit === 'object' ? item.unit.id : item.unit,
                unit_name: item.unit_name || (typeof item.unit === 'object' ? item.unit.name : ''),
                current_price: item.current_price?.toString() || '0.00',
                image: item.image || null,
                is_active: item.is_active ?? true,
                aliases: item.aliases || [],
                created_at: item.created_at,
                updated_at: item.updated_at,
              };
              await db.products.put(productRecord);
            }
          });
        }
        return items;
      } catch (error) {
        return [];
      }
    },
    staleTime: 1000 * 60 * 5,
  });

  // 3. Reactive UI query directly from Dexie
  const allDexieProducts = useLiveQuery(
    () => db.products.filter((p) => p.is_active).toArray(),
    []
  );

  // 4. Derive Category List dynamically
  const dynamicCategories = useMemo(() => {
    if (!allDexieProducts || allDexieProducts.length === 0) {
      return ['All'];
    }
    const catSet = new Set<string>();
    allDexieProducts.forEach((p) => {
      if (p.category_name && p.category_name.trim()) {
        catSet.add(p.category_name.trim());
      }
    });
    return ['All', ...Array.from(catSet).sort()];
  }, [allDexieProducts]);

  // 5. Configure Fuse.js for client-side fuzzy search
  const fuse = useMemo(() => {
    if (!allDexieProducts || allDexieProducts.length === 0) return null;
    return new Fuse(allDexieProducts, {
      keys: [
        { name: 'name', weight: 0.6 },
        { name: 'aliases.alias', weight: 0.3 },
        { name: 'category_name', weight: 0.1 },
      ],
      threshold: 0.35,
      ignoreLocation: true,
      minMatchCharLength: 2,
    });
  }, [allDexieProducts]);

  // 6. Filter products based on search query & selected category
  const filteredProducts = useMemo(() => {
    if (!allDexieProducts) return [];

    let list = allDexieProducts;

    if (debouncedQuery && fuse) {
      const results = fuse.search(debouncedQuery);
      list = results.map((r) => r.item);
    }

    if (selectedCategory !== 'All') {
      list = list.filter(
        (p) => p.category_name?.toLowerCase() === selectedCategory.toLowerCase()
      );
    }

    return list;
  }, [allDexieProducts, debouncedQuery, selectedCategory, fuse]);

  const handleAddToCartToast = (productName: string) => {
    setToastMessage(`Added "${productName}" to cart`);
    setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  };

  const isInitialLoading = isNetworkLoading && (!allDexieProducts || allDexieProducts.length === 0);

  return (
    <div className="flex-1 flex flex-col pb-28 max-w-lg mx-auto w-full px-4 animate-fade-in">
      {/* Top Header */}
      <AppHeader title="Parihar Brothers" />

      {/* Floating Success Toast on Bottom Center */}
      {toastMessage && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 animate-fade-in pointer-events-none">
          <NeuSurface
            variant="raised-lg"
            radius="full"
            className="px-4 py-2.5 flex items-center gap-2 text-xs font-extrabold text-[var(--accent-success)] border border-[var(--accent-success)]/30 shadow-xl bg-[var(--surface-base)]"
          >
            <CheckCircle size={15} />
            <span>{toastMessage}</span>
          </NeuSurface>
        </div>
      )}

      {/* Search Input Bar (Molded Inset Pill) */}
      <div className="mt-2 mb-3">
        <NeuInput
          radius="full"
          icon={<Search size={16} />}
          placeholder="Search products, aliases (e.g. vim, gf)..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>

      {/* Category Chips Row (Horizontal Scroll with Clean Spacing) */}
      <div className="flex items-center gap-2.5 overflow-x-auto py-2.5 mb-3 px-1 no-scrollbar">
        {dynamicCategories.map((cat) => (
          <NeuChip
            key={cat}
            selected={selectedCategory === cat}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </NeuChip>
        ))}
      </div>

      {/* 2-Column Product Grid */}
      <div className="flex-1 flex flex-col">
        {isInitialLoading ? (
          <ProductSkeleton />
        ) : filteredProducts.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
            <NeuSurface
              variant="raised"
              radius="lg"
              className="p-6 max-w-xs flex flex-col items-center gap-3"
            >
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
                style={{
                  backgroundColor: 'var(--surface-base)',
                  boxShadow: 'var(--shadow-pressed)',
                }}
              >
                <PackageOpen size={24} />
              </div>
              <h3 className="text-xs font-bold text-[var(--text-hero)]">
                No products found
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {debouncedQuery
                  ? `No matches for "${debouncedQuery}". Try another search.`
                  : 'No active products available in catalogue.'}
              </p>
            </NeuSurface>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 pb-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isExpanded={expandedProductId === product.id}
                onToggleExpand={() =>
                  setExpandedProductId(
                    expandedProductId === product.id ? null : product.id
                  )
                }
                onAddToCartSuccess={handleAddToCartToast}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
