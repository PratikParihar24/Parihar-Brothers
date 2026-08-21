/**
 * React hook and Zustand store for subscribing to real-time synchronization state.
 */

import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import {
  syncEngine,
  getOrCreateDeviceId,
  getLastSyncTimestamp,
  type SyncEngineStatusInfo,
} from '../services/sync';

export interface UseSyncStatusReturn extends SyncEngineStatusInfo {
  syncNow: () => Promise<void>;
  isSyncing: boolean;
}

export const useSyncStatus = (): UseSyncStatusReturn => {
  const [engineInfo, setEngineInfo] = useState<SyncEngineStatusInfo>(() => ({
    state: typeof navigator !== 'undefined' && !navigator.onLine ? 'OFFLINE' : 'READY',
    pendingCount: 0,
    lastSyncedAt: getLastSyncTimestamp(),
    lastError: null,
    deviceId: getOrCreateDeviceId(),
  }));

  // Reactive Dexie query on pending outbox mutations count
  const livePendingCount = useLiveQuery(
    () => db.syncOutbox.where('status').anyOf(['pending', 'in_flight', 'failed']).count(),
    []
  );

  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((info) => {
      setEngineInfo(info);
    });
    return unsubscribe;
  }, []);

  const pendingCount = livePendingCount !== undefined ? livePendingCount : engineInfo.pendingCount;

  return {
    state: engineInfo.state,
    pendingCount,
    lastSyncedAt: engineInfo.lastSyncedAt,
    lastError: engineInfo.lastError,
    deviceId: engineInfo.deviceId,
    isSyncing: engineInfo.state === 'SYNCING',
    syncNow: async () => {
      await syncEngine.syncNow();
    },
  };
};
