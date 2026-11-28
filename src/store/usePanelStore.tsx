import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  AccountSettings,
  AppNotification,
  Banner,
  BrandConfig,
  BusinessInfo,
  Category,
  ChatTicket,
  Coupon,
  Customer,
  FinancialEntry,
  ModuleId,
  Order,
  OrderStatus,
  PanelState,
  Product,
  Professional,
  StockMovementType,
  TicketStatus,
  VitrineConfig,
} from '../types/panel';
import {
  EMPTY_BUSINESS_INFO,
  normalizeBusinessInfo,
} from '../utils/businessInfo';
import { createId, slugify } from '../utils/formatters';
import { apiRequest } from '../utils/apiClient';
import { useAuth } from './useAuth';

const STORAGE_KEY = 'ps_painel_souza_state_v1';

export const STUDIO_ASSETS = {
  logoEmblem: '/src/assets/images/ps_logo_emblem_1795465994967.jpg',
  vitrineBanner: '/src/assets/images/vitrine_banner_ouro_1795465995308.jpg',
  avatarSouza: '/src/assets/images/avatar_souza_1795465996556.jpg',
  productWatch: '/src/assets/images/vitrine_produto_modelo_1795465997068.jpg',
};

const INITIAL_STATE: PanelState = {
  vitrine: {
    storeName: 'Vitrine Bela Mulher',
    tagline: 'Curadoria exclusiva com acabamento de alto padrão',
    slug: 'vitrine-bela-mulher',
    whatsapp: '',
    instagram: '',
    layoutMode: 'grade',
    showOutOfStock: false,
    enableWhatsappCheckout: true,
    announcementText: '',
    announcementActive: false,
    bannerAutoplay: true,
    bannerDurationMs: 5000,
    bannerTransition: 'fade',
    productCarouselEnabled: true,
    productCarouselTitle: 'Destaques em Movimento',
    productCarouselAutoplay: true,
    productCarouselDurationMs: 4000,
    productCarouselMode: 'all',
    productCarouselItemIds: [],
  },
  banners: [],
  categories: [],
  products: [],
  stockMovements: [],
  customers: [],
  professionals: [],
  orders: [],
  coupons: [],
  financialEntries: [],
  chatTickets: [],
  notifications: [],
  account: {
    ownerName: 'Souza',
    roleTitle: 'Administrador Geral',
    email: 'belamulheroficial.br@gmail.com',
    phone: '',
    avatarUrl: STUDIO_ASSETS.avatarSouza,
    companyDocument: '',
    currency: 'BRL',
    notifyLowStock: true,
    notifyNewOrders: true,
    notifySupportTickets: true,
    twoFactorEnabled: false,
  },
  businessInfo: {
    ...EMPTY_BUSINESS_INFO,
    otherSocials: [],
    links: [],
  },
  brandConfig: {
    appName: 'BELA MULHER',
    appSubtitle: 'Salão & Estética',
    logoUrl: '/src/assets/images/bela_mulher_chatbot_avatar_1795471275640.jpg',
    loginTitle: 'BELA MULHER',
  },
};

function mergePanelState(parsed: Partial<PanelState>): PanelState {
  return {
    ...INITIAL_STATE,
    ...parsed,
    vitrine: { ...INITIAL_STATE.vitrine, ...(parsed.vitrine ?? {}) },
    account: { ...INITIAL_STATE.account, ...(parsed.account ?? {}) },
    businessInfo: normalizeBusinessInfo(parsed.businessInfo),
    brandConfig: {
      appName: 'BELA MULHER',
      appSubtitle: 'Salão & Estética',
      logoUrl: '/src/assets/images/bela_mulher_chatbot_avatar_1795471275640.jpg',
      loginTitle: 'BELA MULHER',
      ...(parsed.brandConfig ?? {}),
    },
  };
}

function hasMeaningfulData(p: PanelState): boolean {
  return (
    p.banners.length > 0 ||
    p.categories.length > 0 ||
    p.products.length > 0 ||
    p.stockMovements.length > 0 ||
    p.customers.length > 0 ||
    p.professionals.length > 0 ||
    p.orders.length > 0 ||
    p.coupons.length > 0 ||
    p.financialEntries.length > 0 ||
    p.chatTickets.length > 0 ||
    p.notifications.length > 0 ||
    p.vitrine.storeName !== INITIAL_STATE.vitrine.storeName
  );
}

