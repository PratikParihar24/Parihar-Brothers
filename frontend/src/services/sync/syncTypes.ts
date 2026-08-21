/**
 * Types and contracts for Phase 9 Offline Synchronization Engine.
 * Matches backend Django Phase 3 sync contracts (/sync/push/, /sync/pull/, /sync/status/).
 */

import { type SyncModelName, type SyncAction } from '../../db/schema';

export interface SyncPushItem {
  model_name: SyncModelName;
  record_id: string;
  action: SyncAction;
  payload: Record<string, any>;
  device_id: string;
  client_timestamp: string; // ISO string
}

export interface SyncPushBatchRequest {
  changes: SyncPushItem[];
}

export type SyncPushItemStatus = 'success' | 'skipped' | 'failed';

export interface SyncPushItemResult {
  record_id: string;
  status: SyncPushItemStatus;
  reason?: string;
}

export interface SyncPushResponse {
  results: SyncPushItemResult[];
}

export interface SyncPullChanges {
  products: any[];
  categories: any[];
  carts: any[];
  cart_items: any[];
  bills: any[];
  bill_items: any[];
  daily_sales: any[];
  daily_expenses: any[];
}

export interface SyncPullResponse {
  server_time: string;
  changes: SyncPullChanges;
}

export interface SyncStatusResponse {
  device_id: string;
  last_pull_at: string | null;
  server_time: string;
}

export type SyncEngineState = 'READY' | 'SYNCING' | 'OFFLINE' | 'ERROR';

export interface SyncEngineStatusInfo {
  state: SyncEngineState;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  deviceId: string;
}
