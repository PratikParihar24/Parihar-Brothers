import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import Fuse from 'fuse.js';
import {
  Search,
  Plus,
  Layers,
  FolderOpen,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { db, type DbProduct, type DbCategory, type DbUnit } from '../db/schema';
import { AppHeader } from '../components/AppHeader';
import { NeuInput, NeuChip, NeuSurface, NeuButton } from '../components/neu';
import { ManageProductCard } from '../components/manage/ManageProductCard';
import { ProductFormModal } from '../components/manage/ProductFormModal';
import { PriceHistoryModal } from '../components/manage/PriceHistoryModal';
import { ConfirmDialog } from '../components/manage/ConfirmDialog';
import { useToast } from '../context/ToastContext';
import {
  createProduct,
  updateProduct,
  deactivateProduct,
  activateProduct,
  seedDefaultUnits,
} from '../services/productManagementService';

export const ManageScreen: React.FC = () => {
  const { showToast } = useToast();

  // Filters & Search
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive'>('active');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Modals & Dialog State
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<DbProduct | null>(null);

  const [historyProduct, setHistoryProduct] = useState<DbProduct | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    variant: 'danger' | 'primary' | 'warning';
    action: () => Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    variant: 'danger',
    action: async () => {},
  });

  // 1. Debounce Search Input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 180);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // 2. Initial Data Sync from Backend & Dexie Seeding
  useQuery({
    queryKey: ['manage-products-and-categories'],
    queryFn: async () => {
      try {
        await seedDefaultUnits();

        // Fetch categories
        const catRes = await apiClient<{ results?: any[]; data?: any[] } | any[]>('/categories/');
        const catItems = Array.isArray(catRes) ? catRes : catRes.results || catRes.data || [];
        if (catItems.length > 0) {
          await db.transaction('rw', db.categories, async () => {
            for (const c of catItems) {
              await db.categories.put({
                id: c.id,
                name: c.name,
                slug: c.slug,
                is_active: c.is_active ?? true,
                updated_at: c.updated_at,
              });
            }
          });
        }

        // Fetch products (including show_inactive=true)
        const prodRes = await apiClient<{ results?: any[]; data?: any[] } | any[]>(
          '/products/?show_inactive=true'
        );
        const prodItems = Array.isArray(prodRes) ? prodRes : prodRes.results || prodRes.data || [];
        if (prodItems.length > 0) {
          await db.transaction('rw', db.products, async () => {
            for (const item of prodItems) {
              await db.products.put({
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
              });
            }
          });
        }
        return { categories: catItems, products: prodItems };
      } catch (err) {
        console.info('Using offline Dexie cache for product management:', err);
        return { categories: [], products: [] };
      }
    },
    staleTime: 1000 * 60 * 5,
  });

  // 3. Reactive Queries from Dexie
  const allDexieProducts = useLiveQuery(() => db.products.toArray(), []);
  const allDexieCategories = useLiveQuery(() => db.categories.toArray(), []);
  const allDexieUnits = useLiveQuery(() => db.units.toArray(), []);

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

  // Ensure default fallback categories and units exist
  const categoriesList: DbCategory[] = useMemo(() => {
    if (allDexieCategories && allDexieCategories.length > 0) {
      return allDexieCategories;
    }
    return [
      { id: 1, name: 'Pan Masala', is_active: true },
      { id: 2, name: 'Cigarettes', is_active: true },
      { id: 3, name: 'Tobacco', is_active: true },
      { id: 4, name: 'Cold Drinks', is_active: true },
      { id: 5, name: 'Biscuits', is_active: true },
      { id: 6, name: 'General Trading', is_active: true },
    ];
  }, [allDexieCategories]);

  const unitsList: DbUnit[] = useMemo(() => {
    if (allDexieUnits && allDexieUnits.length > 0) {
      return allDexieUnits;
    }
    return [
      { id: 1, name: 'Box' },
      { id: 2, name: 'Packet' },
      { id: 3, name: 'Carton' },
      { id: 4, name: 'Bottle' },
      { id: 5, name: 'Piece' },
    ];
  }, [allDexieUnits]);

  // 4. Derive Dynamic Category Filter List
  const dynamicCategories = useMemo(() => {
    const names = new Set<string>();
    (allDexieProducts || []).forEach((p) => {
      if (p.category_name && p.category_name.trim()) {
        names.add(p.category_name.trim());
      }
    });
    return ['All', ...Array.from(names).sort()];
  }, [allDexieProducts]);

  // 5. Configure Fuse.js Fuzzy Search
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

  // 6. Filter products based on search, status, and category
  const filteredProducts = useMemo(() => {
    if (!enrichedProducts) return [];

    let list = enrichedProducts;

    // Apply Search
    if (debouncedQuery && fuse) {
      const results = fuse.search(debouncedQuery);
      list = results.map((r) => r.item);
    }

    // Apply Status Filter
    if (statusFilter === 'active') {
      list = list.filter((p) => p.is_active);
    } else if (statusFilter === 'inactive') {
      list = list.filter((p) => !p.is_active);
    }

    // Apply Category Filter
    if (selectedCategory !== 'All') {
      list = list.filter(
        (p) => p.category_name?.toLowerCase() === selectedCategory.toLowerCase()
      );
    }

    return list;
  }, [enrichedProducts, debouncedQuery, statusFilter, selectedCategory, fuse]);

  // 7. Group filtered products by Category
  const groupedProducts = useMemo(() => {
    const groups: { [category: string]: DbProduct[] } = {};
    filteredProducts.forEach((p) => {
      const cat = p.category_name?.trim() || 'Uncategorized';
      if (!groups[cat]) {
        groups[cat] = [];
      }
      groups[cat].push(p);
    });

    // Sort category names alphabetically, and sort products inside category by name
    return Object.keys(groups)
      .sort()
      .map((catName) => ({
        category: catName,
        products: groups[catName].sort((a, b) => a.name.localeCompare(b.name)),
      }));
  }, [filteredProducts]);

  // 8. Handlers for Actions
  const handleOpenCreate = () => {
    setEditingProduct(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (product: DbProduct) => {
    setEditingProduct(product);
    setIsFormOpen(true);
  };

  const handleSaveProduct = async (payload: any) => {
    if (editingProduct) {
      await updateProduct(editingProduct.id, payload);
      showToast(`Updated "${payload.name}"`);
    } else {
      await createProduct(payload);
      showToast(`Created "${payload.name}"`);
    }
  };

  const handleToggleActive = (product: DbProduct) => {
    if (product.is_active) {
      // Confirm Deactivation
      setConfirmDialog({
        isOpen: true,
        title: 'Deactivate Product?',
        message: `"${product.name}" will no longer appear in the customer catalogue. Existing bills will remain intact.`,
        confirmLabel: 'Deactivate',
        variant: 'danger',
        action: async () => {
          await deactivateProduct(product.id);
          showToast(`Deactivated "${product.name}"`);
          setConfirmDialog((d) => ({ ...d, isOpen: false }));
        },
      });
    } else {
      // Reactivate
      setConfirmDialog({
        isOpen: true,
        title: 'Reactivate Product?',
        message: `"${product.name}" will be restored to the customer catalogue.`,
        confirmLabel: 'Reactivate',
        variant: 'primary',
        action: async () => {
          await activateProduct(product.id);
          showToast(`Reactivated "${product.name}"`);
          setConfirmDialog((d) => ({ ...d, isOpen: false }));
        },
      });
    }
  };

  const handleOpenPriceHistory = (product: DbProduct) => {
    setHistoryProduct(product);
    setIsHistoryOpen(true);
  };

  const totalActiveCount = (allDexieProducts || []).filter((p) => p.is_active).length;
  const totalInactiveCount = (allDexieProducts || []).filter((p) => !p.is_active).length;

  return (
    <div className="flex-1 flex flex-col pb-[calc(env(safe-area-inset-bottom)+7rem)] md:pb-8 max-w-lg md:max-w-6xl mx-auto w-full px-4 md:px-8 animate-fade-in">
      <AppHeader title="Shop Management" subtitle="Product Catalogue & Administration" />

      {/* Header Actions: Search Input + Prominent + Add Product Button */}
      <div className="flex items-center gap-2 mt-2 mb-3 md:mt-4 md:mb-4">
        <div className="flex-1">
          <NeuInput
            radius="full"
            icon={<Search size={16} />}
            placeholder="Search catalogue by name or alias..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        <NeuButton
          variant="primary"
          radius="full"
          className="px-3.5 py-2.5 text-xs md:text-sm font-black shrink-0 flex items-center gap-1.5 shadow-md"
          onClick={handleOpenCreate}
        >
          <Plus size={15} />
          <span className="hidden sm:inline">Add Product</span>
          <span className="sm:hidden">Add</span>
        </NeuButton>
      </div>

      {/* Single Unified Filter Row: Active/Inactive status toggle + Category chips (Horizontal Scroll on mobile, wrap on desktop) */}
      <div className="flex items-center gap-2 overflow-x-auto py-1 mb-3 md:mb-5 px-0.5 no-scrollbar md:flex-wrap">
        {/* Status Toggle Chips */}
        <NeuChip
          selected={statusFilter === 'active'}
          onClick={() => setStatusFilter('active')}
        >
          Active ({totalActiveCount})
        </NeuChip>

        <NeuChip
          selected={statusFilter === 'inactive'}
          onClick={() => setStatusFilter('inactive')}
        >
          Inactive ({totalInactiveCount})
        </NeuChip>

        {/* Subtle separator divider */}
        <div className="w-[1px] h-5 bg-black/10 dark:bg-white/10 shrink-0 mx-0.5" />

        {/* Dynamic Category Chips */}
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

      {/* Category-Grouped Product List */}
      <div className="flex-1 flex flex-col space-y-4 md:space-y-6">
        {groupedProducts.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-12 text-center my-4">
            <NeuSurface
              variant="raised"
              radius="lg"
              className="p-8 max-w-sm flex flex-col items-center gap-3 w-full"
            >
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
                style={{
                  backgroundColor: 'var(--surface-base)',
                  boxShadow: 'var(--shadow-pressed)',
                }}
              >
                <FolderOpen size={24} />
              </div>
              <h3 className="text-xs font-bold text-[var(--text-hero)]">
                {statusFilter === 'inactive'
                  ? 'No inactive products'
                  : debouncedQuery
                  ? `No products matching "${debouncedQuery}"`
                  : 'No products in this category'}
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {statusFilter === 'inactive'
                  ? 'All catalogue items are currently active.'
                  : 'Try adjusting your search or add a new product.'}
              </p>
              {statusFilter !== 'inactive' && (
                <NeuButton
                  variant="primary"
                  radius="md"
                  className="px-4 py-2 text-xs font-bold mt-2"
                  onClick={handleOpenCreate}
                >
                  + Add First Product
                </NeuButton>
              )}
            </NeuSurface>
          </div>
        ) : (
          groupedProducts.map(({ category, products }) => (
            <div key={category} className="space-y-2.5">
              {/* Category Group Header */}
              <div className="flex items-center justify-between px-1 border-b border-black/5 dark:border-white/5 pb-1">
                <span className="text-xs md:text-sm font-extrabold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Layers size={14} className="text-[var(--accent-primary)]" />
                  <span>{category}</span>
                </span>
                <span className="text-[10px] md:text-xs font-bold text-[var(--text-secondary)] bg-[var(--surface-base)] px-2 py-0.5 rounded shadow-[var(--shadow-subtle)]">
                  {products.length} {products.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              {/* Product Cards Grid: 1 column on mobile, 2 columns on tablet/desktop */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {products.map((product) => (
                  <ManageProductCard
                    key={product.id}
                    product={product}
                    onEdit={handleOpenEdit}
                    onViewPriceHistory={handleOpenPriceHistory}
                    onToggleActive={handleToggleActive}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Product Create / Edit Modal */}
      <ProductFormModal
        isOpen={isFormOpen}
        product={editingProduct}
        categories={categoriesList}
        units={unitsList}
        onClose={() => {
          setIsFormOpen(false);
          setEditingProduct(null);
        }}
        onSave={handleSaveProduct}
      />

      {/* Price History Modal */}
      <PriceHistoryModal
        isOpen={isHistoryOpen}
        product={historyProduct}
        onClose={() => {
          setIsHistoryOpen(false);
          setHistoryProduct(null);
        }}
      />

      {/* Confirmation Dialog (Deactivate, Reactivate, etc.) */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.action}
        onCancel={() => setConfirmDialog((d) => ({ ...d, isOpen: false }))}
      />
    </div>
  );
};
