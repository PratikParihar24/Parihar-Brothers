/**
 * Outbox queue management for local-first sync mutations.
 * Enables atomic enqueueing of business mutations with their Dexie records.
 */

import {
  db,
  type DbSyncMutation,
  type SyncModelName,
  type SyncAction,
} from '../../db/schema';
import { getOrCreateDeviceId, cleanPayloadForSync } from './syncUtils';
import { type SyncPushItemResult } from './syncTypes';

export interface EnqueueMutationOptions {
  model_name: SyncModelName;
  record_id: string;
  action: SyncAction;
  payload: Record<string, any>;
  client_timestamp?: string;
}

/**
 * Creates a sync mutation object ready to be added to db.syncOutbox.
 */
export const createSyncMutation = (options: EnqueueMutationOptions): DbSyncMutation => {
  const nowIso = new Date().toISOString();
  const deviceId = getOrCreateDeviceId();
  const cleanedPayload = cleanPayloadForSync(options.model_name, options.payload);

  return {
    id: crypto.randomUUID(), // Stable client-generated UUID idempotency key
    model_name: options.model_name,
    record_id: options.record_id,
    action: options.action,
    payload: cleanedPayload,
    device_id: deviceId,
    client_timestamp: options.client_timestamp || nowIso,
    status: 'pending',
    retry_count: 0,
    created_at: nowIso,
    updated_at: nowIso,
  };
};

/**
 * Enqueues a sync mutation into the Dexie outbox table.
 * If called within an existing transaction, it executes as part of that atomic unit.
 */
export const queueMutation = async (
  options: EnqueueMutationOptions
): Promise<DbSyncMutation> => {
  const mutation = createSyncMutation(options);
  await db.syncOutbox.put(mutation);
  return mutation;
};

/**
 * Retrieves pending and retryable failed mutations in FIFO order.
 */
export const getPendingMutations = async (limit = 50): Promise<DbSyncMutation[]> => {
  const mutations = await db.syncOutbox
    .where('status')
    .anyOf(['pending', 'failed'])
    .toArray();

  // Sort ascending by creation time to preserve causality
  mutations.sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  return mutations.slice(0, limit);
};

/**
 * Marks mutations as in_flight to prevent concurrent duplicate sends.
 */
export const markMutationsInFlight = async (ids: string[]): Promise<void> => {
  if (ids.length === 0) return;
  const nowIso = new Date().toISOString();
  await db.transaction('rw', db.syncOutbox, async () => {
    for (const id of ids) {
      await db.syncOutbox.update(id, {
        status: 'in_flight',
        updated_at: nowIso,
      });
    }
  });
};

/**
 * Resolves push batch results against outbox records:
 * - 'success' | 'skipped' (LWW) -> remove from outbox or mark completed
 * - 'failed' -> increment retry_count, save last_error, set status to 'failed'
 */
export const resolvePushResults = async (
  results: SyncPushItemResult[],
  mutations: DbSyncMutation[]
): Promise<void> => {
  const nowIso = new Date().toISOString();
  const mutationMap = new Map<string, DbSyncMutation>();
  for (const m of mutations) {
    mutationMap.set(m.record_id, m);
  }

  await db.transaction('rw', db.syncOutbox, async () => {
    for (const res of results) {
      const mutation = mutationMap.get(res.record_id);
      if (!mutation) continue;

      if (res.status === 'success' || res.status === 'skipped') {
        // Successful or authoritative LWW resolution: delete from outbox queue
        await db.syncOutbox.delete(mutation.id);
      } else {
        // Failed: record error details and increment retry counter
        await db.syncOutbox.update(mutation.id, {
          status: 'failed',
          retry_count: (mutation.retry_count || 0) + 1,
          last_error: res.reason || 'Backend sync rejected change',
          updated_at: nowIso,
        });
      }
    }
  });
};

/**
 * Resets any stuck in_flight mutations back to pending if a previous sync crashed.
 */
export const resetStaleInFlightMutations = async (): Promise<void> => {
  const inFlight = await db.syncOutbox
    .where('status')
    .equals('in_flight')
    .toArray();

  if (inFlight.length > 0) {
    const nowIso = new Date().toISOString();
    await db.transaction('rw', db.syncOutbox, async () => {
      for (const m of inFlight) {
        await db.syncOutbox.update(m.id, {
          status: 'pending',
          updated_at: nowIso,
        });
      }
    });
  }
};

/**
 * Live / Async count of uncompleted outbox mutations.
 */
export const getPendingOutboxCount = async (): Promise<number> => {
  return db.syncOutbox
    .where('status')
    .anyOf(['pending', 'in_flight', 'failed'])
    .count();
};
