import React, { useState } from 'react';
import { Sun, Moon, LogOut, Store } from 'lucide-react';
import { useThemeStore } from '../context/ThemeContext';
import { ConnectivityStatus } from './ConnectivityStatus';
import { NeuButton, NeuSurface } from './neu';
import { authApi } from '../api/client';
import { useNavigate } from 'react-router-dom';
import logoImg from '../assets/hero.png';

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
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } finally {
      navigate('/login');
    }
  };

  return (
    <header className="w-full flex items-center justify-between pt-3 pb-2 select-none">
      {/* Left: Brand Logo + Page Title */}
      <div className="flex items-center gap-2.5 min-w-0 pr-2">
        {showBrandLogo && (
          <NeuSurface
            variant="raised"
            radius="full"
            className="w-9 h-9 flex items-center justify-center p-1.5 shrink-0 overflow-hidden"
          >
            {!imageError ? (
              <img
                src={logoImg}
                alt="Logo"
                onError={() => setImageError(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <Store size={18} className="text-[var(--accent-primary)]" />
            )}
          </NeuSurface>
        )}

        <div className="min-w-0">
          <h1 className="text-base font-extrabold text-[var(--text-hero)] tracking-tight leading-none truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[10px] text-[var(--text-secondary)] font-medium mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Right Controls: Connectivity + Theme Toggle + Logout */}
      <div className="flex items-center gap-2 shrink-0">
        <ConnectivityStatus />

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
          className="w-8 h-8 p-0"
          onClick={handleLogout}
          title="Logout"
          aria-label="Logout"
        >
          <LogOut size={14} className="text-[var(--text-secondary)]" />
        </NeuButton>
      </div>
    </header>
  );
};
