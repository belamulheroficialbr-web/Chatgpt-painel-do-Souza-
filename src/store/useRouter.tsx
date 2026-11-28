import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { BagItem } from '../components/storefront/CompactBag';
import { Product } from '../types/panel';

export type AppRoute =
  | '/'
  | '/vitrine'
  | '/chatbot'
  | '/rede-social'
  | '/informacoes'
  | '/pwa'
  | '/entrar'
  | '/entrar/cliente'
  | '/entrar/profissional'
  | '/entrar/adm'
  | '/cliente'
  | '/profissional'
  | '/adm';

const KNOWN_ROUTES: AppRoute[] = [
  '/',
  '/vitrine',
  '/chatbot',
  '/rede-social',
  '/informacoes',
  '/pwa',
  '/entrar',
  '/entrar/cliente',
  '/entrar/profissional',
  '/entrar/adm',
  '/cliente',
  '/profissional',
  '/adm',
];

export function normalizeAppPath(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (KNOWN_ROUTES.includes(clean as AppRoute)) {
    return clean as AppRoute;
  }
  if (clean.startsWith('/adm')) return '/adm';
  if (clean.startsWith('/cliente')) return '/cliente';
  if (clean.startsWith('/profissional')) return '/profissional';
  if (clean.startsWith('/entrar/adm')) return '/entrar/adm';
  if (clean.startsWith('/entrar/profissional')) return '/entrar/profissional';
  if (clean.startsWith('/entrar/cliente')) return '/entrar/cliente';
  if (clean.startsWith('/entrar')) return '/entrar';
  return '/';
}

interface RouterContextValue {
  route: AppRoute;
  navigate: (to: AppRoute, options?: { replace?: boolean }) => void;
  guestBag: BagItem[];
  addToGuestBag: (product: Product) => void;
  updateGuestBagQty: (productId: string, delta: number) => void;
  removeFromGuestBag: (productId: string) => void;
  clearGuestBag: () => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined'
      ? normalizeAppPath(window.location.pathname)
      : '/'
  );
  const [guestBag, setGuestBag] = useState<BagItem[]>([]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeAppPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (to: AppRoute, options?: { replace?: boolean }) => {
      const normalized = normalizeAppPath(to);
      if (typeof window !== 'undefined') {
        const current = normalizeAppPath(window.location.pathname);
        if (current !== normalized) {
          if (options?.replace) {
            window.history.replaceState(null, '', normalized);
          } else {
            window.history.pushState(null, '', normalized);
          }
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      setRoute(normalized);
    },
    []
  );

  const addToGuestBag = useCallback((product: Product) => {
    setGuestBag((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(product.stock || 99, i.quantity + 1) }
            : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }, []);

  const updateGuestBagQty = useCallback((productId: string, delta: number) => {
    setGuestBag((prev) =>
      prev
        .map((i) =>
          i.product.id === productId
            ? { ...i, quantity: Math.max(0, i.quantity + delta) }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  }, []);

  const removeFromGuestBag = useCallback((productId: string) => {
    setGuestBag((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const clearGuestBag = useCallback(() => {
    setGuestBag([]);
  }, []);

  return (
    <RouterContext.Provider
      value={{
        route,
        navigate,
        guestBag,
        addToGuestBag,
        updateGuestBagQty,
        removeFromGuestBag,
        clearGuestBag,
      }}
    >
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter deve ser usado dentro de RouterProvider');
  return ctx;
}
