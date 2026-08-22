import React from 'react';
import { useNavigate } from 'react-router-dom';
import { NeuButton, NeuSurface } from '../components/neu';
import { Store, Home, ArrowLeft } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';

export const NotFoundScreen: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col w-full bg-[var(--surface-bg)]">
      <AppHeader title="Page Not Found" />

      <div className="flex-1 flex flex-col items-center justify-center p-6 max-w-md mx-auto w-full text-center">
        <NeuSurface
          variant="raised"
          radius="full"
          className="w-24 h-24 flex items-center justify-center mb-6 text-[var(--accent-primary)] animate-brand-float"
        >
          <Store size={44} />
        </NeuSurface>

        <h1 className="text-3xl font-extrabold text-[var(--text-primary)] mb-2">404</h1>
        <h2 className="text-lg font-bold text-[var(--text-primary)] mb-3">Page Not Found</h2>
        <p className="text-sm text-[var(--text-secondary)] mb-8 leading-relaxed max-w-xs">
          The screen you are looking for does not exist or has been moved.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 w-full justify-center">
          <NeuButton
            variant="primary"
            className="flex items-center justify-center gap-2 py-3 px-6 text-sm font-bold w-full"
            onClick={() => navigate('/products')}
          >
            <Home size={18} />
            Go to Products
          </NeuButton>
          <NeuButton
            variant="neutral"
            className="flex items-center justify-center gap-2 py-3 px-6 text-sm font-semibold w-full"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft size={18} />
            Go Back
          </NeuButton>
        </div>
      </div>
    </div>
  );
};
