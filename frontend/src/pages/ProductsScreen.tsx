import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import Fuse from 'fuse.js';
import { Search, PackageOpen, Settings, RefreshCw } from 'lucide-react';
import { syncEngine } from '../services/sync';
import { useToast } from '../context/ToastContext';
import { apiClient } from '../api/client';
import { db } from '../db/schema';
import { AppHeader } from '../components/AppHeader';
import { NeuInput, NeuChip, NeuSurface } from '../components/neu';
import { ProductCard } from '../components/ProductCard';
import { ProductSkeleton } from '../components/ProductSkeleton';

export const ProductsScreen: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showCartToast, showToast } = useToast();
  const [isSyncing, setIsSyncing] = useState(false);
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);

  // 1. Debounce Search Input (~180ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 180);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // Helper to fetch all paginated DRF pages
  const fetchAllPages = async (initialEndpoint: string): Promise<any[]> => {
    const allItems: any[] = [];
    let nextUrl: string | null = initialEndpoint;
    while (nextUrl) {
      const res: { results?: any[]; data?: any[]; next?: string | null } | any[] =
        await apiClient(nextUrl);
      if (Array.isArray(res)) {
        allItems.push(...res);
        nextUrl = null;
      } else {
        const items = res.results || res.data || [];
        allItems.push(...items);
        nextUrl = res.next || null;
      }
    }
    return allItems;
  };

  // 2. Fetch catalogue from Backend & Seed to Dexie (only if empty or manually refreshed)
  const { isLoading: isNetworkLoading } = useQuery({
    queryKey: ['catalogue-products'],
    queryFn: async () => {
      try {
        const catItems = await fetchAllPages('/categories/');
        if (catItems.length > 0) {
          await db.transaction('rw', db.categories, async () => {
            await db.categories.clear();
            await db.categories.bulkPut(
              catItems.map((cat) => ({
                id: cat.id,
                name: cat.name,
                slug: cat.slug || '',
                is_active: cat.is_active ?? true,
                updated_at: cat.updated_at || new Date().toISOString(),
              }))
            );
          });
        }

        const prodItems = await fetchAllPages('/products/');
        if (prodItems.length > 0) {
          await db.transaction('rw', db.products, async () => {
            await db.products.clear();
            await db.products.bulkPut(
              prodItems.map((prod) => ({
                id: prod.id,
                name: prod.name,
                category: typeof prod.category === 'object' ? prod.category?.id : prod.category,
                category_name: typeof prod.category === 'object' ? prod.category?.name : prod.category_name || 'General',
                unit: typeof prod.unit === 'object' ? prod.unit?.id : prod.unit || 1,
                unit_name: typeof prod.unit === 'object' ? prod.unit?.name : prod.unit_name || 'unit',
                current_price: prod.current_price?.toString() || '0.00',
                image: prod.image_url || prod.image || null,
                aliases: prod.aliases || [],
                is_active: prod.is_active ?? true,
                created_at: prod.created_at || new Date().toISOString(),
                updated_at: prod.updated_at || new Date().toISOString(),
              }))
            );
          });
        }
        return { success: true };
      } catch (err) {
        console.warn('Backend unavailable, using Dexie offline cache:', err);
        return { success: false };
      }
    },
    staleTime: Infinity, // Stored locally on device; only re-fetches on manual Refresh/Sync
  });

  // 3. Reactively query active products & purchase frequency from Dexie
  const allDexieProducts = useLiveQuery(
    () => db.products.filter((p) => p.is_active).toArray(),
    []
  );

  const productFrequency = useLiveQuery(async () => {
    const freq: Record<string, number> = {};
    const cartItems = await db.cartItems.toArray();
    for (const item of cartItems) {
      freq[item.product] = (freq[item.product] || 0) + 1;
    }
    return freq;
  }, []);

  // 3.5 Enrich products for smart search (initials, flattened aliases)
  const enrichedProducts = useMemo(() => {
    if (!allDexieProducts) return [];
    return allDexieProducts.map(p => {
      const words = p.name.toLowerCase().split(/[\s\-]+/);
      const initials = words.map(w => w[0]).join('');
      const aliasesText = (p.aliases || []).map(a => a.alias).join(' ');
      return {
        ...p,
        _search: {
          initials,
          aliasesText,
        }
      };
    });
  }, [allDexieProducts]);

  // 4. Derive Dynamic Categories list from active products
  const dynamicCategories = useMemo(() => {
    if (!allDexieProducts) return ['All'];
    const set = new Set<string>();
    allDexieProducts.forEach((p) => {
      if (p.category_name) set.add(p.category_name);
    });
    return ['All', ...Array.from(set).sort()];
  }, [allDexieProducts]);

  // 5. Initialize Fuzzy Search (Fuse.js)
  const fuse = useMemo(() => {
    if (!enrichedProducts || enrichedProducts.length === 0) return null;
    return new Fuse(enrichedProducts, {
      keys: [
        { name: 'name', weight: 2.0 },
        { name: '_search.aliasesText', weight: 1.5 },
        { name: '_search.initials', weight: 1.0 },
        { name: 'category_name', weight: 0.5 },
      ],
      threshold: 0.4,
      ignoreLocation: true,
      useExtendedSearch: true,
    });
  }, [enrichedProducts]);

  // 6. Filter products based on search query & selected category
  const filteredProducts = useMemo(() => {
    if (!enrichedProducts) return [];

    let list = enrichedProducts;

    if (debouncedQuery && fuse) {
      const results = fuse.search(debouncedQuery);
      list = results.map((r) => r.item);
    }

    if (selectedCategory !== 'All') {
      list = list.filter(
        (p) => p.category_name?.toLowerCase() === selectedCategory.toLowerCase()
      );
    }

    // Sort by most frequently purchased when not searching
    if (!debouncedQuery && productFrequency) {
      list = [...list].sort((a, b) => {
        const freqA = productFrequency[a.id] || 0;
        const freqB = productFrequency[b.id] || 0;
        if (freqB !== freqA) return freqB - freqA;
        return a.name.localeCompare(b.name);
      });
    }

    return list;
  }, [enrichedProducts, debouncedQuery, selectedCategory, fuse, productFrequency]);

  const handleAddToCartSuccess = (productName: string) => {
    showCartToast(productName, () => navigate('/cart'));
  };

  const isInitialLoading = isNetworkLoading && (!allDexieProducts || allDexieProducts.length === 0);

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      try {
        await syncEngine.syncNow();
      } catch (syncErr: any) {
        console.warn('Background outbox sync warning:', syncErr);
      }
      await queryClient.refetchQueries({ queryKey: ['catalogue-products'] });
      showToast('Catalogue synced!');
    } catch (err: any) {
      showToast(err?.message || 'Sync failed');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <>
      <div className="flex-1 flex flex-col pb-[calc(env(safe-area-inset-bottom)+7rem)] md:pb-8 max-w-lg md:max-w-7xl mx-auto w-full px-4 md:px-8 animate-fade-in">
        {/* Top Header */}
        <AppHeader title="Products Catalogue" subtitle="Instant lookup, wholesale pricing & quick billing" />

        {/* Search Input Bar + Fast Sync Button */}
        <div className="mt-2 mb-3 md:mt-4 md:mb-4 flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <NeuInput
              radius="full"
              icon={<Search size={16} />}
              placeholder="Search products, aliases (e.g. vim, gf)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            title="Sync & Refresh Catalogue"
            aria-label="Sync & Refresh Catalogue"
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-[var(--surface-base)] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] active:scale-95 transition-all"
            style={{ boxShadow: 'var(--shadow-raised)' }}
          >
            <RefreshCw size={16} className={isSyncing ? 'animate-spin text-[var(--accent-primary)]' : ''} />
          </button>
        </div>

      {/* Category Chips Row (Horizontal Scroll with Clean Spacing) */}
      <div className="flex items-center gap-2.5 overflow-x-auto py-2.5 mb-3 md:mb-5 px-1 no-scrollbar md:flex-wrap">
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

      {/* Product Grid: 2 columns on mobile, 3-4 columns on tablet/desktop, 5 on wide monitors */}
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
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 md:gap-5 pb-4">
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
                onAddToCartSuccess={handleAddToCartSuccess}
              />
            ))}
          </div>
        )}
      </div>
      </div>

      {/* Tiny floating Manage button on bottom-right (mobile & quick access, outside transform parent) */}
      <button
        type="button"
        onClick={() => navigate('/manage')}
        title="Manage Products"
        aria-label="Manage Products"
        className="md:hidden fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+7.25rem)] z-40 w-11 h-11 rounded-full flex items-center justify-center bg-[var(--surface-base)] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] active:scale-95 transition-all border border-white/30 dark:border-black/30"
        style={{ boxShadow: 'var(--shadow-raised-lg)' }}
      >
        <Settings size={19} />
      </button>
    </>
  );
};
