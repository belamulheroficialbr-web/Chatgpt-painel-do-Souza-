import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Menu,
  MessageSquare,
  Package,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../store/useAuth';
import { useRouter } from '../store/useRouter';
import { STUDIO_ASSETS, usePanelStore } from '../store/usePanelStore';
import { useOverlayDismiss } from '../hooks/useOverlayDismiss';
import { Banner, Category, Order, PaymentMethod, Product, VitrineConfig } from '../types/panel';
import { apiRequest } from '../utils/apiClient';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';
import { uploadToStorage } from '../utils/storageUpload';
import { CompactBag, BagItem } from '../components/storefront/CompactBag';
import { IntegratedChatView } from '../components/shared/IntegratedChatView';
import { PortalAccountSettings } from '../components/shared/PortalAccountSettings';
import { ProfileAvatar3D } from '../components/shared/ProfileAvatar3D';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { ResilientImage } from '../components/ui/ResilientImage';
import {
  INITIAL_UPLOAD_STATUS,
  UploadStatusBanner,
  UploadStatusState,
} from '../components/ui/UploadStatusBanner';
import { VitrineShowcaseContent } from '../components/vitrine/VitrineShowcaseContent';

type ClientTab =
  | 'vitrine'
  | 'agenda'
  | 'pedidos'
  | 'galeria'
  | 'chat'
  | 'notificacoes'
  | 'configuracoes';

interface StorefrontResp {
  vitrine: VitrineConfig;
  banners: Banner[];
  categories: Category[];
  products: Product[];
  professionals: {
    id: string;
    name: string;
    username: string;
    specialties: string;
    avatarUrl: string;
  }[];
}

interface Appointment {
  id: string;
  code: string;
  clientId: string;
  clientName: string;
  professionalId: string;
  professionalName: string;
  serviceTitle: string;
  notes: string;
  procedureSummary: string;
  date: string;
  time: string;
  status: 'Agendado' | 'Confirmado' | 'Concluido' | 'Cancelado';
}

interface GalleryItem {
  id: string;
  title: string;
  category: string;
  imageUrl: string;
  createdAt: string;
}

interface UserNotif {
  id: string;
  title: string;
  description: string;
  category: string;
  read: boolean;
  createdAt: string;
}

