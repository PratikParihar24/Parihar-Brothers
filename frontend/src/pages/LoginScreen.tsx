import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi, setAuthSession, getAuthToken } from '../api/client';
import { NeuButton, NeuSurface } from '../components/neu';
import { Sun, Moon, Store } from 'lucide-react';
import { useThemeStore } from '../context/ThemeContext';
import logoImg from '../assets/logo.png';

export const LoginScreen: React.FC = () => {
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [imageError, setImageError] = useState<boolean>(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useThemeStore();

  useEffect(() => {
    // Persistent Session: If already authenticated, redirect straight to products
    const existingToken = getAuthToken();
    if (existingToken) {
      navigate('/products', { replace: true });
      return;
    }

    // Focus input on mount to trigger native numeric keypad on mobile
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, [navigate]);

  const handlePinChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 4);
    setPin(value);
    setError(null);

    if (value.length === 4) {
      setIsLoading(true);
      try {
        const res = await authApi.login(value);
        setIsSuccess(true);
        setAuthSession(res.token, res.user);
        setTimeout(() => {
          navigate('/products', { replace: true });
        }, 300);
      } catch (err: any) {
        setIsShaking(true);
        setError(err.message || 'Invalid PIN.');
        setTimeout(() => {
          setIsShaking(false);
          setPin('');
          if (inputRef.current) {
            inputRef.current.focus();
          }
        }, 500);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleCircleClick = () => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 max-w-md mx-auto w-full relative pt-[max(1.5rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))]">
      {/* Top Header — absolute theme toggle */}
      <div className="absolute top-0 left-0 right-0 max-w-md mx-auto px-6 pt-[max(1rem,calc(env(safe-area-inset-top)+0.5rem))] flex justify-end items-center">
        <NeuButton
          variant="neutral"
          radius="full"
          className="w-8 h-8 p-0"
          onClick={toggleTheme}
          title="Toggle Theme"
        >
          {theme === 'light' ? (
            <Moon size={15} className="text-[var(--text-secondary)]" />
          ) : (
            <Sun size={15} className="text-[var(--accent-warning)]" />
          )}
        </NeuButton>
      </div>

      {/* Center Branding & PIN Area */}
      <div className="flex flex-col items-center justify-center gap-6 animate-fade-in">
        {/* Top Logo & Animated Brand Name */}
        <div className="flex flex-col items-center gap-3">
          {/* Logo Badge — seamlessly integrated with soft neumorphic glow */}
          <div className="relative group cursor-default">
            <NeuSurface
              variant="raised"
              radius="full"
              className="w-20 h-20 flex items-center justify-center p-3 animate-brand-float transition-all duration-300 hover:scale-105"
            >
              {!imageError ? (
                <img
                  src={logoImg}
                  alt="Parihar Brothers"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-contain filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.12)] select-none pointer-events-none"
                  draggable={false}
                />
              ) : (
                <Store size={32} className="text-[var(--accent-primary)]" />
              )}
            </NeuSurface>
          </div>

          {/* Animated Parihar Brothers Title (no description text) */}
          <div className="flex flex-col items-center gap-1">
            <h1 className="text-xl font-black tracking-wider uppercase animate-shimmer-brand">
              PARIHAR BROTHERS
            </h1>
            {import.meta.env.DEV && (
              <span className="text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded-full bg-[var(--accent-warning)] text-black shadow-sm">
                DEV MODE
              </span>
            )}
          </div>
        </div>

        {/* Hero PIN Circle — centered */}
        <div
          onClick={handleCircleClick}
          className={`w-64 h-64 sm:w-72 sm:h-72 rounded-full flex flex-col items-center justify-center cursor-pointer transition-transform duration-[var(--transition-base)] select-none relative ${
            isShaking ? 'animate-shake' : ''
          } ${isSuccess ? 'animate-success-pulse' : ''}`}
          style={{
            backgroundColor: 'var(--surface-base)',
            boxShadow: 'var(--shadow-raised-lg)',
          }}
        >
          {/* Hidden numeric input invoking OS mobile keypad */}
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={4}
            value={pin}
            onChange={handlePinChange}
            disabled={isLoading || isSuccess}
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
            autoFocus
          />

          <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-secondary)] mb-5">
            Enter PIN
          </span>

          {/* 4 Inset PIN Slots */}
          <div className="flex items-center gap-3">
            {[0, 1, 2, 3].map((index) => {
              const isFilled = pin.length > index;
              const isCurrent = pin.length === index;

              return (
                <div
                  key={index}
                  className={`w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center transition-all duration-[var(--transition-fast)]`}
                  style={{
                    backgroundColor: 'var(--surface-base)',
                    borderRadius: 'var(--radius-sm)',
                    boxShadow: 'var(--shadow-pressed)',
                    border: isCurrent
                      ? '2px solid var(--accent-primary)'
                      : error
                      ? '1.5px solid var(--accent-danger)'
                      : '2px solid transparent',
                  }}
                >
                  {isFilled && (
                    <div
                      className="w-3 h-3 rounded-full bg-[var(--accent-primary)] animate-scale-up"
                      style={{
                        boxShadow: '0 0 6px var(--accent-primary)',
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Status Message Slot */}
          <div className="h-6 mt-4 px-2 flex items-center justify-center text-center">
            {error && (
              <p className="text-xs font-semibold text-[var(--accent-danger)] animate-fade-in">
                {error}
              </p>
            )}
            {isLoading && (
              <p className="text-xs font-semibold text-[var(--accent-primary)] animate-pulse">
                Verifying PIN...
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

