import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, AuthRole, useAuth } from './store/useAuth';
import { RouterProvider, useRouter, AppRoute } from './store/useRouter';
import { PanelProvider, STUDIO_ASSETS, usePanelStore } from './store/usePanelStore';
import { ThemeProvider, useThemeStore } from './store/useThemeStore';
import { IntroProvider, useIntroStore } from './store/useIntroStore';
import { INTRO_SESSION_SEEN_KEY } from './config/introPresets';
import { CinematicIntroOverlay } from './components/intro/CinematicIntroOverlay';
import { hexRgba } from './config/themeRegistry';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { DashboardModule } from './modules/DashboardModule';
import { VitrineModule } from './modules/VitrineModule';
import { ProdutosModule } from './modules/ProdutosModule';
import { CategoriasEstoqueModule } from './modules/CategoriasEstoqueModule';
import { PedidosModule } from './modules/PedidosModule';
import { ClientesProfissionaisModule } from './modules/ClientesProfissionaisModule';
import { CuponsModule } from './modules/CuponsModule';
import { FinanceiroModule } from './modules/FinanceiroModule';
import { RelatoriosModule } from './modules/RelatoriosModule';
import { ChatModule } from './modules/ChatModule';
import { NotificacoesModule } from './modules/NotificacoesModule';
import { ConfiguracoesModule } from './modules/ConfiguracoesModule';
import { AuthPortal } from './components/auth/AuthPortal';
import { ClientPortal } from './portals/ClientPortal';
import { ProfessionalPortal } from './portals/ProfessionalPortal';
import { PublicShell } from './components/public/PublicShell';
import { PublicHome } from './components/public/PublicHome';
import { PublicVitrineView } from './components/public/PublicVitrineView';
import { BelaChatbotView } from './components/public/BelaChatbotView';
import {
  BusinessInfoView,
  PWAView,
  SocialMediaView,
} from './components/public/PublicInfoViews';
import { ResilientImage } from './components/ui/ResilientImage';
import { BELA_MULHER_ASSETS } from './config/belaMulher';

function roleHomeRoute(role: AuthRole): AppRoute {
  if (role === 'admin') return '/adm';
  if (role === 'profissional') return '/profissional';
  return '/cliente';
}

function roleLabel(role: AuthRole): string {
  if (role === 'admin') return 'Administrador (ADM)';
  if (role === 'profissional') return 'Profissional';
  return 'Cliente';
}

function PanelShell() {
  const { activeModule, setActiveModule } = usePanelStore();
  const { activeThemeConfig } = useThemeStore();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openNewOrderFlag, setOpenNewOrderFlag] = useState(false);

  const handleQuickNewOrder = () => {
    setActiveModule('pedidos');
    setOpenNewOrderFlag(true);
  };

  const renderActiveModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule onOpenNewOrder={handleQuickNewOrder} />;
      case 'vitrine':
        return <VitrineModule />;
      case 'produtos':
        return <ProdutosModule />;
      case 'categorias-estoque':
        return <CategoriasEstoqueModule />;
      case 'pedidos':
        return (
          <PedidosModule
            externalOpenNewOrder={openNewOrderFlag}
            onConsumeExternalNewOrder={() => setOpenNewOrderFlag(false)}
          />
        );
      case 'clientes-profissionais':
        return <ClientesProfissionaisModule />;
      case 'cupons':
        return <CuponsModule />;
      case 'financeiro':
        return <FinanceiroModule />;
      case 'relatorios':
        return <RelatoriosModule />;
      case 'chat':
        return <ChatModule />;
      case 'notificacoes':
        return <NotificacoesModule />;
      case 'configuracoes':
        return <ConfiguracoesModule />;
      default:
        return <DashboardModule onOpenNewOrder={handleQuickNewOrder} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#060709] text-[#F4EFE6] flex relative overflow-x-hidden">
      {/* Subtle Ambient Metallic Rim Lighting */}
      {activeThemeConfig.background.style !== 'solid' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-0"
        >
          <div
            className="absolute -top-48 right-1/4 w-[620px] h-[420px] rounded-full opacity-20 blur-[140px]"
            style={{
              background: `radial-gradient(circle, ${hexRgba(
                activeThemeConfig.colors.accent,
                0.42
              )} 0%, ${hexRgba(
                activeThemeConfig.colors.accentDeep,
                0.12
              )} 55%, transparent 100%)`,
            }}
          />
        </div>
      )}

      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <TopHeader
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onToggleDesktopSidebar={() => setSidebarCollapsed((c) => !c)}
          onQuickNewOrder={handleQuickNewOrder}
        />

        <main className="flex-1 p-3 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
          {renderActiveModule()}
        </main>
      </div>
    </div>
  );
}