function loadInitialState(): PanelState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<PanelState>;
    return mergePanelState(parsed);
  } catch {
    return INITIAL_STATE;
  }
}

interface PanelContextValue {
  state: PanelState;
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  configSection: 'conta' | 'seguranca' | 'temas' | 'abertura' | 'identidade';
  setConfigSection: (section: 'conta' | 'seguranca' | 'temas' | 'abertura' | 'identidade') => void;
  updateBrandConfig: (patch: Partial<BrandConfig>) => void;
  refreshFromServer: () => Promise<void>;
  // Vitrine & Banners
  updateVitrine: (patch: Partial<VitrineConfig>) => void;
  addBanner: (data: Omit<Banner, 'id' | 'createdAt'>) => void;
  updateBanner: (id: string, patch: Partial<Banner>) => void;
  deleteBanner: (id: string) => void;
  // Categories
  addCategory: (data: Omit<Category, 'id' | 'slug' | 'createdAt'> & { slug?: string }) => void;
  updateCategory: (id: string, patch: Partial<Category>) => void;
  deleteCategory: (id: string) => void;
  // Products & Stock
  addProduct: (data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  adjustStock: (productId: string, type: StockMovementType, quantity: number, reason: string) => void;
  // Orders
  createOrder: (
    data: Omit<Order, 'id' | 'code' | 'createdAt' | 'updatedAt'>
  ) => { ok: boolean; message?: string; order?: Order };
  updateOrderStatus: (orderId: string, status: OrderStatus, paymentConfirmed?: boolean) => void;
  deleteOrder: (orderId: string) => void;
  // Customers & Professionals
  addCustomer: (data: Omit<Customer, 'id' | 'createdAt'>) => void;
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;
  addProfessional: (data: Omit<Professional, 'id' | 'createdAt'>) => void;
  updateProfessional: (id: string, patch: Partial<Professional>) => void;
  deleteProfessional: (id: string) => void;
  // Coupons
  addCoupon: (data: Omit<Coupon, 'id' | 'usedCount' | 'createdAt'>) => void;
  updateCoupon: (id: string, patch: Partial<Coupon>) => void;
  deleteCoupon: (id: string) => void;
  // Financial
  addFinancialEntry: (data: Omit<FinancialEntry, 'id' | 'createdAt'>) => void;
  updateFinancialEntry: (id: string, patch: Partial<FinancialEntry>) => void;
  deleteFinancialEntry: (id: string) => void;
  // Chat
  createChatTicket: (data: {
    customerId: string | null;
    customerName: string;
    customerContact: string;
    subject: string;
    channel: ChatTicket['channel'];
    initialMessage: string;
  }) => string;
  sendChatMessage: (
    ticketId: string,
    sender: 'cliente' | 'atendente',
    content: string,
    imageUrl?: string
  ) => void;
  updateTicketStatus: (ticketId: string, status: TicketStatus) => void;
  deleteChatTicket: (ticketId: string) => void;
  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  // Account & Data Management
  updateAccount: (patch: Partial<AccountSettings>) => void;
  setBusinessInfoLocal: (info: BusinessInfo) => void;
  importStateJson: (jsonStr: string) => { ok: boolean; error?: string };
  resetPanelState: () => void;
}

const PanelContext = createContext<PanelContextValue | null>(null);

export function PanelProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [state, setStateRaw] = useState<PanelState>(loadInitialState);
  const [activeModule, setActiveModuleRaw] = useState<ModuleId>('dashboard');
  const [configSection, setConfigSection] = useState<
    'conta' | 'seguranca' | 'temas' | 'abertura' | 'identidade'
  >('conta');

  const hydratedRef = useRef(false);
  const dirtyRef = useRef(false);

  const setState = useCallback((updater: PanelState | ((prev: PanelState) => PanelState)) => {
    dirtyRef.current = true;
    setStateRaw(updater);
  }, []);

