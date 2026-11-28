import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  CheckSquare,
  Copy,
  History,
  ImagePlus,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { BELA_MULHER_ASSETS, BELA_MULHER_BRAND } from '../../config/belaMulher';
import { isTopOverlay, useOverlayDismiss } from '../../hooks/useOverlayDismiss';
import { useOnlineStatus } from '../../hooks/usePWA';
import { useRouter } from '../../store/useRouter';
import type { Category, Product } from '../../types/panel';
import { apiRequest } from '../../utils/apiClient';
import { ChatCompactMenu } from '../shared/ChatCompactMenu';
import { EmojiPickerPopover } from '../shared/EmojiPickerPopover';
import { FormattedChatText } from '../shared/FormattedChatText';
import { ProfileAvatar3D } from '../shared/ProfileAvatar3D';
import { VitrineProductDetailModal } from '../vitrine/VitrineProductDetailModal';
import { ChatBagPanel } from './ChatBagPanel';
import { ChatProductCards } from './ChatProductCards';

interface ChatBubble {
  id: string;
  role: 'user' | 'model';
  text: string;
  imagePreviewUrl?: string;
  audioPreviewUrl?: string;
  products?: Product[];
  bagChanged?: boolean;
  createdAt: string;
}

interface PublicChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatBubble[];
}

type RecorderPhase = 'idle' | 'recording' | 'paused' | 'ready';

type PendingConfirmAction =
  | { type: 'clear' }
  | { type: 'delete-selected'; ids: string[] }
  | { type: 'delete-session'; sessionId: string; title: string };

interface BelaChatbotViewProps {
  floating?: boolean;
  onClose?: () => void;
}

