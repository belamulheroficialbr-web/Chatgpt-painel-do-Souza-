import React from 'react';
import { Bell, Home, Menu, PanelLeft, Plus, Store } from 'lucide-react';
import { NAV_ITEMS } from '../../config/navigation';
import { useAuth } from '../../store/useAuth';
import { usePanelStore } from '../../store/usePanelStore';
import { useRouter } from '../../store/useRouter';
import { resolveAvatarUrl } from '../../utils/avatar';
import { ProfileAvatar3D } from '../shared/ProfileAvatar3D';

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
  onToggleDesktopSidebar: () => void;
  onQuickNewOrder: () => void;
}

export function TopHeader({
  onOpenMobileMenu,
  onToggleDesktopSidebar,
  onQuickNewOrder,
}: TopHeaderProps) {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const { state, activeModule, setActiveModule, configSection } = usePanelStore();
  const currentItem = NAV_ITEMS.find((i) => i.id === activeModule) ?? NAV_ITEMS[0];
  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const isSecurityView =
    activeModule === 'configuracoes' && configSection === 'seguranca';
  const isThemesView =
    activeModule === 'configuracoes' && configSection === 'temas';
  const isIntroView =
    activeModule === 'configuracoes' && configSection === 'abertura';
  const adminAvatar = resolveAvatarUrl(
    user?.avatarUrl || state.account.avatarUrl,
    'admin'
  );

  return (
    <header className="sticky top-0 z-30 h-[72px] bg-[#080A0E]/90 backdrop-blur-md border-b border-[#D4AF37]/14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      {/* Left: Drawer/Collapse Trigger + Contextual Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu"
          className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl ps-outline-button shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          aria-label="Alternar barra lateral"
          className="hidden lg:inline-flex p-2 rounded-xl text-[#A8A296] hover:text-[#E6C567] hover:bg-white/5 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
        >
          <PanelLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#8D877D] truncate">
            <span className="whitespace-nowrap">{state.brandConfig.appName}</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4AF37] truncate">
              {isSecurityView || isThemesView || isIntroView
                ? 'Configurações'
                : currentItem.group}
            </span>
          </div>
          <h1 className="font-display text-lg sm:text-xl font-semibold text-[#F4EFE6] truncate">
            {isSecurityView
              ? 'Segurança e Autenticação'
              : isIntroView
                ? 'Abertura Cinematográfica'
                : isThemesView
                  ? 'Temas e Aparência'
                  : currentItem.shortTitle}
          </h1>
        </div>
      </div>

      {/* Right: Functional Actions */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => navigate('/')}
          aria-label="Voltar ao Início"
          title="Voltar à página inicial sem sair da conta"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-medium ps-outline-button whitespace-nowrap shrink-0"
        >
          <Home className="w-4 h-4 text-[#E6C567]" />
          <span className="sm:hidden">Início</span>
          <span className="hidden sm:inline">Voltar ao Início</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('vitrine')}
          className="hidden md:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium ps-outline-button whitespace-nowrap shrink-0"
        >
          <Store className="w-4 h-4 text-[#E6C567]" />
          <span>Vitrine</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('notificacoes')}
          aria-label={`Notificações (${unreadCount} não lidas)`}
          className="relative p-2.5 rounded-xl ps-outline-button shrink-0"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D4AF37] text-[#08090C] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onQuickNewOrder}
          className="ps-gold-button inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Novo Pedido</span>
          <span className="sm:hidden">Pedido</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('configuracoes')}
          aria-label="Minha Conta"
          className="hidden sm:inline-flex rounded-xl hover:opacity-95 transition-opacity shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
        >
          <ProfileAvatar3D
            src={adminAvatar}
            name={state.account.ownerName}
            role="admin"
            size="sm"
            shape="rounded"
          />
        </button>
      </div>
    </header>
  );
}
