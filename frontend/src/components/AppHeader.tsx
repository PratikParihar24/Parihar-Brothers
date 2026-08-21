import React from 'react';
import { Sun, Moon, LogOut } from 'lucide-react';
import { useThemeStore } from '../context/ThemeContext';
import { ConnectivityStatus } from './ConnectivityStatus';
import { NeuButton } from './neu';
import { authApi } from '../api/client';
import { useNavigate } from 'react-router-dom';

interface AppHeaderProps {
  title?: string;
  subtitle?: string;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title = 'Parihar Brothers',
  subtitle,
}) => {
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } finally {
      navigate('/login');
    }
  };

  return (
    <header className="w-full flex items-center justify-between pt-3 pb-2">
      <div className="min-w-0 pr-2">
        <h1 className="text-xl font-extrabold text-[var(--text-hero)] tracking-tight leading-none">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[11px] text-[var(--text-secondary)] font-medium mt-1">
            {subtitle}
          </p>
        )}
      </div>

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
