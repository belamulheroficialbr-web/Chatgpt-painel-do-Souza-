import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  ImagePlus,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '../../store/useAuth';
import { apiRequest } from '../../utils/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { deleteUserUpload, uploadToStorage } from '../../utils/storageUpload';
import { ChatCompactMenu } from './ChatCompactMenu';
import { EmojiPickerPopover } from './EmojiPickerPopover';
import { ProfileAvatar3D } from './ProfileAvatar3D';
import { Modal } from '../ui/Modal';
import { ResilientImage } from '../ui/ResilientImage';
import {
  INITIAL_UPLOAD_STATUS,
  UploadStatusBanner,
  UploadStatusState,
} from '../ui/UploadStatusBanner';

interface IntegratedMessage {
  id: string;
  senderId: string;
  senderRole: 'admin' | 'cliente' | 'profissional';
  senderName: string;
  text: string;
  imageUrl: string;
  createdAt: string;
}

export interface IntegratedConversation {
  id: string;
  protocol: string;
  clientId: string;
  clientName: string;
  clientAvatarUrl?: string;
  professionalId: string;
  professionalName: string;
  professionalAvatarUrl?: string;
  subject: string;
  status: 'Aberto' | 'Em atendimento' | 'Resolvido';
  messages: IntegratedMessage[];
  createdAt: string;
  updatedAt: string;
}

interface ChatDirectoryResp {
  conversations: IntegratedConversation[];
  professionals: { id: string; name: string; specialties: string; avatarUrl?: string }[];
  clients: { id: string; name: string; username: string; avatarUrl?: string }[];
}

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

function statusToDot(
  status: IntegratedConversation['status']
): 'online' | 'busy' | 'offline' {
  if (status === 'Aberto') return 'busy';
  if (status === 'Em atendimento') return 'online';
  return 'offline';
}

interface IntegratedChatViewProps {
  fullHeight?: boolean;
}

