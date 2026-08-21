import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi, setAuthSession } from '../api/client';
import { NeuButton } from '../components/neu';
import { Sun, Moon } from 'lucide-react';
import { useThemeStore } from '../context/ThemeContext';
import { ConnectivityStatus } from '../components/ConnectivityStatus';

export const LoginScreen: React.FC = () => {
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useThemeStore();

  useEffect(() => {
    // Focus input on mount to trigger native numeric keypad on mobile
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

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
          navigate('/products');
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
    <div className="min-h-screen flex flex-col items-center justify-center p-6 max-w-md mx-auto w-full relative">
      {/* Top Header — absolute so it doesn't affect centering */}
      <div className="absolute top-0 left-0 right-0 max-w-md mx-auto px-6 pt-4 flex justify-between items-center">
        <ConnectivityStatus />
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

      {/* Hero PIN Circle — truly centered */}
      <div className="flex flex-col items-center justify-center">
        <div
          onClick={handleCircleClick}
          className={`w-72 h-72 rounded-full flex flex-col items-center justify-center cursor-pointer transition-transform duration-[var(--transition-base)] select-none relative ${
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

          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--text-secondary)] mb-6">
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
                  className={`w-11 h-11 flex items-center justify-center transition-all duration-[var(--transition-fast)]`}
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

          {/* Error Message Slot */}
          <div className="h-6 mt-4 px-2 flex items-center justify-center text-center">
            {error && (
              <p className="text-xs font-medium text-[var(--accent-danger)] animate-fade-in">
                {error}
              </p>
            )}
            {isLoading && (
              <p className="text-xs font-medium text-[var(--accent-primary)] animate-pulse">
                Verifying...
              </p>
            )}
          </div>
        </div>

        {/* Footer Branding — sits right below the circle */}
        <div className="text-center mt-8">
          <h2 className="text-base font-bold tracking-tight text-[var(--text-hero)]">
            PARIHAR BROTHERS
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Wholesale Trading Shop Management
          </p>
        </div>
      </div>
    </div>
  );
};