  const updateBrandConfig = useCallback(
    (patch: Partial<BrandConfig>) => {
      setState((prev) => {
        const nextBrand = { ...prev.brandConfig, ...patch };
        const nextState = { ...prev, brandConfig: nextBrand };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch {
          // Ignore quota errors
        }
        return nextState;
      });
      // Immediately persist to server dedicated brand endpoint
      void apiRequest('/api/admin/brand', {
        method: 'PUT',
        body: JSON.stringify({ brandConfig: patch }),
      });
    },
    [setState]
  );

  // Sync brandConfig on mount from public API so login/public screens stay updated
  useEffect(() => {
    void apiRequest<{ brandConfig: BrandConfig }>('/api/brand/public').then((res) => {
      if (res.ok && res.data?.brandConfig) {
        const bc = res.data.brandConfig;
        setStateRaw((prev) => {
          if (
            prev.brandConfig.appName === bc.appName &&
            prev.brandConfig.appSubtitle === bc.appSubtitle &&
            prev.brandConfig.logoUrl === bc.logoUrl &&
            prev.brandConfig.loginTitle === bc.loginTitle
          ) {
            return prev;
          }
          const next = {
            ...prev,
            brandConfig: {
              ...prev.brandConfig,
              ...bc,
            },
          };
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore quota errors
          }
          return next;
        });
      }
    });
  }, []);

  const refreshFromServer = useCallback(async () => {
    if (!isAdmin || dirtyRef.current) return;
    const res = await apiRequest<{ panelData: PanelState }>('/api/admin/state');
    if (!res.ok || !res.data?.panelData) return;
    const serverState = mergePanelState(res.data.panelData);

    if (!hydratedRef.current) {
      const localState = loadInitialState();
      if (!hasMeaningfulData(serverState) && hasMeaningfulData(localState)) {
        hydratedRef.current = true;
        await apiRequest('/api/admin/state', {
          method: 'PUT',
          body: JSON.stringify({ panelData: localState }),
        });
        return;
      }
      hydratedRef.current = true;
    }

    if (!dirtyRef.current) {
      setStateRaw(serverState);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) {
      hydratedRef.current = false;
      return;
    }
    void refreshFromServer();
    const timer = window.setInterval(() => {
      void refreshFromServer();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isAdmin, refreshFromServer]);

  // Keep panel account avatar/name/email synchronized with canonical authenticated admin user
  useEffect(() => {
    if (!isAdmin || !user) return;
    setStateRaw((prev) => {
      const nextAvatar = user.avatarUrl || prev.account.avatarUrl;
      const nextName = user.name || prev.account.ownerName;
      const nextEmail = user.email || prev.account.email;
      if (
        prev.account.avatarUrl === nextAvatar &&
        prev.account.ownerName === nextName &&
        prev.account.email === nextEmail
      ) {
        return prev;
      }
      return {
        ...prev,
        account: {
          ...prev.account,
          avatarUrl: nextAvatar,
          ownerName: nextName,
          email: nextEmail,
        },
      };
    });
  }, [isAdmin, user]);

  const setActiveModule = useCallback(
    (module: ModuleId) => {
      setActiveModuleRaw(module);
      void refreshFromServer();
    },
    [refreshFromServer]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
    if (!isAdmin || !hydratedRef.current || !dirtyRef.current) return;

    const handle = window.setTimeout(async () => {
      dirtyRef.current = false;
      await apiRequest('/api/admin/state', {
        method: 'PUT',
        body: JSON.stringify({ panelData: state }),
      });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [state, isAdmin]);

  const pushNotification = useCallback(
    (
      draft: PanelState,
      notif: Omit<AppNotification, 'id' | 'read' | 'createdAt'>
    ): AppNotification[] => {
      const entry: AppNotification = {
        ...notif,
        id: createId('notif'),
        read: false,
        createdAt: new Date().toISOString(),
      };
      return [entry, ...draft.notifications].slice(0, 100);
    },
    []
  );

  const updateVitrine = useCallback((patch: Partial<VitrineConfig>) => {
    setState((prev) => ({
      ...prev,
      vitrine: { ...prev.vitrine, ...patch },
    }));
  }, []);

  const addBanner = useCallback((data: Omit<Banner, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      banners: [
        ...prev.banners,
        {
          ...data,
          id: createId('ban'),
          createdAt: new Date().toISOString(),
        },
      ],
    }));
  }, []);

  const updateBanner = useCallback((id: string, patch: Partial<Banner>) => {
    setState((prev) => ({
      ...prev,
      banners: prev.banners.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }, []);

  const deleteBanner = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      banners: prev.banners.filter((b) => b.id !== id),
    }));
  }, []);

  const addCategory = useCallback(
    (data: Omit<Category, 'id' | 'slug' | 'createdAt'> & { slug?: string }) => {
      setState((prev) => ({
        ...prev,
        categories: [
          ...prev.categories,
          {
            ...data,
            id: createId('cat'),
            slug: data.slug?.trim() ? slugify(data.slug) : slugify(data.name),
            createdAt: new Date().toISOString(),
          },
        ],
      }));
    },
    []
  );

  const updateCategory = useCallback((id: string, patch: Partial<Category>) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === id
          ? {
              ...c,
              ...patch,
              slug: patch.name && !patch.slug ? slugify(patch.name) : patch.slug ?? c.slug,
            }
          : c
      ),
    }));
  }, []);

  const deleteCategory = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
      products: prev.products.map((p) => (p.categoryId === id ? { ...p, categoryId: '' } : p)),
    }));
  }, []);

  const addProduct = useCallback(
    (data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newProd: Product = {
        ...data,
        id: createId('prod'),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => {
        const next: PanelState = {
          ...prev,
          products: [newProd, ...prev.products],
        };
        if (newProd.stock > 0) {
          next.stockMovements = [
            {
              id: createId('stk'),
              productId: newProd.id,
              productName: newProd.name,
              type: 'entrada',
              quantity: newProd.stock,
              previousStock: 0,
              newStock: newProd.stock,
              reason: 'Cadastro inicial de produto',
              createdAt: now,
            },
            ...prev.stockMovements,
          ];
        }
        if (prev.account.notifyLowStock && newProd.stock <= newProd.minStock) {
          next.notifications = pushNotification(next, {
            title: `Estoque baixo: ${newProd.name}`,
            description: `Quantidade atual (${newProd.stock}) atingiu ou ficou abaixo do mínimo (${newProd.minStock}).`,
            category: 'Estoque',
            targetModule: 'categorias-estoque',
          });
        }
        return next;
      });
    },
    [pushNotification]
  );

  const updateProduct = useCallback((id: string, patch: Partial<Product>) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now } : p)),
    }));
  }, []);

  const deleteProduct = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  }, []);

  const adjustStock = useCallback(
    (productId: string, type: StockMovementType, quantity: number, reason: string) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const product = prev.products.find((p) => p.id === productId);
        if (!product) return prev;
        const previousStock = product.stock;
        let newStock = previousStock;
        if (type === 'entrada') newStock = previousStock + Math.max(0, quantity);
        else if (type === 'saida') newStock = Math.max(0, previousStock - Math.max(0, quantity));
        else newStock = Math.max(0, quantity);

        const next: PanelState = {
          ...prev,
          products: prev.products.map((p) =>
            p.id === productId ? { ...p, stock: newStock, updatedAt: now } : p
          ),
          stockMovements: [
            {
              id: createId('stk'),
              productId: product.id,
              productName: product.name,
              type,
              quantity: Math.abs(type === 'ajuste' ? newStock - previousStock : quantity),
              previousStock,
              newStock,
              reason: reason.trim() || 'Ajuste manual de estoque',
              createdAt: now,
            },
            ...prev.stockMovements,
          ],
        };

        if (prev.account.notifyLowStock && newStock <= product.minStock) {
          next.notifications = pushNotification(next, {
            title: `Alerta de estoque: ${product.name}`,
            description: `Saldo atualizado para ${newStock} un. (mínimo configurado: ${product.minStock} un.).`,
            category: 'Estoque',
            targetModule: 'categorias-estoque',
          });
        }
        return next;
      });
    },
    [pushNotification]
  );

  const createOrder = useCallback(
    (data: Omit<Order, 'id' | 'code' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const maxNum = state.orders.reduce((max, o) => {
        const match = /^PS-(\d+)$/.exec(o.code);
        return match ? Math.max(max, Number(match[1])) : max;
      }, 0);
      const code = `PS-${String(maxNum + 1).padStart(4, '0')}`;
      const newOrder: Order = {
        ...data,
        id: createId('ord'),
        code,
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => {
        const isCancelled = newOrder.status === 'Cancelado';
        const updatedProducts = [...prev.products];
        const newMovements = [...prev.stockMovements];
        let nextNotifications = [...prev.notifications];

        if (!isCancelled) {
          for (const item of newOrder.items) {
            const prodIndex = updatedProducts.findIndex((p) => p.id === item.productId);
            if (prodIndex !== -1) {
              const prod = updatedProducts[prodIndex];
              const prevQty = prod.stock;
              const nextQty = Math.max(0, prevQty - item.quantity);
              updatedProducts[prodIndex] = { ...prod, stock: nextQty, updatedAt: now };
              newMovements.unshift({
                id: createId('stk'),
                productId: prod.id,
                productName: prod.name,
                type: 'saida',
                quantity: item.quantity,
                previousStock: prevQty,
                newStock: nextQty,
                reason: `Venda ${code}`,
                createdAt: now,
              });
              if (prev.account.notifyLowStock && nextQty <= prod.minStock) {
                nextNotifications = [
                  {
                    id: createId('notif'),
                    title: `Estoque baixo após venda: ${prod.name}`,
                    description: `Restam ${nextQty} un. no estoque após o pedido ${code}.`,
                    category: 'Estoque',
                    targetModule: 'categorias-estoque',
                    read: false,
                    createdAt: now,
                  },
                  ...nextNotifications,
                ];
              }
            }
          }
        }

        const updatedCoupons =
          !isCancelled && newOrder.couponCode
            ? prev.coupons.map((c) =>
                c.code.toUpperCase() === newOrder.couponCode?.toUpperCase()
                  ? { ...c, usedCount: c.usedCount + 1 }
                  : c
              )
            : prev.coupons;

        const nextFinancial = [...prev.financialEntries];
        if (newOrder.paymentConfirmed && !isCancelled) {
          nextFinancial.unshift({
            id: createId('fin'),
            type: 'entrada',
            category: 'Venda Vitrine',
            description: `Recebimento pedido ${code} · ${newOrder.customerName}`,
            amount: newOrder.total,
            paymentMethod: newOrder.paymentMethod,
            status: 'Pago',
            date: now.slice(0, 10),
            orderId: newOrder.id,
            createdAt: now,
          });
        }

        if (prev.account.notifyNewOrders) {
          nextNotifications = [
            {
              id: createId('notif'),
              title: `Novo pedido registrado: ${code}`,
              description: `${newOrder.customerName} · ${newOrder.items.length} item(ns) · R$ ${newOrder.total.toFixed(2).replace('.', ',')}`,
              category: 'Pedidos',
              targetModule: 'pedidos',
              read: false,
              createdAt: now,
            },
            ...nextNotifications,
          ];
        }

        return {
          ...prev,
          products: updatedProducts,
          stockMovements: newMovements,
          coupons: updatedCoupons,
          orders: [newOrder, ...prev.orders],
          financialEntries: nextFinancial,
          notifications: nextNotifications.slice(0, 100),
        };
      });

      return { ok: true, order: newOrder };
    },
    [state.orders]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus, paymentConfirmed?: boolean) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const existing = prev.orders.find((o) => o.id === orderId);
        if (!existing) return prev;
        const confirmed = paymentConfirmed ?? existing.paymentConfirmed;

        const wasCancelled = existing.status === 'Cancelado';
        const willBeCancelled = status === 'Cancelado';

        let updatedProducts = [...prev.products];
        const newMovements = [...prev.stockMovements];
        let updatedCoupons = prev.coupons;

        if (!wasCancelled && willBeCancelled) {
          for (const item of existing.items) {
            const idx = updatedProducts.findIndex((p) => p.id === item.productId);
            if (idx !== -1) {
              const prod = updatedProducts[idx];
              const prevQty = prod.stock;
              const nextQty = prevQty + item.quantity;
              updatedProducts[idx] = { ...prod, stock: nextQty, updatedAt: now };
              newMovements.unshift({
                id: createId('stk'),
                productId: prod.id,
                productName: prod.name,
                type: 'entrada',
                quantity: item.quantity,
                previousStock: prevQty,
                newStock: nextQty,
                reason: `Estorno cancelamento ${existing.code}`,
                createdAt: now,
              });
            }
          }
          if (existing.couponCode) {
            updatedCoupons = prev.coupons.map((c) =>
              c.code.toUpperCase() === existing.couponCode?.toUpperCase()
                ? { ...c, usedCount: Math.max(0, c.usedCount - 1) }
                : c
            );
          }
        } else if (wasCancelled && !willBeCancelled) {
          for (const item of existing.items) {
            const idx = updatedProducts.findIndex((p) => p.id === item.productId);
            if (idx !== -1) {
              const prod = updatedProducts[idx];
              const prevQty = prod.stock;
              const nextQty = Math.max(0, prevQty - item.quantity);
              updatedProducts[idx] = { ...prod, stock: nextQty, updatedAt: now };
              newMovements.unshift({
                id: createId('stk'),
                productId: prod.id,
                productName: prod.name,
                type: 'saida',
                quantity: item.quantity,
                previousStock: prevQty,
                newStock: nextQty,
                reason: `Reativação pedido ${existing.code}`,
                createdAt: now,
              });
            }
          }
          if (existing.couponCode) {
            updatedCoupons = prev.coupons.map((c) =>
              c.code.toUpperCase() === existing.couponCode?.toUpperCase()
                ? { ...c, usedCount: c.usedCount + 1 }
                : c
            );
          }
        }

        let nextFinancial = [...prev.financialEntries];
        const hasLinkedEntry = nextFinancial.some((f) => f.orderId === orderId);

        if (confirmed && !willBeCancelled && !hasLinkedEntry) {
          nextFinancial.unshift({
            id: createId('fin'),
            type: 'entrada',
            category: 'Venda Vitrine',
            description: `Recebimento pedido ${existing.code} · ${existing.customerName}`,
            amount: existing.total,
            paymentMethod: existing.paymentMethod,
            status: 'Pago',
            date: now.slice(0, 10),
            orderId: existing.id,
            createdAt: now,
          });
        } else if (willBeCancelled && hasLinkedEntry) {
          nextFinancial = nextFinancial.filter((f) => f.orderId !== orderId);
        }

        return {
          ...prev,
          products: updatedProducts,
          stockMovements: newMovements,
          coupons: updatedCoupons,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? { ...o, status, paymentConfirmed: confirmed, updatedAt: now }
              : o
          ),
          financialEntries: nextFinancial,
        };
      });
    },
    []
  );

  const deleteOrder = useCallback((orderId: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.filter((o) => o.id !== orderId),
      financialEntries: prev.financialEntries.filter((f) => f.orderId !== orderId),
    }));
  }, []);

  const addCustomer = useCallback((data: Omit<Customer, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      customers: [
        { ...data, id: createId('cli'), createdAt: new Date().toISOString() },
        ...prev.customers,
      ],
    }));
  }, []);

  const updateCustomer = useCallback((id: string, patch: Partial<Customer>) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  }, []);

  const deleteCustomer = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== id),
    }));
  }, []);

  const addProfessional = useCallback((data: Omit<Professional, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      professionals: [
        { ...data, id: createId('pro'), createdAt: new Date().toISOString() },
        ...prev.professionals,
      ],
    }));
  }, []);

  const updateProfessional = useCallback((id: string, patch: Partial<Professional>) => {
    setState((prev) => ({
      ...prev,
      professionals: prev.professionals.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const deleteProfessional = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      professionals: prev.professionals.filter((p) => p.id !== id),
    }));
  }, []);

  const addCoupon = useCallback((data: Omit<Coupon, 'id' | 'usedCount' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      coupons: [
        {
          ...data,
          code: data.code.trim().toUpperCase(),
          id: createId('cup'),
          usedCount: 0,
          createdAt: new Date().toISOString(),
        },
        ...prev.coupons,
      ],
    }));
  }, []);

  const updateCoupon = useCallback((id: string, patch: Partial<Coupon>) => {
    setState((prev) => ({
      ...prev,
      coupons: prev.coupons.map((c) =>
        c.id === id
          ? { ...c, ...patch, code: patch.code ? patch.code.trim().toUpperCase() : c.code }
          : c
      ),
    }));
  }, []);

  const deleteCoupon = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      coupons: prev.coupons.filter((c) => c.id !== id),
    }));
  }, []);

  const addFinancialEntry = useCallback((data: Omit<FinancialEntry, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      financialEntries: [
        { ...data, id: createId('fin'), createdAt: new Date().toISOString() },
        ...prev.financialEntries,
      ],
    }));
  }, []);

  const updateFinancialEntry = useCallback((id: string, patch: Partial<FinancialEntry>) => {
    setState((prev) => ({
      ...prev,
      financialEntries: prev.financialEntries.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }, []);

  const deleteFinancialEntry = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      financialEntries: prev.financialEntries.filter((f) => f.id !== id),
    }));
  }, []);

  const createChatTicket = useCallback(
    (data: {
      customerId: string | null;
      customerName: string;
      customerContact: string;
      subject: string;
      channel: ChatTicket['channel'];
      initialMessage: string;
    }): string => {
      const now = new Date().toISOString();
      const ticketId = createId('tkt');
      setState((prev) => {
        const maxProtocol = prev.chatTickets.reduce((max, t) => {
          const match = /^ATD-(\d+)$/.exec(t.protocol);
          return match ? Math.max(max, Number(match[1])) : max;
        }, 0);
        const protocol = `ATD-${String(maxProtocol + 1).padStart(4, '0')}`;
        const ticket: ChatTicket = {
          id: ticketId,
          protocol,
          customerId: data.customerId,
          customerName: data.customerName,
          customerContact: data.customerContact,
          subject: data.subject,
          channel: data.channel,
          status: 'Aberto',
          messages: data.initialMessage.trim()
            ? [
                {
                  id: createId('msg'),
                  sender: 'cliente',
                  senderName: data.customerName,
                  content: data.initialMessage.trim(),
                  createdAt: now,
                },
              ]
            : [],
          createdAt: now,
          updatedAt: now,
        };
        const next: PanelState = {
          ...prev,
          chatTickets: [ticket, ...prev.chatTickets],
        };
        if (prev.account.notifySupportTickets) {
          next.notifications = pushNotification(next, {
            title: `Novo atendimento ${protocol}`,
            description: `${data.customerName} · ${data.subject}`,
            category: 'Atendimento',
            targetModule: 'chat',
          });
        }
        return next;
      });
      return ticketId;
    },
    [pushNotification]
  );

  const sendChatMessage = useCallback(
    (
      ticketId: string,
      sender: 'cliente' | 'atendente',
      content: string,
      imageUrl?: string
    ) => {
      const trimmed = content.trim();
      const cleanImage = (imageUrl || '').trim();
      if (!trimmed && !cleanImage) return;
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        chatTickets: prev.chatTickets.map((t) => {
          if (t.id !== ticketId) return t;
          return {
            ...t,
            status: sender === 'atendente' && t.status === 'Aberto' ? 'Em atendimento' : t.status,
            updatedAt: now,
            messages: [
              ...t.messages,
              {
                id: createId('msg'),
                sender,
                senderName: sender === 'atendente' ? prev.account.ownerName : t.customerName,
                content: trimmed,
                imageUrl: cleanImage || undefined,
                createdAt: now,
              },
            ],
          };
        }),
      }));
    },
    []
  );

  const updateTicketStatus = useCallback((ticketId: string, status: TicketStatus) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      chatTickets: prev.chatTickets.map((t) =>
        t.id === ticketId ? { ...t, status, updatedAt: now } : t
      ),
    }));
  }, []);

  const deleteChatTicket = useCallback((ticketId: string) => {
    setState((prev) => ({
      ...prev,
      chatTickets: prev.chatTickets.filter((t) => t.id !== ticketId),
    }));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const clearNotifications = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: [],
    }));
  }, []);

  const updateAccount = useCallback((patch: Partial<AccountSettings>) => {
    setState((prev) => ({
      ...prev,
      account: { ...prev.account, ...patch },
    }));
  }, []);

  const setBusinessInfoLocal = useCallback((info: BusinessInfo) => {
    const normalized = normalizeBusinessInfo(info);
    setStateRaw((prev) => ({
      ...prev,
      businessInfo: normalized,
    }));
  }, []);

  const importStateJson = useCallback((jsonStr: string) => {
    try {
      const parsed = JSON.parse(jsonStr) as Partial<PanelState>;
      if (!parsed || typeof parsed !== 'object' || !parsed.vitrine || !parsed.account) {
        return { ok: false, error: 'Arquivo JSON inválido para o aplicativo.' };
      }
      setState({
        ...INITIAL_STATE,
        ...parsed,
        vitrine: { ...INITIAL_STATE.vitrine, ...parsed.vitrine },
        account: { ...INITIAL_STATE.account, ...parsed.account },
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Não foi possível ler o arquivo JSON informado.' };
    }
  }, []);

  const resetPanelState = useCallback(() => {
    setState(INITIAL_STATE);
    localStorage.removeItem(STORAGE_KEY);
  }, [setState]);

  return (
    <PanelContext.Provider
      value={{
        state,
        activeModule,
        setActiveModule,
        configSection,
        setConfigSection,
        updateBrandConfig,
        refreshFromServer,
        updateVitrine,
        addBanner,
        updateBanner,
        deleteBanner,
        addCategory,
        updateCategory,
        deleteCategory,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
        createOrder,
        updateOrderStatus,
        deleteOrder,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        addProfessional,
        updateProfessional,
        deleteProfessional,
        addCoupon,
        updateCoupon,
        deleteCoupon,
        addFinancialEntry,
        updateFinancialEntry,
        deleteFinancialEntry,
        createChatTicket,
        sendChatMessage,
        updateTicketStatus,
        deleteChatTicket,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotifications,
        updateAccount,
        setBusinessInfoLocal,
        importStateJson,
        resetPanelState,
      }}
    >
      {children}
    </PanelContext.Provider>
  );
}

const NOOP = () => {};
const FALLBACK_PANEL_CONTEXT: PanelContextValue = {
  state: INITIAL_STATE,
  activeModule: 'dashboard',
  setActiveModule: NOOP,
  configSection: 'conta',
  setConfigSection: NOOP,
  updateBrandConfig: NOOP,
  refreshFromServer: async () => {},
  updateVitrine: NOOP,
  addBanner: NOOP,
  updateBanner: NOOP,
  deleteBanner: NOOP,
  addCategory: NOOP,
  updateCategory: NOOP,
  deleteCategory: NOOP,
  addProduct: NOOP,
  updateProduct: NOOP,
  deleteProduct: NOOP,
  adjustStock: NOOP,
  createOrder: () => ({ ok: false, message: 'Contexto não inicializado' }),
  updateOrderStatus: NOOP,
  deleteOrder: NOOP,
  addCustomer: NOOP,
  updateCustomer: NOOP,
  deleteCustomer: NOOP,
  addProfessional: NOOP,
  updateProfessional: NOOP,
  deleteProfessional: NOOP,
  addCoupon: NOOP,
  updateCoupon: NOOP,
  deleteCoupon: NOOP,
  addFinancialEntry: NOOP,
  updateFinancialEntry: NOOP,
  deleteFinancialEntry: NOOP,
  createChatTicket: () => '',
  sendChatMessage: NOOP,
  updateTicketStatus: NOOP,
  deleteChatTicket: NOOP,
  markNotificationRead: NOOP,
  markAllNotificationsRead: NOOP,
  clearNotifications: NOOP,
  updateAccount: NOOP,
  setBusinessInfoLocal: NOOP,
  importStateJson: () => ({ ok: false, error: 'Contexto não inicializado' }),
  resetPanelState: NOOP,
};

export function usePanelStore(): PanelContextValue {
  const ctx = useContext(PanelContext);
  return ctx || FALLBACK_PANEL_CONTEXT;
}
