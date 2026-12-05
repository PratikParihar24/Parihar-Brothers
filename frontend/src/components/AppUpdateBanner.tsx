import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Download, X } from 'lucide-react';
import { apiClient } from '../api/client';
import { NeuButton, NeuSurface } from './neu';

interface AppVersionResponse {
  latest_version: string;
  version_code: number;
  apk_url: string;
  release_notes?: string;
}

export const AppUpdateBanner: React.FC = () => {
  const [updateInfo, setUpdateInfo] = useState<AppVersionResponse | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !navigator.onLine) return;

    const checkForUpdate = async () => {
      try {
        const [appInfo, serverInfo] = await Promise.all([
          CapApp.getInfo(),
          apiClient<AppVersionResponse>('/app-version/'),
        ]);
        const currentBuild = parseInt(appInfo.build || '1', 10);
        if (serverInfo.version_code > currentBuild) {
          setUpdateInfo(serverInfo);
        }
      } catch {
        // Silent fail when offline or endpoint unavailable
      }
    };

    checkForUpdate();
  }, []);

  if (!updateInfo || dismissed) return null;

  const handleDownload = () => {
    window.open(updateInfo.apk_url, '_system');
  };

  return (
    <div className="fixed top-3 left-4 right-4 z-[70] flex justify-center pointer-events-none">
      <NeuSurface
        variant="raised-lg"
        radius="lg"
        className="w-full max-w-md p-3.5 pointer-events-auto border border-[var(--accent-primary)]/30 flex items-center justify-between gap-3"
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold text-[var(--text-hero)]">
            Update Available (v{updateInfo.latest_version})
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">
            {updateInfo.release_notes || 'Tap to download and install over current app.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <NeuButton
            variant="primary"
            radius="md"
            className="px-3 py-1.5 text-xs font-bold flex items-center gap-1"
            onClick={handleDownload}
          >
            <Download size={13} />
            <span>Update</span>
          </NeuButton>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Dismiss update"
          >
            <X size={15} />
          </button>
        </div>
      </NeuSurface>
    </div>
  );
};
