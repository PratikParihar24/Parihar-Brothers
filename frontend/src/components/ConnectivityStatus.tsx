import React from 'react';
import { Wifi, WifiOff, RefreshCw, AlertCircle } from 'lucide-react';
import { NeuSurface } from './neu';
import { useSyncStatus } from '../hooks/useSyncStatus';

export const ConnectivityStatus: React.FC = () => {
  const { state, pendingCount, isSyncing, syncNow } = useSyncStatus();

  const getStatusContent = () => {
    if (state === 'OFFLINE') {
      return {
        dotClass: 'bg-[var(--accent-danger)]',
        dotGlow: '0 0 6px var(--accent-danger)',
        icon: <WifiOff size={12} className="text-[var(--accent-danger)]" />,
        text: pendingCount > 0 ? `Offline · ${pendingCount} pending` : 'Offline',
        textClass: 'text-[var(--accent-danger)]',
      };
    }

    if (isSyncing) {
      return {
        dotClass: 'bg-[var(--accent-primary)]',
        dotGlow: '0 0 6px var(--accent-primary)',
        icon: <RefreshCw size={12} className="text-[var(--accent-primary)] animate-spin" />,
        text: 'Syncing...',
        textClass: 'text-[var(--accent-primary)] font-semibold',
      };
    }

    if (state === 'ERROR') {
      return {
        dotClass: 'bg-[var(--accent-warning)]',
        dotGlow: '0 0 6px var(--accent-warning)',
        icon: <AlertCircle size={12} className="text-[var(--accent-warning)]" />,
        text: pendingCount > 0 ? `Sync retry · ${pendingCount} pending` : 'Sync issue',
        textClass: 'text-[var(--accent-warning)]',
      };
    }

    // READY / Online
    if (pendingCount > 0) {
      return {
        dotClass: 'bg-[var(--accent-primary)]',
        dotGlow: '0 0 6px var(--accent-primary)',
        icon: <RefreshCw size={12} className="text-[var(--accent-primary)]" />,
        text: `${pendingCount} pending`,
        textClass: 'text-[var(--accent-primary)] font-medium',
      };
    }

    return {
      dotClass: 'bg-[var(--accent-success)]',
      dotGlow: '0 0 6px var(--accent-success)',
      icon: <Wifi size={12} className="text-[var(--accent-success)]" />,
      text: 'Synced',
      textClass: 'text-[var(--text-secondary)]',
    };
  };

  const status = getStatusContent();

  return (
    <NeuSurface
      variant="subtle"
      radius="full"
      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium select-none cursor-pointer transition-transform hover:scale-[1.02]"
      onClick={() => {
        if (state !== 'OFFLINE' && !isSyncing) {
          syncNow().catch(console.warn);
        }
      }}
      title="Click to sync now"
    >
      <span
        className={`w-2 h-2 rounded-full ${status.dotClass}`}
        style={{
          boxShadow: status.dotGlow,
        }}
      />
      <span className={`${status.textClass} flex items-center gap-1`}>
        {status.icon} {status.text}
      </span>
    </NeuSurface>
  );
};

