import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { BagItem } from '../components/storefront/CompactBag';
import { PaymentMethod, Product } from '../types/panel';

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

export interface BagCheckoutDraft {
  couponCode: string;
  paymentMethod: PaymentMethod;
  notes: string;
}

export interface AddToBagResult {
  ok: boolean;
  addedQuantity: number;
  newQuantity: number;
  error?: string;
}

export interface UpdateBagResult {
  ok: boolean;
  previousQuantity: number;
  newQuantity: number;
  error?: string;
}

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

const SHARED_BAG_STORAGE_KEY = 'bm_shared_bag_v1';
const SHARED_BAG_DRAFT_STORAGE_KEY = 'bm_shared_bag_draft_v1';

const DEFAULT_BAG_DRAFT: BagCheckoutDraft = {
  couponCode: '',
  paymentMethod: 'PIX',
  notes: '',
};

function loadPersistedBag(): BagItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(SHARED_BAG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BagItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i) =>
        i &&
        i.product &&
        typeof i.product.id === 'string' &&
        typeof i.quantity === 'number' &&
        i.quantity > 0 &&
        i.product.stock > 0
    );
  } catch {
    return [];
  }
}

function loadPersistedDraft(): BagCheckoutDraft {
  if (typeof window === 'undefined') return DEFAULT_BAG_DRAFT;
  try {
    const raw = window.sessionStorage.getItem(SHARED_BAG_DRAFT_STORAGE_KEY);
    if (!raw) return DEFAULT_BAG_DRAFT;
    const parsed = JSON.parse(raw) as Partial<BagCheckoutDraft>;
    return {
      couponCode: typeof parsed.couponCode === 'string' ? parsed.couponCode : '',
      paymentMethod: parsed.paymentMethod || 'PIX',
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
    };
  } catch {
    return DEFAULT_BAG_DRAFT;
  }
}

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
  chatbotOpen: boolean;
  openChatbot: () => void;
  closeChatbot: () => void;
  guestBag: BagItem[];
  addToGuestBag: (product: Product, quantity?: number) => AddToBagResult;
  updateGuestBagQty: (productId: string, delta: number) => UpdateBagResult;
  removeFromGuestBag: (productId: string) => UpdateBagResult;
  clearGuestBag: () => void;
  syncBagProducts: (latestProducts: Product[]) => void;
  bagDraft: BagCheckoutDraft;
  setBagDraft: React.Dispatch<React.SetStateAction<BagCheckoutDraft>>;
  clearBagDraft: () => void;
  vitrineBagOpenRequest: boolean;
  requestVitrineBagOpen: () => void;
  consumeVitrineBagOpen: () => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined'
      ? normalizeAppPath(window.location.pathname)
      : '/'
  );
  const [chatbotOpen, setChatbotOpen] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? normalizeAppPath(window.location.pathname) === '/chatbot'
      : false
  );
  const [guestBag, setGuestBag] = useState<BagItem[]>(() => loadPersistedBag());
  const [bagDraft, setBagDraft] = useState<BagCheckoutDraft>(() =>
    loadPersistedDraft()
  );
  const [vitrineBagOpenRequest, setVitrineBagOpenRequest] = useState(false);

  const guestBagRef = useRef<BagItem[]>(guestBag);
  guestBagRef.current = guestBag;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        SHARED_BAG_STORAGE_KEY,
        JSON.stringify(guestBag)
      );
    } catch {
      // Ignore storage write error
    }
  }, [guestBag]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        SHARED_BAG_DRAFT_STORAGE_KEY,
        JSON.stringify(bagDraft)
      );
    } catch {
      // Ignore storage write error
    }
  }, [bagDraft]);

  useEffect(() => {
    const onPopState = () => {
      const next = normalizeAppPath(window.location.pathname);
      setRoute(next);
      setChatbotOpen(next === '/chatbot');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openChatbot = useCallback(() => {
    setChatbotOpen(true);
  }, []);

  const closeChatbot = useCallback(() => {
    setChatbotOpen(false);
    if (typeof window !== 'undefined') {
      const current = normalizeAppPath(window.location.pathname);
      if (current === '/chatbot') {
        window.history.replaceState(null, '', '/');
        setRoute('/');
      }
    }
  }, []);

  const navigate = useCallback(
    (to: AppRoute, options?: { replace?: boolean }) => {
      const normalized = normalizeAppPath(to);
      if (normalized === '/chatbot') {
        setChatbotOpen(true);
        return;
      }
      setChatbotOpen(false);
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

  const addToGuestBag = useCallback(
    (product: Product, requestedQty = 1): AddToBagResult => {
      const safeReq = Math.max(1, Math.floor(Number(requestedQty) || 1));
      const availableStock = Math.max(0, Math.floor(Number(product.stock) || 0));

      if (!product.active || availableStock <= 0) {
        return {
          ok: false,
          addedQuantity: 0,
          newQuantity: 0,
          error: `"${product.name}" está esgotado no momento.`,
        };
      }

      const currentList = guestBagRef.current;
      const existing = currentList.find((i) => i.product.id === product.id);
      const currentQty = existing ? existing.quantity : 0;
      const remaining = Math.max(0, availableStock - currentQty);

      if (remaining <= 0) {
        return {
          ok: false,
          addedQuantity: 0,
          newQuantity: currentQty,
          error: `Você já atingiu o estoque máximo disponível de "${product.name}" (${availableStock} un.).`,
        };
      }

      const addedQuantity = Math.min(safeReq, remaining);
      const newQuantity = currentQty + addedQuantity;

      const nextList = existing
        ? currentList.map((i) =>
            i.product.id === product.id
              ? { product, quantity: newQuantity }
              : i
          )
        : [...currentList, { product, quantity: addedQuantity }];

      guestBagRef.current = nextList;
      setGuestBag(nextList);

      return {
        ok: true,
        addedQuantity,
        newQuantity,
      };
    },
    []
  );

  const updateGuestBagQty = useCallback(
    (productId: string, delta: number): UpdateBagResult => {
      const currentList = guestBagRef.current;
      const existing = currentList.find((i) => i.product.id === productId);
      if (!existing) {
        return {
          ok: false,
          previousQuantity: 0,
          newQuantity: 0,
          error: 'Produto não encontrado na sacola.',
        };
      }

      const maxStock = Math.max(0, Math.floor(Number(existing.product.stock) || 0));
      const nextQty = Math.min(maxStock, Math.max(0, existing.quantity + delta));

      const nextList = currentList
        .map((i) =>
          i.product.id === productId ? { ...i, quantity: nextQty } : i
        )
        .filter((i) => i.quantity > 0);

      guestBagRef.current = nextList;
      setGuestBag(nextList);

      return {
        ok: true,
        previousQuantity: existing.quantity,
        newQuantity: nextQty,
      };
    },
    []
  );

  const removeFromGuestBag = useCallback(
    (productId: string): UpdateBagResult => {
      const currentList = guestBagRef.current;
      const existing = currentList.find((i) => i.product.id === productId);
      if (!existing) {
        return {
          ok: false,
          previousQuantity: 0,
          newQuantity: 0,
          error: 'Produto não está na sacola.',
        };
      }

      const nextList = currentList.filter((i) => i.product.id !== productId);
      guestBagRef.current = nextList;
      setGuestBag(nextList);

      return {
        ok: true,
        previousQuantity: existing.quantity,
        newQuantity: 0,
      };
    },
    []
  );

  const clearGuestBag = useCallback(() => {
    guestBagRef.current = [];
    setGuestBag([]);
  }, []);

  const syncBagProducts = useCallback((latestProducts: Product[]) => {
    if (!Array.isArray(latestProducts) || latestProducts.length === 0) return;
    const byId = new Map(latestProducts.map((p) => [p.id, p]));
    setGuestBag((prev) => {
      let changed = false;
      const next = prev
        .map((item) => {
          const fresh = byId.get(item.product.id);
          if (!fresh || !fresh.active || fresh.stock <= 0) {
            changed = true;
            return null;
          }
          const clampedQty = Math.min(item.quantity, fresh.stock);
          if (
            clampedQty !== item.quantity ||
            fresh.price !== item.product.price ||
            fresh.promoPrice !== item.product.promoPrice ||
            fresh.stock !== item.product.stock ||
            fresh.imageUrl !== item.product.imageUrl ||
            fresh.name !== item.product.name
          ) {
            changed = true;
            return { product: fresh, quantity: clampedQty };
          }
          return item;
        })
        .filter((item): item is BagItem => Boolean(item && item.quantity > 0));
      return changed ? next : prev;
    });
  }, []);

  const clearBagDraft = useCallback(() => {
    setBagDraft(DEFAULT_BAG_DRAFT);
  }, []);

  const requestVitrineBagOpen = useCallback(() => {
    setVitrineBagOpenRequest(true);
  }, []);

  const consumeVitrineBagOpen = useCallback(() => {
    setVitrineBagOpenRequest(false);
  }, []);

  return (
    <RouterContext.Provider
      value={{
        route,
        navigate,
        chatbotOpen,
        openChatbot,
        closeChatbot,
        guestBag,
        addToGuestBag,
        updateGuestBagQty,
        removeFromGuestBag,
        clearGuestBag,
        syncBagProducts,
        bagDraft,
        setBagDraft,
        clearBagDraft,
        vitrineBagOpenRequest,
        requestVitrineBagOpen,
        consumeVitrineBagOpen,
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