const CHAT_HISTORY_STORAGE_KEY = 'bm_public_chatbot_history_v1';
const CHAT_SESSIONS_STORAGE_KEY = 'bm_public_chatbot_sessions_v1';

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatMessageTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (sameDay) return time;
  const date = d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
  return `${date} · ${time}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de mídia.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function createInitialWelcome(): ChatBubble {
  return {
    id: `bm-welcome-${Date.now()}`,
    role: 'model',
    text: 'Olá! Sou a assistente virtual da Bela Mulher. Posso tirar dúvidas sobre nossos tratamentos estéticos, produtos da vitrine, horários e agendamentos. Envie texto, foto ou áudio.',
    createdAt: new Date().toISOString(),
  };
}

function deriveSessionTitle(msgs: ChatBubble[]): string {
  const firstUser = msgs.find((m) => m.role === 'user' && m.text.trim());
  if (!firstUser) return 'Nova conversa';
  const clean = firstUser.text.trim().replace(/\s+/g, ' ');
  return clean.length > 44 ? `${clean.slice(0, 44)}...` : clean;
}

function sanitizeStoredMessages(raw: unknown): ChatBubble[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (m): m is ChatBubble =>
        Boolean(m) &&
        typeof m === 'object' &&
        typeof (m as ChatBubble).id === 'string' &&
        ((m as ChatBubble).role === 'user' || (m as ChatBubble).role === 'model') &&
        typeof (m as ChatBubble).text === 'string'
    )
    .slice(-40)
    .map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      imagePreviewUrl:
        m.imagePreviewUrl && m.imagePreviewUrl.length < 180_000
          ? m.imagePreviewUrl
          : undefined,
      products: Array.isArray(m.products) ? m.products.slice(0, 10) : undefined,
      createdAt: m.createdAt || new Date().toISOString(),
    }));
}

function loadInitialSessions(): {
  sessions: PublicChatSession[];
  activeSessionId: string;
} {
  const fallbackId = `sess-${Date.now()}`;
  const fallbackSession: PublicChatSession = {
    id: fallbackId,
    title: 'Conversa atual',
    updatedAt: new Date().toISOString(),
    messages: [createInitialWelcome()],
  };

  if (typeof window === 'undefined') {
    return { sessions: [fallbackSession], activeSessionId: fallbackId };
  }

  try {
    const rawSessions = window.localStorage.getItem(CHAT_SESSIONS_STORAGE_KEY);
    if (rawSessions) {
      const parsed = JSON.parse(rawSessions) as {
        activeSessionId?: string;
        sessions?: PublicChatSession[];
      };
      if (Array.isArray(parsed?.sessions) && parsed.sessions.length > 0) {
        const cleanSessions = parsed.sessions
          .filter((s) => s && typeof s.id === 'string')
          .map((s) => {
            const msgs = sanitizeStoredMessages(s.messages);
            return {
              id: s.id,
              title: typeof s.title === 'string' && s.title ? s.title : deriveSessionTitle(msgs),
              updatedAt: s.updatedAt || new Date().toISOString(),
              messages: msgs.length > 0 ? msgs : [createInitialWelcome()],
            };
          })
          .slice(0, 20);

        if (cleanSessions.length > 0) {
          const activeId =
            parsed.activeSessionId &&
            cleanSessions.some((s) => s.id === parsed.activeSessionId)
              ? parsed.activeSessionId
              : cleanSessions[0].id;
          return { sessions: cleanSessions, activeSessionId: activeId };
        }
      }
    }
  } catch {
    // Ignore storage read error
  }

  // Migrate legacy sessionStorage history if present
  try {
    const legacyRaw = window.sessionStorage.getItem(CHAT_HISTORY_STORAGE_KEY);
    if (legacyRaw) {
      const msgs = sanitizeStoredMessages(JSON.parse(legacyRaw));
      if (msgs.length > 0) {
        return {
          sessions: [
            {
              id: fallbackId,
              title: deriveSessionTitle(msgs),
              updatedAt: msgs[msgs.length - 1].createdAt,
              messages: msgs,
            },
          ],
          activeSessionId: fallbackId,
        };
      }
    }
  } catch {
    // Ignore legacy storage read error
  }

  return { sessions: [fallbackSession], activeSessionId: fallbackId };
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

const QUICK_PROMPTS = [
  'Quais produtos estão disponíveis na vitrine?',
  'Como agendar um atendimento?',
  'Quais produtos vocês têm para hidratação capilar?',
];

export function BelaChatbotView({ floating = false, onClose }: BelaChatbotViewProps) {
  const isOnline = useOnlineStatus();
  const {
    navigate,
    guestBag,
    addToGuestBag,
    updateGuestBagQty,
    removeFromGuestBag,
    clearGuestBag,
    syncBagProducts,
    requestVitrineBagOpen,
  } = useRouter();
  const totalBagCount = guestBag.reduce((acc, item) => acc + item.quantity, 0);

  const initialStore = useMemo(() => loadInitialSessions(), []);
  const [sessions, setSessions] = useState<PublicChatSession[]>(initialStore.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(
    initialStore.activeSessionId
  );

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );
  const messages = activeSession?.messages || [createInitialWelcome()];

  const [categories, setCategories] = useState<Category[]>([]);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [addedProductId, setAddedProductId] = useState<string | null>(null);

  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  // WhatsApp-style Message Selection, Copy, History & Integrated Bag UI
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [showBagPanel, setShowBagPanel] = useState(false);
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Read-only Assistant Profile Photo (configured exclusively in Painel ADM)
  const [assistantAvatar, setAssistantAvatar] = useState<string>(
    BELA_MULHER_ASSETS.chatbotAvatar
  );

  // Visual viewport tracking so mobile virtual keyboard never hides composer
  const [viewportBox, setViewportBox] = useState<{
    top: number;
    height: number | null;
  }>({ top: 0, height: null });

  // Lightbox for Zooming Sent Images
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    caption?: string;
    time?: string;
  } | null>(null);

  // Attached Image State (Gallery or Camera)
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
    sizeBytes: number;
    sourceLabel: 'Galeria' | 'Câmera';
  } | null>(null);

  // Real Audio Recorder State
  const [recorderPhase, setRecorderPhase] = useState<RecorderPhase>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudio, setRecordedAudio] = useState<{
    blob: Blob;
    objectUrl: string;
    mimeType: string;
  } | null>(null);

  const inFlightRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const discardOnStopRef = useRef(false);
  const autoSendOnStopRef = useRef(false);

  const floatingWindowRef = useRef<HTMLElement | null>(null);
  const backdropPointerDownRef = useRef(false);
  const lightboxBackdropDownRef = useRef(false);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const threadContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lightboxRef = useRef<HTMLDivElement | null>(null);

  const showTemporaryNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? '' : curr));
    }, 2400);
  };

  const updateActiveMessages = (updater: (prev: ChatBubble[]) => ChatBubble[]) => {
    setSessions((prevSessions) =>
      prevSessions.map((s) => {
        if (s.id !== activeSessionId) return s;
        const nextMsgs = updater(s.messages);
        return {
          ...s,
          title: deriveSessionTitle(nextMsgs),
          updatedAt: new Date().toISOString(),
          messages: nextMsgs,
        };
      })
    );
  };

  useEffect(() => {
    let active = true;
    void apiRequest<{
      brandConfig?: { logoUrl?: string };
      categories?: Category[];
      products?: Product[];
    }>('/api/storefront').then((res) => {
      if (!active || !res.ok) return;
      const logo = res.data?.brandConfig?.logoUrl?.trim();
      if (logo) setAssistantAvatar(logo);
      if (Array.isArray(res.data?.categories)) {
        setCategories(res.data!.categories);
      }
      if (Array.isArray(res.data?.products)) {
        syncBagProducts(res.data!.products);
      }
    });
    return () => {
      active = false;
    };
  }, [syncBagProducts]);

  useEffect(() => {
    if (!floating || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncViewport = () => {
      setViewportBox({
        top: Math.max(0, vv.offsetTop),
        height: vv.height,
      });
    };
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [floating]);

  // Persist multi-conversation sessions safely without overflowing quota
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const compactSessions = sessions.slice(0, 20).map((s) => ({
        id: s.id,
        title: s.title,
        updatedAt: s.updatedAt,
        messages: sanitizeStoredMessages(s.messages),
      }));
      window.localStorage.setItem(
        CHAT_SESSIONS_STORAGE_KEY,
        JSON.stringify({ activeSessionId, sessions: compactSessions })
      );
      window.sessionStorage.setItem(
        CHAT_HISTORY_STORAGE_KEY,
        JSON.stringify(sanitizeStoredMessages(messages))
      );
    } catch {
      try {
        const textOnlySessions = sessions.slice(0, 12).map((s) => ({
          id: s.id,
          title: s.title,
          updatedAt: s.updatedAt,
          messages: s.messages.slice(-25).map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            products: m.products?.slice(0, 6),
            createdAt: m.createdAt,
          })),
        }));
        window.localStorage.setItem(
          CHAT_SESSIONS_STORAGE_KEY,
          JSON.stringify({ activeSessionId, sessions: textOnlySessions })
        );
      } catch {
        // Ignore storage errors
      }
    }
  }, [sessions, activeSessionId, messages]);

  const chatOverlayId = useOverlayDismiss({
    open: Boolean(floating && onClose),
    onDismiss: () => onClose?.(),
    closeOnOutsidePointer: false,
    lockScroll: false,
  });

  const lightboxOverlayId = useOverlayDismiss({
    open: Boolean(lightboxImage),
    onDismiss: () => setLightboxImage(null),
    closeOnOutsidePointer: false,
    lockScroll: false,
  });

  // Smart scroll: only scroll to bottom when already near bottom or sending
  useEffect(() => {
    if (showHistoryPanel || showBagPanel) return;
    if (isNearBottomRef.current || sending) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setShowScrollBottom(false);
    } else {
      setShowScrollBottom(true);
    }
  }, [messages.length, sending, showHistoryPanel, showBagPanel]);

  const handleThreadScroll = () => {
    const el = threadContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 72;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom);
  };

  const scrollToBottom = () => {
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTimer();
      stopTracks();
      if (recordedAudio?.objectUrl) {
        URL.revokeObjectURL(recordedAudio.objectUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setInputText((prev) => `${prev}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? inputText.length;
    const end = el.selectionEnd ?? inputText.length;
    const next = `${inputText.slice(0, start)}${emoji}${inputText.slice(end)}`;
    setInputText(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const caret = start + emoji.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const sendPayloadToServer = async (params: {
    text: string;
    image?: { data: string; mimeType: string; previewUrl: string };
    audio?: { data: string; mimeType: string; previewUrl: string };
  }) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setErrorMsg('');
    setShowHistoryPanel(false);
    setShowBagPanel(false);
    isNearBottomRef.current = true;

    const userBubble: ChatBubble = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text:
        params.text ||
        (params.audio ? 'Mensagem de voz enviada' : 'Foto enviada para análise'),
      imagePreviewUrl: params.image?.previewUrl,
      audioPreviewUrl: params.audio?.previewUrl,
      createdAt: new Date().toISOString(),
    };

    const historySnapshot = messages.slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const bagSnapshot = guestBag.map((item) => ({
      productId: item.product.id,
      quantity: item.quantity,
    }));

    updateActiveMessages((prev) => [...prev, userBubble]);
    setSending(true);

    try {
      const res = await apiRequest<{
        reply: string;
        products?: Product[];
        bagActions?: Array<
          | { type: 'add'; product: Product; quantity: number }
          | { type: 'remove'; product: Product; quantity?: number }
          | { type: 'clear' }
          | { type: 'open_bag'; target?: 'chat' | 'vitrine' }
        >;
        bagWarnings?: string[];
        openBag?: boolean;
      }>('/api/chatbot/message', {
        method: 'POST',
        body: JSON.stringify({
          text: params.text,
          history: historySnapshot,
          bagItems: bagSnapshot,
          image: params.image
            ? { data: params.image.data, mimeType: params.image.mimeType }
            : undefined,
          audio: params.audio
            ? { data: params.audio.data, mimeType: params.audio.mimeType }
            : undefined,
        }),
      });

      if (!res.ok || !res.data?.reply) {
        setErrorMsg(
          res.error || 'Não foi possível obter resposta da assistente.'
        );
        return;
      }

      // Execute validated bag actions BEFORE composing final response (never simulate)
      const executedConfirmations: string[] = [];
      const executionWarnings: string[] = [];
      const actedProducts: Product[] = [];
      let totalAddedUnits = 0;
      let totalRemovedOrCleared = 0;
      let hasOpenBagAction = false;
      let openBagTarget: 'chat' | 'vitrine' = 'chat';

      if (Array.isArray(res.data.bagActions)) {
        for (const action of res.data.bagActions) {
          if (!action) continue;

          if (action.type === 'add' && action.product) {
            const result = addToGuestBag(action.product, action.quantity);
            if (result.ok && result.addedQuantity > 0) {
              totalAddedUnits += result.addedQuantity;
              actedProducts.push(action.product);
              executedConfirmations.push(
                `✓ **${action.product.name}** — +${result.addedQuantity} un. adicionada(s) (${result.newQuantity} na sacola)`
              );
            } else if (result.error) {
              executionWarnings.push(result.error);
            }
          } else if (action.type === 'remove' && action.product) {
            if (typeof action.quantity === 'number' && action.quantity > 0) {
              const result = updateGuestBagQty(
                action.product.id,
                -action.quantity
              );
              if (result.ok) {
                const deltaRemoved = Math.max(
                  0,
                  result.previousQuantity - result.newQuantity
                );
                totalRemovedOrCleared += deltaRemoved;
                if (result.newQuantity > 0) {
                  executedConfirmations.push(
                    `✓ **${action.product.name}** — -${deltaRemoved} un. removida(s) (${result.newQuantity} na sacola)`
                  );
                } else {
                  executedConfirmations.push(
                    `✓ **${action.product.name}** — removido da sacola`
                  );
                }
              } else if (result.error) {
                executionWarnings.push(result.error);
              }
            } else {
              const result = removeFromGuestBag(action.product.id);
              if (result.ok) {
                totalRemovedOrCleared += result.previousQuantity;
                executedConfirmations.push(
                  `✓ **${action.product.name}** — removido da sacola (${result.previousQuantity} un.)`
                );
              } else if (result.error) {
                executionWarnings.push(result.error);
              }
            }
          } else if (action.type === 'clear') {
            if (bagSnapshot.length > 0) {
              clearGuestBag();
              totalRemovedOrCleared += bagSnapshot.reduce(
                (acc, b) => acc + b.quantity,
                0
              );
              executedConfirmations.push('✓ Sacola esvaziada com sucesso.');
            } else {
              executionWarnings.push('Sua sacola já está vazia no momento.');
            }
          } else if (action.type === 'open_bag') {
            hasOpenBagAction = true;
            if (action.target === 'vitrine') {
              openBagTarget = 'vitrine';
            }
          }
        }
      }

      if (res.data.openBag) {
        hasOpenBagAction = true;
      }

      if (Array.isArray(res.data.bagWarnings)) {
        for (const warning of res.data.bagWarnings) {
          if (warning && !executionWarnings.includes(warning)) {
            executionWarnings.push(warning);
          }
        }
      }

      const anyBagChange =
        totalAddedUnits > 0 || totalRemovedOrCleared > 0 || hasOpenBagAction;

      // Real navigation action triggered by AI: directly open bag in chat or navigate to vitrine
      if (hasOpenBagAction) {
        if (openBagTarget === 'vitrine') {
          requestVitrineBagOpen();
          onClose?.();
          navigate('/vitrine');
        } else {
          setShowBagPanel(true);
          setShowHistoryPanel(false);
          setSelectionMode(false);
          showTemporaryNotice('Sacola aberta.');
        }
      }

      if (totalAddedUnits > 0) {
        if (actedProducts.length === 1) {
          const singleId = actedProducts[0].id;
          setAddedProductId(singleId);
          window.setTimeout(() => {
            setAddedProductId((curr) => (curr === singleId ? null : curr));
          }, 1800);
        }
        showTemporaryNotice(
          `${totalAddedUnits} ${totalAddedUnits === 1 ? 'item adicionado' : 'itens adicionados'} à sacola.`
        );
      } else if (totalRemovedOrCleared > 0) {
        showTemporaryNotice('Sacola atualizada com sucesso.');
      } else if (executionWarnings.length > 0) {
        showTemporaryNotice(executionWarnings[0]);
      }

      let finalReply = res.data.reply.trim();
      const postBlocks: string[] = [];
      if (executedConfirmations.length > 0) {
        postBlocks.push(executedConfirmations.join('\n'));
      }
      if (executionWarnings.length > 0) {
        postBlocks.push(executionWarnings.map((w) => `• ${w}`).join('\n'));
      }
      if (postBlocks.length > 0) {
        finalReply = `${finalReply}\n\n${postBlocks.join('\n\n')}`;
      }

      const rawProducts = Array.isArray(res.data.products) ? res.data.products : [];
      const mergedProductsMap = new Map<string, Product>();
      for (const p of [...rawProducts, ...actedProducts]) {
        if (p && p.id && !mergedProductsMap.has(p.id)) {
          mergedProductsMap.set(p.id, p);
        }
      }
      const matchedProducts = Array.from(mergedProductsMap.values());

      updateActiveMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'model',
          text: finalReply,
          products: matchedProducts.length > 0 ? matchedProducts : undefined,
          bagChanged: anyBagChange,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
      inFlightRef.current = false;
    }
  };

  const handleImagePick = (
    e: React.ChangeEvent<HTMLInputElement>,
    sourceLabel: 'Galeria' | 'Câmera'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('A imagem anexada deve ter no máximo 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (!dataUrl || commaIdx === -1) return;
      setErrorMsg('');
      setAttachedImage({
        dataUrl,
        base64: dataUrl.slice(commaIdx + 1),
        mimeType: file.type,
        name: file.name || (sourceLabel === 'Câmera' ? 'foto-camera.jpg' : 'foto.jpg'),
        sizeBytes: file.size,
        sourceLabel,
      });
    };
    reader.readAsDataURL(file);
  };

  const startRecording = async () => {
    setErrorMsg('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(
        'Gravação de áudio não é suportada neste navegador ou contexto.'
      );
      return;
    }

    try {
      if (recordedAudio?.objectUrl) {
        URL.revokeObjectURL(recordedAudio.objectUrl);
        setRecordedAudio(null);
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      discardOnStopRef.current = false;
      autoSendOnStopRef.current = false;

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopTimer();
        stopTracks();

        if (discardOnStopRef.current) {
          chunksRef.current = [];
          setRecordedAudio(null);
          setRecorderPhase('idle');
          setRecordSeconds(0);
          return;
        }

        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];

        if (blob.size === 0) {
          setRecorderPhase('idle');
          setRecordSeconds(0);
          return;
        }

        const objectUrl = URL.createObjectURL(blob);
        if (autoSendOnStopRef.current) {
          autoSendOnStopRef.current = false;
          setRecorderPhase('idle');
          setRecordSeconds(0);
          try {
            const base64 = await blobToBase64(blob);
            const pendingText = inputText.trim();
            const pendingImage = attachedImage;
            setInputText('');
            setAttachedImage(null);
            await sendPayloadToServer({
              text: pendingText,
              image: pendingImage
                ? {
                    data: pendingImage.base64,
                    mimeType: pendingImage.mimeType,
                    previewUrl: pendingImage.dataUrl,
                  }
                : undefined,
              audio: {
                data: base64,
                mimeType: finalMime,
                previewUrl: objectUrl,
              },
            });
          } catch {
            setErrorMsg('Falha ao preparar o áudio gravado para envio.');
          }
          return;
        }

        setRecordedAudio({ blob, objectUrl, mimeType: finalMime });
        setRecorderPhase('ready');
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordSeconds(0);
      setRecorderPhase('recording');
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      stopTracks();
      setErrorMsg(
        'Permissão de microfone negada ou indisponível. Autorize o microfone no navegador para gravar áudio.'
      );
    }
  };

  const pauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording') {
      rec.pause();
      stopTimer();
      setRecorderPhase('paused');
    }
  };

  const resumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'paused') {
      rec.resume();
      setRecorderPhase('recording');
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    }
  };

  const deleteRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      discardOnStopRef.current = true;
      rec.stop();
      return;
    }
    stopTimer();
    stopTracks();
    if (recordedAudio?.objectUrl) {
      URL.revokeObjectURL(recordedAudio.objectUrl);
    }
    setRecordedAudio(null);
    setRecorderPhase('idle');
    setRecordSeconds(0);
  };

  const sendAudioRecording = async () => {
    const rec = mediaRecorderRef.current;
    if (rec && (rec.state === 'recording' || rec.state === 'paused')) {
      autoSendOnStopRef.current = true;
      rec.stop();
      return;
    }

    if (recordedAudio) {
      const currentAudio = recordedAudio;
      const pendingText = inputText.trim();
      const pendingImage = attachedImage;
      setRecordedAudio(null);
      setRecorderPhase('idle');
      setRecordSeconds(0);
      setInputText('');
      setAttachedImage(null);

      try {
        const base64 = await blobToBase64(currentAudio.blob);
        await sendPayloadToServer({
          text: pendingText,
          image: pendingImage
            ? {
                data: pendingImage.base64,
                mimeType: pendingImage.mimeType,
                previewUrl: pendingImage.dataUrl,
              }
            : undefined,
          audio: {
            data: base64,
            mimeType: currentAudio.mimeType,
            previewUrl: currentAudio.objectUrl,
          },
        });
      } catch {
        setErrorMsg('Falha ao enviar áudio gravado.');
      }
    }
  };

  const submitCurrentMessage = async () => {
    if (sending || inFlightRef.current) return;

    if (
      recorderPhase === 'recording' ||
      recorderPhase === 'paused' ||
      recordedAudio
    ) {
      await sendAudioRecording();
      return;
    }

    const cleanText = inputText.trim();
    if (!cleanText && !attachedImage) return;

    const img = attachedImage;
    setInputText('');
    setAttachedImage(null);

    await sendPayloadToServer({
      text: cleanText,
      image: img
        ? {
            data: img.base64,
            mimeType: img.mimeType,
            previewUrl: img.dataUrl,
          }
        : undefined,
    });
  };

  const handleSubmitTextOrMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCurrentMessage();
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitCurrentMessage();
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 92);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 92 ? 'auto' : 'hidden';
  };

  useEffect(() => {
    if (!inputText && textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.overflowY = 'hidden';
    }
  }, [inputText]);

  // Menu Actions
  const handleNewConversation = () => {
    const hasRealContent = messages.some((m) => m.role === 'user');
    const newId = `sess-${Date.now()}`;
    const freshSession: PublicChatSession = {
      id: newId,
      title: 'Nova conversa',
      updatedAt: new Date().toISOString(),
      messages: [createInitialWelcome()],
    };

    setSessions((prev) => {
      const preserved = hasRealContent
        ? prev
        : prev.filter((s) => s.id !== activeSessionId || prev.length === 1);
      return [freshSession, ...preserved].slice(0, 20);
    });
    setActiveSessionId(newId);
    setSelectionMode(false);
    setSelectedIds([]);
    setShowHistoryPanel(false);
    setShowBagPanel(false);
    setConfirmAction(null);
    setErrorMsg('');
    showTemporaryNotice('Nova conversa iniciada. Histórico anterior preservado.');
  };

  const toggleSelectMessage = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopySingleMessage = async (msg: ChatBubble) => {
    const ok = await copyTextSafe(msg.text);
    if (ok) {
      setCopiedMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedMsgId((curr) => (curr === msg.id ? null : curr));
      }, 1600);
      showTemporaryNotice('Mensagem copiada.');
    }
  };

  const handleCopyFromMenuOrSelection = async () => {
    const targets =
      selectedIds.length > 0
        ? messages.filter((m) => selectedIds.includes(m.id))
        : [...messages].reverse().slice(0, 1);
    if (targets.length === 0) return;

    const formatted =
      targets.length === 1
        ? targets[0].text
        : targets
            .map(
              (m) =>
                `[${m.role === 'user' ? 'Você' : 'Bela Mulher'}] ${m.text}`
            )
            .join('\n\n');

    const ok = await copyTextSafe(formatted);
    if (ok) {
      showTemporaryNotice(
        targets.length === 1
          ? 'Mensagem copiada.'
          : `${targets.length} mensagens copiadas.`
      );
      if (selectedIds.length > 0) {
        setSelectionMode(false);
        setSelectedIds([]);
      }
    }
  };

  const handleExecuteConfirmedAction = () => {
    if (!confirmAction) return;

    if (confirmAction.type === 'clear') {
      updateActiveMessages(() => [createInitialWelcome()]);
      setSelectionMode(false);
      setSelectedIds([]);
      setErrorMsg('');
      setConfirmAction(null);
      showTemporaryNotice('Conversa atual limpa. Outras conversas foram preservadas.');
      return;
    }

    if (confirmAction.type === 'delete-selected') {
      const idSet = new Set(confirmAction.ids);
      updateActiveMessages((prev) => {
        const remaining = prev.filter((m) => !idSet.has(m.id));
        return remaining.length > 0 ? remaining : [createInitialWelcome()];
      });
      setSelectionMode(false);
      setSelectedIds([]);
      setConfirmAction(null);
      showTemporaryNotice('Mensagens selecionadas excluídas.');
      return;
    }

    if (confirmAction.type === 'delete-session') {
      const targetId = confirmAction.sessionId;
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== targetId);
        if (remaining.length === 0) {
          const fresh: PublicChatSession = {
            id: `sess-${Date.now()}`,
            title: 'Conversa atual',
            updatedAt: new Date().toISOString(),
            messages: [createInitialWelcome()],
          };
          setActiveSessionId(fresh.id);
          return [fresh];
        }
        if (activeSessionId === targetId) {
          setActiveSessionId(remaining[0].id);
        }
        return remaining;
      });
      setConfirmAction(null);
      showTemporaryNotice('Conversa removida do histórico.');
    }
  };

  const handleAddToBag = (product: Product) => {
    const result = addToGuestBag(product, 1);
    if (result.ok) {
      setAddedProductId(product.id);
      showTemporaryNotice(
        `"${product.name}" adicionado à sacola (${result.newQuantity} un.).`
      );
      window.setTimeout(() => {
        setAddedProductId((curr) => (curr === product.id ? null : curr));
      }, 1800);
    } else {
      showTemporaryNotice(
        result.error || `Não foi possível adicionar "${product.name}".`
      );
    }
  };

  const hasComposerContent =
    Boolean(inputText.trim()) ||
    Boolean(attachedImage) ||
    recorderPhase !== 'idle';

  const floatingMaxHeightStyle =
    floating && viewportBox.height
      ? {
          maxHeight: `${Math.max(
            280,
            Math.min(
              typeof window !== 'undefined' && window.innerWidth >= 640
                ? 620
                : Math.floor(viewportBox.height * 0.78),
              viewportBox.height - 16
            )
          )}px`,
        }
      : undefined;

  const chatWindowElement = (
    <section
      ref={floatingWindowRef}
      role={floating ? 'dialog' : undefined}
      aria-modal={floating ? false : undefined}
      aria-label="Assistente Virtual Bela Mulher"
      className={`flex flex-col border border-[#D4AF37]/38 backdrop-blur-xl overflow-hidden transition-all duration-200 ${
        floating
          ? 'w-[94vw] sm:w-[400px] h-[min(560px,78dvh)] sm:h-[min(600px,620px)] max-h-[78dvh] sm:max-h-[620px] min-h-[300px] rounded-2xl shadow-[0_24px_70px_-16px_rgba(0,0,0,0.78),0_0_36px_-18px_rgba(243,213,120,0.28)]'
          : 'w-full max-w-[400px] mx-auto h-[min(600px,78dvh)] max-h-[620px] min-h-[320px] rounded-2xl shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85)]'
      }`}
      style={{
        background:
          'linear-gradient(165deg, rgba(28,23,16,0.94) 0%, rgba(13,15,21,0.96) 52%, rgba(20,16,11,0.97) 100%)',
        ...floatingMaxHeightStyle,
      }}
    >
      {/* Compact Header — Read-Only Assistant Photo + Online Status + Three-Dots Menu + Close */}
      <header className="px-3.5 py-2.5 border-b border-[#D4AF37]/18 bg-gradient-to-r from-[#1D1811]/95 via-[#11141B]/95 to-[#19140D]/95 flex items-center justify-between gap-2 shrink-0 relative z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <ProfileAvatar3D
            src={assistantAvatar}
            name="Bela Mulher"
            role="admin"
            size="sm"
            shape="circle"
            status={isOnline ? 'online' : 'offline'}
          />

          <div className="min-w-0">
            <h1 className="font-display text-sm font-bold ps-gold-text truncate leading-tight">
              Assistente {BELA_MULHER_BRAND.displayTitle}
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] text-[#C5B9A0] truncate leading-tight mt-0.5">
              <span
                className={
                  isOnline
                    ? 'text-emerald-300 font-medium'
                    : 'text-[#A8A296]'
                }
              >
                {isOnline ? 'Online' : 'Offline'}
              </span>
              <span aria-hidden="true" className="text-[#8D877D]">
                ·
              </span>
              <span className="truncate text-[#A8A296]">
                Texto, voz e fotos
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowBagPanel((prev) => !prev);
              setShowHistoryPanel(false);
              setSelectionMode(false);
              setSelectedIds([]);
              setConfirmAction(null);
            }}
            aria-label={
              totalBagCount > 0
                ? `Abrir sacola com ${totalBagCount} ${totalBagCount === 1 ? 'item' : 'itens'}`
                : 'Abrir sacola'
            }
            title="Sacola de compras"
            className={`relative w-8 h-8 rounded-xl border inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
              showBagPanel
                ? 'border-[#F3D578] bg-[#D4AF37]/24 text-[#F8E49D]'
                : 'border-[#D4AF37]/28 bg-white/[0.04] hover:bg-white/[0.1] text-[#E6C567] hover:text-[#F8E49D]'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            {totalBagCount > 0 && (
              <span
                data-testid="chat-bag-badge"
                className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-br from-[#F3D578] to-[#C89B2B] text-[#090B10] text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow ring-1 ring-[#0B0D12]"
              >
                {totalBagCount > 99 ? '99+' : totalBagCount}
              </span>
            )}
          </button>

          <ChatCompactMenu
            compact
            align="right"
            activeDot={selectionMode || sessions.length > 1}
            ariaLabel="Menu de opções da conversa"
            title="Opções da Conversa"
          >
            {(close) => (
              <div className="space-y-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    handleNewConversation();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#F4EFE6] hover:bg-[#D4AF37]/14 hover:text-[#F8E49D] transition-colors text-left"
                >
                  <MessageSquarePlus className="w-4 h-4 text-[#E6C567] shrink-0" />
                  <span>Nova conversa</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    setShowHistoryPanel(false);
                    setShowBagPanel(false);
                    setConfirmAction({ type: 'clear' });
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#F4EFE6] hover:bg-[#D4AF37]/14 hover:text-[#F8E49D] transition-colors text-left"
                >
                  <RotateCcw className="w-4 h-4 text-[#E6C567] shrink-0" />
                  <span>Limpar conversa</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    setShowHistoryPanel(false);
                    setShowBagPanel(false);
                    setSelectionMode((prev) => {
                      if (prev) setSelectedIds([]);
                      return !prev;
                    });
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#F4EFE6] hover:bg-[#D4AF37]/14 hover:text-[#F8E49D] transition-colors text-left"
                >
                  <CheckSquare className="w-4 h-4 text-[#E6C567] shrink-0" />
                  <span>
                    {selectionMode ? 'Sair da seleção' : 'Selecionar mensagens'}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    setShowHistoryPanel(false);
                    setShowBagPanel(false);
                    if (selectedIds.length === 0) {
                      setSelectionMode(true);
                      showTemporaryNotice(
                        'Toque nas mensagens desejadas e clique em Excluir.'
                      );
                    } else {
                      setConfirmAction({
                        type: 'delete-selected',
                        ids: selectedIds,
                      });
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-rose-200 hover:bg-rose-500/15 transition-colors text-left"
                >
                  <span className="flex items-center gap-2.5">
                    <Trash2 className="w-4 h-4 text-rose-300 shrink-0" />
                    <span>Excluir mensagens selecionadas</span>
                  </span>
                  {selectedIds.length > 0 && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-100">
                      {selectedIds.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    void handleCopyFromMenuOrSelection();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#F4EFE6] hover:bg-[#D4AF37]/14 hover:text-[#F8E49D] transition-colors text-left"
                >
                  <Copy className="w-4 h-4 text-[#E6C567] shrink-0" />
                  <span>
                    {selectedIds.length > 0
                      ? `Copiar selecionadas (${selectedIds.length})`
                      : 'Copiar última resposta'}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    setShowBagPanel(false);
                    setShowHistoryPanel((v) => !v);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#F4EFE6] hover:bg-[#D4AF37]/14 hover:text-[#F8E49D] transition-colors text-left"
                >
                  <span className="flex items-center gap-2.5">
                    <History className="w-4 h-4 text-[#E6C567] shrink-0" />
                    <span>Histórico de conversas</span>
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#F3D578]">
                    {sessions.length}
                  </span>
                </button>

                <div className="space-y-1 pt-2 mt-1 border-t ps-hairline">
                  <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8D877D] flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#E6C567]" />
                    <span>Sugestões rápidas</span>
                  </div>
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        close();
                        void sendPayloadToServer({ text: q });
                      }}
                      className="w-full flex items-start gap-2 px-2 py-1.5 rounded-lg text-[11px] text-[#D5CFC4] hover:bg-[#D4AF37]/12 hover:text-[#F8E49D] transition-colors text-left leading-snug"
                    >
                      <span className="truncate">{q}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </ChatCompactMenu>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela do chatbot"
              title="Fechar"
              className="w-8 h-8 rounded-xl border border-[#D4AF37]/28 bg-white/[0.04] hover:bg-white/[0.1] text-[#E8DEC8] hover:text-[#F8E49D] inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* WhatsApp-Style Selection Bar */}
      {selectionMode && !showHistoryPanel && !showBagPanel && (
        <div className="px-3 py-2 border-b border-[#D4AF37]/25 bg-[#17130C]/95 flex items-center justify-between gap-2 shrink-0">
          <div className="text-xs font-semibold text-[#F8E49D]">
            {selectedIds.length}{' '}
            {selectedIds.length === 1 ? 'selecionada' : 'selecionadas'}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => void handleCopyFromMenuOrSelection()}
              className="min-h-[30px] px-2.5 rounded-lg ps-outline-button text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Copy className="w-3.5 h-3.5 text-[#E6C567]" />
              <span>Copiar</span>
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() =>
                setConfirmAction({ type: 'delete-selected', ids: selectedIds })
              }
              className="min-h-[30px] px-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 text-rose-200 hover:bg-rose-950/65 text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Excluir</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectionMode(false);
                setSelectedIds([]);
              }}
              className="min-h-[30px] px-2 rounded-lg text-[11px] text-[#B5A992] hover:text-[#F4EFE6]"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Banner before Deleting / Clearing */}
      {confirmAction && (
        <div
          role="alertdialog"
          aria-label="Confirmação de exclusão"
          className="px-3.5 py-2.5 border-b border-rose-500/35 bg-[#1B1012]/98 flex flex-col gap-2 shrink-0"
        >
          <p className="text-xs text-rose-100 leading-snug">
            {confirmAction.type === 'clear'
              ? 'Limpar todas as mensagens desta conversa? As demais conversas no histórico serão preservadas.'
              : confirmAction.type === 'delete-selected'
                ? `Excluir ${confirmAction.ids.length} mensagem(ns) selecionada(s)? Esta ação não pode ser desfeita.`
                : `Excluir "${confirmAction.title}" do histórico? As outras conversas serão preservadas.`}
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="min-h-[30px] px-3 rounded-lg ps-outline-button text-[11px] font-medium"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleExecuteConfirmedAction}
              className="min-h-[30px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>Confirmar exclusão</span>
            </button>
          </div>
        </div>
      )}

      {/* Temporary Feedback Banner */}
      {statusNotice && (
        <div className="px-3.5 py-1.5 border-b border-[#D4AF37]/20 bg-[#17140C] text-[11px] text-[#F3D578] flex items-center justify-between gap-2 shrink-0">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice('')}
            aria-label="Fechar aviso"
            className="text-[#A8A296] hover:text-[#F4EFE6]"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Main Content Area: Bag Panel, History Panel, or Scrollable Thread */}
      {showBagPanel ? (
        <ChatBagPanel
          onBackToChat={() => setShowBagPanel(false)}
          onCloseChat={onClose}
          onOrderCompletedNotice={(code) =>
            showTemporaryNotice(`Pedido ${code} registrado com sucesso!`)
          }
        />
      ) : showHistoryPanel ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#0A0C12]/70">
          <div className="flex items-center justify-between gap-2 pb-2 border-b ps-hairline">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F8E49D]">
              <Archive className="w-4 h-4 text-[#E6C567]" />
              <span>Histórico de conversas ({sessions.length})</span>
            </div>
            <button
              type="button"
              onClick={() => setShowHistoryPanel(false)}
              className="min-h-[30px] px-2.5 rounded-lg ps-outline-button text-[11px] font-medium inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>
          </div>

          <div className="space-y-2">
            {sessions.map((sess) => {
              const isCurrent = sess.id === activeSessionId;
              return (
                <div
                  key={sess.id}
                  className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                    isCurrent
                      ? 'border-[#D4AF37]/50 bg-[#1A150E]/95'
                      : 'border-white/10 bg-[#11141C]/90 hover:border-[#D4AF37]/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#FAF5EB] truncate">
                        {sess.title}
                      </div>
                      <div className="text-[10px] text-[#9B9180] font-mono mt-0.5">
                        {formatMessageTime(sess.updatedAt)} ·{' '}
                        {sess.messages.length} msg(s)
                        {isCurrent ? ' · Atual' : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(sess.id);
                        setShowHistoryPanel(false);
                        setSelectionMode(false);
                        setSelectedIds([]);
                      }}
                      className="flex-1 min-h-[30px] px-2.5 rounded-lg ps-gold-button text-[11px] font-semibold"
                    >
                      {isCurrent ? 'Continuar conversa' : 'Abrir conversa'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void copyTextSafe(
                          sess.messages
                            .map(
                              (m) =>
                                `${m.role === 'user' ? 'Você' : 'Bela Mulher'}: ${m.text}`
                            )
                            .join('\n')
                        ).then((ok) => {
                          if (ok) showTemporaryNotice('Conversa copiada.');
                        })
                      }
                      aria-label="Copiar conversa"
                      title="Copiar conversa"
                      className="min-h-[30px] px-2.5 rounded-lg ps-outline-button text-[11px] inline-flex items-center justify-center"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          type: 'delete-session',
                          sessionId: sess.id,
                          title: sess.title,
                        })
                      }
                      aria-label="Excluir conversa do histórico"
                      title="Excluir conversa"
                      className="min-h-[30px] px-2.5 rounded-lg border border-rose-500/30 bg-rose-950/35 text-rose-200 hover:bg-rose-950/60 text-[11px] inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={threadContainerRef}
            onScroll={handleThreadScroll}
            className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-3.5 py-3 space-y-3"
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 0%, rgba(243,213,120,0.09) 0%, rgba(212,175,55,0.03) 44%, transparent 76%), linear-gradient(180deg, rgba(28,23,16,0.28) 0%, rgba(10,12,17,0.42) 100%)',
            }}
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isSelected = selectedIds.includes(msg.id);

              return (
                <div
                  key={msg.id}
                  onClick={() => {
                    if (selectionMode) toggleSelectMessage(msg.id);
                  }}
                  className={`group flex items-end gap-2 ${
                    isUser ? 'justify-end' : 'justify-start'
                  } ${
                    selectionMode
                      ? 'cursor-pointer rounded-xl px-1 py-0.5 hover:bg-white/[0.03]'
                      : ''
                  } ${isSelected ? 'bg-[#D4AF37]/10 ring-1 ring-[#D4AF37]/30' : ''}`}
                >
                  {selectionMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectMessage(msg.id);
                      }}
                      aria-label={
                        isSelected ? 'Desmarcar mensagem' : 'Selecionar mensagem'
                      }
                      className="self-center text-[#E6C567] shrink-0 p-0.5"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#F3D578]" />
                      ) : (
                        <Square className="w-4 h-4 text-[#7D7567]" />
                      )}
                    </button>
                  )}

                  {!isUser && (
                    <ProfileAvatar3D
                      src={assistantAvatar}
                      name="Bela Mulher"
                      role="admin"
                      size="xs"
                      shape="circle"
                    />
                  )}

                  <div
                    className={`max-w-[85%] sm:max-w-[82%] px-3.5 py-2.5 text-[13px] sm:text-sm leading-relaxed space-y-2 ${
                      isUser
                        ? 'rounded-2xl rounded-br-sm bg-gradient-to-br from-[#D4AF37]/28 via-[#9A7422]/18 to-[#17140E]/95 border border-[#D4AF37]/42 text-[#FAF5EB] shadow-[0_10px_24px_-18px_rgba(212,175,55,0.32)]'
                        : 'rounded-2xl rounded-bl-sm bg-gradient-to-br from-[#1C1812]/95 via-[#131620]/96 to-[#0D1017]/98 border border-[#D4AF37]/20 text-[#EFE6D5] shadow-[0_10px_24px_-18px_rgba(0,0,0,0.8)]'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#D8C496] leading-none">
                          Assistente Bela Mulher
                        </span>
                      </div>
                    )}

                    {msg.imagePreviewUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          if (selectionMode) return;
                          e.stopPropagation();
                          setLightboxImage({
                            url: msg.imagePreviewUrl!,
                            caption: msg.text,
                            time: formatMessageTime(msg.createdAt),
                          });
                        }}
                        aria-label="Ampliar imagem enviada"
                        className="group/img relative block rounded-xl overflow-hidden border border-[#D4AF37]/28 bg-[#090B0F] max-w-[220px] sm:max-w-[240px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                      >
                        <img
                          src={msg.imagePreviewUrl}
                          alt="Foto enviada na conversa"
                          referrerPolicy="no-referrer"
                          className="w-full max-h-[220px] object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
                        />
                        <span className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-black/70 border border-[#D4AF37]/35 text-[#F8E49D] flex items-center justify-center backdrop-blur-sm opacity-90 group-hover/img:opacity-100 transition-opacity">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    )}

                    {msg.audioPreviewUrl && (
                      <div className="rounded-xl bg-black/25 border border-[#D4AF37]/20 p-1.5">
                        <audio
                          controls
                          src={msg.audioPreviewUrl}
                          className="w-full max-w-[220px] h-8"
                        />
                      </div>
                    )}

                    {msg.text &&
                      (isUser ? (
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      ) : (
                        <FormattedChatText
                          text={msg.text}
                          className="text-[13px] sm:text-sm"
                        />
                      ))}

                    {/* Real Catalog Product Cards when referenced in assistant reply */}
                    {!isUser && msg.products && msg.products.length > 0 && (
                      <ChatProductCards
                        products={msg.products}
                        addedProductId={addedProductId}
                        onViewDetails={(prod) => setDetailProduct(prod)}
                        onAddToBag={handleAddToBag}
                        onOpenBag={() => setShowBagPanel(true)}
                      />
                    )}

                    {!isUser && msg.bagChanged && (
                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => setShowBagPanel(true)}
                          className="min-h-[30px] px-2.5 rounded-lg ps-outline-button text-[11px] font-semibold text-[#F8E49D] inline-flex items-center gap-1.5"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 text-[#E6C567]" />
                          <span>
                            Abrir sacola ({totalBagCount})
                          </span>
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[#9B9180]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCopySingleMessage(msg);
                        }}
                        aria-label="Copiar texto da mensagem"
                        title="Copiar mensagem"
                        className="opacity-70 group-hover:opacity-100 hover:text-[#F3D578] inline-flex items-center gap-1 transition-opacity"
                      >
                        {copiedMsgId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-300" />
                            <span className="text-emerald-300">Copiada</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1">
                        <span>{formatMessageTime(msg.createdAt)}</span>
                        {isUser && (
                          <CheckCheck
                            className="w-3.5 h-3.5 text-[#E6C567]"
                            aria-label="Mensagem enviada"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Initial Quick Prompts shown cleanly before first user message */}
            {messages.length <= 1 && !sending && (
              <div className="pl-10 pt-1 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendPayloadToServer({ text: q })}
                    className="text-left text-xs px-3 py-1.5 rounded-xl bg-[#18140E]/90 border border-[#D4AF37]/28 text-[#E8DEC8] hover:border-[#D4AF37]/60 hover:text-[#F8E49D] hover:bg-[#221C12] transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex items-end gap-2 text-xs text-[#C5B9A0]">
                <ProfileAvatar3D
                  src={assistantAvatar}
                  name="Bela Mulher"
                  role="admin"
                  size="xs"
                  shape="circle"
                />
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-[#161411] border border-[#D4AF37]/22 inline-flex items-center gap-2">
                  <span className="flex items-center gap-1" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E6C567] animate-bounce motion-reduce:animate-none [animation-delay:-0.2s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E6C567] animate-bounce motion-reduce:animate-none [animation-delay:-0.1s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E6C567] animate-bounce motion-reduce:animate-none" />
                  </span>
                  <span>Consultando catálogo e preparando resposta...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {showScrollBottom && (
            <button
              type="button"
              onClick={scrollToBottom}
              aria-label="Ir para o final da conversa"
              className="absolute bottom-3 right-3 z-10 w-8 h-8 rounded-full bg-[#15120D]/95 border border-[#D4AF37]/45 text-[#F3D578] shadow-lg flex items-center justify-center hover:bg-[#221B11] transition-colors"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Fixed WhatsApp-Style Bottom Composer (hidden while viewing Bag panel) */}
      {!showBagPanel && (
        <form
          onSubmit={handleSubmitTextOrMedia}
          className="p-2.5 border-t border-[#D4AF37]/18 bg-gradient-to-r from-[#14110C]/98 via-[#0C0E14]/98 to-[#13100B]/98 space-y-2 shrink-0"
        >
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-3 py-2 text-xs text-rose-200 flex items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              aria-label="Fechar aviso"
              className="text-rose-200 hover:text-white p-0.5 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Photo / File Preview Before Sending */}
        {attachedImage && (
          <div className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-[#16130E] border border-[#D4AF37]/32">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    url: attachedImage.dataUrl,
                    caption: attachedImage.name,
                  })
                }
                aria-label="Ampliar pré-visualização da foto"
                className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-[#D4AF37]/35 group"
              >
                <img
                  src={attachedImage.dataUrl}
                  alt="Prévia da imagem anexada"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[#F8E49D]">
                  <ZoomIn className="w-3.5 h-3.5" />
                </span>
              </button>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#F4EFE6] truncate">
                  {attachedImage.name}
                </div>
                <div className="text-[11px] text-[#B5A992] flex items-center gap-1.5">
                  <span>{attachedImage.sourceLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatFileSize(attachedImage.sizeBytes)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Pronta para envio</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              aria-label="Remover imagem anexada"
              title="Remover imagem"
              className="min-h-[34px] px-2.5 inline-flex items-center justify-center gap-1 rounded-lg text-xs text-rose-200 bg-rose-950/35 border border-rose-500/30 hover:bg-rose-950/55 shrink-0 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Remover</span>
            </button>
          </div>
        )}

        {/* Audio Recorder Bar */}
        {recorderPhase !== 'idle' && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-[#16130E] border border-[#D4AF37]/35">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#F3D578] shrink-0">
                <Mic className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#F4EFE6]">
                  {recorderPhase === 'recording' && 'Gravando áudio...'}
                  {recorderPhase === 'paused' && 'Gravação pausada'}
                  {recorderPhase === 'ready' && 'Áudio pronto para envio'}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#E6C567]">
                  {formatDuration(recordSeconds)}
                </div>
              </div>
            </div>

            {recordedAudio && recorderPhase === 'ready' && (
              <audio
                controls
                src={recordedAudio.objectUrl}
                className="w-full sm:w-44 h-8"
              />
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {recorderPhase === 'recording' && (
                <button
                  type="button"
                  onClick={pauseRecording}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg ps-outline-button text-xs font-medium inline-flex items-center gap-1"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pausar</span>
                </button>
              )}

              {recorderPhase === 'paused' && (
                <button
                  type="button"
                  onClick={resumeRecording}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg ps-outline-button text-xs font-medium inline-flex items-center gap-1"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Continuar</span>
                </button>
              )}

              <button
                type="button"
                onClick={deleteRecording}
                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-rose-500/35 bg-rose-950/30 text-rose-200 hover:bg-rose-950/50 text-xs font-medium inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Apagar</span>
              </button>

              <button
                type="button"
                disabled={sending}
                onClick={sendAudioRecording}
                className="ps-gold-button min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar</span>
              </button>
            </div>
          </div>
        )}

        {/* Hidden Inputs for Gallery & Camera */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => handleImagePick(e, 'Galeria')}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => handleImagePick(e, 'Câmera')}
          className="hidden"
        />

        {/* Wide Rounded WhatsApp Composer */}
        <div className="flex items-end gap-1.5">
          <div className="flex-1 min-w-0 flex items-end gap-0.5 rounded-2xl bg-[#10131C]/98 border border-[#D4AF37]/30 focus-within:border-[#D4AF37]/70 px-1.5 py-1 transition-colors">
            <EmojiPickerPopover
              onSelect={handleInsertEmoji}
              disabled={sending}
            />

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={handleTextareaChange}
              onKeyDown={handleComposerKeyDown}
              placeholder="Mensagem..."
              disabled={sending}
              className="flex-1 min-w-0 bg-transparent text-[13.5px] sm:text-sm text-[#F4EFE6] placeholder:text-[#7D7567] focus:outline-none resize-none overflow-hidden py-1.5 px-1.5 min-h-[36px] max-h-[92px] leading-[20px]"
            />

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              disabled={sending}
              title="Anexar foto da galeria"
              aria-label="Anexar foto da galeria"
              className="w-8 h-9 inline-flex items-center justify-center rounded-lg text-[#E6C567] hover:bg-white/[0.06] shrink-0 transition-colors disabled:opacity-45"
            >
              <ImagePlus className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={sending}
              title="Tirar foto com a câmera"
              aria-label="Tirar foto com a câmera"
              className="w-8 h-9 inline-flex items-center justify-center rounded-lg text-[#E6C567] hover:bg-white/[0.06] shrink-0 transition-colors disabled:opacity-45"
            >
              <Camera className="w-[18px] h-[18px]" />
            </button>
          </div>

          {hasComposerContent ? (
            <button
              type="submit"
              disabled={sending}
              aria-label="Enviar mensagem"
              title="Enviar"
              className="ps-gold-button w-10 h-10 inline-flex items-center justify-center rounded-full shrink-0 shadow-[0_6px_18px_rgba(212,175,55,0.28)] disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={sending}
              title="Gravar mensagem de voz"
              aria-label="Gravar áudio"
              className="w-10 h-10 inline-flex items-center justify-center rounded-full bg-[#D4AF37]/16 border border-[#D4AF37]/42 text-[#F3D578] hover:bg-[#D4AF37]/25 shrink-0 transition-colors disabled:opacity-45"
            >
              <Mic className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
        </form>
      )}
    </section>
  );

  return (
    <>
      {floating ? (
        <div
          onPointerDown={(e) => {
            backdropPointerDownRef.current =
              e.target === e.currentTarget && isTopOverlay(chatOverlayId);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && backdropPointerDownRef.current) {
              backdropPointerDownRef.current = false;
              onClose?.();
            }
          }}
          style={
            viewportBox.height
              ? {
                  top: `${viewportBox.top}px`,
                  height: `${viewportBox.height}px`,
                }
              : undefined
          }
          className="fixed inset-x-0 top-0 h-[100dvh] z-40 flex items-center justify-center p-2 sm:p-4 bg-black/15 pointer-events-auto"
          aria-live="polite"
        >
          {chatWindowElement}
        </div>
      ) : (
        <div className="max-w-3xl mx-auto w-full px-3 py-4 flex items-center justify-center">
          {chatWindowElement}
        </div>
      )}

      {/* Product Detail Modal reused directly from existing Vitrine component */}
      <VitrineProductDetailModal
        product={detailProduct}
        categories={categories}
        justAdded={Boolean(detailProduct && addedProductId === detailProduct.id)}
        onClose={() => setDetailProduct(null)}
        onAddToBag={(prod) => {
          if (detailProduct && addedProductId === detailProduct.id) {
            setDetailProduct(null);
            setShowBagPanel(true);
          } else {
            handleAddToBag(prod);
          }
        }}
      />

      {/* Image Zoom Lightbox Modal */}
      {lightboxImage && (
        <div
          onPointerDown={(e) => {
            lightboxBackdropDownRef.current =
              e.target === e.currentTarget && isTopOverlay(lightboxOverlayId);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && lightboxBackdropDownRef.current) {
              lightboxBackdropDownRef.current = false;
              setLightboxImage(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            ref={lightboxRef}
            role="dialog"
            aria-modal="true"
            aria-label="Visualização ampliada da imagem"
            className="relative max-w-2xl w-full flex flex-col items-center gap-3 rounded-2xl border border-[#D4AF37]/30 bg-[#0D0F15]/95 p-4 shadow-2xl"
          >
            <div className="w-full flex items-center justify-between gap-3">
              <div className="text-xs text-[#D5CFC4] truncate">
                {lightboxImage.time || 'Foto anexada'}
              </div>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Fechar visualização da imagem"
                className="min-h-[36px] px-3 rounded-xl bg-[#16130E] border border-[#D4AF37]/35 text-[#F8E49D] hover:bg-[#221C13] text-xs font-medium inline-flex items-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>Fechar</span>
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-[#D4AF37]/25 bg-[#08090C] max-h-[72dvh] flex items-center justify-center">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.caption || 'Imagem ampliada'}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[70dvh] object-contain"
              />
            </div>

            {lightboxImage.caption && (
              <p className="text-xs sm:text-sm text-[#E8DEC8] text-center max-w-xl">
                {lightboxImage.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