export function ClientPortal() {
  const { user } = useAuth();
  const { state } = usePanelStore();
  const { guestBag, clearGuestBag } = useRouter();
  const [activeTab, setActiveTab] = useState<ClientTab>('vitrine');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [storefront, setStorefront] = useState<StorefrontResp | null>(null);
  const [addedProductId, setAddedProductId] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [notifications, setNotifications] = useState<UserNotif[]>([]);

  // Compact Bag
  const [bagOpen, setBagOpen] = useState(false);
  const [bagItems, setBagItems] = useState<BagItem[]>([]);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);

  useOverlayDismiss({
    open: mobileOpen,
    onDismiss: () => setMobileOpen(false),
    containerRef: mobileDrawerRef,
    lockScroll: true,
  });

  useEffect(() => {
    if (guestBag.length > 0) {
      setBagItems((prev) => {
        const merged = [...prev];
        for (const item of guestBag) {
          const idx = merged.findIndex((m) => m.product.id === item.product.id);
          if (idx !== -1) {
            merged[idx] = {
              ...merged[idx],
              quantity: merged[idx].quantity + item.quantity,
            };
          } else {
            merged.push(item);
          }
        }
        return merged;
      });
      setBagOpen(true);
      clearGuestBag();
    }
  }, [guestBag, clearGuestBag]);

  // Modals & Confirmations
  const [apptModalOpen, setApptModalOpen] = useState(false);
  const [apptForm, setApptForm] = useState({
    professionalId: '',
    serviceTitle: '',
    date: new Date().toISOString().slice(0, 10),
    time: '14:00',
    notes: '',
  });
  const [cancelApptId, setCancelApptId] = useState<string | null>(null);

  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [galleryForm, setGalleryForm] = useState({
    title: '',
    category: 'Referência',
    imageUrl: '',
  });
  const [deletePhotoId, setDeletePhotoId] = useState<string | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [galleryUpload, setGalleryUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );

  const loadAll = useCallback(async () => {
    const [sfRes, ordRes, apptRes, galRes, notifRes] = await Promise.all([
      apiRequest<StorefrontResp>('/api/storefront'),
      apiRequest<{ orders: Order[] }>('/api/client/orders'),
      apiRequest<{ appointments: Appointment[] }>('/api/appointments'),
      apiRequest<{ items: GalleryItem[] }>('/api/gallery'),
      apiRequest<{ notifications: UserNotif[] }>('/api/notifications'),
    ]);

    if (sfRes.ok && sfRes.data) setStorefront(sfRes.data);
    if (ordRes.ok && ordRes.data) setOrders(ordRes.data.orders);
    if (apptRes.ok && apptRes.data) setAppointments(apptRes.data.appointments);
    if (galRes.ok && galRes.data) setGallery(galRes.data.items);
    if (notifRes.ok && notifRes.data) setNotifications(notifRes.data.notifications);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const addToBag = (product: Product) => {
    setBagItems((prev) => {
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
    setBagOpen(true);
  };

  const updateBagQty = (productId: string, delta: number) => {
    setBagItems((prev) =>
      prev
        .map((i) =>
          i.product.id === productId
            ? { ...i, quantity: Math.max(0, i.quantity + delta) }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const removeBagItem = (productId: string) => {
    setBagItems((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const handleCheckout = async (payload: {
    couponCode: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => {
    const res = await apiRequest<{ order: Order }>('/api/client/orders', {
      method: 'POST',
      body: JSON.stringify({
        items: bagItems.map((b) => ({
          productId: b.product.id,
          quantity: b.quantity,
        })),
        ...payload,
      }),
    });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    setBagItems([]);
    await loadAll();
    setActiveTab('pedidos');
    return { ok: true };
  };

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modalBusy) return;
    setModalBusy(true);
    const res = await apiRequest<{ appointment: Appointment }>(
      '/api/appointments',
      {
        method: 'POST',
        body: JSON.stringify(apptForm),
      }
    );
    setModalBusy(false);
    if (res.ok && res.data) {
      setAppointments((prev) => [res.data!.appointment, ...prev]);
      setApptModalOpen(false);
      setApptForm({
        professionalId: '',
        serviceTitle: '',
        date: new Date().toISOString().slice(0, 10),
        time: '14:00',
        notes: '',
      });
    }
  };

  const handleCancelAppointment = async () => {
    if (!cancelApptId || modalBusy) return;
    setModalBusy(true);
    const res = await apiRequest<{ appointment: Appointment }>(
      `/api/appointments/${cancelApptId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Cancelado' }),
      }
    );
    setModalBusy(false);
    if (res.ok && res.data) {
      setAppointments((prev) =>
        prev.map((a) => (a.id === cancelApptId ? res.data!.appointment : a))
      );
    }
    setCancelApptId(null);
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setGalleryUpload({
      status: 'uploading',
      progress: 5,
      message: `Enviando "${file.name}" para sua pasta privada...`,
    });

    const res = await uploadToStorage({
      bucket: 'user-uploads',
      file,
      folder: 'gallery',
      allowVideo: false,
      onProgress: (progress) =>
        setGalleryUpload((prev) => ({
          ...prev,
          progress,
        })),
    });

    if (!res.ok || !res.url) {
      setGalleryUpload({
        status: 'error',
        progress: 0,
        message: res.error || 'Não foi possível enviar a foto.',
      });
      return;
    }

    setGalleryForm((prev) => ({ ...prev, imageUrl: res.url! }));
    setGalleryUpload({
      status: 'success',
      progress: 100,
      message: 'Foto privada enviada com URL assinada. Clique em "Salvar Foto" para finalizar.',
    });
  };

  const handleSavePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modalBusy || galleryUpload.status === 'uploading') return;
    setModalBusy(true);
    const res = await apiRequest<{ item: GalleryItem }>('/api/gallery', {
      method: 'POST',
      body: JSON.stringify(galleryForm),
    });
    setModalBusy(false);
    if (res.ok && res.data) {
      setGallery((prev) => [res.data!.item, ...prev]);
      setGalleryModalOpen(false);
      setGalleryForm({ title: '', category: 'Referência', imageUrl: '' });
      setGalleryUpload(INITIAL_UPLOAD_STATUS);
    }
  };

  const handleDeletePhoto = async () => {
    if (!deletePhotoId || modalBusy) return;
    setModalBusy(true);
    const res = await apiRequest(`/api/gallery/${deletePhotoId}`, {
      method: 'DELETE',
    });
    setModalBusy(false);
    if (res.ok) {
      setGallery((prev) => prev.filter((g) => g.id !== deletePhotoId));
    }
    setDeletePhotoId(null);
  };

  const markNotifRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllNotifsRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const totalBagCount = bagItems.reduce((acc, i) => acc + i.quantity, 0);

  const navItems: { id: ClientTab; label: string; icon: typeof Store; badge?: number }[] = [
    { id: 'vitrine', label: 'Vitrine Digital', icon: Store },
    { id: 'agenda', label: 'Agenda & Procedimentos', icon: Calendar },
    { id: 'pedidos', label: 'Meus Pedidos', icon: Package },
    { id: 'galeria', label: 'Minha Galeria', icon: ImageIcon },
    { id: 'chat', label: 'Chat Integrado', icon: MessageSquare },
    { id: 'notificacoes', label: 'Notificações', icon: Bell, badge: unreadNotifs },
    { id: 'configuracoes', label: 'Meu Perfil & Conta', icon: Settings },
  ];

  const upcomingAppointments = appointments.filter(
    (a) => a.status !== 'Concluido'
  );
  const completedProcedures = appointments.filter(
    (a) => a.status === 'Concluido'
  );

  const renderSidebar = (isMobile: boolean) => {
    const compact = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full bg-[#090B0F] border-r border-[#D4AF37]/16 select-none">
        <div
          className={`flex items-center ${
            compact ? 'justify-center px-3' : 'justify-between px-5'
          } h-[72px] border-b border-[#D4AF37]/14 shrink-0`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <ProfileAvatar3D
              src={user?.avatarUrl}
              fallbackUrl={STUDIO_ASSETS.logoEmblem}
              name={user?.name || 'Cliente'}
              role="cliente"
              size="sm"
              shape="rounded"
            />
            {!compact && (
              <div className="min-w-0">
                <div className="font-display font-bold text-sm ps-gold-text truncate">
                  {state.brandConfig.appName} · Área do Cliente
                </div>
                <div className="text-xs text-[#8D877D] truncate">
                  @{user?.username}
                </div>
              </div>
            )}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar menu"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/5"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            !compact && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="p-1.5 rounded-lg text-[#8D877D] hover:text-[#E6C567]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileOpen(false);
                }}
                title={compact ? item.label : undefined}
                className={`w-full flex items-center ${
                  compact ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#D4AF37]/18 to-transparent text-[#F8E49D] border border-[#D4AF37]/35'
                    : 'text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      active ? 'text-[#E6C567]' : 'text-[#8D877D]'
                    }`}
                  />
                  {!compact && <span className="truncate">{item.label}</span>}
                </span>
                {!compact && item.badge && item.badge > 0 ? (
                  <span className="font-mono text-xs text-[#E6C567] tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#D4AF37]/14">
          {!isMobile && compact ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="w-full flex justify-center py-2.5 rounded-xl text-[#A8A296] hover:text-[#E6C567]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActiveTab('configuracoes');
                setMobileOpen(false);
              }}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.04] text-left"
            >
              <ProfileAvatar3D
                src={user?.avatarUrl}
                name={user?.name || 'Cliente'}
                role="cliente"
                size="sm"
                shape="circle"
                status="online"
              />
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#F4EFE6] truncate">
                  {user?.name}
                </div>
                <div className="text-xs text-[#8D877D] truncate">Cliente</div>
              </div>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#060709] text-[#F4EFE6] flex relative overflow-x-hidden">
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[78px]' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebar(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs" />
          <div
            ref={mobileDrawerRef}
            onPointerDown={(e) => e.stopPropagation()}
            className="relative w-[280px] max-w-[85vw] h-full z-10"
          >
            {renderSidebar(true)}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-[72px] bg-[#080A0E]/90 backdrop-blur-md border-b border-[#D4AF37]/14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                setBagOpen(false);
                setMobileOpen(true);
              }}
              aria-label="Abrir menu"
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl ps-outline-button shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-[#8D877D] truncate">
                {storefront?.vitrine.storeName || 'Vitrine Bela Mulher'} · Portal do Cliente
              </div>
              <h1 className="font-display text-lg font-semibold text-[#F4EFE6] truncate">
                {navItems.find((i) => i.id === activeTab)?.label}
              </h1>
            </div>
          </div>

          <div className="relative flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                setMobileOpen(false);
                setBagOpen((o) => !o);
              }}
              aria-expanded={bagOpen}
              className="ps-gold-button relative min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Sacola ({totalBagCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('configuracoes')}
              aria-label="Meu perfil e configurações"
              title={user?.name || 'Minha conta'}
              className="hidden sm:inline-flex items-center gap-2 p-1 pr-2.5 rounded-xl ps-outline-button"
            >
              <ProfileAvatar3D
                src={user?.avatarUrl}
                name={user?.name}
                role="cliente"
                size="xs"
                shape="circle"
                status="online"
              />
              <span className="text-xs font-medium text-[#F4EFE6] max-w-[96px] truncate hidden md:inline">
                {user?.name?.split(' ')[0] || 'Conta'}
              </span>
            </button>

            <CompactBag
              open={bagOpen}
              onClose={() => setBagOpen(false)}
              items={bagItems}
              onUpdateQty={updateBagQty}
              onRemoveItem={removeBagItem}
              onCheckout={handleCheckout}
              placement="anchored"
            />
          </div>
        </header>

        <main
          className={
            activeTab === 'chat'
              ? 'flex-1 flex flex-col min-h-0 p-2 sm:p-4 lg:p-5 h-[calc(100dvh-72px)] max-w-[1600px] w-full mx-auto'
              : 'flex-1 p-4 sm:p-6 lg:p-8 max-w-[1520px] w-full mx-auto space-y-6'
          }
        >
          {/* Personalized Client Banner Header (hidden in chat mode for full messenger height) */}
          {activeTab !== 'chat' && (
            <section className="ps-surface rounded-2xl overflow-hidden">
              <div className="relative h-32 sm:h-40 bg-[#090B0F]">
                <ResilientImage
                  src={user?.bannerUrl || STUDIO_ASSETS.vitrineBanner}
                  alt="Banner pessoal"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F14] via-black/45 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ProfileAvatar3D
                      src={user?.avatarUrl}
                      name={user?.name || 'Cliente'}
                      role="cliente"
                      size="lg"
                      shape="rounded"
                      status="online"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-semibold text-[#F4EFE6] truncate">
                        Olá, {user?.name}
                      </h2>
                      <p className="text-xs text-[#D5CFC4] truncate">
                        @{user?.username}
                        {user?.city ? ` · ${user.city}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('configuracoes')}
                    className="ps-outline-button px-3 py-1.5 rounded-xl text-xs font-medium bg-black/50 backdrop-blur-sm shrink-0"
                  >
                    Editar Perfil
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* TAB 1: VITRINE DIGITAL */}
          {activeTab === 'vitrine' && (
            <VitrineShowcaseContent
              vitrine={storefront?.vitrine}
              banners={storefront?.banners || []}
              categories={storefront?.categories || []}
              products={storefront?.products || []}
              addedProductId={addedProductId}
              onAddToBag={(product) => {
                addToBag(product);
                setAddedProductId(product.id);
                window.setTimeout(() => setAddedProductId(null), 1200);
              }}
            />
          )}

          {/* TAB 2: AGENDA & PROCEDIMENTOS */}
          {activeTab === 'agenda' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#F4EFE6]">
                    Minha Agenda & Procedimentos
                  </h3>
                  <p className="text-xs text-[#8D877D]">
                    Agende horários com profissionais autorizados e consulte seu histórico.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setApptModalOpen(true)}
                  className="ps-gold-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo Agendamento</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="ps-surface rounded-2xl p-5 space-y-4">
                  <h4 className="font-display text-base font-semibold text-[#F4EFE6]">
                    Próximos Agendamentos ({upcomingAppointments.length})
                  </h4>
                  {upcomingAppointments.length === 0 ? (
                    <p className="text-xs text-[#8D877D] py-6 text-center">
                      Nenhum agendamento futuro registrado.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {upcomingAppointments.map((a) => (
                        <div
                          key={a.id}
                          className="ps-surface-subtle rounded-xl p-4 flex items-start justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="font-mono text-xs text-[#E6C567]">
                              {a.code} · {formatDate(a.date)} às {a.time}
                            </div>
                            <div className="font-medium text-sm text-[#F4EFE6]">
                              {a.serviceTitle}
                            </div>
                            <div className="text-xs text-[#A8A296]">
                              Profissional: {a.professionalName} · Status: {a.status}
                            </div>
                          </div>
                          {a.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => setCancelApptId(a.id)}
                              className="text-xs text-rose-400 hover:text-rose-300 shrink-0"
                            >
                              Cancelar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="ps-surface rounded-2xl p-5 space-y-4">
                  <h4 className="font-display text-base font-semibold text-[#F4EFE6] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#E6C567]" />
                    <span>Histórico de Procedimentos ({completedProcedures.length})</span>
                  </h4>
                  {completedProcedures.length === 0 ? (
                    <p className="text-xs text-[#8D877D] py-6 text-center">
                      Procedimentos concluídos aparecerão aqui com os registros do profissional.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {completedProcedures.map((a) => (
                        <div
                          key={a.id}
                          className="ps-surface-subtle rounded-xl p-4 space-y-1"
                        >
                          <div className="font-mono text-xs text-emerald-400">
                            {formatDate(a.date)} · Concluído
                          </div>
                          <div className="font-medium text-sm text-[#F4EFE6]">
                            {a.serviceTitle}
                          </div>
                          <div className="text-xs text-[#A8A296]">
                            Por {a.professionalName}
                          </div>
                          {a.procedureSummary && (
                            <p className="text-xs text-[#D5CFC4] pt-1">
                              {a.procedureSummary}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MEUS PEDIDOS */}
          {activeTab === 'pedidos' && (
            <>
              {orders.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="Você ainda não fez pedidos"
                  description="Explore a vitrine digital e adicione itens à sua sacola compacta para acompanhar seus pedidos aqui."
                  actionLabel="Explorar Vitrine"
                  onAction={() => setActiveTab('vitrine')}
                />
              ) : (
                <div className="ps-surface rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b ps-hairline text-xs text-[#8D877D]">
                          <th className="py-3.5 px-5">Código</th>
                          <th className="py-3.5 px-4">Data</th>
                          <th className="py-3.5 px-4">Itens</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.04] text-sm">
                        {orders.map((o) => (
                          <tr key={o.id}>
                            <td className="py-3.5 px-5 font-mono text-xs text-[#E6C567]">
                              {o.code}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs text-[#8D877D]">
                              {formatDateTime(o.createdAt)}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#D5CFC4]">
                              {o.items
                                .map((i) => `${i.quantity}x ${i.productName}`)
                                .join(', ')}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#F4EFE6]">
                              {o.status}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono font-semibold text-[#F4EFE6] tabular-nums">
                              {formatCurrency(o.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 4: GALERIA DE FOTOS */}
          {activeTab === 'galeria' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#F4EFE6]">
                    Galeria Pessoal
                  </h3>
                  <p className="text-xs text-[#8D877D]">
                    Guarde fotos de referência, estilos e registros pessoais.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGalleryUpload(INITIAL_UPLOAD_STATUS);
                    setGalleryModalOpen(true);
                  }}
                  className="ps-gold-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
                >
                  <Upload className="w-4 h-4" />
                  <span>Enviar Foto</span>
                </button>
              </div>

              {gallery.length === 0 ? (
                <EmptyState
                  icon={ImageIcon}
                  title="Sua galeria está vazia"
                  description="Envie imagens do seu dispositivo para manter suas referências organizadas."
                  actionLabel="Adicionar primeira foto"
                  onAction={() => {
                    setGalleryUpload(INITIAL_UPLOAD_STATUS);
                    setGalleryModalOpen(true);
                  }}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {gallery.map((photo) => (
                    <div
                      key={photo.id}
                      className="ps-surface rounded-2xl overflow-hidden flex flex-col"
                    >
                      <div className="h-48 bg-[#090B0F]">
                        <ResilientImage
                          src={photo.imageUrl}
                          alt={photo.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#F4EFE6] truncate">
                            {photo.title}
                          </div>
                          <div className="text-xs text-[#8D877D]">
                            {photo.category}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeletePhotoId(photo.id)}
                          aria-label="Excluir foto"
                          className="p-2 rounded-lg border border-rose-500/25 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: CHAT INTEGRADO */}
          {activeTab === 'chat' && <IntegratedChatView fullHeight />}

          {/* TAB 6: NOTIFICAÇÕES */}
          {activeTab === 'notificacoes' && (
            <div className="space-y-4">
              {notifications.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void markAllNotifsRead()}
                    className="ps-outline-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium"
                  >
                    <CheckCheck className="w-4 h-4 text-[#E6C567]" />
                    <span>Marcar todas como lidas</span>
                  </button>
                </div>
              )}
              {notifications.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title="Nenhuma notificação"
                  description="Avisos de pedidos, agendamentos e mensagens aparecerão aqui."
                />
              ) : (
                <div className="ps-surface rounded-2xl divide-y divide-white/[0.05]">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-4 flex items-center justify-between gap-4 ${
                        n.read ? 'opacity-70' : 'bg-[#D4AF37]/[0.04]'
                      }`}
                    >
                      <div>
                        <div className="text-xs text-[#E6C567]">
                          {n.category} · {formatDateTime(n.createdAt)}
                        </div>
                        <div className="text-sm font-semibold text-[#F4EFE6]">
                          {n.title}
                        </div>
                        <p className="text-xs text-[#A8A296]">{n.description}</p>
                      </div>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => void markNotifRead(n.id)}
                          className="text-xs text-[#E6C567] hover:underline shrink-0"
                        >
                          Marcar lida
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 7: CONFIGURAÇÕES */}
          {activeTab === 'configuracoes' && <PortalAccountSettings />}
        </main>
      </div>

      {/* Modal: New Appointment */}
      <Modal
        open={apptModalOpen}
        onClose={() => setApptModalOpen(false)}
        title="Agendar Atendimento"
        busy={modalBusy}
        isDirty={Boolean(
          apptForm.professionalId || apptForm.serviceTitle || apptForm.notes
        )}
      >
        <form onSubmit={handleCreateAppointment} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">
              Profissional Autorizado
            </span>
            <select
              required
              value={apptForm.professionalId}
              onChange={(e) =>
                setApptForm({ ...apptForm, professionalId: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            >
              <option value="">Selecionar profissional...</option>
              {(storefront?.professionals ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.specialties})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">
              Serviço / Procedimento
            </span>
            <input
              type="text"
              required
              value={apptForm.serviceTitle}
              onChange={(e) =>
                setApptForm({ ...apptForm, serviceTitle: e.target.value })
              }
              placeholder="Ex: Consultoria personalizada"
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Data</span>
              <input
                type="date"
                required
                value={apptForm.date}
                onChange={(e) =>
                  setApptForm({ ...apptForm, date: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Horário</span>
              <input
                type="time"
                required
                value={apptForm.time}
                onChange={(e) =>
                  setApptForm({ ...apptForm, time: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Observações</span>
            <textarea
              rows={2}
              value={apptForm.notes}
              onChange={(e) =>
                setApptForm({ ...apptForm, notes: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <div className="flex justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              disabled={modalBusy}
              onClick={() => setApptModalOpen(false)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={modalBusy}
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              {modalBusy ? 'Confirmando...' : 'Confirmar Agendamento'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Upload Photo */}
      <Modal
        open={galleryModalOpen}
        onClose={() => {
          setGalleryUpload(INITIAL_UPLOAD_STATUS);
          setGalleryModalOpen(false);
        }}
        title="Adicionar Foto na Galeria"
        busy={modalBusy || galleryUpload.status === 'uploading'}
        isDirty={Boolean(galleryForm.title || galleryForm.imageUrl)}
      >
        <form onSubmit={handleSavePhoto} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Título</span>
            <input
              type="text"
              required
              value={galleryForm.title}
              onChange={(e) =>
                setGalleryForm({ ...galleryForm, title: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Categoria</span>
            <input
              type="text"
              value={galleryForm.category}
              onChange={(e) =>
                setGalleryForm({ ...galleryForm, category: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>

          <label className="ps-outline-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium cursor-pointer">
            <Upload className="w-4 h-4 text-[#E6C567]" />
            <span>
              {galleryUpload.status === 'uploading'
                ? 'Enviando...'
                : 'Selecionar imagem do dispositivo'}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={galleryUpload.status === 'uploading'}
              onChange={(e) => void handleGalleryUpload(e)}
              className="hidden"
            />
          </label>

          <UploadStatusBanner state={galleryUpload} />

          {galleryForm.imageUrl && (
            <div className="h-36 rounded-xl overflow-hidden border border-[#D4AF37]/25 bg-[#090B0F]">
              <ResilientImage
                src={galleryForm.imageUrl}
                alt="Prévia da foto enviada"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              disabled={modalBusy || galleryUpload.status === 'uploading'}
              onClick={() => {
                setGalleryUpload(INITIAL_UPLOAD_STATUS);
                setGalleryModalOpen(false);
              }}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                !galleryForm.imageUrl ||
                modalBusy ||
                galleryUpload.status === 'uploading'
              }
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-50"
            >
              {modalBusy ? 'Salvando...' : 'Salvar Foto'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmations */}
      <ConfirmModal
        open={Boolean(cancelApptId)}
        onClose={() => setCancelApptId(null)}
        onConfirm={handleCancelAppointment}
        busy={modalBusy}
        danger
        title="Cancelar Agendamento"
        description="Tem certeza que deseja cancelar este agendamento?"
        confirmLabel="Cancelar Horário"
      />

      <ConfirmModal
        open={Boolean(deletePhotoId)}
        onClose={() => setDeletePhotoId(null)}
        onConfirm={handleDeletePhoto}
        busy={modalBusy}
        danger
        title="Excluir Foto"
        description="Esta foto será removida permanentemente da sua galeria."
        confirmLabel="Excluir"
      />
    </div>
  );
}
