import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  BookOpen,
  Bot,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  CheckSquare,
  Copy,
  Cpu,
  Headphones,
  History,
  ImagePlus,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { useAuth } from '../../store/useAuth';
import { usePanelStore } from '../../store/usePanelStore';
import {
  AdminAgentMessage,
  AgentSpecialistId,
  KnowledgeBaseEntry,
} from '../../types/panel';
import { apiRequest } from '../../utils/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { ChatCompactMenu } from '../shared/ChatCompactMenu';
import { EmojiPickerPopover } from '../shared/EmojiPickerPopover';
import { FormattedChatText } from '../shared/FormattedChatText';
import { ProfileAvatar3D } from '../shared/ProfileAvatar3D';

interface ArchivedAgentSession {
  id: string;
  title: string;
  archivedAt: string;
  messages: AdminAgentMessage[];
}

interface LocalAttachmentMeta {
  imagePreviewUrl?: string;
  audioPreviewUrl?: string;
}

type RecorderPhase = 'idle' | 'recording' | 'paused' | 'ready';

type PendingConfirmAction =
  | { type: 'clear' }
  | { type: 'delete-selected'; ids: string[] }
  | { type: 'delete-archive'; sessionId: string; title: string };

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const ARCHIVED_SESSIONS_KEY = 'bm_admin_agent_archived_sessions_v1';

const SPECIALIST_META: Record<
  AgentSpecialistId,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
  }
> = {
  atendimento: {
    label: 'Especialista · Atendimento',
    icon: Headphones,
    badgeClass: 'bg-sky-500/12 border-sky-400/35 text-sky-200',
  },
  comercial: {
    label: 'Especialista · Comercial',
    icon: ShoppingBag,
    badgeClass: 'bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#F3D578]',
  },
  aprendizado: {
    label: 'Especialista · Aprendizado',
    icon: BookOpen,
    badgeClass: 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200',
  },
  tecnico: {
    label: 'Especialista · Técnico',
    icon: Cpu,
    badgeClass: 'bg-amber-500/12 border-amber-400/35 text-amber-200',
  },
};

const QUICK_COMMANDS = [
  'Resumo dos produtos e estoques cadastrados na vitrine',
  'Quais chamados e agendamentos estão em aberto?',
  'Diagnóstico técnico dos provedores e segurança de login',
  'Aprenda que oferecemos hidratação capilar profissional mediante agendamento',
];

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

function deriveArchiveTitle(msgs: AdminAgentMessage[]): string {
  const firstUser = msgs.find((m) => m.role === 'user' && m.content.trim());
  if (!firstUser) return 'Sessão do Agente Mestre';
  const clean = firstUser.content.trim().replace(/\s+/g, ' ');
  return clean.length > 48 ? `${clean.slice(0, 48)}...` : clean;
}

function loadArchivedSessions(): ArchivedAgentSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ARCHIVED_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ArchivedAgentSession[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s) =>
          s &&
          typeof s.id === 'string' &&
          Array.isArray(s.messages) &&
          s.messages.length > 0
      )
      .slice(0, 20);
  } catch {
    return [];
  }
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

