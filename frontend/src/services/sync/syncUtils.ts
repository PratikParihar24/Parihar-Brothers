/**
 * Utility functions for device identification, sync metadata, and payload normalization.
 */

import { db, type SyncModelName } from '../../db/schema';

const DEVICE_ID_KEY = 'pb_device_id';
const LAST_PULL_KEY = 'pb_last_pull_at';
const LAST_SYNC_KEY = 'pb_last_synced_at';

/**
 * Returns a stable, persistent device ID.
 * Survives browser restarts, refreshes, and app lifecycles.
 */
export const getOrCreateDeviceId = (): string => {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = `dev-${crypto.randomUUID()}`;
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  return deviceId;
};

/**
 * Gets the stored last pull timestamp.
 */
export const getLastPullTimestamp = async (): Promise<string | null> => {
  try {
    const meta = await db.syncMeta.get(LAST_PULL_KEY);
    if (meta && meta.value) return meta.value;
  } catch {
    // fallback
  }
  return localStorage.getItem(LAST_PULL_KEY);
};

/**
 * Persists the latest successful pull timestamp.
 */
export const setLastPullTimestamp = async (timestamp: string): Promise<void> => {
  localStorage.setItem(LAST_PULL_KEY, timestamp);
  try {
    await db.syncMeta.put({ key: LAST_PULL_KEY, value: timestamp });
  } catch (err) {
    console.warn('Failed to save last_pull_at in Dexie syncMeta:', err);
  }
};

/**
 * Gets the stored last successful sync timestamp.
 */
export const getLastSyncTimestamp = (): string | null => {
  return localStorage.getItem(LAST_SYNC_KEY);
};

/**
 * Sets the stored last successful sync timestamp.
 */
export const setLastSyncTimestamp = (timestamp: string): void => {
  localStorage.setItem(LAST_SYNC_KEY, timestamp);
};

/**
 * Prepares and sanitizes domain record payload for backend sync push.
 * Strips out frontend-only UI properties and transient fields.
 */
export const cleanPayloadForSync = (
  modelName: SyncModelName,
  rawPayload: Record<string, any>
): Record<string, any> => {
  const payload = { ...rawPayload };

  // Remove internal timestamps and Dexie transient fields
  delete payload.created_at;
  delete payload.updated_at;
  delete payload.created_by_name;
  delete payload.creator_name;
  delete payload.category_name;
  delete payload.unit_name;
  delete payload.subtotal;
  delete payload.line_total;
  delete payload.items;
  delete payload.total_amount_display;

  if (modelName === 'Product') {
    // Backend expects category and unit foreign keys
    if (typeof payload.category === 'object' && payload.category !== null) {
      payload.category = payload.category.id;
    }
    if (typeof payload.unit === 'object' && payload.unit !== null) {
      payload.unit = payload.unit.id;
    }
    // Aliases are handled via relation; we pass core product properties
    delete payload.aliases;
  } else if (modelName === 'CartItem') {
    if (typeof payload.cart === 'object' && payload.cart !== null) {
      payload.cart = payload.cart.id;
    }
    if (typeof payload.product === 'object' && payload.product !== null) {
      payload.product = payload.product.id;
    }
  } else if (modelName === 'Bill') {
    if (typeof payload.cart === 'object' && payload.cart !== null) {
      payload.cart = payload.cart.id;
    }
  } else if (modelName === 'BillItem') {
    if (typeof payload.bill === 'object' && payload.bill !== null) {
      payload.bill = payload.bill.id;
    }
  }

  return payload;
};
