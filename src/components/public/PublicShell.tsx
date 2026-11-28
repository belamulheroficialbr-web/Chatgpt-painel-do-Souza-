import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  ChevronRight,
  Download,
  Home,
  Info,
  Menu,
  MessageCircle,
  Share2,
  ShieldCheck,
  Store,
  User,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { BELA_MULHER_ASSETS, BELA_MULHER_BRAND } from '../../config/belaMulher';
import { useOverlayDismiss } from '../../hooks/useOverlayDismiss';
import { useOnlineStatus } from '../../hooks/usePWA';
import { useAuth } from '../../store/useAuth';
import { AppRoute, useRouter } from '../../store/useRouter';
import { apiRequest } from '../../utils/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { ResilientImage } from '../ui/ResilientImage';
import { BelaChatbotView } from './BelaChatbotView';

interface PublicNotification {
  id: string;
  title: string;
  description: string;
  category: string;
  read: boolean;
  createdAt: string;
}

interface PublicShellProps {
  children: React.ReactNode;
}

export function PublicShell({ children }: PublicShellProps) {
  const { user } = useAuth();
  const { route, navigate, chatbotOpen, openChatbot, closeChatbot } = useRouter();
  const isOnline = useOnlineStatus();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [slogan, setSlogan] = useState(BELA_MULHER_BRAND.slogan);
  const [brandAvatar, setBrandAvatar] = useState(BELA_MULHER_ASSETS.chatbotAvatar);
  const [notifications, setNotifications] = useState<PublicNotification[]>([]);
  const [markingNotif, setMarkingNotif] = useState(false);

  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const drawerTriggerRef = useRef<HTMLButtonElement | null>(null);

  const clientTargetRoute: AppRoute =
    user?.role === 'cliente' ? '/cliente' : '/entrar/cliente';
  const profTargetRoute: AppRoute =
    user?.role === 'profissional' ? '/profissional' : '/entrar/profissional';
  const admTargetRoute: AppRoute =
    user?.role === 'admin' ? '/adm' : '/entrar/adm';

  const loadPublicHeaderData = useCallback(async () => {
    const [sfRes, notifRes] = await Promise.all([
      apiRequest<{ vitrine?: { tagline?: string }; brandConfig?: { logoUrl?: string } }>(
        '/api/storefront'
      ),
      apiRequest<{ notifications: PublicNotification[] }>(
        '/api/public/notifications'
      ),
    ]);
    if (sfRes.ok) {
      if (sfRes.data?.vitrine?.tagline) {
        setSlogan(sfRes.data.vitrine.tagline);
      }
      if (sfRes.data?.brandConfig?.logoUrl?.trim()) {
        setBrandAvatar(sfRes.data.brandConfig.logoUrl.trim());
      }
    }
    if (notifRes.ok && Array.isArray(notifRes.data?.notifications)) {
      setNotifications(notifRes.data.notifications);
    }
  }, []);

  useEffect(() => {
    void loadPublicHeaderData();
  }, [loadPublicHeaderData, user?.id, route]);

  useOverlayDismiss({
    open: drawerOpen,
    onDismiss: () => setDrawerOpen(false),
    containerRef: drawerRef,
    ignoreRefs: [drawerTriggerRef],
    lockScroll: true,
  });

  useOverlayDismiss({
    open: notifOpen,
    onDismiss: () => setNotifOpen(false),
    containerRef: notifContainerRef,
    disabled: markingNotif,
  });

  useEffect(() => {
    if (chatbotOpen) {
      setDrawerOpen(false);
      setNotifOpen(false);
    }
  }, [chatbotOpen]);

  const handleOpenDrawer = () => {
    setNotifOpen(false);
    closeChatbot();
    setDrawerOpen(true);
  };

  const handleToggleNotif = () => {
    setDrawerOpen(false);
    closeChatbot();
    setNotifOpen((prev) => {
      const next = !prev;
      if (next) void loadPublicHeaderData();
      return next;
    });
  };

  const handleDrawerNav = (to: AppRoute) => {
    setDrawerOpen(false);
    setNotifOpen(false);
    navigate(to);
  };

  const handleBottomNav = (to: AppRoute) => {
    setDrawerOpen(false);
    setNotifOpen(false);
    if (to === '/chatbot') {
      if (chatbotOpen) {
        closeChatbot();
      } else {
        openChatbot();
      }
      return;
    }
    navigate(to);
  };

  const markNotifRead = async (id: string) => {
    if (markingNotif) return;
    setMarkingNotif(true);
    const res = await apiRequest(`/api/notifications/${id}/read`, {
      method: 'PATCH',
    });
    setMarkingNotif(false);
    if (res.ok) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    }
  };

  const markAllNotifsRead = async () => {
    if (markingNotif) return;
    setMarkingNotif(true);
    const res = await apiRequest('/api/notifications/read-all', {
      method: 'POST',
    });
    setMarkingNotif(false);
    if (res.ok) {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const drawerItems: Array<{
    id: string;
    label: string;
    to: AppRoute;
    icon: React.ComponentType<{ className?: string }>;
    matchPaths: AppRoute[];
  }> = [
    { id: 'inicio', label: 'Início', to: '/', icon: Home, matchPaths: ['/'] },
    {
      id: 'cliente',
      label: 'Cliente',
      to: clientTargetRoute,
      icon: User,
      matchPaths: ['/entrar/cliente', '/cliente'],
    },
    {
      id: 'profissional',
      label: 'Profissional',
      to: profTargetRoute,
      icon: UserCheck,
      matchPaths: ['/entrar/profissional', '/profissional'],
    },
    {
      id: 'adm',
      label: 'Painel ADM',
      to: admTargetRoute,
      icon: ShieldCheck,
      matchPaths: ['/entrar/adm', '/adm'],
    },
    {
      id: 'vitrine',
      label: 'Vitrine',
      to: '/vitrine',
      icon: Store,
      matchPaths: ['/vitrine'],
    },
    {
      id: 'rede-social',
      label: 'Rede Social',
      to: '/rede-social',
      icon: Share2,
      matchPaths: ['/rede-social'],
    },
    {
      id: 'informacoes',
      label: 'Informações',
      to: '/informacoes',
      icon: Info,
      matchPaths: ['/informacoes'],
    },
    {
      id: 'pwa',
      label: 'PWA',
      to: '/pwa',
      icon: Download,
      matchPaths: ['/pwa'],
    },
  ];

  const bottomItems: Array<{
    id: string;
    label: string;
    to: AppRoute;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
  }> = [
    {
      id: 'inicio',
      label: 'Início',
      to: '/',
      icon: Home,
      active: route === '/',
    },
    {
      id: 'cliente',
      label: 'Cliente',
      to: clientTargetRoute,
      icon: User,
      active: route === '/entrar/cliente' || route === '/cliente',
    },
    {
      id: 'vitrine',
      label: 'Vitrine',
      to: '/vitrine',
      icon: Store,
      active: route === '/vitrine',
    },
    {
      id: 'chatbot',
      label: 'Chatbot',
      to: '/chatbot',
      icon: MessageCircle,
      active: chatbotOpen || route === '/chatbot',
    },
  ];

  return (
    <div className="min-h-screen bg-[#060709] text-[#F4EFE6] flex flex-col relative overflow-x-hidden">
      {/* Subtle Ambient Champagne Gold Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div
          className="absolute -top-44 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full opacity-20 blur-[150px]"
          style={{
            background:
              'radial-gradient(circle, rgba(212,175,55,0.42) 0%, rgba(154,116,34,0.1) 60%, transparent 100%)',
          }}
        />
      </div>

      {/* Top Public Header — Menu + Bela Mulher + Configurable Slogan + Notification Bell */}
      <header className="sticky top-0 z-30 h-[56px] bg-[#080A0E]/92 backdrop-blur-md border-b border-[#D4AF37]/16 px-3 sm:px-6">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              ref={drawerTriggerRef}
              type="button"
              onClick={handleOpenDrawer}
              aria-label="Abrir menu lateral"
              aria-expanded={drawerOpen}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#E8DEC8] hover:bg-white/[0.06] active:scale-[0.98] hover:text-[#F8E49D] transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => handleBottomNav('/')}
              className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-xl py-1"
            >
              <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#D4AF37]/40 shrink-0 bg-[#0A0C10]">
                <ResilientImage
                  src={brandAvatar}
                  alt="Bela Mulher"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-bold tracking-wide ps-gold-text truncate leading-tight">
                  {BELA_MULHER_BRAND.name}
                </div>
                <div className="text-[11px] text-[#A8A296] truncate leading-tight">
                  {slogan}
                </div>
              </div>
            </button>
          </div>

          {/* Notification Bell & Notification Center Popover */}
          <div ref={notifContainerRef} className="relative shrink-0">
            <button
              type="button"
              onClick={handleToggleNotif}
              aria-label={
                unreadCount > 0
                  ? `Central de notificações (${unreadCount} não lidas)`
                  : 'Central de notificações'
              }
              aria-expanded={notifOpen}
              className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl ps-outline-button shrink-0"
            >
              <Bell className="w-4 h-4 text-[#E6C567]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D4AF37] text-[#08090C] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                role="dialog"
                aria-label="Central de notificações"
                className="absolute right-0 top-full mt-2 z-40 w-[min(360px,calc(100vw-1.5rem))] ps-surface rounded-2xl overflow-hidden shadow-2xl border border-[#D4AF37]/30 flex flex-col max-h-[70vh]"
              >
                <div className="px-4 py-3 border-b ps-hairline bg-[#090B0F] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell className="w-4 h-4 text-[#E6C567] shrink-0" />
                    <span className="font-display text-sm font-semibold text-[#F4EFE6] truncate">
                      Notificações
                    </span>
                    {unreadCount > 0 && (
                      <span className="font-mono text-xs tabular-nums text-[#E6C567]">
                        ({unreadCount})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        disabled={markingNotif}
                        onClick={markAllNotifsRead}
                        className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium text-[#E6C567] hover:bg-white/[0.05] inline-flex items-center gap-1"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Marcar lidas</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Fechar central de notificações"
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/[0.05]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 overflow-y-auto space-y-2.5">
                  {notifications.length === 0 ? (
                    <div className="py-6 text-center space-y-2">
                      <div className="text-xs font-medium text-[#D6CFC2]">
                        Nenhuma notificação no momento.
                      </div>
                      <p className="text-[11px] text-[#8D877D] leading-relaxed">
                        {user && (user.role === 'cliente' || user.role === 'profissional')
                          ? 'Avisos reais de pedidos, agenda e mensagens da sua conta aparecerão aqui.'
                          : 'Entre na sua Área do Cliente ou Profissional pelo menu lateral para acompanhar avisos da sua conta.'}
                      </p>
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <button
                        key={notif.id}
                        type="button"
                        disabled={markingNotif || notif.read}
                        onClick={() => markNotifRead(notif.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-colors ${
                          notif.read
                            ? 'bg-[#090B0F] border-white/[0.06] text-[#A8A296]'
                            : 'bg-[#D4AF37]/10 border-[#D4AF37]/30 text-[#F4EFE6] hover:border-[#D4AF37]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold">
                            {notif.title}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-[#8D877D] shrink-0">
                            {formatDateTime(notif.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#D6CFC2] mt-1 leading-relaxed">
                          {notif.description}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Non-intrusive offline indicator for public mode */}
      {!isOnline && (
        <div
          role="status"
          className="relative z-20 bg-[#1A150B] border-b border-[#D4AF37]/30 px-4 py-2 text-xs text-[#F3D578] flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Modo offline ativo — exibindo recursos públicos armazenados.</span>
        </div>
      )}

      {/* Main Content with clearance for fixed bottom nav */}
      <main className="flex-1 relative z-10 pb-[76px]">{children}</main>

      {/* Floating Public Chatbot Window (preserves visible page & scroll position) */}
      {(chatbotOpen || route === '/chatbot') && (
        <BelaChatbotView floating onClose={closeChatbot} />
      )}

      {/* Fixed Bottom Navigation — 4 destinations */}
      <nav
        aria-label="Navegação inferior fixa"
        className="fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[#080A0E]/95 backdrop-blur-md border-t border-[#D4AF37]/18"
      >
        <div className="max-w-3xl mx-auto h-full grid grid-cols-4 items-center px-1">
          {bottomItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleBottomNav(item.to)}
                aria-current={item.active ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                  item.active
                    ? 'text-[#F3D578]'
                    : 'text-[#8D877D] hover:text-[#F4EFE6]'
                }`}
              >
                <Icon
                  className={`w-[20px] h-[20px] ${
                    item.active ? 'text-[#E6C567]' : 'text-[#8D877D]'
                  }`}
                />
                <span className="text-[11px] font-medium whitespace-nowrap leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Independent Side Drawer with Separate Accesses (Cliente, Profissional, Painel ADM) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          {/* Backdrop: closes on touch/click outside */}
          <div
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity"
          />

          <aside
            ref={drawerRef}
            aria-label="Menu lateral Bela Mulher"
            className="relative z-10 w-[300px] max-w-[85vw] h-full bg-[#090B0F] border-r border-[#D4AF37]/20 flex flex-col shadow-2xl"
          >
            {/* Top controls with Voltar & Fechar */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#D4AF37]/14">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium text-[#A8A296] hover:text-[#F8E49D] hover:bg-white/[0.05] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar menu"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/[0.05] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bela Mulher Profile Header */}
            <div className="px-5 py-4 border-b border-[#D4AF37]/14 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl overflow-hidden border border-[#D4AF37]/45 shadow-[0_10px_24px_-10px_rgba(212,175,55,0.45)] shrink-0">
                <ResilientImage
                  src={brandAvatar}
                  alt="Perfil Bela Mulher"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-bold ps-gold-text truncate">
                  {BELA_MULHER_BRAND.displayTitle}
                </div>
                <div className="text-xs text-[#A8A296] line-clamp-2">
                  {slogan}
                </div>
              </div>
            </div>

            {/* Independent Menu Options */}
            <nav
              aria-label="Opções do menu Bela Mulher"
              className="flex-1 overflow-y-auto px-3 py-3 space-y-1"
            >
              {drawerItems.map((item) => {
                const Icon = item.icon;
                const active = item.matchPaths.includes(route);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleDrawerNav(item.to)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full min-h-[46px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                      active
                        ? 'bg-gradient-to-r from-[#D4AF37]/20 via-[#D4AF37]/10 to-transparent text-[#F8E49D] border border-[#D4AF37]/35'
                        : 'text-[#D6CFC2] hover:bg-white/[0.04] hover:text-[#F4EFE6] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#E6C567]' : 'text-[#8D877D]'
                        }`}
                      />
                      <span className="truncate whitespace-nowrap">
                        {item.label}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#6E6A63] shrink-0" />
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}
    </div>
  );
}
