import React, { useState } from 'react';
import { Sun, Moon, Store } from 'lucide-react';
import { useThemeStore } from '../context/ThemeContext';
import { NeuButton, NeuSurface } from './neu';
import { getStoredUser } from '../api/client';
import { ProfileModal } from './ProfileModal';
import { getUserInitials } from '../services/dailyBusinessService';
import logoImg from '../assets/logo.png';

interface AppHeaderProps {
  title?: string;
  subtitle?: string;
  showBrandLogo?: boolean;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title = 'Parihar Brothers',
  subtitle,
  showBrandLogo = true,
}) => {
  const { theme, toggleTheme } = useThemeStore();
  const [imageError, setImageError] = useState<boolean>(false);
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);
  const user = getStoredUser();

  const userInitials = getUserInitials(user?.full_name, user?.username);

  return (
    <>
      <header className="w-full flex items-center justify-between pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.5rem))] pb-2 select-none md:pt-4 md:pb-4">
        {/* Left: Brand Logo + Page Title */}
        <div className="flex items-center gap-2.5 min-w-0 pr-2">
          {showBrandLogo && (
            <NeuSurface
              variant="raised"
              radius="full"
              className="w-9 h-9 flex md:hidden items-center justify-center p-1.5 shrink-0 transition-transform duration-200 hover:scale-105"
            >
              {!imageError ? (
                <img
                  src={logoImg}
                  alt="Logo"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-contain filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.1)] select-none pointer-events-none"
                  draggable={false}
                />
              ) : (
                <Store size={18} className="text-[var(--accent-primary)]" />
              )}
            </NeuSurface>
          )}

          <div className="min-w-0">
            <h1 className="text-base md:text-xl font-extrabold text-[var(--text-hero)] tracking-tight leading-none truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[10px] md:text-xs text-[var(--text-secondary)] font-medium mt-0.5 truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Right Controls: Theme Toggle + User Profile (mobile only since desktop has it in sidebar) */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <NeuButton
            variant="subtle"
            radius="full"
            className="w-8 h-8 p-0"
            onClick={toggleTheme}
            title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            aria-label="Toggle theme"
          >
            {theme === 'light' ? (
              <Moon size={14} className="text-[var(--text-secondary)]" />
            ) : (
              <Sun size={14} className="text-[var(--accent-warning)]" />
            )}
          </NeuButton>

          <NeuButton
            variant="subtle"
            radius="full"
            className="h-8 px-2.5 py-0 flex items-center gap-1.5 font-bold text-xs shadow-sm hover:scale-105 transition-transform"
            onClick={() => setIsProfileOpen(true)}
            title="My Profile & Settings"
            aria-label="Open profile modal"
          >
            <div className="w-5 h-5 rounded-full bg-[var(--accent-primary)] text-white text-[10px] font-extrabold flex items-center justify-center">
              {userInitials}
            </div>
            <span className="max-w-[70px] truncate hidden sm:inline text-[11px] text-[var(--text-primary)]">
              {user?.full_name ? user.full_name.split(' ')[0] : 'Profile'}
            </span>
          </NeuButton>
        </div>
      </header>

      {/* Profile & Settings Modal */}
      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
    </>
  );
};

