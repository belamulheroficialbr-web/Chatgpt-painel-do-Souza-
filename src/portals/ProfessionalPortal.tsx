import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Image as ImageIcon,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../store/useAuth';
import { STUDIO_ASSETS, usePanelStore } from '../store/usePanelStore';
import { useOverlayDismiss } from '../hooks/useOverlayDismiss';
import { apiRequest } from '../utils/apiClient';
import { formatDate, formatDateTime } from '../utils/formatters';
import { uploadToStorage } from '../utils/storageUpload';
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

type ProfTab =
  | 'agenda'
  | 'historico'
  | 'chat'
  | 'galeria'
  | 'notificacoes'
  | 'configuracoes';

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

export function ProfessionalPortal() {
  const { user } = useAuth();
  const { state } = usePanelStore();
  const [activeTab, setActiveTab] = useState<ProfTab>('agenda');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [notifications, setNotifications] = useState<UserNotif[]>([]);

  // Complete/Confirm/Cancel Appointment
  const [completingAppt, setCompletingAppt] = useState<Appointment | null>(null);
  const [procedureSummary, setProcedureSummary] = useState('');
  const [statusConfirm, setStatusConfirm] = useState<{
    id: string;
    status: Appointment['status'];
  } | null>(null);

  // Add own schedule block
  const [newApptOpen, setNewApptOpen] = useState(false);
  const [newApptForm, setNewApptForm] = useState({
    clientName: '',
    serviceTitle: '',
    date: new Date().toISOString().slice(0, 10),
    time: '10:00',
    notes: '',
  });

  // Gallery
  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [galleryForm, setGalleryForm] = useState({
    title: '',
    category: 'Procedimento',
    imageUrl: '',
  });
  const [deletePhotoId, setDeletePhotoId] = useState<string | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [galleryUpload, setGalleryUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);

  useOverlayDismiss({
    open: mobileOpen,
    onDismiss: () => setMobileOpen(false),
    containerRef: mobileDrawerRef,
    lockScroll: true,
  });

  const loadAll = useCallback(async () => {
    const [apptRes, galRes, notifRes] = await Promise.all([
      apiRequest<{ appointments: Appointment[] }>('/api/appointments'),
      apiRequest<{ items: GalleryItem[] }>('/api/gallery'),
      apiRequest<{ notifications: UserNotif[] }>('/api/notifications'),
    ]);
    if (apptRes.ok && apptRes.data) setAppointments(apptRes.data.appointments);
    if (galRes.ok && galRes.data) setGallery(galRes.data.items);
    if (notifRes.ok && notifRes.data) setNotifications(notifRes.data.notifications);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleStatusConfirm = async () => {
    if (!statusConfirm || modalBusy) return;
    setModalBusy(true);
    const res = await apiRequest<{ appointment: Appointment }>(
      `/api/appointments/${statusConfirm.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: statusConfirm.status }),
      }
    );
    setModalBusy(false);
    if (res.ok && res.data) {
      setAppointments((prev) =>
        prev.map((a) => (a.id === statusConfirm.id ? res.data!.appointment : a))
      );
    }
    setStatusConfirm(null);
  };

  const handleCompleteProcedure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingAppt || modalBusy) return;
    setModalBusy(true);
    const res = await apiRequest<{ appointment: Appointment }>(
      `/api/appointments/${completingAppt.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'Concluido',
          procedureSummary,
        }),
      }
    );
    setModalBusy(false);
    if (res.ok && res.data) {
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === completingAppt.id ? res.data!.appointment : a
        )
      );
      setCompletingAppt(null);
      setProcedureSummary('');
    }
  };

  const handleCreateOwnAppt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modalBusy) return;
    setModalBusy(true);
    const res = await apiRequest<{ appointment: Appointment }>(
      '/api/appointments',
      {
        method: 'POST',
        body: JSON.stringify(newApptForm),
      }
    );
    setModalBusy(false);
    if (res.ok && res.data) {
      setAppointments((prev) => [res.data!.appointment, ...prev]);
      setNewApptOpen(false);
      setNewApptForm({
        clientName: '',
        serviceTitle: '',
        date: new Date().toISOString().slice(0, 10),
        time: '10:00',
        notes: '',
      });
    }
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
      setGalleryForm({ title: '', category: 'Procedimento', imageUrl: '' });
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
  const activeSchedule = appointments.filter(
    (a) => a.status === 'Agendado' || a.status === 'Confirmado'
  );
  const historyList = appointments.filter(
    (a) => a.status === 'Concluido' || a.status === 'Cancelado'
  );

  const navItems: {
    id: ProfTab;
    label: string;
    icon: typeof Calendar;
    badge?: number;
  }[] = [
    { id: 'agenda', label: 'Agenda & Clientes', icon: Calendar },
    { id: 'historico', label: 'Procedimentos & Histórico', icon: ClipboardCheck },
    { id: 'chat', label: 'Chat com Clientes', icon: MessageSquare },
    { id: 'galeria', label: 'Galeria Profissional', icon: ImageIcon },
    { id: 'notificacoes', label: 'Notificações', icon: Bell, badge: unreadNotifs },
    { id: 'configuracoes', label: 'Configurações & Conta', icon: Settings },
  ];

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
              name={user?.name || 'Profissional'}
              role="profissional"
              size="sm"
              shape="rounded"
            />
            {!compact && (
              <div className="min-w-0">
                <div className="font-display font-bold text-sm ps-gold-text truncate">
                  {state.brandConfig.appName} · Profissional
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
                name={user?.name || 'Profissional'}
                role="profissional"
                size="sm"
                shape="circle"
                status="online"
              />
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#F4EFE6] truncate">
                  {user?.name}
                </div>
                <div className="text-xs text-[#8D877D] truncate">
                  {user?.specialties || 'Profissional'}
                </div>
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
        <header className="sticky top-0 z-30 h-[72px] bg-[#080A0E]/90 backdrop-blur-md border-b border-[#D4AF37]/14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl ps-outline-button shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-[#8D877D] truncate">
                {state.brandConfig.appName} · Ambiente do Profissional
              </div>
              <h1 className="font-display text-lg font-semibold text-[#F4EFE6] truncate">
                {navItems.find((i) => i.id === activeTab)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setNewApptOpen(true)}
              className="ps-gold-button inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Horário</span>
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
                role="profissional"
                size="xs"
                shape="circle"
                status="online"
              />
              <span className="text-xs font-medium text-[#F4EFE6] max-w-[96px] truncate hidden md:inline">
                {user?.name?.split(' ')[0] || 'Conta'}
              </span>
            </button>
          </div>
        </header>

        <main
          className={
            activeTab === 'chat'
              ? 'flex-1 flex flex-col min-h-0 p-2 sm:p-4 lg:p-5 h-[calc(100dvh-72px)] max-w-[1600px] w-full mx-auto'
              : 'flex-1 p-4 sm:p-6 lg:p-8 max-w-[1520px] w-full mx-auto space-y-6'
          }
        >
          {/* Professional Profile Banner (hidden in chat mode for full messenger height) */}
          {activeTab !== 'chat' && (
            <section className="ps-surface rounded-2xl overflow-hidden">
              <div className="relative h-32 sm:h-40 bg-[#090B0F]">
                <ResilientImage
                  src={user?.bannerUrl || STUDIO_ASSETS.vitrineBanner}
                  alt="Banner profissional"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F14] via-black/45 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ProfileAvatar3D
                      src={user?.avatarUrl}
                      name={user?.name || 'Profissional'}
                      role="profissional"
                      size="lg"
                      shape="rounded"
                      status="online"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-semibold text-[#F4EFE6] truncate">
                        {user?.name}
                      </h2>
                      <p className="text-xs text-[#E6C567] truncate">
                        {user?.specialties || 'Especialista Autorizado'} · @
                        {user?.username}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('configuracoes')}
                    className="ps-outline-button px-3 py-1.5 rounded-xl text-xs font-medium bg-black/50 backdrop-blur-sm shrink-0"
                  >
                    Editar Dados
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* TAB 1: AGENDA & AGENDAMENTOS */}
          {activeTab === 'agenda' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="ps-surface rounded-2xl p-5">
                  <div className="text-xs text-[#A8A296]">Agendamentos Ativos</div>
                  <div className="font-mono text-2xl font-semibold text-[#F4EFE6] mt-1 tabular-nums">
                    {activeSchedule.length}
                  </div>
                </div>
                <div className="ps-surface rounded-2xl p-5">
                  <div className="text-xs text-[#A8A296]">Procedimentos Concluídos</div>
                  <div className="font-mono text-2xl font-semibold text-emerald-400 mt-1 tabular-nums">
                    {appointments.filter((a) => a.status === 'Concluido').length}
                  </div>
                </div>
                <div className="ps-surface rounded-2xl p-5">
                  <div className="text-xs text-[#A8A296]">Fotos no Portfólio</div>
                  <div className="font-mono text-2xl font-semibold text-[#E6C567] mt-1 tabular-nums">
                    {gallery.length}
                  </div>
                </div>
              </div>

              {activeSchedule.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="Nenhum agendamento pendente"
                  description="Seus próximos atendimentos com clientes aparecerão aqui conforme forem agendados."
                  actionLabel="Registrar horário na agenda"
                  onAction={() => setNewApptOpen(true)}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeSchedule.map((a) => (
                    <div
                      key={a.id}
                      className="ps-surface rounded-2xl p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-mono text-xs text-[#E6C567]">
                            {a.code} · {formatDate(a.date)} às {a.time}
                          </div>
                          <h3 className="font-display text-base font-semibold text-[#F4EFE6] mt-1">
                            {a.serviceTitle}
                          </h3>
                          <div className="text-xs text-[#A8A296]">
                            Cliente: {a.clientName} · Status: {a.status}
                          </div>
                        </div>
                      </div>
                      {a.notes && (
                        <p className="text-xs text-[#D5CFC4] bg-[#090B0F] rounded-xl p-3 border ps-hairline">
                          {a.notes}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t ps-hairline">
                        {a.status === 'Agendado' && (
                          <button
                            type="button"
                            onClick={() =>
                              setStatusConfirm({ id: a.id, status: 'Confirmado' })
                            }
                            className="ps-outline-button px-3 py-1.5 rounded-lg text-xs font-medium"
                          >
                            Confirmar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCompletingAppt(a);
                            setProcedureSummary(a.procedureSummary || '');
                          }}
                          className="ps-gold-button px-3 py-1.5 rounded-lg text-xs font-semibold"
                        >
                          Concluir Procedimento
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setStatusConfirm({ id: a.id, status: 'Cancelado' })
                          }
                          className="px-3 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: HISTÓRICO */}
          {activeTab === 'historico' && (
            <>
              {historyList.length === 0 ? (
                <EmptyState
                  icon={ClipboardCheck}
                  title="Sem histórico de procedimentos ainda"
                  description="Atendimentos concluídos ou cancelados ficam registrados com resumo técnico nesta área."
                />
              ) : (
                <div className="ps-surface rounded-2xl divide-y divide-white/[0.05]">
                  {historyList.map((a) => (
                    <div key={a.id} className="p-5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-[#E6C567]">
                          {a.code} · {formatDate(a.date)} às {a.time}
                        </span>
                        <span
                          className={
                            a.status === 'Concluido'
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }
                        >
                          {a.status}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-[#F4EFE6]">
                        {a.serviceTitle} — {a.clientName}
                      </div>
                      {a.procedureSummary && (
                        <p className="text-xs text-[#A8A296]">
                          Resumo do procedimento: {a.procedureSummary}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* TAB 3: CHAT */}
          {activeTab === 'chat' && <IntegratedChatView fullHeight />}

          {/* TAB 4: GALERIA */}
          {activeTab === 'galeria' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#F4EFE6]">
                    Galeria Profissional
                  </h3>
                  <p className="text-xs text-[#8D877D]">
                    Registros autorizados de procedimentos e portfólio próprio.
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
                  title="Nenhuma foto enviada"
                  description="Envie imagens do seu dispositivo para montar seu portfólio profissional."
                  actionLabel="Adicionar foto"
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

          {/* TAB 5: NOTIFICAÇÕES */}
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
                  description="Novos agendamentos e mensagens de clientes aparecerão aqui."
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

          {/* TAB 6: CONFIGURAÇÕES */}
          {activeTab === 'configuracoes' && <PortalAccountSettings />}
        </main>
      </div>

      {/* Modal: Complete Procedure */}
      <Modal
        open={Boolean(completingAppt)}
        onClose={() => setCompletingAppt(null)}
        title="Concluir Procedimento"
        busy={modalBusy}
        isDirty={Boolean(
          completingAppt && procedureSummary !== (completingAppt.procedureSummary || '')
        )}
        subtitle={
          completingAppt
            ? `${completingAppt.serviceTitle} · ${completingAppt.clientName}`
            : undefined
        }
      >
        <form onSubmit={handleCompleteProcedure} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">
              Resumo do Procedimento Realizado
            </span>
            <textarea
              rows={3}
              required
              disabled={modalBusy}
              value={procedureSummary}
              onChange={(e) => setProcedureSummary(e.target.value)}
              placeholder="Descreva o atendimento ou observações técnicas..."
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <div className="flex justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              disabled={modalBusy}
              onClick={() => setCompletingAppt(null)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={modalBusy}
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              {modalBusy ? 'Finalizando...' : 'Finalizar Atendimento'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Own Schedule */}
      <Modal
        open={newApptOpen}
        onClose={() => setNewApptOpen(false)}
        title="Adicionar Horário na Agenda"
        busy={modalBusy}
        isDirty={Boolean(
          newApptForm.clientName || newApptForm.serviceTitle || newApptForm.notes
        )}
      >
        <form onSubmit={handleCreateOwnAppt} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">
              Cliente / Identificação
            </span>
            <input
              type="text"
              required
              value={newApptForm.clientName}
              onChange={(e) =>
                setNewApptForm({ ...newApptForm, clientName: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D5CFC4]">Procedimento</span>
            <input
              type="text"
              required
              value={newApptForm.serviceTitle}
              onChange={(e) =>
                setNewApptForm({ ...newApptForm, serviceTitle: e.target.value })
              }
              className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Data</span>
              <input
                type="date"
                required
                value={newApptForm.date}
                onChange={(e) =>
                  setNewApptForm({ ...newApptForm, date: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D5CFC4]">Horário</span>
              <input
                type="time"
                required
                value={newApptForm.time}
                onChange={(e) =>
                  setNewApptForm({ ...newApptForm, time: e.target.value })
                }
                className="w-full ps-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
              />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t ps-hairline">
            <button
              type="button"
              disabled={modalBusy}
              onClick={() => setNewApptOpen(false)}
              className="ps-outline-button px-4 py-2 rounded-xl text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={modalBusy}
              className="ps-gold-button px-5 py-2 rounded-xl text-sm font-semibold"
            >
              {modalBusy ? 'Salvando...' : 'Salvar Horário'}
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
                : 'Selecionar imagem'}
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
        open={Boolean(statusConfirm)}
        onClose={() => setStatusConfirm(null)}
        onConfirm={handleStatusConfirm}
        busy={modalBusy}
        danger={statusConfirm?.status === 'Cancelado'}
        title={
          statusConfirm?.status === 'Cancelado'
            ? 'Confirmar Cancelamento'
            : 'Confirmar Agendamento'
        }
        description={
          statusConfirm?.status === 'Cancelado'
            ? 'Deseja cancelar este agendamento do cliente?'
            : 'Deseja confirmar este horário na sua agenda?'
        }
        confirmLabel="Confirmar"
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
