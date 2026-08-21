import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { NeuSurface } from './neu';

export const ConnectivityStatus: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <NeuSurface
      variant="subtle"
      radius="full"
      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium select-none"
    >
      <span
        className={`w-2 h-2 rounded-full ${
          isOnline ? 'bg-[var(--accent-success)]' : 'bg-[var(--accent-danger)]'
        }`}
        style={{
          boxShadow: isOnline
            ? '0 0 6px var(--accent-success)'
            : '0 0 6px var(--accent-danger)',
        }}
      />
      {isOnline ? (
        <span className="text-[var(--text-secondary)] flex items-center gap-1">
          <Wifi size={12} className="text-[var(--accent-success)]" /> Online
        </span>
      ) : (
        <span className="text-[var(--accent-danger)] flex items-center gap-1">
          <WifiOff size={12} /> Offline
        </span>
      )}
    </NeuSurface>
  );
};