function AppGate() {
  const { user, loading, logout } = useAuth();
  const { route, navigate } = useRouter();
  const { syncRoute } = useThemeStore();
  const { state } = usePanelStore();
  const { introConfig, introLoaded, previewConfig } = useIntroStore();
  const [autoIntroDismissed, setAutoIntroDismissed] = useState(false);
  const [seenVersion, setSeenVersion] = useState<string>(() => {
    try {
      return sessionStorage.getItem(INTRO_SESSION_SEEN_KEY) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (state.brandConfig?.appName) {
      document.title = `${state.brandConfig.appName} · ${
        state.brandConfig.appSubtitle || 'Salão & Estética'
      }`;
    }
  }, [state.brandConfig?.appName, state.brandConfig?.appSubtitle]);

  useEffect(() => {
    syncRoute(route);
  }, [route, syncRoute]);

  const isPublicEntryRoute =
    route === '/' ||
    route === '/vitrine' ||
    route === '/chatbot' ||
    route === '/rede-social' ||
    route === '/informacoes' ||
    route === '/pwa';

  const isClientAreaRoute = route === '/cliente' && user?.role === 'cliente';
  const currentIntroVersion = introConfig.updatedAt || 'default';
  const sessionAlreadySeen = seenVersion === currentIntroVersion;

  const shouldPlayAutoIntro =
    introLoaded &&
    !loading &&
    !previewConfig &&
    (isPublicEntryRoute || isClientAreaRoute) &&
    introConfig.enabled &&
    introConfig.published &&
    !autoIntroDismissed &&
    !(introConfig.sessionOnly && sessionAlreadySeen);

  const handleAutoIntroComplete = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SESSION_SEEN_KEY, currentIntroVersion);
    } catch {
      // Ignore storage errors
    }
    setSeenVersion(currentIntroVersion);
    setAutoIntroDismissed(true);
  }, [currentIntroVersion]);

  // Enforce strict URL route isolation for internal panels (no cross-panel URL bleed)
  useEffect(() => {
    if (loading) return;

    if (route === '/adm') {
      if (!user) {
        navigate('/entrar/adm', { replace: true });
      } else if (user.role !== 'admin') {
        navigate(roleHomeRoute(user.role), { replace: true });
      }
      return;
    }

    if (route === '/cliente') {
      if (!user) {
        navigate('/entrar/cliente', { replace: true });
      } else if (user.role !== 'cliente') {
        navigate(roleHomeRoute(user.role), { replace: true });
      }
      return;
    }

    if (route === '/profissional') {
      if (!user) {
        navigate('/entrar/profissional', { replace: true });
      } else if (user.role !== 'profissional') {
        navigate(roleHomeRoute(user.role), { replace: true });
      }
      return;
    }

    if (route === '/entrar') {
      navigate(user ? roleHomeRoute(user.role) : '/entrar/cliente', {
        replace: true,
      });
      return;
    }
    if (route === '/entrar/adm' && user?.role === 'admin') {
      navigate('/adm', { replace: true });
      return;
    }
    if (route === '/entrar/cliente' && user?.role === 'cliente') {
      navigate('/cliente', { replace: true });
      return;
    }
    if (route === '/entrar/profissional' && user?.role === 'profissional') {
      navigate('/profissional', { replace: true });
    }
  }, [loading, route, user, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060709] text-[#F4EFE6] flex flex-col items-center justify-center gap-4 p-6">
        <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#D4AF37]/40 shadow-[0_12px_32px_-8px_rgba(212,175,55,0.4)]">
          <ResilientImage
            src={BELA_MULHER_ASSETS.chatbotAvatar || STUDIO_ASSETS.logoEmblem}
            alt="Bela Mulher"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="font-display text-lg font-bold ps-gold-text">
          Bela Mulher
        </div>
        <p className="text-xs text-[#8D877D]">Carregando ambiente seguro...</p>
      </div>
    );
  }

  // 1. Isolated Internal Panel: Painel ADM (Strictly admin role only, zero public header/menu)
  if (route === '/adm') {
    if (!user || user.role !== 'admin') {
      return null;
    }
    return <PanelShell />;
  }

  // 2. Isolated Internal Panel: Painel Cliente (Strictly cliente role only, zero public header/menu)
  if (route === '/cliente') {
    if (!user || user.role !== 'cliente') {
      return null;
    }
    return (
      <>
        <ClientPortal />
        {shouldPlayAutoIntro && (
          <CinematicIntroOverlay
            config={introConfig}
            onComplete={handleAutoIntroComplete}
          />
        )}
      </>
    );
  }

  // 3. Isolated Internal Panel: Painel Profissional (Strictly profissional role only, zero public header/menu)
  if (route === '/profissional') {
    if (!user || user.role !== 'profissional') {
      return null;
    }
    return <ProfessionalPortal />;
  }

  // 4. Isolated Role-Locked Auth Entry Screens (/entrar/cliente, /entrar/profissional, /entrar/adm)
  if (
    route === '/entrar/cliente' ||
    route === '/entrar/profissional' ||
    route === '/entrar/adm'
  ) {
    const requestedRole: AuthRole =
      route === '/entrar/adm'
        ? 'admin'
        : route === '/entrar/profissional'
          ? 'profissional'
          : 'cliente';

    if (user && user.role !== requestedRole) {
      return (
        <div className="min-h-screen bg-[#060709] text-[#F4EFE6] flex items-center justify-center p-6">
          <div className="ps-surface rounded-2xl p-6 sm:p-8 max-w-md w-full space-y-4">
            <h1 className="font-display text-xl font-bold text-[#F4EFE6]">
              Sessão isolada por perfil
            </h1>
            <p className="text-sm text-[#A8A296] leading-relaxed">
              Você está autenticado como{' '}
              <strong className="text-[#F8E49D]">{roleLabel(user.role)}</strong>.
              Para acessar a área de{' '}
              <strong className="text-[#F4EFE6]">
                {roleLabel(requestedRole)}
              </strong>
              , encerre sua sessão atual primeiro.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate(roleHomeRoute(user.role), { replace: true })}
                className="ps-gold-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Ir para meu painel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                }}
                className="ps-outline-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium"
              >
                Encerrar sessão
              </button>
            </div>
          </div>
        </div>
      );
    }

    return <AuthPortal initialRole={requestedRole} />;
  }

  // 5. Independent Public Area (/, /vitrine, /chatbot, /rede-social, /informacoes, /pwa)
  const renderPublicRoute = () => {
    switch (route) {
      case '/vitrine':
        return <PublicVitrineView />;
      case '/chatbot':
        return <BelaChatbotView />;
      case '/rede-social':
        return <SocialMediaView />;
      case '/informacoes':
        return <BusinessInfoView />;
      case '/pwa':
        return <PWAView />;
      case '/':
      default:
        return <PublicHome />;
    }
  };

  return (
    <>
      <PublicShell>{renderPublicRoute()}</PublicShell>
      {shouldPlayAutoIntro && (
        <CinematicIntroOverlay
          config={introConfig}
          onComplete={handleAutoIntroComplete}
        />
      )}
    </>
  );
}

function AppOverlayHost() {
  const { previewConfig, closeFullscreenPreview } = useIntroStore();
  return (
    <>
      <AppGate />
      {previewConfig && (
        <CinematicIntroOverlay
          config={previewConfig}
          isPreview
          onComplete={closeFullscreenPreview}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <IntroProvider>
          <RouterProvider>
            <PanelProvider>
              <AppOverlayHost />
            </PanelProvider>
          </RouterProvider>
        </IntroProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
