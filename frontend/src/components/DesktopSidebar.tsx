import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Package,
  ShoppingCart,
  Calendar,
  BookOpen,
  Settings,
  Store,
  Sun,
  Moon,
} from 'lucide-react';
import { NeuSurface, NeuButton } from './neu';
import { useThemeStore } from '../context/ThemeContext';
import { getStoredUser } from '../api/client';
import { getUserInitials } from '../services/dailyBusinessService';
import { ProfileModal } from './ProfileModal';
import logoImg from '../assets/logo.png';

interface NavTabItem {
  name: string;
  path: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  description: string;
}

const navTabs: NavTabItem[] = [
  { name: 'Products', path: '/products', icon: Package, description: 'Catalog & Lookup' },
  { name: 'Cart & Billing', path: '/cart', icon: ShoppingCart, description: 'Active Order & Bill' },
  { name: 'Daily Business', path: '/daily', icon: Calendar, description: 'Sales & Ledger' },
  { name: 'Customer Khata', path: '/khata', icon: BookOpen, description: 'Due & Bill Photos' },
  { name: 'Manage Items', path: '/manage', icon: Settings, description: 'Stock & Pricing' },
];

export const DesktopSidebar: React.FC = () => {
  const { theme, toggleTheme } = useThemeStore();
  const [imageError, setImageError] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const user = getStoredUser();
  const userInitials = getUserInitials(user?.full_name, user?.username);

  return (
    <>
      <aside className="hidden md:flex flex-col w-64 lg:w-72 shrink-0 h-screen sticky top-0 p-4 border-r border-black/5 dark:border-white/5 select-none">
        <NeuSurface
          variant="raised"
          radius="lg"
          className="flex-1 flex flex-col p-4 justify-between overflow-hidden"
        >
          {/* Top: Brand Header */}
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-3 px-1 pt-1">
              <NeuSurface
                variant="raised"
                radius="full"
                className="w-11 h-11 flex items-center justify-center p-2 shrink-0 shadow-sm"
              >
                {!imageError ? (
                  <img
                    src={logoImg}
                    alt="Logo"
                    onError={() => setImageError(true)}
                    className="w-full h-full object-contain filter drop-shadow select-none pointer-events-none"
                    draggable={false}
                  />
                ) : (
                  <Store size={22} className="text-[var(--accent-primary)]" />
                )}
              </NeuSurface>

              <div className="min-w-0">
                <h1 className="text-base font-extrabold text-[var(--text-hero)] tracking-tight leading-tight truncate">
                  Parihar Brothers
                </h1>
                <p className="text-[11px] text-[var(--text-secondary)] font-medium truncate">
                  Wholesale ERP & POS
                </p>
              </div>
            </div>

            {/* Middle: Navigation Links */}
            <nav className="flex flex-col gap-2">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-secondary)] px-3 mb-1">
                Navigation
              </span>

              {navTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <NavLink
                    key={tab.path}
                    to={tab.path}
                    className={({ isActive }) =>
                      `flex items-center gap-3.5 px-3 py-2.5 rounded-[var(--radius-md)] transition-all duration-[var(--transition-fast)] ${
                        isActive
                          ? 'text-[var(--accent-primary)] font-bold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5'
                      }`
                    }
                    style={({ isActive }) => ({
                      boxShadow: isActive ? 'var(--shadow-pressed)' : 'none',
                      backgroundColor: isActive ? 'var(--surface-base)' : 'transparent',
                    })}
                  >
                    <div className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0">
                      <Icon size={19} />
                    </div>
                    <div className="flex flex-col min-w-0 text-left">
                      <span className="text-xs leading-none">{tab.name}</span>
                      <span className="text-[10px] text-[var(--text-secondary)] font-normal mt-1 truncate">
                        {tab.description}
                      </span>
                    </div>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Bottom: Profile & Theme Toggle */}
          <div className="pt-4 border-t border-black/5 dark:border-white/5 flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              {/* User badge button */}
              <button
                type="button"
                onClick={() => setIsProfileOpen(true)}
                className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors text-left flex-1 min-w-0 mr-2"
                title="Profile & Settings"
              >
                <div className="w-8 h-8 rounded-full bg-[var(--accent-primary)] text-white text-xs font-black flex items-center justify-center shrink-0 shadow-sm">
                  {userInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {user?.full_name || user?.username || 'Staff Member'}
                  </p>
                  <p className="text-[10px] text-[var(--text-secondary)] capitalize truncate">
                    {user?.role || 'Operator'}
                  </p>
                </div>
              </button>

              {/* Theme toggle button */}
              <NeuButton
                variant="subtle"
                radius="full"
                className="w-8 h-8 p-0 shrink-0"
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
            </div>
          </div>
        </NeuSurface>
      </aside>

      {/* Profile & Settings Modal */}
      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
    </>
  );
};
