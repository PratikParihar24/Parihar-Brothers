/**
 * Sync Engine Orchestrator for Phase 9.
 * Provides single-flight synchronization mutex, automatic event listeners, and global state tracking.
 */

import { getAuthToken } from '../../api/client';
import { getOrCreateDeviceId, getLastSyncTimestamp, setLastSyncTimestamp } from './syncUtils';
import { getPendingOutboxCount, resetStaleInFlightMutations } from './syncQueue';
import { syncPush, type PushResult } from './syncPush';
import { syncPull, type PullResult } from './syncPull';
import { type SyncEngineStatusInfo, type SyncEngineState } from './syncTypes';

type SyncListener = (status: SyncEngineStatusInfo) => void;

class SyncEngine {
  private currentPromise: Promise<{ push?: PushResult; pull?: PullResult }> | null = null;
  private debounceTimer: any = null;
  private listeners: Set<SyncListener> = new Set();
  private state: SyncEngineState = 'READY';
  private lastError: string | null = null;
  private isInitialized = false;

  constructor() {
    // Determine initial connectivity state
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.state = 'OFFLINE';
    }
  }

  /**
   * Subscribes a listener to sync engine state updates.
   */
  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    // Send immediate initial status
    this.emitStatus();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitStatus() {
    const deviceId = getOrCreateDeviceId();
    const lastSyncedAt = getLastSyncTimestamp();

    // Query pending count asynchronously
    getPendingOutboxCount()
      .then((pendingCount) => {
        const info: SyncEngineStatusInfo = {
          state: this.state,
          pendingCount,
          lastSyncedAt,
          lastError: this.lastError,
          deviceId,
        };
        for (const listener of this.listeners) {
          listener(info);
        }
      })
      .catch(() => {
        const info: SyncEngineStatusInfo = {
          state: this.state,
          pendingCount: 0,
          lastSyncedAt,
          lastError: this.lastError,
          deviceId,
        };
        for (const listener of this.listeners) {
          listener(info);
        }
      });
  }

  /**
   * Initializes global sync event listeners (online, resume, visibility).
   * Called once at application bootstrap.
   */
  public init(): () => void {
    if (this.isInitialized) return () => {};
    this.isInitialized = true;

    // Reset any stalled in_flight records from previous session
    resetStaleInFlightMutations().catch(console.warn);

    const handleOnline = () => {
      this.state = 'READY';
      this.lastError = null;
      this.emitStatus();
      this.scheduleDebouncedSync(300);
    };

    const handleOffline = () => {
      this.state = 'OFFLINE';
      this.emitStatus();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const token = getAuthToken();
        if (token && navigator.onLine) {
          this.scheduleDebouncedSync(500);
        }
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    // Initial background sync attempt on load if online and authenticated
    setTimeout(() => {
      const token = getAuthToken();
      if (token && (typeof navigator === 'undefined' || navigator.onLine)) {
        this.syncNow().catch(console.warn);
      }
    }, 800);

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      this.isInitialized = false;
    };
  }

  /**
   * Schedules a debounced sync request (useful after immediate local mutations).
   */
  public scheduleDebouncedSync(delayMs = 1000): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.syncNow().catch(console.warn);
    }, delayMs);
  }

  /**
   * Core Single-Flight Sync Operation:
   * 1. Acquires lock (coalesces parallel requests into existing promise).
   * 2. Checks token and online reachability.
   * 3. Runs syncPush() to flush local outbox mutations.
   * 4. Runs syncPull() to fetch server deltas.
   * 5. Updates status and emits notifications.
   */
  public async syncNow(): Promise<{ push?: PushResult; pull?: PullResult }> {
    if (this.currentPromise) {
      // Coalesce duplicate requests into existing in-flight sync
      await this.currentPromise;
      return {};
    }

    const token = getAuthToken();
    if (!token) {
      // Not authenticated yet; wait until login
      return {};
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.state = 'OFFLINE';
      this.emitStatus();
      return {};
    }

    const deviceId = getOrCreateDeviceId();
    this.state = 'SYNCING';
    this.emitStatus();

    this.currentPromise = (async () => {
      let pushResult: PushResult | undefined;
      let pullResult: PullResult | undefined;

      try {
        // 1. PUSH local mutations
        pushResult = await syncPush(deviceId);

        // 2. PULL remote changes
        pullResult = await syncPull(deviceId);

        // Update success timestamps
        const nowIso = new Date().toISOString();
        setLastSyncTimestamp(nowIso);

        this.state = 'READY';
        this.lastError = null;
      } catch (err: any) {
        const errorMsg = err?.message || 'Sync failed';
        this.lastError = errorMsg;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          this.state = 'OFFLINE';
        } else {
          this.state = 'ERROR';
        }
        throw err;
      } finally {
        this.currentPromise = null;
        this.emitStatus();
      }

      return { push: pushResult, pull: pullResult };
    })();

    return this.currentPromise;
  }

  /**
   * Current snapshot of sync engine state.
   */
  public getSnapshot(): { state: SyncEngineState; lastError: string | null } {
    return { state: this.state, lastError: this.lastError };
  }
}

export const syncEngine = new SyncEngine();
