import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginScreen } from './pages/LoginScreen';
import { ProductsScreen } from './pages/ProductsScreen';
import { CartScreen } from './pages/CartScreen';
import { DailyScreen } from './pages/DailyScreen';
import { ManageScreen } from './pages/ManageScreen';
import { BottomNav } from './components/BottomNav';
import { OfflineNotificationBar } from './components/OfflineNotificationBar';
import { ToastProvider } from './context/ToastContext';
import { getAuthToken } from './api/client';
import { syncEngine } from './services/sync';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const token = getAuthToken();
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

const AppLayout: React.FC = () => {
  const location = useLocation();
  const isLoginPage = location.pathname === '/login';

  return (
    <div className="min-h-screen flex flex-col w-full">
      <main className="flex-1 flex flex-col w-full">
        <Routes>
          <Route path="/login" element={<LoginScreen />} />
          <Route
            path="/products"
            element={
              <ProtectedRoute>
                <ProductsScreen />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cart"
            element={
              <ProtectedRoute>
                <CartScreen />
              </ProtectedRoute>
            }
          />
          <Route
            path="/daily"
            element={
              <ProtectedRoute>
                <DailyScreen />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manage"
            element={
              <ProtectedRoute>
                <ManageScreen />
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<Navigate to="/products" replace />} />
          <Route path="*" element={<Navigate to="/products" replace />} />
        </Routes>
      </main>
      {!isLoginPage && (
        <>
          <OfflineNotificationBar />
          <BottomNav />
        </>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  useEffect(() => {
    const cleanup = syncEngine.init();
    return cleanup;
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AppLayout />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
};

export default App;
