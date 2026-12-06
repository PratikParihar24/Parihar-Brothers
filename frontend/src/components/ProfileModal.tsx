import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import {
  X,
  User,
  KeyRound,
  LogOut,
  RefreshCw,
  CheckCircle,
  Save,
  Settings,
} from 'lucide-react';
import { NeuButton, NeuInput, NeuSurface } from './neu';
import { authApi, getStoredUser, type UserProfile } from '../api/client';
import { db } from '../db/schema';
import { getUserInitials } from '../services/dailyBusinessService';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { useNavigate } from 'react-router-dom';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { state: syncState, isSyncing, lastSyncedAt, pendingCount, syncNow } = useSyncStatus();

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => getStoredUser());
  const [fullName, setFullName] = useState<string>('');
  const [newPin, setNewPin] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isChangingPin, setIsChangingPin] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      const user = getStoredUser();
      setCurrentUser(user);
      setFullName(user?.full_name || '');
      setNewPin('');
      setConfirmPin('');
      setIsChangingPin(false);
      setSaveSuccess(null);
      setErrorMessage(null);

      // Attempt to refresh profile from backend if online
      if (typeof navigator === 'undefined' || navigator.onLine) {
        authApi.getMe()
          .then((freshUser) => {
            setCurrentUser(freshUser);
            setFullName(freshUser.full_name);
            localStorage.setItem('pb_user', JSON.stringify(freshUser));
          })
          .catch(() => {
            // offline or error, continue with local user
          });
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveSuccess(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setErrorMessage('Full name cannot be empty.');
      return;
    }

    if (isChangingPin) {
      if (!/^\d{4}$/.test(newPin)) {
        setErrorMessage('New PIN must be exactly 4 numeric digits.');
        return;
      }
      if (newPin !== confirmPin) {
        setErrorMessage('PIN confirmation does not match.');
        return;
      }
    }

    setIsSaving(true);
    try {
      const payload: { full_name?: string; new_pin?: string } = {
        full_name: trimmedName,
      };
      if (isChangingPin && newPin) {
        payload.new_pin = newPin;
      }

      const updated = await authApi.updateProfile(payload);
      setCurrentUser(updated);
      setSaveSuccess('Profile updated successfully!');
      setIsChangingPin(false);
      setNewPin('');
      setConfirmPin('');
      setTimeout(() => setSaveSuccess(null), 3000);
    } catch (err: any) {
      setErrorMessage(err?.data?.detail || err?.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } finally {
      onClose();
      navigate('/login');
    }
  };

  const roleBadgeColor =
    currentUser?.role === 'owner'
      ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30'
      : currentUser?.role === 'manager'
      ? 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30'
      : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-sm max-h-[90vh] flex flex-col">
        <NeuSurface
          variant="raised-lg"
          radius="lg"
          className="p-5 flex flex-col gap-4 overflow-y-auto no-scrollbar border border-white/20 dark:border-black/30"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-black/5 dark:border-white/5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] shadow-sm">
                <User size={16} />
              </div>
              <h2 className="text-sm font-black text-[var(--text-hero)] tracking-tight">
                Profile
              </h2>
            </div>

            <NeuButton
              variant="subtle"
              radius="full"
              className="w-7 h-7 p-0 shrink-0"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X size={15} className="text-[var(--text-secondary)]" />
            </NeuButton>
          </div>

          {/* User ID & Role Badge Card */}
          <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--surface-base)] shadow-[var(--shadow-subtle)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[var(--accent-primary)] text-white font-extrabold flex items-center justify-center text-sm shadow-md select-none">
                {getUserInitials(currentUser?.full_name, currentUser?.username)}
              </div>
              <div>
                <p className="text-xs font-black text-[var(--text-hero)]">
                  {currentUser?.full_name || 'Staff User'}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  @{currentUser?.username || 'user'}
                </p>
              </div>
            </div>

            <span
              className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${roleBadgeColor}`}
            >
              {currentUser?.role || 'staff'}
            </span>
          </div>

          {/* Quick Shortcut: Manage Products */}
          <NeuButton
            variant="neutral"
            radius="md"
            className="w-full py-2.5 text-xs font-extrabold flex items-center justify-center gap-2 text-[var(--accent-primary)]"
            onClick={() => {
              onClose();
              navigate('/manage');
            }}
          >
            <Settings size={15} />
            <span>Manage Products & Pricing</span>
          </NeuButton>

          {/* Edit Profile Form */}
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1 uppercase tracking-wider">
                Full Name
              </label>
              <NeuInput
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your name"
                radius="md"
              />
            </div>

            {/* Toggle Change PIN */}
            <div className="pt-1">
              {!isChangingPin ? (
                <NeuButton
                  type="button"
                  variant="neutral"
                  radius="md"
                  className="w-full py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                  onClick={() => setIsChangingPin(true)}
                >
                  <KeyRound size={14} className="text-[var(--accent-primary)]" />
                  <span>Change 4-Digit PIN</span>
                </NeuButton>
              ) : (
                <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-base)] shadow-[var(--shadow-pressed)] flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[var(--accent-primary)] flex items-center gap-1">
                      <KeyRound size={12} /> Set New 4-Digit PIN
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsChangingPin(false);
                        setNewPin('');
                        setConfirmPin('');
                      }}
                      className="text-[10px] text-[var(--text-secondary)] hover:underline"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-0.5">
                        New PIN
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="••••"
                        className="w-full text-center tracking-widest text-sm font-bold py-1.5 px-2 rounded-lg bg-[var(--surface-base)] shadow-[var(--shadow-subtle)] border-none outline-none text-[var(--text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-0.5">
                        Confirm PIN
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="••••"
                        className="w-full text-center tracking-widest text-sm font-bold py-1.5 px-2 rounded-lg bg-[var(--surface-base)] shadow-[var(--shadow-subtle)] border-none outline-none text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Error or Success Alert */}
            {errorMessage && (
              <p className="text-[11px] text-[var(--accent-danger)] font-bold text-center">
                {errorMessage}
              </p>
            )}
            {saveSuccess && (
              <p className="text-[11px] text-[var(--accent-success)] font-bold text-center flex items-center justify-center gap-1">
                <CheckCircle size={13} /> {saveSuccess}
              </p>
            )}

            <NeuButton
              type="submit"
              variant="primary"
              radius="md"
              className="py-2.5 text-xs font-black shadow-md flex items-center justify-center gap-1.5 mt-1"
              disabled={isSaving}
            >
              <Save size={14} />
              <span>{isSaving ? 'Saving...' : 'Save Profile Changes'}</span>
            </NeuButton>
          </form>

          {/* Cloud Sync Section for Rare Force Cases */}
          <div className="pt-2 border-t border-black/5 dark:border-white/5 flex flex-col gap-2">
            <h3 className="text-[10px] font-extrabold uppercase text-[var(--text-secondary)] tracking-wider">
              Data Synchronization
            </h3>

            {/* Manual Sync Row */}
            <div className="flex items-center justify-between p-2.5 rounded-[var(--radius-md)] bg-[var(--surface-base)] shadow-[var(--shadow-subtle)]">
              <div className="min-w-0 pr-2">
                <span className="text-xs font-bold text-[var(--text-hero)] flex items-center gap-1.5">
                  <RefreshCw size={13} className={isSyncing ? 'animate-spin text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'} />
                  Manual Cloud Sync
                </span>
                <p className="text-[10px] text-[var(--text-secondary)] truncate mt-0.5">
                  {lastSyncedAt
                    ? `Last synced: ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : 'Automatic sync on connect'}
                  {pendingCount > 0 && ` (${pendingCount} pending)`}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {pendingCount > 0 && (
                  <NeuButton
                    variant="subtle"
                    radius="full"
                    className="px-2.5 py-1 text-[10px] font-bold text-[var(--accent-danger)]"
                    onClick={async () => {
                      await db.syncOutbox.clear();
                      setSaveSuccess('Cleared stuck sync queue');
                      setTimeout(() => setSaveSuccess(null), 2500);
                    }}
                    title="Clear stuck offline mutations"
                  >
                    Clear Stuck
                  </NeuButton>
                )}
                <NeuButton
                  variant={pendingCount > 0 ? 'primary' : 'neutral'}
                  radius="full"
                  className="px-3.5 py-1 text-[11px] font-extrabold shrink-0"
                  onClick={async () => {
                    try {
                      await syncNow();
                      setSaveSuccess('Data synced with cloud!');
                      setTimeout(() => setSaveSuccess(null), 2500);
                    } catch (err: any) {
                      setErrorMessage(err?.message || 'Sync failed.');
                    }
                  }}
                  disabled={isSyncing || syncState === 'OFFLINE'}
                >
                  {isSyncing ? 'Syncing...' : 'Force Sync'}
                </NeuButton>
              </div>
            </div>
          </div>

          {/* Logout Action */}
          <div className="pt-2 border-t border-black/5 dark:border-white/5">
            <NeuButton
              variant="subtle"
              radius="md"
              className="w-full py-2.5 text-xs font-black flex items-center justify-center gap-2 shadow-sm text-[var(--accent-danger)] hover:bg-[var(--accent-danger)]/10"
              onClick={handleLogout}
            >
              <LogOut size={15} />
              <span>Log Out of POS</span>
            </NeuButton>
          </div>
        </NeuSurface>
      </div>
    </div>,
    document.body
  );
};
