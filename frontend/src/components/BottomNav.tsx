import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Package, ShoppingCart, Calendar, BookOpen } from 'lucide-react';
import { NeuSurface } from './neu';

interface NavTabItem {
  name: string;
  path: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const navTabs: NavTabItem[] = [
  { name: 'Products', path: '/products', icon: Package },
  { name: 'Cart', path: '/cart', icon: ShoppingCart },
  { name: 'Daily', path: '/daily', icon: Calendar },
  { name: 'Khata', path: '/khata', icon: BookOpen },
];

export const BottomNav: React.FC = () => {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    const isKeyboardInput = (el: HTMLElement | null) => {
      if (!el) return false;
      if (el.tagName === 'TEXTAREA') return true;
      if (el.tagName === 'INPUT') {
        const type = (el as HTMLInputElement).type;
        return !['date', 'time', 'datetime-local', 'checkbox', 'radio', 'file', 'range', 'color'].includes(type);
      }
      return false;
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isKeyboardInput(e.target as HTMLElement)) {
        setIsKeyboardOpen(true);
      }
    };
    const onFocusOut = () => {
      setTimeout(() => {
        if (!isKeyboardInput(document.activeElement as HTMLElement)) {
          setIsKeyboardOpen(false);
        }
      }, 100);
    };
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    return () => {
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  if (isKeyboardOpen) return null;

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 flex justify-center pb-[max(0.75rem,env(safe-area-inset-bottom))] px-4 pointer-events-none">
      <NeuSurface
        radius="lg"
        variant="raised-lg"
        className="w-full max-w-md flex items-center justify-around py-2 px-3 pointer-events-auto border border-white/20 dark:border-black/20"
      >
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.path}
              to={tab.path}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-1.5 px-3 rounded-[var(--radius-md)] transition-all duration-[var(--transition-fast)] ${
                  isActive
                    ? 'text-[var(--accent-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={`w-10 h-10 flex items-center justify-center rounded-[var(--radius-sm)] transition-all duration-[var(--transition-fast)] ${
                      isActive ? 'bg-[var(--surface-base)]' : 'bg-transparent'
                    }`}
                    style={{
                      boxShadow: isActive ? 'var(--shadow-pressed)' : 'none',
                    }}
                  >
                    <Icon size={20} />
                  </div>
                  <span className="text-[11px] mt-0.5 tracking-tight">{tab.name}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </NeuSurface>
    </nav>
  );
};
