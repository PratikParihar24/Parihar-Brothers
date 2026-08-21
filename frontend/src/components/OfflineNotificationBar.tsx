import React, { useState, useEffect } from 'react';
import { WifiOff, CheckCircle2 } from 'lucide-react';
import { useSyncStatus } from '../hooks/useSyncStatus';

export const OfflineNotificationBar: React.FC = () => {
  const { state, pendingCount } = useSyncStatus();
  const [wasOffline, setWasOffline] = useState<boolean>(false);
  const [showBackOnline, setShowBackOnline] = useState<boolean>(false);

  const isOffline = state === 'OFFLINE';

  useEffect(() => {
    if (isOffline) {
      setWasOffline(true);
      setShowBackOnline(false);
    } else if (wasOffline && !isOffline) {
      // Just came back online
      setShowBackOnline(true);
      const timer = setTimeout(() => {
        setShowBackOnline(false);
        setWasOffline(false);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [isOffline, wasOffline]);

  if (!isOffline && !showBackOnline) {
    return null;
  }

  return (
    <div className="fixed bottom-[74px] left-0 right-0 z-40 flex justify-center px-4 pointer-events-none animate-fade-in">
      <div
        className={`w-full max-w-md flex items-center justify-center gap-2 py-1.5 px-4 rounded-full text-xs font-bold shadow-lg transition-all duration-300 pointer-events-auto backdrop-blur-md ${
          isOffline
            ? 'bg-neutral-900/90 text-white dark:bg-neutral-800/95 dark:text-neutral-100 border border-neutral-700/50'
            : 'bg-emerald-600/95 text-white border border-emerald-500/50 animate-success-pulse'
        }`}
      >
        {isOffline ? (
          <>
            <WifiOff size={13} className="text-red-400 animate-pulse" />
            <span>
              Device offline{pendingCount > 0 ? ` · ${pendingCount} changes saved locally` : ' · working locally'}
            </span>
          </>
        ) : (
          <>
            <CheckCircle2 size={13} className="text-white" />
            <span>Back online · Syncing data...</span>
          </>
        )}
      </div>
    </div>
  );
};
