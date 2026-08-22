import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const PAGE_TITLES: Record<string, string> = {
  '/login': 'Parihar Brothers - Login',
  '/products': 'Parihar Brothers - Products',
  '/cart': 'Parihar Brothers - Cart & Billing',
  '/daily': 'Parihar Brothers - Daily Business',
  '/manage': 'Parihar Brothers - Product Management',
  '/privacy': 'Parihar Brothers - Privacy & Data',
};

export const usePageTitle = () => {
  const location = useLocation();

  useEffect(() => {
    const title = PAGE_TITLES[location.pathname] || 'Parihar Brothers';
    document.title = title;
  }, [location.pathname]);
};
