import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginScreen } from './pages/LoginScreen';
import { ProductsScreen } from './pages/ProductsScreen';
import { CartScreen } from './pages/CartScreen';
import { DailyScreen } from './pages/DailyScreen';
import { KhataScreen } from './pages/KhataScreen';
import { ManageScreen } from './pages/ManageScreen';
import { PrivacyScreen } from './pages/PrivacyScreen';
import { NotFoundScreen } from './pages/NotFoundScreen';
import { BottomNav } from './components/BottomNav';
import { DesktopSidebar } from './components/DesktopSidebar';
import { OfflineNotificationBar } from './components/OfflineNotificationBar';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { ToastProvider } from './context/ToastContext';
import { getAuthToken } from './api/client';
import { syncEngine } from './services/sync';
import { useThemeStore } from './context/ThemeContext';
import { usePageTitle } from './hooks/usePageTitle';
import {
  setNativeStatusBarTheme,
  hideNativeSplashScreen,
  initNativeAppListeners,
} from './services/nativeService';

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
  usePageTitle();
  const location = useLocation();
  const isLoginPage = location.pathname === '/login';
  const isPrivacyPage = location.pathname === '/privacy';
  const hideNav = isLoginPage || isPrivacyPage;

  return (
    <div className="min-h-screen flex flex-col md:flex-row w-full bg-[var(--surface-base)]">
      {!hideNav && <DesktopSidebar />}
      <main className="flex-1 flex flex-col w-full min-w-0">
        <Routes>
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/privacy" element={<PrivacyScreen />} />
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
            path="/khata"
            element={
              <ProtectedRoute>
                <KhataScreen />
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
          <Route path="*" element={<NotFoundScreen />} />
        </Routes>
      </main>
      {!hideNav && (
        <>
          <AppUpdateBanner />
          <OfflineNotificationBar />
          <BottomNav />
        </>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  const { theme } = useThemeStore();

  useEffect(() => {
    // 1. Initialize Sync Engine
    const cleanupSync = syncEngine.init();

    // 2. Hide Native Splash Screen once mounted
    hideNativeSplashScreen();

    // 3. Initialize Native App Lifecycle & Back Button listeners
    const cleanupNative = initNativeAppListeners({
      onResume: () => {
        // Automatically re-evaluate and sync when returning from Android background
        syncEngine.scheduleDebouncedSync(300);
      },
    });

    return () => {
      cleanupSync();
      cleanupNative();
    };
  }, []);

  // Update Native Status Bar whenever user toggles Theme (Light / Dark)
  useEffect(() => {
    setNativeStatusBarTheme(theme);
  }, [theme]);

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

