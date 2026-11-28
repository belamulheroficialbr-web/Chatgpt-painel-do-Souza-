import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCheck,
  ImagePlus,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth, AuthUser } from '../store/useAuth';
import { usePanelStore } from '../store/usePanelStore';
import { ChatTicket, TicketStatus } from '../types/panel';
import { apiRequest } from '../utils/apiClient';
import { formatDateTime } from '../utils/formatters';
import { deleteUserUpload, uploadToStorage } from '../utils/storageUpload';
import { AdminMasterAgentChat } from '../components/chat/AdminMasterAgentChat';
import { ChatCompactMenu } from '../components/shared/ChatCompactMenu';
import { EmojiPickerPopover } from '../components/shared/EmojiPickerPopover';
import { IntegratedChatView } from '../components/shared/IntegratedChatView';
import { ProfileAvatar3D } from '../components/shared/ProfileAvatar3D';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { Modal } from '../components/ui/Modal';
import { ResilientImage } from '../components/ui/ResilientImage';
import {
  INITIAL_UPLOAD_STATUS,
  UploadStatusBanner,
  UploadStatusState,
} from '../components/ui/UploadStatusBanner';

const QUICK_REPLIES = [
  'Olá! Obrigado por entrar em contato com a Vitrine Bela Mulher. Como posso ajudar hoje?',
  'Seu pedido está em preparação e assim que for despachado enviaremos o código de rastreio.',
  'Confirmamos a disponibilidade deste item em nosso estoque imediato.',
];

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function statusToDot(status: TicketStatus): 'online' | 'busy' | 'offline' {
  if (status === 'Aberto') return 'busy';
  if (status === 'Em atendimento') return 'online';
  return 'offline';
}

