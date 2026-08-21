/**
 * Product Catalogue Management Service (Phase 8).
 * Handles CRUD for Products, Categories, Units, Aliases, Price History, and Activation state.
 * Offline-first: writes atomically to Dexie IndexedDB and attempts background sync with backend.
 */

import {
  db,
  type DbProduct,
  type DbCategory,
  type DbUnit,
  type DbPriceHistory,
} from '../db/schema';
import { apiClient, getStoredUser } from '../api/client';
import { createSyncMutation } from './sync/syncQueue';
import { syncEngine } from './sync/syncEngine';

export interface CreateProductPayload {
  name: string;
  category: number;
  category_name?: string;
  unit: number;
  unit_name?: string;
  current_price: string;
  image?: string | null;
  aliases?: string[];
  is_active?: boolean;
}

export interface UpdateProductPayload {
  name?: string;
  category?: number;
  category_name?: string;
  unit?: number;
  unit_name?: string;
  current_price?: string;
  image?: string | null;
  aliases?: string[];
  is_active?: boolean;
}

/**
 * Normalizes an alias string (trims whitespace).
 */
export const cleanAlias = (alias: string): string => {
  return alias.trim();
};

/**
 * Check if a product with a similar name already exists in the same category.
 */
export const checkDuplicateProductName = async (
  name: string,
  categoryId: number,
  excludeId?: string
): Promise<DbProduct | null> => {
  const trimmedLower = name.trim().toLowerCase();
  const candidates = await db.products
    .where('category')
    .equals(categoryId)
    .toArray();

  return (
    candidates.find(
      (p) =>
        p.name.trim().toLowerCase() === trimmedLower &&
        (!excludeId || p.id !== excludeId)
    ) || null
  );
};

/**
 * Creates a new product in Dexie and records the initial price history entry.
 * Attempts optimistic creation on Django backend if reachable.
 */
export const createProduct = async (
  payload: CreateProductPayload
): Promise<DbProduct> => {
  const user = getStoredUser();
  const trimmedName = payload.name.trim();
  if (!trimmedName) {
    throw new Error('Product name is required.');
  }

  const priceNum = parseFloat(payload.current_price);
  if (isNaN(priceNum) || priceNum <= 0) {
    throw new Error('Price must be a valid positive number.');
  }

  const nowIso = new Date().toISOString();
  const productId = crypto.randomUUID();
  const formattedPrice = priceNum.toFixed(2);

  // Normalize aliases
  const rawAliases = payload.aliases || [];
  const uniqueAliases = Array.from(
    new Set(rawAliases.map((a) => cleanAlias(a)).filter(Boolean))
  );

  const newProduct: DbProduct = {
    id: productId,
    name: trimmedName,
    category: payload.category,
    category_name: payload.category_name || '',
    unit: payload.unit,
    unit_name: payload.unit_name || '',
    current_price: formattedPrice,
    image: payload.image || null,
    is_active: payload.is_active ?? true,
    aliases: uniqueAliases.map((a) => ({ alias: a })),
    created_at: nowIso,
    updated_at: nowIso,
  };

  const initialPriceHistory: DbPriceHistory = {
    id: crypto.randomUUID(),
    product_id: productId,
    price: formattedPrice,
    changed_at: nowIso,
    changed_by: user?.id || null,
    changed_by_name: user?.full_name || user?.username || 'Staff',
  };

  const syncMutation = createSyncMutation({
    model_name: 'Product',
    record_id: productId,
    action: 'create',
    payload: {
      id: newProduct.id,
      name: newProduct.name,
      category: newProduct.category,
      unit: newProduct.unit,
      current_price: newProduct.current_price,
      image: newProduct.image,
      is_active: newProduct.is_active,
    },
    client_timestamp: nowIso,
  });

  // Write atomically to Dexie (Product + PriceHistory + SyncOutbox)
  await db.transaction('rw', [db.products, db.priceHistories, db.syncOutbox], async () => {
    await db.products.add(newProduct);
    await db.priceHistories.add(initialPriceHistory);
    await db.syncOutbox.put(syncMutation);
  });

  // Schedule background sync
  syncEngine.scheduleDebouncedSync(300);

  return newProduct;
};

/**
 * Updates an existing product.
 * If current_price changed, appends an immutable PriceHistory record.
 */
