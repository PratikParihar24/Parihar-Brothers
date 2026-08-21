/**
 * Push Engine for Phase 9 Synchronization.
 * Gathers pending outbox records and sends an idempotent batch to POST /api/v1/sync/push/.
 */

import { apiClient, getAuthToken } from '../../api/client';
import {
  getPendingMutations,
  markMutationsInFlight,
  resolvePushResults,
} from './syncQueue';
import {
  type SyncPushBatchRequest,
  type SyncPushResponse,
} from './syncTypes';

export interface PushResult {
  pushedCount: number;
  successCount: number;
  failedCount: number;
  skippedCount: number;
}

/**
 * Pushes pending outbox mutations to Django backend.
 */
export const syncPush = async (deviceId: string): Promise<PushResult> => {
  const token = getAuthToken();
  if (!token) {
    throw new Error('Authentication required for sync push.');
  }

  const mutations = await getPendingMutations(50);
  if (mutations.length === 0) {
    return { pushedCount: 0, successCount: 0, failedCount: 0, skippedCount: 0 };
  }

  const mutationIds = mutations.map((m) => m.id);
  await markMutationsInFlight(mutationIds);

  const batchPayload: SyncPushBatchRequest = {
    changes: mutations.map((m) => ({
      model_name: m.model_name,
      record_id: m.record_id,
      action: m.action,
      payload: m.payload,
      device_id: m.device_id || deviceId,
      client_timestamp: m.client_timestamp,
    })),
  };

  try {
    const response = await apiClient<SyncPushResponse>('/sync/push/', {
      method: 'POST',
      body: JSON.stringify(batchPayload),
    });

    const results = response.results || [];
    await resolvePushResults(results, mutations);

    let successCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const r of results) {
      if (r.status === 'success') successCount++;
      else if (r.status === 'skipped') skippedCount++;
      else failedCount++;
    }

    return {
      pushedCount: mutations.length,
      successCount,
      skippedCount,
      failedCount,
    };
  } catch (err) {
    // On network failure or server error, release in_flight back to failed/pending
    for (const m of mutations) {
      // Revert status so it is retried next time
      try {
        await resolvePushResults(
          [{ record_id: m.record_id, status: 'failed', reason: (err as any)?.message || 'Network push failure' }],
          [m]
        );
      } catch {
        // Ignore secondary error
      }
    }
    throw err;
  }
};