export function AdminMasterAgentChat() {
  const { user } = useAuth();
  const { state, refreshFromServer } = usePanelStore();

  const [messages, setMessages] = useState<AdminAgentMessage[]>([]);
  const [archivedSessions, setArchivedSessions] = useState<ArchivedAgentSession[]>(
    () => loadArchivedSessions()
  );
  const [viewingArchiveId, setViewingArchiveId] = useState<string | null>(null);
  const [localAttachments, setLocalAttachments] = useState<
    Record<string, LocalAttachmentMeta>
  >({});

  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBaseEntry[]>([]);
  const [providers, setProviders] = useState<{
    groqConfigured: boolean;
    geminiConfigured: boolean;
  }>({ groqConfigured: false, geminiConfigured: false });
  const [loadingState, setLoadingState] = useState(true);
  const [sending, setSending] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  // WhatsApp-style selection, confirmation, copy, and history states
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(
    null
  );
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Camera / Gallery Attachment & Lightbox
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    name: string;
    sizeBytes: number;
    sourceLabel: 'Galeria' | 'Câmera';
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    caption?: string;
  } | null>(null);

  // Microphone Audio Recorder + Optional Speech-to-Text
  const [recorderPhase, setRecorderPhase] = useState<RecorderPhase>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudio, setRecordedAudio] = useState<{
    objectUrl: string;
    durationSeconds: number;
  } | null>(null);

  const inFlightRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const voiceTranscriptRef = useRef('');
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const discardOnStopRef = useRef(false);
  const autoSendOnStopRef = useRef(false);

  const threadContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const showTemporaryNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? '' : curr));
    }, 2600);
  };

  const loadAgentState = async () => {
    const res = await apiRequest<{
      messages: AdminAgentMessage[];
      knowledgeBase: KnowledgeBaseEntry[];
      providers: { groqConfigured: boolean; geminiConfigured: boolean };
    }>('/api/admin/agent/state');
    if (res.ok && res.data) {
      setMessages(res.data.messages || []);
      setKnowledgeBase(res.data.knowledgeBase || []);
      if (res.data.providers) {
        setProviders(res.data.providers);
      }
    }
    setLoadingState(false);
  };

  useEffect(() => {
    void loadAgentState();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        ARCHIVED_SESSIONS_KEY,
        JSON.stringify(archivedSessions.slice(0, 20))
      );
    } catch {
      // Ignore quota errors
    }
  }, [archivedSessions]);

  const viewingArchive = viewingArchiveId
    ? archivedSessions.find((s) => s.id === viewingArchiveId) || null
    : null;
  const displayedMessages = viewingArchive ? viewingArchive.messages : messages;

  useEffect(() => {
    if (showHistoryPanel) return;
    if (isNearBottomRef.current || sending) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setShowScrollBottom(false);
    } else {
      setShowScrollBottom(true);
    }
  }, [displayedMessages.length, sending, showHistoryPanel]);

  const handleThreadScroll = () => {
    const el = threadContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 72;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom);
  };

  const scrollToBottom = () => {
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (!inputText && textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.overflowY = 'hidden';
    }
  }, [inputText]);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopTracks = () => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      speechRecRef.current = null;
    }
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

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 96);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 96 ? 'auto' : 'hidden';
  };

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
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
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
      if (!dataUrl) return;
      setErrorMsg('');
      setAttachedImage({
        dataUrl,
        name: file.name || (sourceLabel === 'Câmera' ? 'foto-camera.jpg' : 'foto.jpg'),
        sizeBytes: file.size,
        sourceLabel,
      });
    };
    reader.readAsDataURL(file);
  };

  const sendCommand = async (
    customText?: string,
    mediaMeta?: LocalAttachmentMeta
  ) => {
    const typedText = (customText ?? inputText).trim();
    const pendingImg = customText ? null : attachedImage;

    let commandPayloadText = typedText;
    if (!commandPayloadText && pendingImg) {
      commandPayloadText = `[Imagem anexada pelo ADM (${pendingImg.sourceLabel}): ${pendingImg.name}]`;
    } else if (pendingImg && commandPayloadText) {
      commandPayloadText = `${commandPayloadText}\n[Anexo visual do ADM: ${pendingImg.name}]`;
    }

    if (!commandPayloadText || sending || inFlightRef.current) return;

    inFlightRef.current = true;
    setErrorMsg('');
    setViewingArchiveId(null);
    setShowHistoryPanel(false);
    isNearBottomRef.current = true;
    setSending(true);

    if (!customText) {
      setInputText('');
      setAttachedImage(null);
    }

    const optimisticId = `temp-${Date.now()}`;
    const resolvedMeta: LocalAttachmentMeta | undefined =
      mediaMeta ||
      (pendingImg ? { imagePreviewUrl: pendingImg.dataUrl } : undefined);

    const optimisticUser: AdminAgentMessage = {
      id: optimisticId,
      role: 'user',
      content: commandPayloadText,
      createdAt: new Date().toISOString(),
    };

    if (resolvedMeta) {
      setLocalAttachments((prev) => ({ ...prev, [optimisticId]: resolvedMeta }));
    }
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await apiRequest<{
        userMessage: AdminAgentMessage;
        assistantMessage: AdminAgentMessage;
        knowledgeBase: KnowledgeBaseEntry[];
      }>('/api/admin/agent/message', {
        method: 'POST',
        body: JSON.stringify({ text: commandPayloadText }),
      });

      if (!res.ok || !res.data?.assistantMessage) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setErrorMsg(
          res.error || 'Não foi possível comunicar com o Agente Mestre.'
        );
        return;
      }

      const persistedUser = res.data.userMessage;
      if (resolvedMeta && persistedUser?.id) {
        setLocalAttachments((prev) => ({
          ...prev,
          [persistedUser.id]: resolvedMeta,
        }));
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        persistedUser,
        res.data!.assistantMessage,
      ]);
      if (Array.isArray(res.data.knowledgeBase)) {
        setKnowledgeBase(res.data.knowledgeBase);
      }
    } finally {
      setSending(false);
      inFlightRef.current = false;
    }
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
      voiceTranscriptRef.current = '';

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

      // Optional live Portuguese speech recognition to turn voice into text commands
      const speechWindow = window as unknown as {
        SpeechRecognition?: new () => BrowserSpeechRecognition;
        webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
      };
      const SpeechRecCtor =
        speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

      if (SpeechRecCtor) {
        try {
          const rec = new SpeechRecCtor();
          rec.lang = 'pt-BR';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let combined = '';
            for (let i = 0; i < ev.results.length; i += 1) {
              const alt = ev.results[i]?.[0];
              if (alt?.transcript) {
                combined += `${alt.transcript} `;
              }
            }
            const clean = combined.trim();
            if (clean) {
              voiceTranscriptRef.current = clean;
            }
          };
          rec.onerror = () => {
            // Keep recording audio cleanly even if SpeechRecognition fails
          };
          rec.start();
          speechRecRef.current = rec;
        } catch {
          speechRecRef.current = null;
        }
      }

      let recordedDuration = 0;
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
        const transcript = voiceTranscriptRef.current.trim();
        if (transcript && !inputText.trim()) {
          setInputText(transcript);
        }

        if (autoSendOnStopRef.current) {
          autoSendOnStopRef.current = false;
          setRecorderPhase('idle');
          setRecordSeconds(0);
          const pendingText =
            inputText.trim() ||
            transcript ||
            `[Mensagem de voz do ADM · ${formatDuration(recordedDuration)}]`;
          setInputText('');
          const currentImg = attachedImage;
          setAttachedImage(null);
          await sendCommand(pendingText, {
            audioPreviewUrl: objectUrl,
            imagePreviewUrl: currentImg?.dataUrl,
          });
          return;
        }

        setRecordedAudio({ objectUrl, durationSeconds: recordedDuration });
        setRecorderPhase('ready');
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordSeconds(0);
      setRecorderPhase('recording');
      timerRef.current = window.setInterval(() => {
        recordedDuration += 1;
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      stopTracks();
      setErrorMsg(
        'Permissão de microfone negada ou indisponível. Autorize o microfone para gravar áudio.'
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
      const transcript = voiceTranscriptRef.current.trim();
      const pendingText =
        inputText.trim() ||
        transcript ||
        `[Mensagem de voz do ADM · ${formatDuration(currentAudio.durationSeconds)}]`;
      const pendingImg = attachedImage;

      setRecordedAudio(null);
      setRecorderPhase('idle');
      setRecordSeconds(0);
      setInputText('');
      setAttachedImage(null);

      await sendCommand(pendingText, {
        audioPreviewUrl: currentAudio.objectUrl,
        imagePreviewUrl: pendingImg?.dataUrl,
      });
    }
  };

  const handleSubmitComposer = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (sending || inFlightRef.current) return;

    if (
      recorderPhase === 'recording' ||
      recorderPhase === 'paused' ||
      recordedAudio
    ) {
      await sendAudioRecording();
      return;
    }

    await sendCommand();
  };

  const handleActionDecision = async (
    messageId: string,
    actionId: string,
    decision: 'approve' | 'reject'
  ) => {
    if (actionBusyId) return;
    setActionBusyId(actionId);
    setErrorMsg('');

    const endpoint =
      decision === 'approve'
        ? '/api/admin/agent/approve'
        : '/api/admin/agent/reject';

    const res = await apiRequest<{
      ok: boolean;
      message: AdminAgentMessage;
      knowledgeBase: KnowledgeBaseEntry[];
    }>(endpoint, {
      method: 'POST',
      body: JSON.stringify({ messageId, actionId }),
    });

    setActionBusyId(null);

    if (!res.ok || !res.data?.message) {
      setErrorMsg(res.error || 'Falha ao processar a decisão.');
      return;
    }

    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? res.data!.message : m))
    );
    if (Array.isArray(res.data.knowledgeBase)) {
      setKnowledgeBase(res.data.knowledgeBase);
    }
    if (decision === 'approve') {
      void refreshFromServer();
    }
  };

  // Menu Actions
  const handleNewConversation = async () => {
    if (messages.length > 0) {
      const archived: ArchivedAgentSession = {
        id: `adm-sess-${Date.now()}`,
        title: deriveArchiveTitle(messages),
        archivedAt: new Date().toISOString(),
        messages,
      };
      setArchivedSessions((prev) => [archived, ...prev].slice(0, 20));
    }

    const res = await apiRequest('/api/admin/agent/clear', { method: 'POST' });
    if (res.ok) {
      setMessages([]);
      setViewingArchiveId(null);
      setSelectionMode(false);
      setSelectedIds([]);
      setShowHistoryPanel(false);
      setConfirmAction(null);
      setErrorMsg('');
      showTemporaryNotice('Nova conversa iniciada. Conversa anterior salva no histórico.');
    }
  };

  const toggleSelectMessage = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopySingleMessage = async (msg: AdminAgentMessage) => {
    const ok = await copyTextSafe(msg.content);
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
        ? displayedMessages.filter((m) => selectedIds.includes(m.id))
        : [...displayedMessages].reverse().slice(0, 1);

    if (targets.length === 0) {
      showTemporaryNotice('Nenhuma mensagem para copiar.');
      return;
    }

    const textToCopy =
      targets.length === 1
        ? targets[0].content
        : targets
            .map(
              (m) =>
                `[${m.role === 'user' ? 'ADM' : 'Agente Mestre'}] ${m.content}`
            )
            .join('\n\n');

    const ok = await copyTextSafe(textToCopy);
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

  const handleExecuteConfirmedAction = async () => {
    if (!confirmAction) return;

    if (confirmAction.type === 'clear') {
      const res = await apiRequest('/api/admin/agent/clear', { method: 'POST' });
      if (res.ok) {
        setMessages([]);
        setViewingArchiveId(null);
        setSelectionMode(false);
        setSelectedIds([]);
        setErrorMsg('');
        setConfirmAction(null);
        showTemporaryNotice('Conversa atual limpa. O histórico arquivado foi preservado.');
      } else {
        setErrorMsg(res.error || 'Não foi possível limpar a conversa.');
      }
      return;
    }

    if (confirmAction.type === 'delete-selected') {
      if (viewingArchiveId) {
        const idSet = new Set(confirmAction.ids);
        setArchivedSessions((prev) =>
          prev
            .map((s) =>
              s.id === viewingArchiveId
                ? {
                    ...s,
                    messages: s.messages.filter((m) => !idSet.has(m.id)),
                  }
                : s
            )
            .filter((s) => s.messages.length > 0)
        );
        setSelectionMode(false);
        setSelectedIds([]);
        setConfirmAction(null);
        showTemporaryNotice('Mensagens removidas da conversa arquivada.');
        return;
      }

      const res = await apiRequest<{
        ok: boolean;
        messages: AdminAgentMessage[];
      }>('/api/admin/agent/delete-messages', {
        method: 'POST',
        body: JSON.stringify({ messageIds: confirmAction.ids }),
      });

      if (res.ok && Array.isArray(res.data?.messages)) {
        setMessages(res.data.messages);
        setSelectionMode(false);
        setSelectedIds([]);
        setConfirmAction(null);
        showTemporaryNotice('Mensagens selecionadas excluídas.');
      } else {
        setErrorMsg(res.error || 'Não foi possível excluir as mensagens selecionadas.');
      }
      return;
    }

    if (confirmAction.type === 'delete-archive') {
      const targetId = confirmAction.sessionId;
      setArchivedSessions((prev) => prev.filter((s) => s.id !== targetId));
      if (viewingArchiveId === targetId) {
        setViewingArchiveId(null);
      }
      setConfirmAction(null);
      showTemporaryNotice('Conversa removida do histórico.');
    }
  };

  const activeKbCount = knowledgeBase.filter((k) => k.active).length;
  const hasComposerContent =
    Boolean(inputText.trim()) ||
    Boolean(attachedImage) ||
    recorderPhase !== 'idle';

  return (
    <div className="ps-surface rounded-2xl flex flex-col border border-[#D4AF37]/24 bg-[#07090E] shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] min-h-[340px] h-[min(580px,78dvh)] sm:h-[600px] max-h-[min(640px,calc(100dvh-160px))]">
      {/* Compact Single Chat Header */}
      <header className="px-3.5 py-2.5 border-b ps-hairline bg-[#0B0D14]/95 rounded-t-2xl flex items-center justify-between gap-2 shrink-0 relative z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <ProfileAvatar3D
            src={state.brandConfig.logoUrl}
            name="Agente Mestre Bela Mulher"
            role="admin"
            size="xs"
            shape="circle"
            status={
              providers.groqConfigured || providers.geminiConfigured
                ? 'online'
                : 'busy'
            }
          />
          <div className="min-w-0">
            <h3 className="font-display text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate leading-tight">
              Agente Mestre · {state.brandConfig.appName || 'BELA MULHER'}
            </h3>
            <p className="text-[10px] text-[#A8A296] truncate leading-tight">
              {viewingArchive
                ? `Visualizando histórico: ${viewingArchive.title}`
                : 'Atendimento · Comercial · Aprendizado · Técnico (Chat Único)'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {viewingArchive && (
            <button
              type="button"
              onClick={() => {
                setViewingArchiveId(null);
                setSelectionMode(false);
                setSelectedIds([]);
              }}
              className="min-h-[30px] px-2.5 rounded-lg ps-outline-button text-[11px] font-medium inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chat ativo</span>
            </button>
          )}

          <ChatCompactMenu
            compact
            align="right"
            activeDot={activeKbCount > 0 || selectionMode || archivedSessions.length > 0}
            ariaLabel="Menu do Agente Mestre"
            title="Opções & Base do Agente"
          >
            {(close) => (
              <div className="space-y-2">
                {/* 6 Core WhatsApp-Style Actions */}
                <div className="space-y-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      void handleNewConversation();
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
                      if (selectedIds.length === 0) {
                        setSelectionMode(true);
                        showTemporaryNotice(
                          'Selecione as mensagens que deseja excluir.'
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
                        : 'Copiar última mensagem'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      setShowHistoryPanel((v) => !v);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#F4EFE6] hover:bg-[#D4AF37]/14 hover:text-[#F8E49D] transition-colors text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <History className="w-4 h-4 text-[#E6C567] shrink-0" />
                      <span>Histórico de conversas</span>
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#F3D578]">
                      {archivedSessions.length + (messages.length > 0 ? 1 : 0)}
                    </span>
                  </button>
                </div>

                {/* Status dos Especialistas */}
                <div className="rounded-xl bg-[#0B0D14] border border-white/[0.06] p-2 space-y-1 text-[11px] pt-2 border-t ps-hairline">
                  <div className="flex items-center justify-between">
                    <span className="text-[#8D877D]">Provedor principal:</span>
                    <span className="font-mono text-[#E6C567]">
                      {providers.groqConfigured
                        ? 'Groq (Ativa)'
                        : providers.geminiConfigured
                          ? 'Gemini'
                          : 'Offline'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8D877D]">Base supervisionada:</span>
                    <span className="font-mono text-emerald-300">
                      {activeKbCount} regra(s) ativa(s)
                    </span>
                  </div>
                </div>

                {/* Base de Conhecimento Persistente */}
                <div className="space-y-1.5 pt-1.5 border-t ps-hairline">
                  <div className="px-1 text-[11px] font-medium text-[#8D877D] flex items-center gap-1">
                    <BookOpen className="w-3 h-3 text-emerald-300" />
                    <span>Aprendizados Aprovados ({knowledgeBase.length})</span>
                  </div>
                  {knowledgeBase.length === 0 ? (
                    <p className="px-1 text-[11px] text-[#8D877D] leading-snug">
                      Nenhum conhecimento salvo ainda. Peça no chat: "Aprenda que..."
                    </p>
                  ) : (
                    <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                      {knowledgeBase.slice(0, 6).map((kb) => (
                        <div
                          key={kb.id}
                          className="rounded-lg bg-white/[0.03] px-2 py-1.5 text-[11px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-medium text-[#F4EFE6] truncate">
                              {kb.title}
                            </span>
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded-full shrink-0 ${
                                kb.active
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-white/10 text-[#8D877D]'
                              }`}
                            >
                              {kb.category}
                            </span>
                          </div>
                          <p className="text-[10px] text-[#A8A296] line-clamp-2">
                            {kb.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Comandos Rápidos */}
                <div className="space-y-1 pt-1.5 border-t ps-hairline">
                  <div className="px-1 text-[11px] font-medium text-[#8D877D] flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#E6C567]" />
                    <span>Comandos rápidos</span>
                  </div>
                  {QUICK_COMMANDS.map((cmd, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        close();
                        void sendCommand(cmd);
                      }}
                      className="w-full text-left text-[11px] px-2 py-1.5 rounded-lg text-[#D5CFC4] hover:bg-[#D4AF37]/12 hover:text-[#F4EFE6] transition-colors line-clamp-2 leading-snug"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </ChatCompactMenu>
        </div>
      </header>

      {/* WhatsApp-Style Selection Bar */}
      {selectionMode && !showHistoryPanel && (
        <div className="px-3.5 py-2 border-b border-[#D4AF37]/25 bg-[#17130C]/95 flex items-center justify-between gap-2 shrink-0">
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

      {/* Explicit Confirmation Banner */}
      {confirmAction && (
        <div
          role="alertdialog"
          aria-label="Confirmação de exclusão"
          className="px-3.5 py-2.5 border-b border-rose-500/35 bg-[#1B1012]/98 flex flex-col gap-2 shrink-0"
        >
          <p className="text-xs text-rose-100 leading-snug">
            {confirmAction.type === 'clear'
              ? 'Limpar as mensagens desta conversa ativa do Agente Mestre? As conversas arquivadas no histórico serão preservadas.'
              : confirmAction.type === 'delete-selected'
                ? `Excluir ${confirmAction.ids.length} mensagem(ns) selecionada(s)? Esta ação não pode ser desfeita.`
                : `Remover "${confirmAction.title}" do histórico? As outras conversas serão preservadas.`}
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
              onClick={() => void handleExecuteConfirmedAction()}
              className="min-h-[30px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>Confirmar exclusão</span>
            </button>
          </div>
        </div>
      )}

      {/* Status Notice Banner */}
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

      {/* Conversation History Panel or Single Unified Conversation Thread */}
      {showHistoryPanel ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#080A10]">
          <div className="flex items-center justify-between gap-2 pb-2 border-b ps-hairline">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F8E49D]">
              <Archive className="w-4 h-4 text-[#E6C567]" />
              <span>Histórico de conversas do Agente Mestre</span>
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

          {/* Active Server Session Card */}
          <div className="rounded-xl border border-[#D4AF37]/45 bg-[#16130C] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F8E49D] truncate">
                  Conversa ativa (sincronizada no servidor)
                </div>
                <div className="text-[10px] text-[#B5A992] font-mono">
                  {messages.length} mensagem(ns)
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewingArchiveId(null);
                  setShowHistoryPanel(false);
                }}
                className="min-h-[30px] px-3 rounded-lg ps-gold-button text-[11px] font-semibold"
              >
                Abrir ativa
              </button>
            </div>
          </div>

          {archivedSessions.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#0F121B] p-4 text-center text-xs text-[#8D877D]">
              Nenhuma conversa arquivada ainda. Use &ldquo;Nova conversa&rdquo; no menu para iniciar outra mantendo esta salva aqui.
            </div>
          ) : (
            <div className="space-y-2">
              {archivedSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="rounded-xl border border-white/10 bg-[#0F131C] p-3 space-y-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#FAF5EB] truncate">
                      {sess.title}
                    </div>
                    <div className="text-[10px] text-[#9B9180] font-mono mt-0.5">
                      Arquivada em {formatDateTime(sess.archivedAt)} ·{' '}
                      {sess.messages.length} msg(s)
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setViewingArchiveId(sess.id);
                        setShowHistoryPanel(false);
                        setSelectionMode(false);
                        setSelectedIds([]);
                      }}
                      className="flex-1 min-h-[30px] px-2.5 rounded-lg ps-outline-button text-[11px] font-medium"
                    >
                      Visualizar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void copyTextSafe(
                          sess.messages
                            .map(
                              (m) =>
                                `${m.role === 'user' ? 'ADM' : 'Agente Mestre'}: ${m.content}`
                            )
                            .join('\n')
                        ).then((ok) => {
                          if (ok) showTemporaryNotice('Conversa arquivada copiada.');
                        })
                      }
                      aria-label="Copiar conversa arquivada"
                      title="Copiar conversa"
                      className="min-h-[30px] px-2.5 rounded-lg ps-outline-button text-[11px] inline-flex items-center justify-center"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          type: 'delete-archive',
                          sessionId: sess.id,
                          title: sess.title,
                        })
                      }
                      aria-label="Excluir conversa arquivada"
                      title="Excluir do histórico"
                      className="min-h-[30px] px-2.5 rounded-lg border border-rose-500/30 bg-rose-950/35 text-rose-200 hover:bg-rose-950/60 text-[11px] inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={threadContainerRef}
            onScroll={handleThreadScroll}
            className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 space-y-3"
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 0%, rgba(212,175,55,0.06) 0%, transparent 65%)',
            }}
          >
            {loadingState ? (
              <div className="h-full flex items-center justify-center text-xs text-[#8D877D]">
                Carregando Agente Mestre...
              </div>
            ) : displayedMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-3 py-4 space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-[#D4AF37]/12 border border-[#D4AF37]/30 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-[#E6C567]" />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="text-xs sm:text-sm font-semibold text-[#F4EFE6]">
                    Agente Mestre Bela Mulher — Chat Único
                  </p>
                  <p className="text-[11px] text-[#A8A296] leading-relaxed">
                    Envie qualquer comando abaixo por texto, voz ou imagem. O Agente Mestre identifica a demanda e delega automaticamente para o especialista adequado, solicitando sua aprovação antes de alterações permanentes.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-1.5 max-w-lg pt-1">
                  {QUICK_COMMANDS.slice(0, 3).map((cmd, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void sendCommand(cmd)}
                      className="text-[11px] px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-[#D4AF37]/14 border border-[#D4AF37]/20 text-[#D5CFC4] hover:text-[#F8E49D] transition-colors text-left"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              displayedMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const specMeta = msg.specialist
                  ? SPECIALIST_META[msg.specialist]
                  : null;
                const SpecIcon = specMeta?.icon || Sparkles;
                const isSelected = selectedIds.includes(msg.id);
                const media = localAttachments[msg.id];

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
                        src={state.brandConfig.logoUrl}
                        name={specMeta?.label || 'Agente Mestre'}
                        role="admin"
                        size="xs"
                        shape="circle"
                      />
                    )}

                    <div
                      className={`max-w-[88%] sm:max-w-[78%] px-3.5 py-2.5 text-sm space-y-2 shadow-sm ${
                        isUser
                          ? 'rounded-2xl rounded-br-sm bg-gradient-to-br from-[#D4AF37]/24 via-[#9A7422]/18 to-[#12141B] border border-[#D4AF37]/38 text-[#F4EFE6]'
                          : 'rounded-2xl rounded-bl-sm bg-[#121620] border border-white/10 text-[#E5DFD5]'
                      }`}
                    >
                      {!isUser && specMeta && (
                        <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-semibold ${specMeta.badgeClass}`}
                          >
                            <SpecIcon className="w-3 h-3" />
                            <span>{specMeta.label}</span>
                          </span>
                          {msg.provider && msg.provider !== 'system' && (
                            <span className="text-[9px] font-mono text-[#8D877D] uppercase">
                              {msg.provider}
                            </span>
                          )}
                        </div>
                      )}

                      {!isUser && msg.routingReason && (
                        <p className="text-[10px] text-[#8D877D] italic leading-snug">
                          {msg.routingReason}
                        </p>
                      )}

                      {media?.imagePreviewUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            if (selectionMode) return;
                            e.stopPropagation();
                            setLightboxImage({
                              url: media.imagePreviewUrl!,
                              caption: msg.content,
                            });
                          }}
                          aria-label="Ampliar imagem anexada"
                          className="group/img relative block rounded-xl overflow-hidden border border-[#D4AF37]/30 bg-[#090B0F] max-w-[220px]"
                        >
                          <img
                            src={media.imagePreviewUrl}
                            alt="Imagem anexada pelo administrador"
                            referrerPolicy="no-referrer"
                            className="w-full max-h-[200px] object-cover"
                          />
                          <span className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-black/70 border border-[#D4AF37]/35 text-[#F8E49D] flex items-center justify-center">
                            <ZoomIn className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      )}

                      {media?.audioPreviewUrl && (
                        <div className="rounded-xl bg-black/25 border border-[#D4AF37]/20 p-1.5">
                          <audio
                            controls
                            src={media.audioPreviewUrl}
                            className="w-full max-w-[220px] h-8"
                          />
                        </div>
                      )}

                      {isUser ? (
                        <p className="leading-relaxed whitespace-pre-wrap break-words text-xs sm:text-[13px]">
                          {msg.content}
                        </p>
                      ) : (
                        <FormattedChatText
                          text={msg.content}
                          className="text-xs sm:text-[13px]"
                        />
                      )}

                      {/* Interactive ADM Approval Card inside the same single chat */}
                      {msg.pendingAction && !viewingArchive && (
                        <div className="rounded-xl bg-[#090B11] border border-[#D4AF37]/35 p-3 space-y-2 mt-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F3D578]">
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                              <span>{msg.pendingAction.title}</span>
                            </div>
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md shrink-0 ${
                                msg.pendingAction.status === 'approved'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : msg.pendingAction.status === 'rejected'
                                    ? 'bg-rose-500/15 text-rose-300'
                                    : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {msg.pendingAction.status === 'approved'
                                ? 'Aprovado'
                                : msg.pendingAction.status === 'rejected'
                                  ? 'Recusado'
                                  : 'Aguardando ADM'}
                            </span>
                          </div>

                          <p className="text-[11px] text-[#D5CFC4] leading-snug">
                            {msg.pendingAction.summary}
                          </p>

                          {msg.pendingAction.executionResult && (
                            <div className="text-[11px] text-emerald-300/90 bg-emerald-950/30 border border-emerald-500/25 rounded-lg p-2 flex items-start gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{msg.pendingAction.executionResult}</span>
                            </div>
                          )}

                          {msg.pendingAction.status === 'pending' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={actionBusyId === msg.pendingAction.id}
                                onClick={() =>
                                  void handleActionDecision(
                                    msg.id,
                                    msg.pendingAction!.id,
                                    'approve'
                                  )
                                }
                                className="ps-gold-button min-h-[32px] px-3 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {actionBusyId === msg.pendingAction.id
                                    ? 'Executando...'
                                    : 'Aprovar e Executar'}
                                </span>
                              </button>

                              <button
                                type="button"
                                disabled={actionBusyId === msg.pendingAction.id}
                                onClick={() =>
                                  void handleActionDecision(
                                    msg.id,
                                    msg.pendingAction!.id,
                                    'reject'
                                  )
                                }
                                className="ps-outline-button min-h-[32px] px-3 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 text-rose-300 border-rose-500/30 hover:bg-rose-500/10 disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Recusar</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 text-[9px] font-mono text-[#8D877D]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopySingleMessage(msg);
                          }}
                          aria-label="Copiar mensagem"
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
                          <span>{formatDateTime(msg.createdAt)}</span>
                          {isUser && (
                            <CheckCheck
                              className="w-3 h-3 text-[#E6C567]"
                              aria-label="Enviada"
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    {isUser && (
                      <ProfileAvatar3D
                        src={user?.avatarUrl || state.account.avatarUrl}
                        name={user?.name || 'ADM'}
                        role="admin"
                        size="xs"
                        shape="circle"
                      />
                    )}
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-[#E6C567] px-2">
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E6C567] animate-bounce motion-reduce:animate-none [animation-delay:-0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E6C567] animate-bounce motion-reduce:animate-none [animation-delay:-0.1s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E6C567] animate-bounce motion-reduce:animate-none" />
                </span>
                <span>Agente Mestre selecionando especialista e consultando dados...</span>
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

      {/* Fixed WhatsApp-Style Bottom Composer */}
      <div className="p-2.5 border-t ps-hairline bg-[#0B0D14]/95 rounded-b-2xl space-y-2 shrink-0">
        {errorMsg && (
          <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-3 py-1.5 text-[11px] text-rose-200 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              aria-label="Fechar erro"
              className="text-rose-200 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Attached Image Preview */}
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
                aria-label="Ampliar imagem anexada"
                className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-[#D4AF37]/35"
              >
                <img
                  src={attachedImage.dataUrl}
                  alt="Prévia anexada"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#F4EFE6] truncate">
                  {attachedImage.name}
                </div>
                <div className="text-[11px] text-[#B5A992]">
                  {attachedImage.sourceLabel} · {formatFileSize(attachedImage.sizeBytes)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              aria-label="Remover imagem"
              className="min-h-[32px] px-2.5 rounded-lg text-xs text-rose-200 bg-rose-950/35 border border-rose-500/30 hover:bg-rose-950/55 inline-flex items-center gap-1"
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
                  {recorderPhase === 'recording' && 'Ouvindo / gravando áudio...'}
                  {recorderPhase === 'paused' && 'Gravação pausada'}
                  {recorderPhase === 'ready' && 'Áudio pronto'}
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
                  className="min-h-[30px] px-2.5 py-1 rounded-lg ps-outline-button text-xs font-medium inline-flex items-center gap-1"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pausar</span>
                </button>
              )}

              {recorderPhase === 'paused' && (
                <button
                  type="button"
                  onClick={resumeRecording}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg ps-outline-button text-xs font-medium inline-flex items-center gap-1"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Continuar</span>
                </button>
              )}

              <button
                type="button"
                onClick={deleteRecording}
                className="min-h-[30px] px-2.5 py-1 rounded-lg border border-rose-500/35 bg-rose-950/30 text-rose-200 hover:bg-rose-950/50 text-xs font-medium inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Apagar</span>
              </button>

              <button
                type="button"
                disabled={sending}
                onClick={() => void sendAudioRecording()}
                className="ps-gold-button min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar</span>
              </button>
            </div>
          </div>
        )}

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

        <form
          onSubmit={(e) => {
            void handleSubmitComposer(e);
          }}
          className="flex items-end gap-1.5"
        >
          <div className="flex-1 min-w-0 flex items-end gap-0.5 rounded-2xl bg-[#111520] border border-[#D4AF37]/28 focus-within:border-[#D4AF37]/68 px-1.5 py-1 transition-colors">
            <EmojiPickerPopover
              onSelect={handleInsertEmoji}
              disabled={sending}
            />

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={handleTextareaChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmitComposer();
                }
              }}
              placeholder="Comando para o Agente Mestre..."
              disabled={sending}
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-[13px] text-[#F4EFE6] placeholder:text-[#6E6A63] focus:outline-none resize-none overflow-hidden py-1.5 px-1.5 min-h-[36px] max-h-[96px] leading-[20px]"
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
              aria-label="Enviar comando ao Agente Mestre"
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
              title="Gravar áudio / ditar comando"
              aria-label="Gravar áudio"
              className="w-10 h-10 inline-flex items-center justify-center rounded-full bg-[#D4AF37]/16 border border-[#D4AF37]/42 text-[#F3D578] hover:bg-[#D4AF37]/25 shrink-0 transition-colors disabled:opacity-45"
            >
              <Mic className="w-[18px] h-[18px]" />
            </button>
          )}
        </form>
      </div>

      {/* Lightbox Modal for Attached Images */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Imagem ampliada"
            className="max-w-xl w-full rounded-2xl border border-[#D4AF37]/30 bg-[#0D0F15] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#D5CFC4] truncate">
                {lightboxImage.caption || 'Imagem anexada'}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="min-h-[32px] px-3 rounded-lg ps-outline-button text-xs inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Fechar</span>
              </button>
            </div>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.caption || 'Imagem ampliada'}
              referrerPolicy="no-referrer"
              className="w-full max-h-[68dvh] object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