export function ChatModule() {
  const { user } = useAuth();
  const {
    state,
    createChatTicket,
    sendChatMessage,
    updateTicketStatus,
    deleteChatTicket,
  } = usePanelStore();

  const [chatTab, setChatTab] = useState<'agente' | 'tickets' | 'integrado'>('agente');
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState<string | null>(
    null
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    state.chatTickets[0]?.id ?? null
  );
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [replyText, setReplyText] = useState('');
  const [replyImage, setReplyImage] = useState('');
  const [replyUpload, setReplyUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [userAvatarLookup, setUserAvatarLookup] = useState<Map<string, string>>(
    new Map()
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<{ users: AuthUser[] }>('/api/admin/users').then((res) => {
      if (!active || !res.ok || !res.data?.users) return;
      const map = new Map<string, string>();
      for (const u of res.data.users) {
        if (u.avatarUrl) {
          map.set(u.id, u.avatarUrl);
          if (u.email) map.set(u.email.trim().toLowerCase(), u.avatarUrl);
          if (u.name) map.set(u.name.trim().toLowerCase(), u.avatarUrl);
        }
      }
      setUserAvatarLookup(map);
    });
    return () => {
      active = false;
    };
  }, []);

  const [newForm, setNewForm] = useState({
    customerId: '',
    customerName: '',
    customerContact: '',
    subject: '',
    channel: 'WhatsApp' as ChatTicket['channel'],
    initialMessage: '',
  });

  useEffect(() => {
    if (!selectedId && state.chatTickets.length > 0) {
      setSelectedId(state.chatTickets[0].id);
    }
  }, [selectedId, state.chatTickets]);

  const openTicketsCount = useMemo(
    () => state.chatTickets.filter((t) => t.status !== 'Resolvido').length,
    [state.chatTickets]
  );

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.chatTickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      const lastMsg = t.messages[t.messages.length - 1]?.content ?? '';
      return (
        t.customerName.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.protocol.toLowerCase().includes(q) ||
        lastMsg.toLowerCase().includes(q)
      );
    });
  }, [state.chatTickets, statusFilter, searchQuery]);

  const activeTicket = useMemo(
    () => state.chatTickets.find((t) => t.id === selectedId) ?? null,
    [state.chatTickets, selectedId]
  );

  useEffect(() => {
    if (activeTicket) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeTicket?.id, activeTicket?.messages.length]);

  useEffect(() => {
    if (!replyText && textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.overflowY = 'hidden';
    }
  }, [replyText]);

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setReplyText(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 80);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 80 ? 'auto' : 'hidden';
  };

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setReplyText((prev) => `${prev}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? replyText.length;
    const end = el.selectionEnd ?? replyText.length;
    const next = `${replyText.slice(0, start)}${emoji}${replyText.slice(end)}`;
    setReplyText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const resolveCustomerAvatar = (ticket: ChatTicket): string | undefined => {
    if (ticket.customerId && userAvatarLookup.has(ticket.customerId)) {
      return userAvatarLookup.get(ticket.customerId);
    }
    const contactKey = ticket.customerContact.trim().toLowerCase();
    if (contactKey && userAvatarLookup.has(contactKey)) {
      return userAvatarLookup.get(contactKey);
    }
    const nameKey = ticket.customerName.trim().toLowerCase();
    return userAvatarLookup.get(nameKey);
  };

  const handleSelectCustomer = (id: string) => {
    setNewForm((prev) => {
      const cust = state.customers.find((c) => c.id === id);
      if (!cust) return { ...prev, customerId: '' };
      return {
        ...prev,
        customerId: id,
        customerName: cust.name,
        customerContact: cust.phone || cust.email,
      };
    });
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.customerName.trim() || !newForm.subject.trim()) return;
    const createdId = createChatTicket({
      customerId: newForm.customerId || null,
      customerName: newForm.customerName.trim(),
      customerContact: newForm.customerContact.trim(),
      subject: newForm.subject.trim(),
      channel: newForm.channel,
      initialMessage: newForm.initialMessage,
    });
    setSelectedId(createdId);
    setModalOpen(false);
    setNewForm({
      customerId: '',
      customerName: '',
      customerContact: '',
      subject: '',
      channel: 'WhatsApp',
      initialMessage: '',
    });
  };

  const handleReplyFileAttach = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setReplyUpload({
      status: 'uploading',
      progress: 5,
      message: `Enviando "${file.name}"...`,
    });

    const res = await uploadToStorage({
      bucket: 'user-uploads',
      file,
      folder: 'chat',
      allowVideo: false,
      onProgress: (progress) =>
        setReplyUpload((prev) => ({
          ...prev,
          progress,
        })),
    });

    if (!res.ok || !res.url) {
      setReplyUpload({
        status: 'error',
        progress: 0,
        message: res.error || 'Não foi possível enviar a imagem.',
      });
      return;
    }

    setReplyImage(res.url);
    setReplyUpload({
      status: 'success',
      progress: 100,
      message: 'Imagem anexada.',
    });
  };

  const submitReply = () => {
    if (replyUpload.status === 'uploading') return;

    if (!activeTicket) {
      const draft = replyText.trim();
      if (draft) {
        setNewForm((prev) => ({
          ...prev,
          initialMessage: draft,
        }));
        setReplyText('');
      }
      setModalOpen(true);
      return;
    }

    if (!replyText.trim() && !replyImage) return;

    sendChatMessage(
      activeTicket.id,
      'atendente',
      replyText.trim() || 'Imagem enviada',
      replyImage || undefined
    );
    setReplyText('');
    setReplyImage('');
    setReplyUpload(INITIAL_UPLOAD_STATUS);
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    submitReply();
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitReply();
    }
  };

  const hasTickets = state.chatTickets.length > 0;

  return (
    <div className="max-w-4xl mx-auto w-full flex flex-col gap-2.5">
      {/* Slim Centered Switcher separating Agente Mestre, Chamados do Painel vs Chat Cliente ↔ Profissional */}
      <div className="flex items-center justify-center sm:justify-start shrink-0">
        <div className="inline-flex items-center p-1 rounded-xl ps-surface-subtle border border-[#D4AF37]/20 max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setChatTab('agente')}
            className={`min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              chatTab === 'agente'
                ? 'ps-gold-button font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span>Agente Mestre</span>
          </button>

          <button
            type="button"
            onClick={() => setChatTab('tickets')}
            className={`min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              chatTab === 'tickets'
                ? 'ps-gold-button font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>Chamados</span>
            {openTicketsCount > 0 && (
              <span
                className={`font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded-full ${
                  chatTab === 'tickets'
                    ? 'bg-black/20 text-current'
                    : 'bg-[#D4AF37]/15 text-[#E6C567]'
                }`}
              >
                {openTicketsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setChatTab('integrado')}
            className={`min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              chatTab === 'integrado'
                ? 'ps-gold-button font-semibold'
                : 'text-[#A8A296] hover:text-[#F4EFE6]'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Cliente ↔ Profissional</span>
          </button>
        </div>
      </div>

      {chatTab === 'agente' ? (
        <AdminMasterAgentChat />
      ) : chatTab === 'integrado' ? (
        <IntegratedChatView />
      ) : (
        <>
          <div
            className={`ps-surface rounded-2xl flex flex-col md:flex-row border border-[#D4AF37]/20 bg-[#07090E] shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] ${
              hasTickets
                ? 'min-h-[300px] h-[min(500px,78dvh)] sm:h-[540px] max-h-[min(620px,calc(100dvh-165px))]'
                : 'min-h-[280px] max-h-[360px]'
            }`}
          >
            {/* Slim Desktop Ticket Rail (only shown when tickets exist) */}
            {hasTickets && (
              <aside className="hidden md:flex md:w-[220px] shrink-0 border-r ps-hairline flex-col min-h-0 bg-[#090B10] rounded-l-2xl overflow-hidden">
                <div className="p-2 border-b ps-hairline shrink-0">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8D877D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar chamado..."
                      className="w-full ps-input rounded-xl pl-7 pr-6 py-1 text-xs min-h-[32px]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Limpar busca"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8D877D] hover:text-[#F4EFE6]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
                  {filteredTickets.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-[#8D877D]">
                      Nenhum chamado para este filtro.
                    </div>
                  ) : (
                    filteredTickets.map((t) => {
                      const isSelected = activeTicket?.id === t.id;
                      const lastMsg = t.messages[t.messages.length - 1];
                      const lastTimestamp = lastMsg?.createdAt || t.updatedAt;
                      const customerAvatar = resolveCustomerAvatar(t);
                      const pendingCount =
                        t.status !== 'Resolvido'
                          ? Math.max(
                              1,
                              t.messages.filter((m) => m.sender === 'cliente').length
                            )
                          : 0;

                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedId(t.id)}
                          className={`w-full px-2.5 py-2 text-left transition-colors flex items-center gap-2 ${
                            isSelected
                              ? 'bg-[#D4AF37]/12 border-l-2 border-l-[#D4AF37]'
                              : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <ProfileAvatar3D
                            src={customerAvatar}
                            name={t.customerName}
                            role="cliente"
                            size="xs"
                            shape="circle"
                            status={statusToDot(t.status)}
                          />

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-semibold text-xs text-[#F4EFE6] truncate">
                                {t.customerName}
                              </span>
                              <span
                                className={`font-mono text-[10px] tabular-nums shrink-0 ${
                                  pendingCount > 0 ? 'text-[#E6C567]' : 'text-[#8D877D]'
                                }`}
                              >
                                {formatShortTime(lastTimestamp)}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-[11px] text-[#A8A296] truncate">
                                {lastMsg
                                  ? `${lastMsg.sender === 'atendente' ? 'Você: ' : ''}${
                                      lastMsg.imageUrl && !lastMsg.content
                                        ? 'Imagem enviada'
                                        : lastMsg.content
                                    }`
                                  : t.subject}
                              </p>

                              {pendingCount > 0 ? (
                                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#D4AF37] text-[#08090C] font-mono text-[9px] font-bold inline-flex items-center justify-center tabular-nums shrink-0">
                                  {pendingCount}
                                </span>
                              ) : (
                                <CheckCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>
            )}

            {/* Always-Accessible Ticket Chat Window */}
            <section className="flex-1 min-w-0 flex flex-col min-h-0 bg-[#06080C] rounded-2xl md:rounded-l-none">
              <header
                className={`px-3 py-2 border-b ps-hairline bg-[#0B0D14]/95 ${
                  hasTickets ? 'rounded-t-2xl md:rounded-tl-none' : 'rounded-t-2xl'
                } flex items-center justify-between gap-2 shrink-0 relative z-20`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {activeTicket ? (
                    <>
                      <ProfileAvatar3D
                        src={resolveCustomerAvatar(activeTicket)}
                        name={activeTicket.customerName}
                        role="cliente"
                        size="xs"
                        shape="circle"
                        status={statusToDot(activeTicket.status)}
                      />
                      <div className="min-w-0">
                        <h3 className="font-display text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate leading-tight">
                          {activeTicket.customerName}
                        </h3>
                        <div className="flex items-center gap-1.5 text-[10px] text-[#A8A296] truncate leading-tight">
                          <span className="text-[#E6C567] shrink-0">
                            {activeTicket.status}
                          </span>
                          <span>·</span>
                          <span className="truncate">{activeTicket.channel}</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-8 h-8 rounded-full bg-[#D4AF37]/12 border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                        <MessageSquare className="w-3.5 h-3.5 text-[#E6C567]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate leading-tight">
                          Atendimento ao Cliente
                        </h3>
                        <p className="text-[10px] text-[#A8A296] truncate leading-tight">
                          Central de chamados
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    aria-label="Novo atendimento"
                    title="Novo atendimento"
                    className="ps-gold-button min-h-[32px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Novo</span>
                  </button>

                  <ChatCompactMenu
                    compact
                    align="center"
                    label="Menu"
                    activeDot={statusFilter !== 'all'}
                    ariaLabel="Menu central do chat: histórico, filtros e ferramentas"
                    title="Histórico, Filtros e Opções"
                  >
                    {(close) => (
                      <div className="space-y-2.5">
                        {/* Busca & Histórico de Chamados */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between px-1 text-[11px] font-medium text-[#8D877D]">
                            <span>Chamados ({state.chatTickets.length})</span>
                            {statusFilter !== 'all' && (
                              <button
                                type="button"
                                onClick={() => setStatusFilter('all')}
                                className="text-[#E6C567] hover:underline"
                              >
                                Limpar filtro
                              </button>
                            )}
                          </div>

                          {state.chatTickets.length > 0 && (
                            <div className="relative">
                              <Search className="w-3 h-3 text-[#8D877D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Filtrar por cliente ou assunto..."
                                className="w-full ps-input rounded-lg pl-7 pr-2.5 py-1 text-[11px] min-h-[30px]"
                              />
                            </div>
                          )}

                          {filteredTickets.length > 0 ? (
                            <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                              {filteredTickets.slice(0, 12).map((t) => {
                                const active = t.id === activeTicket?.id;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedId(t.id);
                                      close();
                                    }}
                                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-[11px] transition-colors ${
                                      active
                                        ? 'bg-[#D4AF37]/18 text-[#F3D578] font-semibold'
                                        : 'text-[#D5CFC4] hover:bg-white/[0.05]'
                                    }`}
                                  >
                                    <span className="truncate">{t.customerName}</span>
                                    <span className="text-[10px] font-mono text-[#8D877D] shrink-0">
                                      {t.status}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="px-1 text-[11px] text-[#8D877D]">
                              Nenhum chamado em aberto.
                            </p>
                          )}
                        </div>

                        {/* Filtros em Grade 2x2 */}
                        <div className="space-y-1 pt-1.5 border-t ps-hairline">
                          <div className="px-1 text-[11px] font-medium text-[#8D877D]">
                            Filtrar por status
                          </div>
                          <div className="grid grid-cols-2 gap-1">
                            {(['all', 'Aberto', 'Em atendimento', 'Resolvido'] as const).map(
                              (st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => setStatusFilter(st)}
                                  className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-[11px] transition-colors ${
                                    statusFilter === st
                                      ? 'bg-[#D4AF37]/18 text-[#F3D578] font-semibold'
                                      : 'bg-white/[0.03] text-[#D5CFC4] hover:bg-white/[0.06]'
                                  }`}
                                >
                                  <span className="truncate">
                                    {st === 'all' ? 'Todos' : st}
                                  </span>
                                  {statusFilter === st && (
                                    <Check className="w-3 h-3 text-[#E6C567] shrink-0" />
                                  )}
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        {/* Chamado Atual: Detalhes, Status & Respostas Rápidas */}
                        {activeTicket && (
                          <>
                            <div className="space-y-1.5 pt-1.5 border-t ps-hairline">
                              <div className="rounded-xl bg-[#0B0D14] border border-white/[0.06] p-2 space-y-1 text-[11px]">
                                <div className="flex justify-between gap-2">
                                  <span className="text-[#8D877D]">Protocolo:</span>
                                  <span className="font-mono text-[#E6C567]">
                                    {activeTicket.protocol}
                                  </span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="text-[#8D877D]">Contato:</span>
                                  <span className="font-mono text-[#F4EFE6] truncate">
                                    {activeTicket.customerContact || 'Não informado'}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-1">
                                {(['Aberto', 'Em atendimento', 'Resolvido'] as const).map(
                                  (st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => {
                                        updateTicketStatus(activeTicket.id, st);
                                        close();
                                      }}
                                      className={`px-1.5 py-1.5 rounded-lg text-[10px] font-medium text-center truncate transition-colors ${
                                        activeTicket.status === st
                                          ? 'bg-[#D4AF37]/20 text-[#F3D578] border border-[#D4AF37]/40'
                                          : 'bg-white/[0.03] text-[#D5CFC4] hover:bg-white/[0.06]'
                                      }`}
                                    >
                                      {st === 'Em atendimento' ? 'Atendendo' : st}
                                    </button>
                                  )
                                )}
                              </div>
                            </div>

                            <div className="space-y-1 pt-1.5 border-t ps-hairline">
                              <div className="px-1 text-[11px] font-medium text-[#8D877D] flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-[#E6C567]" />
                                <span>Respostas rápidas</span>
                              </div>
                              {QUICK_REPLIES.map((tpl, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => {
                                    setReplyText(tpl);
                                    close();
                                  }}
                                  className="w-full text-left text-[11px] px-2 py-1 rounded-lg text-[#D5CFC4] hover:bg-[#D4AF37]/12 hover:text-[#F4EFE6] transition-colors line-clamp-2 leading-snug"
                                >
                                  {tpl}
                                </button>
                              ))}
                            </div>
                          </>
                        )}

                        {/* Excluir chamado ativo (sem duplicar + Novo do cabeçalho) */}
                        {activeTicket && (
                          <div className="pt-1.5 border-t ps-hairline">
                            <button
                              type="button"
                              onClick={() => {
                                close();
                                setConfirmDeleteTicketId(activeTicket.id);
                              }}
                              className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-rose-400 bg-rose-500/10 hover:bg-rose-500/20"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Excluir chamado</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </ChatCompactMenu>
                </div>
              </header>

              {/* Message Thread Area */}
              <div
                className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-2.5 space-y-2.5"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 50% 0%, rgba(212,175,55,0.06) 0%, transparent 65%)',
                }}
              >
                {!activeTicket ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4 py-4 space-y-2.5">
                    <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-center">
                      <MessageSquare className="w-4 h-4 text-[#E6C567]" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-medium text-[#F4EFE6]">
                        {state.chatTickets.length === 0
                          ? 'Nenhum chamado em aberto'
                          : 'Selecione um chamado no menu'}
                      </p>
                      <p className="text-[11px] text-[#8D877D] max-w-xs">
                        Escreva abaixo para abrir um atendimento ou toque em Novo.
                      </p>
                    </div>
                  </div>
                ) : activeTicket.messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#8D877D]">
                    Nenhuma mensagem trocada ainda neste protocolo.
                  </div>
                ) : (
                  activeTicket.messages.map((msg) => {
                    const isStaff = msg.sender === 'atendente';
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-end gap-2 ${
                          isStaff ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {!isStaff && (
                          <ProfileAvatar3D
                            src={resolveCustomerAvatar(activeTicket)}
                            name={msg.senderName}
                            role="cliente"
                            size="xs"
                            shape="circle"
                          />
                        )}

                        <div
                          className={`max-w-[84%] sm:max-w-[75%] px-3.5 py-2.5 text-sm space-y-1.5 shadow-sm ${
                            isStaff
                              ? 'rounded-2xl rounded-br-sm bg-gradient-to-br from-[#D4AF37]/24 via-[#9A7422]/18 to-[#12141B] border border-[#D4AF37]/38 text-[#F4EFE6]'
                              : 'rounded-2xl rounded-bl-sm bg-[#121620] border border-white/10 text-[#E5DFD5]'
                          }`}
                        >
                          {!isStaff && (
                            <div className="text-[10px] font-semibold text-[#E6C567]">
                              {msg.senderName}
                            </div>
                          )}

                          {msg.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(msg.imageUrl!)}
                              className="block rounded-xl overflow-hidden max-w-[210px] border border-[#D4AF37]/25 hover:border-[#D4AF37]/60 transition-colors"
                            >
                              <ResilientImage
                                src={msg.imageUrl}
                                alt="Imagem enviada no atendimento"
                                className="w-full max-h-44 object-cover"
                              />
                            </button>
                          )}

                          <p className="leading-snug whitespace-pre-wrap break-words">
                            {msg.content}
                          </p>

                          <div className="flex items-center justify-end gap-1 text-[9px] font-mono text-[#8D877D]">
                            <span>{formatDateTime(msg.createdAt)}</span>
                            {isStaff && (
                              <CheckCheck className="w-3 h-3 text-[#E6C567]" />
                            )}
                          </div>
                        </div>

                        {isStaff && (
                          <ProfileAvatar3D
                            src={user?.avatarUrl || state.account.avatarUrl}
                            name={msg.senderName}
                            role="admin"
                            size="xs"
                            shape="circle"
                          />
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Always-Accessible Fixed Bottom Compact Composer */}
              <div
                className={`p-2 sm:p-2.5 border-t ps-hairline bg-[#0B0D14]/95 ${
                  hasTickets ? 'rounded-b-2xl md:rounded-bl-none' : 'rounded-b-2xl'
                } space-y-1.5 shrink-0`}
              >
                <UploadStatusBanner state={replyUpload} />

                {replyImage && (
                  <div className="inline-flex items-center gap-2 p-1 pr-2 rounded-xl bg-[#10131C] border border-[#D4AF37]/30 text-xs">
                    <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#D4AF37]/25 shrink-0">
                      <ResilientImage
                        src={replyImage}
                        alt="Prévia da imagem"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-[#E6C567] text-[11px] font-medium">
                      Imagem anexada
                    </span>
                    <button
                      type="button"
                      aria-label="Remover imagem"
                      onClick={() => {
                        void deleteUserUpload({ url: replyImage });
                        setReplyImage('');
                        setReplyUpload(INITIAL_UPLOAD_STATUS);
                      }}
                      className="text-[#A8A296] hover:text-[#F4EFE6] p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <form
                  onSubmit={handleSendReply}
                  className="flex items-center gap-1 rounded-xl bg-[#111520] border border-[#D4AF37]/28 focus-within:border-[#D4AF37]/65 px-1.5 py-1 transition-colors"
                >
                  <EmojiPickerPopover
                    onSelect={handleInsertEmoji}
                    buttonClassName="w-8 h-8"
                  />

                  <label
                    title="Anexar imagem"
                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#E6C567] hover:bg-white/[0.06] cursor-pointer shrink-0 transition-colors"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      disabled={replyUpload.status === 'uploading' || !activeTicket}
                      onChange={(e) => void handleReplyFileAttach(e)}
                      className="hidden"
                    />
                  </label>

                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={replyText}
                    onChange={handleTextareaChange}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={
                      activeTicket
                        ? 'Escreva uma resposta...'
                        : 'Escreva para abrir um atendimento...'
                    }
                    className="flex-1 min-w-0 bg-transparent text-xs sm:text-[13px] text-[#F4EFE6] placeholder:text-[#6E6A63] focus:outline-none resize-none overflow-hidden py-1.5 px-1 min-h-[32px] max-h-[80px] leading-[18px]"
                  />

                  <button
                    type="submit"
                    disabled={
                      replyUpload.status === 'uploading' ||
                      (Boolean(activeTicket) && !replyText.trim() && !replyImage)
                    }
                    aria-label="Enviar mensagem"
                    className="ps-gold-button w-8 h-8 inline-flex items-center justify-center rounded-lg shrink-0 disabled:opacity-45"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </section>
          </div>

          {/* Lightbox Image Modal */}
          <Modal
            open={Boolean(lightboxUrl)}
            onClose={() => setLightboxUrl(null)}
            title="Imagem do Atendimento"
          >
            {lightboxUrl && (
              <div className="rounded-xl overflow-hidden border border-[#D4AF37]/25 bg-black">
                <ResilientImage
                  src={lightboxUrl}
                  alt="Imagem ampliada do atendimento"
                  className="w-full max-h-[70vh] object-contain mx-auto"
                />
              </div>
            )}
          </Modal>

          {/* Modal: New Ticket (Compact & Organized) */}
          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Novo Atendimento"
            subtitle="Preencha os dados para abrir um chamado com o cliente"
          >
            <form onSubmit={handleCreateTicket} className="space-y-3">
              {state.customers.length > 0 && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Vincular Cliente (Opcional)
                  </span>
                  <select
                    value={newForm.customerId}
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm min-h-[38px]"
                  >
                    <option value="">Informar manualmente</option>
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Nome do Cliente
                  </span>
                  <input
                    type="text"
                    required
                    value={newForm.customerName}
                    onChange={(e) =>
                      setNewForm({ ...newForm, customerName: e.target.value })
                    }
                    placeholder="Nome completo"
                    className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm min-h-[38px]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#D5CFC4]">Contato</span>
                  <input
                    type="text"
                    value={newForm.customerContact}
                    onChange={(e) =>
                      setNewForm({ ...newForm, customerContact: e.target.value })
                    }
                    placeholder="Telefone ou e-mail"
                    className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm min-h-[38px]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-[#D5CFC4]">Assunto</span>
                  <input
                    type="text"
                    required
                    value={newForm.subject}
                    onChange={(e) =>
                      setNewForm({ ...newForm, subject: e.target.value })
                    }
                    placeholder="Ex: Dúvida sobre prazo ou produto"
                    className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm min-h-[38px]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#D5CFC4]">Canal</span>
                  <select
                    value={newForm.channel}
                    onChange={(e) =>
                      setNewForm({
                        ...newForm,
                        channel: e.target.value as ChatTicket['channel'],
                      })
                    }
                    className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm min-h-[38px]"
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Vitrine">Vitrine</option>
                    <option value="Instagram">Instagram</option>
                    <option value="E-mail">E-mail</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Mensagem Inicial
                </span>
                <textarea
                  rows={2}
                  value={newForm.initialMessage}
                  onChange={(e) =>
                    setNewForm({ ...newForm, initialMessage: e.target.value })
                  }
                  placeholder="Escreva a mensagem inicial..."
                  className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm resize-none"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t ps-hairline">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ps-outline-button min-h-[38px] px-4 py-1.5 rounded-xl text-xs sm:text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="ps-gold-button min-h-[38px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold"
                >
                  Criar Atendimento
                </button>
              </div>
            </form>
          </Modal>

          <ConfirmModal
            open={Boolean(confirmDeleteTicketId)}
            onClose={() => setConfirmDeleteTicketId(null)}
            onConfirm={() => {
              if (confirmDeleteTicketId) {
                deleteChatTicket(confirmDeleteTicketId);
                setSelectedId(null);
                setConfirmDeleteTicketId(null);
              }
            }}
            title="Excluir Atendimento"
            description="Deseja realmente excluir este protocolo de atendimento e todo o histórico de mensagens?"
            confirmLabel="Excluir"
            danger
          />
        </>
      )}
    </div>
  );
}