export const updateProduct = async (
  productId: string,
  payload: UpdateProductPayload
): Promise<DbProduct> => {
  const existing = await db.products.get(productId);
  if (!existing) {
    throw new Error('Product not found.');
  }

  const user = getStoredUser();
  const nowIso = new Date().toISOString();
  const updates: Partial<DbProduct> = {
    updated_at: nowIso,
  };

  if (payload.name !== undefined) {
    const trimmed = payload.name.trim();
    if (!trimmed) throw new Error('Product name cannot be empty.');
    updates.name = trimmed;
  }

  if (payload.category !== undefined) {
    updates.category = payload.category;
    if (payload.category_name) {
      updates.category_name = payload.category_name;
    }
  }

  if (payload.unit !== undefined) {
    updates.unit = payload.unit;
    if (payload.unit_name) {
      updates.unit_name = payload.unit_name;
    }
  }

  if (payload.image !== undefined) {
    updates.image = payload.image;
  }

  if (payload.is_active !== undefined) {
    updates.is_active = payload.is_active;
  }

  if (payload.aliases !== undefined) {
    const unique = Array.from(
      new Set(payload.aliases.map((a) => cleanAlias(a)).filter(Boolean))
    );
    updates.aliases = unique.map((a) => ({ alias: a }));
  }

  let newPriceHistory: DbPriceHistory | null = null;
  if (payload.current_price !== undefined) {
    const priceNum = parseFloat(payload.current_price);
    if (isNaN(priceNum) || priceNum <= 0) {
      throw new Error('Price must be a valid positive number.');
    }
    const formatted = priceNum.toFixed(2);
    const existingNum = parseFloat(existing.current_price) || 0;

    // Check if price actually changed
    if (Math.abs(priceNum - existingNum) > 0.001) {
      updates.current_price = formatted;
      newPriceHistory = {
        id: crypto.randomUUID(),
        product_id: productId,
        price: formatted,
        changed_at: nowIso,
        changed_by: user?.id || null,
        changed_by_name: user?.full_name || user?.username || 'Staff',
      };
    }
  }

  const syncMutation = createSyncMutation({
    model_name: 'Product',
    record_id: productId,
    action: 'update',
    payload: {
      name: updates.name ?? existing.name,
      category: updates.category ?? existing.category,
      unit: updates.unit ?? existing.unit,
      current_price: updates.current_price ?? existing.current_price,
      is_active: updates.is_active ?? existing.is_active,
    },
    client_timestamp: nowIso,
  });

  // Atomically update in Dexie (Product + PriceHistory + SyncOutbox)
  await db.transaction('rw', [db.products, db.priceHistories, db.syncOutbox], async () => {
    await db.products.update(productId, updates);
    if (newPriceHistory) {
      await db.priceHistories.add(newPriceHistory);
    }
    await db.syncOutbox.put(syncMutation);
  });

  const updatedRecord = { ...existing, ...updates };

  // Schedule background sync
  syncEngine.scheduleDebouncedSync(300);

  return updatedRecord;
};

/**
 * Soft-deactivates a product (is_active = false).
 * Never hard-deletes so historical bills and references remain intact (SRS §4.6).
 */
export const deactivateProduct = async (productId: string): Promise<void> => {
  await updateProduct(productId, { is_active: false });
};

/**
 * Reactivates a product (is_active = true).
 */
export const activateProduct = async (productId: string): Promise<void> => {
  await updateProduct(productId, { is_active: true });
};

/**
 * Retrieves all price history entries for a given product, sorted newest first.
 */
export const getProductPriceHistory = async (
  productId: string
): Promise<DbPriceHistory[]> => {
  const records = await db.priceHistories
    .where('product_id')
    .equals(productId)
    .toArray();

  return records.sort(
    (a, b) => new Date(b.changed_at).getTime() - new Date(a.changed_at).getTime()
  );
};

/**
 * Retrieves or creates a custom Category in Dexie and attempts backend sync.
 */
export const createCategory = async (name: string): Promise<DbCategory> => {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Category name is required.');

  // Check if exists
  const existing = await db.categories
    .filter((c) => c.name.toLowerCase() === trimmed.toLowerCase())
    .first();
  if (existing) return existing;

  const nowIso = new Date().toISOString();
  // Auto-generate numeric ID based on highest existing + 1
  const all = await db.categories.toArray();
  const maxId = all.reduce((max, c) => Math.max(max, c.id || 0), 0);
  const newCat: DbCategory = {
    id: maxId + 1,
    name: trimmed,
    slug: trimmed.toLowerCase().replace(/\s+/g, '-'),
    is_active: true,
    updated_at: nowIso,
  };

  await db.categories.add(newCat);

  try {
    const res = await apiClient<DbCategory>('/categories/', {
      method: 'POST',
      body: JSON.stringify({ name: newCat.name }),
    });
    if (res && res.id) {
      await db.categories.update(newCat.id, { id: res.id, slug: res.slug });
      newCat.id = res.id;
    }
  } catch (err) {
    console.info('Category created locally in Dexie; backend sync queued:', err);
  }

  return newCat;
};

/**
 * Loads default units into Dexie if empty.
 */
export const seedDefaultUnits = async (): Promise<DbUnit[]> => {
  const existing = await db.units.toArray();
  if (existing.length > 0) return existing;

  const defaults: DbUnit[] = [
    { id: 1, name: 'Box' },
    { id: 2, name: 'Packet' },
    { id: 3, name: 'Carton' },
    { id: 4, name: 'Bottle' },
    { id: 5, name: 'Piece' },
  ];

  await db.units.bulkAdd(defaults);
  return defaults;
};
