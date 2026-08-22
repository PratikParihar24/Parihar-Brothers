import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { NeuSurface, NeuButton } from '../components/neu';
import { ShieldCheck, Database, Lock, Smartphone, RefreshCw, ArrowLeft } from 'lucide-react';

export const PrivacyScreen: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col w-full bg-[var(--surface-bg)] pb-24">
      <AppHeader title="Privacy & Data" />

      <div className="flex-1 max-w-2xl mx-auto w-full p-4 sm:p-6 space-y-6">
        <NeuSurface variant="raised" radius="lg" className="p-6">
          <div className="flex items-center gap-3 mb-4 text-[var(--accent-primary)]">
            <ShieldCheck size={28} />
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              Operational Data Notice
            </h1>
          </div>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-4">
            The Parihar Brothers application is an internal shop management tool designed exclusively for authorized wholesale operational use.
          </p>
        </NeuSurface>

        <NeuSurface variant="raised" radius="lg" className="p-6 space-y-4">
          <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Lock size={20} className="text-[var(--accent-primary)]" />
            1. Authentication & Security
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Authentication is performed using 4-digit numeric PINs stored on the server as strong cryptographic hashes (Bcrypt/PBKDF2). Plaintext PINs are never saved to disk, logged, or transmitted in responses.
          </p>

          <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2 pt-2">
            <Database size={20} className="text-[var(--accent-primary)]" />
            2. Offline Local Storage
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            To enable full offline operational capability, product catalogues, cart assemblies, generated receipts, and daily sales/expenses are cached locally on your device via browser IndexedDB (Dexie.js).
          </p>

          <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2 pt-2">
            <RefreshCw size={20} className="text-[var(--accent-primary)]" />
            3. Server Synchronization
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            When an internet connection is active, offline-created records are synchronized with the authoritative PostgreSQL server using UUID identifiers and Last-Write-Wins timestamps.
          </p>

          <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2 pt-2">
            <Smartphone size={20} className="text-[var(--accent-primary)]" />
            4. No Third-Party Tracking
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            This application does not load third-party advertising, commercial tracking scripts, or marketing cookies.
          </p>
        </NeuSurface>

        <div className="pt-4 text-center">
          <NeuButton
            variant="neutral"
            className="inline-flex items-center gap-2 py-3 px-6 text-sm font-semibold"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft size={16} />
            Return to App
          </NeuButton>
        </div>
      </div>
    </div>
  );
};
