import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Film, Home, LogOut, Palette, ShieldCheck, X } from 'lucide-react';
import { NAV_GROUPS, NAV_ITEMS } from '../../config/navigation';
import { ModuleId } from '../../types/panel';
import { STUDIO_ASSETS, usePanelStore } from '../../store/usePanelStore';
import { ConfirmModal } from '../ui/ConfirmModal';
import { useAuth } from '../../store/useAuth';
import { useRouter } from '../../store/useRouter';
import { useOverlayDismiss } from '../../hooks/useOverlayDismiss';
import { ProfileAvatar3D } from '../shared/ProfileAvatar3D';
import { resolveAdminEmblemUrl, resolveAvatarUrl } from '../../utils/avatar';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { user, logout } = useAuth();
  const { navigate } = useRouter();
  const {
    state,
    activeModule,
    setActiveModule,
    configSection,
    setConfigSection,
  } = usePanelStore();
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);

  const adminAvatar = resolveAvatarUrl(
    user?.avatarUrl || state.account.avatarUrl,
    'admin'
  );
  const adminEmblem = resolveAdminEmblemUrl(
    user?.avatarUrl && user.avatarUrl !== STUDIO_ASSETS.avatarSouza
      ? user.avatarUrl
      : state.account.avatarUrl && state.account.avatarUrl !== STUDIO_ASSETS.avatarSouza
        ? state.account.avatarUrl
        : ''
  );

  useOverlayDismiss({
    open: mobileOpen,
    onDismiss: onCloseMobile,
    containerRef: mobileDrawerRef,
    lockScroll: true,
  });

  const unreadNotifications = state.notifications.filter((n) => !n.read).length;
  const openTickets = state.chatTickets.filter((t) => t.status !== 'Resolvido').length;

  const getBadgeCount = (id: ModuleId): number => {
    if (id === 'notificacoes') return unreadNotifications;
    if (id === 'chat') return openTickets;
    return 0;
  };

  const handleSelect = (id: ModuleId) => {
    if (id === 'configuracoes') {
      setConfigSection('conta');
    }
    setActiveModule(id);
    onCloseMobile();
  };

  const handleSelectSeguranca = () => {
    setConfigSection('seguranca');
    setActiveModule('configuracoes');
    onCloseMobile();
  };

  const handleSelectTemas = () => {
    setConfigSection('temas');
    setActiveModule('configuracoes');
    onCloseMobile();
  };

  const handleSelectAbertura = () => {
    setConfigSection('abertura');
    setActiveModule('configuracoes');
    onCloseMobile();
  };

  const sidebarContent = (isMobileDrawer: boolean) => {
    const isCompact = collapsed && !isMobileDrawer;

    return (
      <div className="flex flex-col h-full bg-[#090B0F] border-r border-[#D4AF37]/16 select-none">
        {/* Brand Header */}
        <div
          className={`flex items-center ${
            isCompact ? 'justify-center px-3' : 'justify-between px-5'
          } h-[72px] border-b border-[#D4AF37]/14 shrink-0`}
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-3 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-xl"
            title="Ir para o Dashboard"
          >
            <ProfileAvatar3D
              src={state.brandConfig.logoUrl || adminEmblem}
              name={state.brandConfig.appName || 'BELA MULHER'}
              role="admin"
              size="sm"
              shape="rounded"
              fallbackUrl={STUDIO_ASSETS.logoEmblem}
            />
            {!isCompact && (
              <div className="min-w-0">
                <div className="font-display font-bold text-base tracking-tight ps-gold-text truncate">
                  {state.brandConfig.appName}
                </div>
                <div className="text-xs text-[#8D877D] truncate">
                  {state.brandConfig.appSubtitle}
                </div>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Fechar menu lateral"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/5 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Recolher menu lateral"
                title="Recolher menu"
                className="p-1.5 rounded-lg text-[#8D877D] hover:text-[#E6C567] hover:bg-[#D4AF37]/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Navigation Groups */}
        <nav
          aria-label="Módulos do painel"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        >
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              navigate('/');
            }}
            title="Voltar ao Início (mantém sua sessão)"
            aria-label="Voltar ao Início"
            className={`w-full flex items-center ${
              isCompact ? 'justify-center px-2' : 'gap-2.5 px-3'
            } py-2.5 rounded-xl text-xs sm:text-sm font-medium border border-[#D4AF37]/25 bg-[#D4AF37]/8 text-[#F3D578] hover:bg-[#D4AF37]/16 hover:border-[#D4AF37]/45 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]`}
          >
            <Home className="w-4 h-4 shrink-0 text-[#E6C567]" />
            {!isCompact && (
              <span className="truncate whitespace-nowrap">Voltar ao Início</span>
            )}
          </button>

          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group);
            return (
              <div key={group}>
                {!isCompact && (
                  <div className="px-3 mb-2 text-[11px] font-medium text-[#7C766C]">
                    {group}
                  </div>
                )}
                <ul className="space-y-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isConfig = item.id === 'configuracoes';
                    const active = isConfig
                      ? activeModule === 'configuracoes' && configSection === 'conta'
                      : activeModule === item.id;
                    const segurancaActive =
                      isConfig &&
                      activeModule === 'configuracoes' &&
                      configSection === 'seguranca';
                    const themesActive =
                      isConfig &&
                      activeModule === 'configuracoes' &&
                      configSection === 'temas';
                    const aberturaActive =
                      isConfig &&
                      activeModule === 'configuracoes' &&
                      configSection === 'abertura';
                    const count = getBadgeCount(item.id);
                    return (
                      <li key={item.id} className="space-y-1">
                        <button
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          title={isCompact ? item.label : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={`w-full flex items-center ${
                            isCompact ? 'justify-center px-2' : 'justify-between px-3'
                          } py-2.5 rounded-xl text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                            active
                              ? 'bg-gradient-to-r from-[#D4AF37]/18 via-[#D4AF37]/10 to-transparent text-[#F8E49D] border border-[#D4AF37]/35 shadow-[inset_0_1px_0_rgba(243,213,120,0.18)]'
                              : 'text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/[0.04] border border-transparent'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`w-[18px] h-[18px] shrink-0 ${
                                active ? 'text-[#E6C567]' : 'text-[#8D877D]'
                              }`}
                            />
                            {!isCompact && (
                              <span className="truncate whitespace-nowrap">
                                {item.label}
                              </span>
                            )}
                          </span>
                          {!isCompact && count > 0 && (
                            <span className="font-mono text-xs tabular-nums text-[#E6C567] pl-2 shrink-0">
                              {count}
                            </span>
                          )}
                        </button>

                        {isConfig && (
                          <>
                            <button
                              type="button"
                              onClick={handleSelectSeguranca}
                              title={isCompact ? 'Segurança e Autenticação' : undefined}
                              aria-current={segurancaActive ? 'page' : undefined}
                              className={`w-full flex items-center ${
                                isCompact ? 'justify-center px-2 py-2' : 'gap-2.5 pl-9 pr-3 py-2'
                              } rounded-xl text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                                segurancaActive
                                  ? 'bg-gradient-to-r from-[#D4AF37]/18 via-[#D4AF37]/10 to-transparent text-[#F8E49D] border border-[#D4AF37]/35 shadow-[inset_0_1px_0_rgba(243,213,120,0.18)]'
                                  : 'text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/[0.04] border border-transparent'
                              }`}
                            >
                              <ShieldCheck
                                className={`w-4 h-4 shrink-0 ${
                                  segurancaActive ? 'text-[#E6C567]' : 'text-[#8D877D]'
                                }`}
                              />
                              {!isCompact && (
                                <span className="truncate whitespace-nowrap">
                                  Segurança e Autenticação
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={handleSelectTemas}
                              title={isCompact ? 'Temas e Aparência' : undefined}
                              aria-current={themesActive ? 'page' : undefined}
                              className={`w-full flex items-center ${
                                isCompact ? 'justify-center px-2 py-2' : 'gap-2.5 pl-9 pr-3 py-2'
                              } rounded-xl text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                                themesActive
                                  ? 'bg-gradient-to-r from-[#D4AF37]/18 via-[#D4AF37]/10 to-transparent text-[#F8E49D] border border-[#D4AF37]/35 shadow-[inset_0_1px_0_rgba(243,213,120,0.18)]'
                                  : 'text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/[0.04] border border-transparent'
                              }`}
                            >
                              <Palette
                                className={`w-4 h-4 shrink-0 ${
                                  themesActive ? 'text-[#E6C567]' : 'text-[#8D877D]'
                                }`}
                              />
                              {!isCompact && (
                                <span className="truncate whitespace-nowrap">
                                  Temas e Aparência
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={handleSelectAbertura}
                              title={isCompact ? 'Abertura Cinematográfica' : undefined}
                              aria-current={aberturaActive ? 'page' : undefined}
                              className={`w-full flex items-center ${
                                isCompact ? 'justify-center px-2 py-2' : 'gap-2.5 pl-9 pr-3 py-2'
                              } rounded-xl text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                                aberturaActive
                                  ? 'bg-gradient-to-r from-[#D4AF37]/18 via-[#D4AF37]/10 to-transparent text-[#F8E49D] border border-[#D4AF37]/35 shadow-[inset_0_1px_0_rgba(243,213,120,0.18)]'
                                  : 'text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/[0.04] border border-transparent'
                              }`}
                            >
                              <Film
                                className={`w-4 h-4 shrink-0 ${
                                  aberturaActive ? 'text-[#E6C567]' : 'text-[#8D877D]'
                                }`}
                              />
                              {!isCompact && (
                                <span className="truncate whitespace-nowrap">
                                  Abertura Cinematográfica
                                </span>
                              )}
                            </button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Bottom Expand / Account Footer */}
        <div className="p-3 border-t border-[#D4AF37]/14 shrink-0 space-y-2">
          {!isMobileDrawer && isCompact ? (
            <>
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Expandir menu lateral"
                title="Expandir menu"
                className="w-full flex items-center justify-center py-2.5 rounded-xl text-[#A8A296] hover:text-[#E6C567] hover:bg-[#D4AF37]/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                aria-label="Encerrar sessão"
                title="Sair"
                className="w-full flex items-center justify-center py-2 rounded-xl text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSelect('configuracoes')}
                className="flex-1 min-w-0 flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.04] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                <ProfileAvatar3D
                  src={adminAvatar}
                  name={state.account.ownerName}
                  role="admin"
                  size="sm"
                  shape="rounded"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[#F4EFE6] truncate">
                    {state.account.ownerName}
                  </div>
                  <div className="text-xs text-[#8D877D] truncate">
                    {state.account.roleTitle}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                aria-label="Encerrar sessão"
                title="Sair do painel"
                className="p-2.5 rounded-xl border border-rose-500/20 text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed Collapsible Rail */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[78px]' : 'w-[268px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div
            ref={mobileDrawerRef}
            onPointerDown={(e) => e.stopPropagation()}
            className="relative w-[280px] max-w-[85vw] h-full z-10"
          >
            {sidebarContent(true)}
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={async () => {
          await logout();
          navigate('/', { replace: true });
        }}
        title="Encerrar Sessão"
        description={`Deseja sair da conta administrativa do ${state.brandConfig.appName}?`}
        confirmLabel="Sair"
        danger
      />
    </>
  );
}