export function IntegratedChatView({ fullHeight: _fullHeight = false }: IntegratedChatViewProps) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<IntegratedConversation[]>([]);
  const [professionals, setProfessionals] = useState<
    { id: string; name: string; specialties: string; avatarUrl?: string }[]
  >([]);
  const [clients, setClients] = useState<
    { id: string; name: string; username: string; avatarUrl?: string }[]
  >([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | IntegratedConversation['status']
  >('all');
  const [replyText, setReplyText] = useState('');
  const [replyImage, setReplyImage] = useState('');
  const [replyUpload, setReplyUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [newForm, setNewForm] = useState({
    clientId: '',
    professionalId: '',
    subject: '',
    text: '',
    imageUrl: '',
  });
  const [newUpload, setNewUpload] = useState<UploadStatusState>(
    INITIAL_UPLOAD_STATUS
  );

  const loadConversations = useCallback(async () => {
    const res = await apiRequest<ChatDirectoryResp>('/api/chat/conversations');
    if (res.ok && res.data) {
      setConversations(res.data.conversations);
      setProfessionals(res.data.professionals);
      setClients(res.data.clients);
      setSelectedId((curr) => curr || res.data!.conversations[0]?.id || null);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (statusFilter !== 'all' && conv.status !== statusFilter) return false;
      if (!q) return true;
      const lastText = conv.messages[conv.messages.length - 1]?.text ?? '';
      return (
        conv.subject.toLowerCase().includes(q) ||
        conv.clientName.toLowerCase().includes(q) ||
        conv.professionalName.toLowerCase().includes(q) ||
        conv.protocol.toLowerCase().includes(q) ||
        lastText.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery, statusFilter]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  useEffect(() => {
    if (activeConv) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeConv?.id, activeConv?.messages.length]);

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

  const getParticipantInfo = (conv: IntegratedConversation) => {
    if (user?.role === 'cliente') {
      return {
        displayName: conv.professionalName,
        avatarUrl: conv.professionalAvatarUrl,
        role: 'profissional' as const,
      };
    }
    if (user?.role === 'profissional') {
      return {
        displayName: conv.clientName,
        avatarUrl: conv.clientAvatarUrl,
        role: 'cliente' as const,
      };
    }
    return {
      displayName: `${conv.clientName} ↔ ${conv.professionalName}`,
      avatarUrl: conv.clientAvatarUrl || conv.professionalAvatarUrl,
      role: 'cliente' as const,
    };
  };

  const getSenderAvatar = (msg: IntegratedMessage, conv: IntegratedConversation) => {
    if (msg.senderId === user?.id && user?.avatarUrl) return user.avatarUrl;
    if (msg.senderRole === 'cliente') return conv.clientAvatarUrl;
    if (msg.senderRole === 'profissional') return conv.professionalAvatarUrl;
    return undefined;
  };

  const handleFileAttach = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'reply' | 'new'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const setUpload = target === 'reply' ? setReplyUpload : setNewUpload;
    setUpload({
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
        setUpload((prev) => ({
          ...prev,
          progress,
        })),
    });

    if (!res.ok || !res.url) {
      setUpload({
        status: 'error',
        progress: 0,
        message: res.error || 'Não foi possível enviar a imagem.',
      });
      return;
    }

    if (target === 'reply') {
      setReplyImage(res.url);
    } else {
      setNewForm((prev) => ({ ...prev, imageUrl: res.url! }));
    }
    setUpload({
      status: 'success',
      progress: 100,
      message: 'Imagem anexada.',
    });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newUpload.status === 'uploading') return;
    const res = await apiRequest<{ conversation: IntegratedConversation }>(
      '/api/chat/conversations',
      {
        method: 'POST',
        body: JSON.stringify(newForm),
      }
    );
    if (res.ok && res.data) {
      setConversations((prev) => [res.data!.conversation, ...prev]);
      setSelectedId(res.data.conversation.id);
      setModalOpen(false);
      setNewForm({
        clientId: '',
        professionalId: '',
        subject: '',
        text: '',
        imageUrl: '',
      });
      setNewUpload(INITIAL_UPLOAD_STATUS);
    }
  };

  const submitMessage = async () => {
    if (replyUpload.status === 'uploading') return;

    if (!activeConv) {
      const draft = replyText.trim();
      if (!draft && !replyImage) {
        setModalOpen(true);
        return;
      }
      setNewForm((prev) => ({
        ...prev,
        text: draft || prev.text,
        imageUrl: replyImage || prev.imageUrl,
      }));
      setReplyText('');
      setReplyImage('');
      setReplyUpload(INITIAL_UPLOAD_STATUS);
      setModalOpen(true);
      return;
    }

    if (!replyText.trim() && !replyImage) return;

    const res = await apiRequest<{ conversation: IntegratedConversation }>(
      `/api/chat/conversations/${activeConv.id}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ text: replyText, imageUrl: replyImage }),
      }
    );
    if (res.ok && res.data) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === res.data!.conversation.id ? res.data!.conversation : c
        )
      );
      setReplyText('');
      setReplyImage('');
      setReplyUpload(INITIAL_UPLOAD_STATUS);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  };

  const handleStatusChange = async (
    id: string,
    status: IntegratedConversation['status']
  ) => {
    const res = await apiRequest<{ conversation: IntegratedConversation }>(
      `/api/chat/conversations/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
    if (res.ok && res.data) {
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? res.data!.conversation : c))
      );
    }
  };

  const activeParticipant = activeConv ? getParticipantInfo(activeConv) : null;
  const hasConversations = conversations.length > 0;

  return (
    <div className="max-w-4xl mx-auto w-full flex flex-col">
      <div
        className={`ps-surface rounded-2xl flex flex-col md:flex-row border border-[#D4AF37]/20 bg-[#07090E] shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] ${
          hasConversations
            ? 'min-h-[300px] h-[min(500px,78dvh)] sm:h-[540px] max-h-[min(620px,calc(100dvh-165px))]'
            : 'min-h-[280px] max-h-[360px]'
        }`}
      >
        {/* Slim Desktop Conversation Rail (only shown when conversations exist) */}
        {hasConversations && (
          <aside className="hidden md:flex md:w-[220px] shrink-0 border-r ps-hairline flex-col min-h-0 bg-[#090B10] rounded-l-2xl overflow-hidden">
            <div className="p-2 border-b ps-hairline shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8D877D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar conversa..."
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
              {filteredConversations.length === 0 ? (
                <div className="p-4 text-center text-[11px] text-[#8D877D]">
                  Nenhuma conversa para este filtro.
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isSelected = conv.id === selectedId;
                  const lastMsg = conv.messages[conv.messages.length - 1];
                  const info = getParticipantInfo(conv);
                  const hasUnread =
                    conv.status !== 'Resolvido' && lastMsg?.senderId !== user?.id;
                  const lastSnippet = lastMsg
                    ? lastMsg.text
                      ? `${lastMsg.senderId === user?.id ? 'Você: ' : ''}${lastMsg.text}`
                      : 'Imagem enviada'
                    : conv.subject;

                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedId(conv.id)}
                      className={`w-full px-2.5 py-2 text-left transition-colors flex items-center gap-2 ${
                        isSelected
                          ? 'bg-[#D4AF37]/12 border-l-2 border-l-[#D4AF37]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <ProfileAvatar3D
                        src={info.avatarUrl}
                        name={info.displayName}
                        role={info.role}
                        size="xs"
                        shape="circle"
                        status={statusToDot(conv.status)}
                      />

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-semibold text-xs text-[#F4EFE6] truncate">
                            {info.displayName}
                          </span>
                          <span
                            className={`font-mono text-[10px] tabular-nums shrink-0 ${
                              hasUnread ? 'text-[#E6C567]' : 'text-[#8D877D]'
                            }`}
                          >
                            {formatShortTime(lastMsg?.createdAt || conv.updatedAt)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1.5">
                          <p className="text-[11px] text-[#A8A296] truncate">
                            {lastSnippet}
                          </p>
                          {hasUnread && (
                            <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#D4AF37] text-[#08090C] font-mono text-[9px] font-bold inline-flex items-center justify-center tabular-nums shrink-0">
                              {conv.messages.length}
                            </span>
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

        {/* Always-Accessible Chat Pane */}
        <section className="flex-1 min-w-0 flex flex-col min-h-0 bg-[#06080C] rounded-2xl md:rounded-l-none">
          {/* Compact Header with Centralized Options Menu + Quick New Button */}
          <header
            className={`px-3 py-2 border-b ps-hairline bg-[#0B0D14]/95 ${
              hasConversations ? 'rounded-t-2xl md:rounded-tl-none' : 'rounded-t-2xl'
            } flex items-center justify-between gap-2 shrink-0 relative z-20`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {activeConv && activeParticipant ? (
                <>
                  <ProfileAvatar3D
                    src={activeParticipant.avatarUrl}
                    name={activeParticipant.displayName}
                    role={activeParticipant.role}
                    size="xs"
                    shape="circle"
                    status={statusToDot(activeConv.status)}
                  />
                  <div className="min-w-0">
                    <h3 className="font-display text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate leading-tight">
                      {activeParticipant.displayName}
                    </h3>
                    <div className="flex items-center gap-1.5 text-[10px] text-[#A8A296] truncate leading-tight">
                      <span className="text-[#E6C567] shrink-0">{activeConv.status}</span>
                      <span>·</span>
                      <span className="truncate">{activeConv.subject}</span>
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
                      Chat Integrado
                    </h3>
                    <p className="text-[10px] text-[#A8A296] truncate leading-tight">
                      Cliente ↔ Profissional
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                aria-label="Nova conversa"
                title="Nova conversa"
                className="ps-gold-button min-h-[32px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Nova</span>
              </button>

              <ChatCompactMenu
                compact
                align="center"
                label="Menu"
                activeDot={statusFilter !== 'all'}
                ariaLabel="Menu central do chat: histórico, filtros e opções"
                title="Histórico, Filtros e Opções"
              >
                {(close) => (
                  <div className="space-y-2.5">
                    {/* Busca & Histórico de Conversas */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between px-1 text-[11px] font-medium text-[#8D877D]">
                        <span>Conversas ({conversations.length})</span>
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

                      {conversations.length > 0 && (
                        <div className="relative">
                          <Search className="w-3 h-3 text-[#8D877D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Filtrar por nome ou assunto..."
                            className="w-full ps-input rounded-lg pl-7 pr-2.5 py-1 text-[11px] min-h-[30px]"
                          />
                        </div>
                      )}

                      {filteredConversations.length > 0 ? (
                        <div className="max-h-32 overflow-y-auto space-y-1 pr-0.5">
                          {filteredConversations.slice(0, 12).map((conv) => {
                            const info = getParticipantInfo(conv);
                            const active = conv.id === activeConv?.id;
                            return (
                              <button
                                key={conv.id}
                                type="button"
                                onClick={() => {
                                  setSelectedId(conv.id);
                                  close();
                                }}
                                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-[11px] transition-colors ${
                                  active
                                    ? 'bg-[#D4AF37]/18 text-[#F3D578] font-semibold'
                                    : 'text-[#D5CFC4] hover:bg-white/[0.05]'
                                }`}
                              >
                                <span className="truncate">{info.displayName}</span>
                                <span className="text-[10px] font-mono text-[#8D877D] shrink-0">
                                  {conv.status}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="px-1 text-[11px] text-[#8D877D]">
                          Nenhuma conversa registrada.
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
                              <span className="truncate">{st === 'all' ? 'Todos' : st}</span>
                              {statusFilter === st && (
                                <Check className="w-3 h-3 text-[#E6C567] shrink-0" />
                              )}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {/* Detalhes & Status da Conversa Ativa */}
                    {activeConv && (
                      <div className="space-y-1.5 pt-1.5 border-t ps-hairline">
                        <div className="rounded-xl bg-[#0B0D14] border border-white/[0.06] p-2 space-y-1 text-[11px]">
                          <div className="flex justify-between gap-2">
                            <span className="text-[#8D877D]">Protocolo:</span>
                            <span className="font-mono text-[#E6C567]">
                              {activeConv.protocol}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-[#8D877D]">Mensagens:</span>
                            <span className="font-mono text-[#D5CFC4] tabular-nums">
                              {activeConv.messages.length}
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
                                  close();
                                  void handleStatusChange(activeConv.id, st);
                                }}
                                className={`px-1.5 py-1.5 rounded-lg text-[10px] font-medium text-center truncate transition-colors ${
                                  activeConv.status === st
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
                    )}

                    {/* Atualização da lista de conversas */}
                    <div className="pt-1.5 border-t ps-hairline">
                      <button
                        type="button"
                        onClick={() => {
                          close();
                          void loadConversations();
                        }}
                        className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-[#D5CFC4] bg-white/[0.04] hover:bg-white/[0.08]"
                      >
                        <RefreshCw className="w-3 h-3 text-[#E6C567]" />
                        <span>Atualizar conversas</span>
                      </button>
                    </div>
                  </div>
                )}
              </ChatCompactMenu>
            </div>
          </header>

          {/* Message Thread Area (always structured cleanly, zero dark abyss) */}
          <div
            className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-2.5 space-y-2.5"
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 0%, rgba(212,175,55,0.06) 0%, transparent 65%)',
            }}
          >
            {!activeConv ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-4 space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-[#E6C567]" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-medium text-[#F4EFE6]">
                    {conversations.length === 0
                      ? 'Nenhuma conversa iniciada'
                      : 'Selecione uma conversa no menu'}
                  </p>
                  <p className="text-[11px] text-[#8D877D] max-w-xs">
                    Escreva abaixo para iniciar ou toque em Nova conversa.
                  </p>
                </div>
              </div>
            ) : (
              activeConv.messages.map((msg) => {
                const isMine = msg.senderId === user?.id;
                const senderAvatar = getSenderAvatar(msg, activeConv);
                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2 ${
                      isMine ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {!isMine && (
                      <ProfileAvatar3D
                        src={senderAvatar}
                        name={msg.senderName}
                        role={msg.senderRole}
                        size="xs"
                        shape="circle"
                      />
                    )}

                    <div
                      className={`max-w-[84%] sm:max-w-[75%] px-3.5 py-2.5 text-sm space-y-1.5 shadow-sm ${
                        isMine
                          ? 'rounded-2xl rounded-br-sm bg-gradient-to-br from-[#D4AF37]/24 via-[#9A7422]/18 to-[#12141B] border border-[#D4AF37]/38 text-[#F4EFE6]'
                          : 'rounded-2xl rounded-bl-sm bg-[#121620] border border-white/10 text-[#E5DFD5]'
                      }`}
                    >
                      {!isMine && (
                        <div className="text-[10px] font-semibold text-[#E6C567]">
                          {msg.senderName}
                        </div>
                      )}

                      {msg.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(msg.imageUrl)}
                          className="block rounded-xl overflow-hidden max-w-[210px] border border-[#D4AF37]/25 hover:border-[#D4AF37]/60 transition-colors"
                        >
                          <ResilientImage
                            src={msg.imageUrl}
                            alt="Imagem enviada no chat"
                            className="w-full max-h-44 object-cover"
                          />
                        </button>
                      )}

                      {msg.text && (
                        <p className="leading-snug whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-1 text-[9px] font-mono text-[#8D877D]">
                        <span>{formatDateTime(msg.createdAt)}</span>
                        {isMine && (
                          <CheckCheck className="w-3 h-3 text-[#E6C567]" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Always-Accessible Fixed Bottom Compact Composer */}
          <form
            onSubmit={handleSend}
            className={`p-2 sm:p-2.5 border-t ps-hairline bg-[#0B0D14]/95 ${
              hasConversations ? 'rounded-b-2xl md:rounded-bl-none' : 'rounded-b-2xl'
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

            <div className="flex items-center gap-1 rounded-xl bg-[#111520] border border-[#D4AF37]/28 focus-within:border-[#D4AF37]/65 px-1.5 py-1 transition-colors">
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
                  disabled={replyUpload.status === 'uploading'}
                  onChange={(e) => void handleFileAttach(e, 'reply')}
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
                  activeConv
                    ? 'Digite uma mensagem...'
                    : 'Escreva para iniciar uma conversa...'
                }
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-[13px] text-[#F4EFE6] placeholder:text-[#6E6A63] focus:outline-none resize-none overflow-hidden py-1.5 px-1 min-h-[32px] max-h-[80px] leading-[18px]"
              />

              <button
                type="submit"
                aria-label="Enviar mensagem"
                disabled={
                  replyUpload.status === 'uploading' ||
                  (Boolean(activeConv) && !replyText.trim() && !replyImage)
                }
                className="ps-gold-button w-8 h-8 inline-flex items-center justify-center rounded-lg shrink-0 disabled:opacity-45"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Lightbox Image Modal */}
      <Modal
        open={Boolean(lightboxUrl)}
        onClose={() => setLightboxUrl(null)}
        title="Imagem da Conversa"
      >
        {lightboxUrl && (
          <div className="rounded-xl overflow-hidden border border-[#D4AF37]/25 bg-black">
            <ResilientImage
              src={lightboxUrl}
              alt="Imagem ampliada do chat"
              className="w-full max-h-[70vh] object-contain mx-auto"
            />
          </div>
        )}
      </Modal>

      {/* Modal: Nova Conversa (Compact, Organized, Accessible) */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setNewUpload(INITIAL_UPLOAD_STATUS);
          setModalOpen(false);
        }}
        title="Nova Conversa"
        subtitle="Selecione os participantes e envie a mensagem inicial"
      >
        <form onSubmit={handleCreate} className="space-y-3">
          {(user?.role === 'cliente' ||
            user?.role === 'profissional' ||
            user?.role === 'admin') && (
            <div
              className={`grid gap-2.5 ${
                user?.role === 'admin' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {(user?.role === 'cliente' || user?.role === 'admin') && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Profissional
                  </span>
                  <select
                    required
                    value={newForm.professionalId}
                    onChange={(e) =>
                      setNewForm({ ...newForm, professionalId: e.target.value })
                    }
                    className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm min-h-[38px]"
                  >
                    <option value="">Selecionar profissional...</option>
                    {professionals.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.specialties})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {(user?.role === 'profissional' || user?.role === 'admin') && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#D5CFC4]">Cliente</span>
                  <select
                    required
                    value={newForm.clientId}
                    onChange={(e) =>
                      setNewForm({ ...newForm, clientId: e.target.value })
                    }
                    className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm min-h-[38px]"
                  >
                    <option value="">Selecionar cliente...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (@{c.username})
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#D5CFC4]">Assunto</span>
            <input
              type="text"
              required
              value={newForm.subject}
              onChange={(e) =>
                setNewForm({ ...newForm, subject: e.target.value })
              }
              placeholder="Ex: Dúvida sobre procedimento ou horário"
              className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm min-h-[38px]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#D5CFC4]">Mensagem</span>
            <textarea
              rows={2}
              required={!newForm.imageUrl}
              value={newForm.text}
              onChange={(e) => setNewForm({ ...newForm, text: e.target.value })}
              placeholder="Escreva a mensagem inicial..."
              className="w-full ps-input rounded-xl px-3 py-2 text-xs sm:text-sm resize-none"
            />
          </label>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="ps-outline-button inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs cursor-pointer min-h-[34px]">
                <ImagePlus className="w-3.5 h-3.5 text-[#E6C567]" />
                <span>
                  {newUpload.status === 'uploading'
                    ? 'Enviando...'
                    : newForm.imageUrl
                      ? 'Trocar imagem'
                      : 'Anexar imagem'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={newUpload.status === 'uploading'}
                  onChange={(e) => void handleFileAttach(e, 'new')}
                  className="hidden"
                />
              </label>

              {newForm.imageUrl && (
                <div className="inline-flex items-center gap-2 text-xs">
                  <div className="w-7 h-7 rounded-lg overflow-hidden border border-[#D4AF37]/30 shrink-0">
                    <ResilientImage
                      src={newForm.imageUrl}
                      alt="Prévia"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void deleteUserUpload({ url: newForm.imageUrl });
                      setNewForm((prev) => ({ ...prev, imageUrl: '' }));
                      setNewUpload(INITIAL_UPLOAD_STATUS);
                    }}
                    className="text-xs text-rose-400 hover:underline"
                  >
                    Remover
                  </button>
                </div>
              )}
            </div>
            <UploadStatusBanner state={newUpload} />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t ps-hairline">
            <button
              type="button"
              onClick={() => {
                setNewUpload(INITIAL_UPLOAD_STATUS);
                setModalOpen(false);
              }}
              className="ps-outline-button min-h-[38px] px-4 py-1.5 rounded-xl text-xs sm:text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={newUpload.status === 'uploading'}
              className="ps-gold-button min-h-[38px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold disabled:opacity-50"
            >
              Iniciar Conversa
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
