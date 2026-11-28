import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCheck,
  ImagePlus,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BELA_MULHER_ASSETS, BELA_MULHER_BRAND } from '../../config/belaMulher';
import { useOverlayDismiss } from '../../hooks/useOverlayDismiss';
import { apiRequest } from '../../utils/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { ChatCompactMenu } from '../shared/ChatCompactMenu';
import { ProfileAvatar3D } from '../shared/ProfileAvatar3D';

interface ChatBubble {
  id: string;
  role: 'user' | 'model';
  text: string;
  imagePreviewUrl?: string;
  audioPreviewUrl?: string;
  createdAt: string;
}

type RecorderPhase = 'idle' | 'recording' | 'paused' | 'ready';

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

const INITIAL_WELCOME: ChatBubble = {
  id: 'bm-welcome',
  role: 'model',
  text: 'Olá! Sou a assistente virtual da Bela Mulher. Posso tirar dúvidas sobre nossos tratamentos estéticos, produtos da vitrine, horários e agendamentos. Você pode digitar, anexar uma foto ou gravar um áudio.',
  createdAt: new Date().toISOString(),
};

const QUICK_PROMPTS = [
  'Quais produtos estão disponíveis na vitrine?',
  'Onde consulto as informações oficiais?',
  'Como agendar um atendimento?',
];

export function BelaChatbotView() {
  const [messages, setMessages] = useState<ChatBubble[]>([INITIAL_WELCOME]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Attached Image State
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);

  // Real Audio Recorder State
  const [recorderPhase, setRecorderPhase] = useState<RecorderPhase>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudio, setRecordedAudio] = useState<{
    blob: Blob;
    objectUrl: string;
    mimeType: string;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const discardOnStopRef = useRef(false);
  const autoSendOnStopRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  useOverlayDismiss({
    open: Boolean(errorMsg),
    onDismiss: () => setErrorMsg(''),
    containerRef: errorBannerRef,
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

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

  const sendPayloadToServer = async (params: {
    text: string;
    image?: { data: string; mimeType: string; previewUrl: string };
    audio?: { data: string; mimeType: string; previewUrl: string };
  }) => {
    setErrorMsg('');
    const userBubble: ChatBubble = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text:
        params.text ||
        (params.audio ? 'Mensagem de voz enviada' : 'Imagem enviada'),
      imagePreviewUrl: params.image?.previewUrl,
      audioPreviewUrl: params.audio?.previewUrl,
      createdAt: new Date().toISOString(),
    };

    const historySnapshot = messages.slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userBubble]);
    setSending(true);

    const res = await apiRequest<{ reply: string }>('/api/chatbot/message', {
      method: 'POST',
      body: JSON.stringify({
        text: params.text,
        history: historySnapshot,
        image: params.image
          ? { data: params.image.data, mimeType: params.image.mimeType }
          : undefined,
        audio: params.audio
          ? { data: params.audio.data, mimeType: params.audio.mimeType }
          : undefined,
      }),
    });

    setSending(false);
    if (!res.ok || !res.data?.reply) {
      setErrorMsg(
        res.error || 'Não foi possível obter resposta da assistente.'
      );
      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `bot-${Date.now()}`,
        role: 'model',
        text: res.data!.reply,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        name: file.name,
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

        const finalMime =
          recorder.mimeType || mimeType || 'audio/webm';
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
    if (sending) return;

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

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 80);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 80 ? 'auto' : 'hidden';
  };

  useEffect(() => {
    if (!inputText && textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.overflowY = 'hidden';
    }
  }, [inputText]);

  return (
    <div className="max-w-xl sm:max-w-2xl mx-auto w-full px-3 py-4 sm:py-6 flex flex-col items-center">
      <div className="w-full flex flex-col rounded-2xl border border-[#D4AF37]/25 bg-[#07090E] shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] min-h-[420px] h-[540px] sm:h-[600px] max-h-[calc(100dvh-160px)]">
        {/* Compact Standardized Header */}
        <header className="px-3 py-2 border-b ps-hairline bg-[#0B0D14]/95 rounded-t-2xl flex items-center justify-between gap-2 shrink-0 relative z-20">
          <div className="flex items-center gap-2 min-w-0">
            <ProfileAvatar3D
              src={BELA_MULHER_ASSETS.chatbotAvatar}
              name="Bela Mulher"
              role="admin"
              size="xs"
              shape="circle"
              status="online"
            />
            <div className="min-w-0">
              <h1 className="font-display text-xs sm:text-sm font-bold ps-gold-text truncate leading-tight">
                Assistente {BELA_MULHER_BRAND.displayTitle}
              </h1>
              <p className="text-[10px] text-[#A8A296] truncate leading-tight">
                Online · Texto, voz e imagem
              </p>
            </div>
          </div>

          <ChatCompactMenu
            compact
            align="center"
            label="Opções"
            ariaLabel="Abrir opções, histórico e ferramentas do chatbot"
            title="Opções do Chatbot"
          >
            {(close) => (
              <div className="space-y-2.5">
                {/* Histórico & Nova Conversa */}
                <div className="rounded-xl bg-[#0B0D14] border border-white/[0.06] p-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#8D877D]">Histórico da sessão</span>
                    <span className="font-mono text-[#E6C567] tabular-nums">
                      {messages.length} msg(s)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([INITIAL_WELCOME]);
                      setErrorMsg('');
                      close();
                    }}
                    className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#F4EFE6] bg-white/[0.05] hover:bg-[#D4AF37]/15 hover:text-[#F8E49D] transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#E6C567]" />
                    <span>Nova Conversa</span>
                  </button>
                </div>

                {/* Ferramentas de Mídia em 2 colunas */}
                <div className="space-y-1">
                  <div className="px-1 text-[11px] font-medium text-[#8D877D]">
                    Ferramentas
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        close();
                        fileInputRef.current?.click();
                      }}
                      className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs text-[#D5CFC4] bg-white/[0.03] hover:bg-white/[0.07] hover:text-[#F4EFE6] transition-colors"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[#E6C567] shrink-0" />
                      <span className="truncate">Imagem</span>
                    </button>
                    <button
                      type="button"
                      disabled={sending || recorderPhase !== 'idle'}
                      onClick={() => {
                        close();
                        void startRecording();
                      }}
                      className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs text-[#D5CFC4] bg-white/[0.03] hover:bg-white/[0.07] hover:text-[#F4EFE6] transition-colors disabled:opacity-45"
                    >
                      <Mic className="w-3.5 h-3.5 text-[#E6C567] shrink-0" />
                      <span className="truncate">Gravar voz</span>
                    </button>
                  </div>
                </div>

                {/* Sugestões Rápidas */}
                <div className="space-y-1 pt-1 border-t ps-hairline">
                  <div className="px-1 text-[11px] font-medium text-[#8D877D] flex items-center gap-1">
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
                      <MessageSquarePlus className="w-3.5 h-3.5 text-[#E6C567] shrink-0 mt-0.5" />
                      <span>{q}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </ChatCompactMenu>
        </header>

        {/* Scrollable Compact Message Thread */}
        <div
          className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-3.5 py-2.5 space-y-2"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 0%, rgba(212,175,55,0.06) 0%, transparent 65%)',
          }}
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${
                  isUser ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isUser && (
                  <ProfileAvatar3D
                    src={BELA_MULHER_ASSETS.chatbotAvatar}
                    name="Bela Mulher"
                    role="admin"
                    size="xs"
                    shape="circle"
                  />
                )}

                <div
                  className={`max-w-[85%] sm:max-w-[78%] px-3.5 py-2.5 text-sm leading-relaxed space-y-1.5 shadow-sm ${
                    isUser
                      ? 'rounded-2xl rounded-br-sm bg-gradient-to-br from-[#D4AF37]/24 via-[#9A7422]/18 to-[#12141B] border border-[#D4AF37]/38 text-[#F4EFE6]'
                      : 'rounded-2xl rounded-bl-sm bg-[#121620] border border-white/10 text-[#E8DEC8]'
                  }`}
                >
                  {msg.imagePreviewUrl && (
                    <div className="rounded-xl overflow-hidden border border-white/10 max-w-[200px]">
                      <img
                        src={msg.imagePreviewUrl}
                        alt="Anexo enviado"
                        className="w-full h-auto object-cover"
                      />
                    </div>
                  )}

                  {msg.audioPreviewUrl && (
                    <audio
                      controls
                      src={msg.audioPreviewUrl}
                      className="w-full max-w-[210px] h-8"
                    />
                  )}

                  {msg.text && (
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  )}

                  <div className="flex items-center justify-end gap-1 text-[9px] font-mono text-[#8D877D]">
                    <span>{formatDateTime(msg.createdAt)}</span>
                    {isUser && <CheckCheck className="w-3 h-3 text-[#E6C567]" />}
                  </div>
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex items-end gap-2 text-[11px] text-[#A8A296]">
              <ProfileAvatar3D
                src={BELA_MULHER_ASSETS.chatbotAvatar}
                name="Bela Mulher"
                role="admin"
                size="xs"
                shape="circle"
              />
              <div className="px-3 py-2 rounded-2xl rounded-bl-sm bg-[#121620] border border-white/10">
                Digitando resposta...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Fixed Compact Bottom Composer */}
        <form
          onSubmit={handleSubmitTextOrMedia}
          className="p-2 sm:p-2.5 border-t ps-hairline bg-[#0B0D14]/95 rounded-b-2xl space-y-1.5 shrink-0"
        >
          {errorMsg && (
            <div
              ref={errorBannerRef}
              onPointerDown={(e) => e.stopPropagation()}
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-950/35 px-2.5 py-1.5 text-[11px] text-rose-200 flex items-center justify-between gap-2"
            >
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg('')}
                aria-label="Fechar aviso"
                className="text-rose-200 hover:text-white p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {attachedImage && (
            <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-[#10131C] border border-[#D4AF37]/28">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={attachedImage.dataUrl}
                  alt="Prévia da imagem anexada"
                  className="w-8 h-8 rounded-lg object-cover shrink-0 border border-white/10"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#F4EFE6] truncate">
                    {attachedImage.name}
                  </div>
                  <div className="text-[10px] text-[#A8A296]">
                    Pronta para envio
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                aria-label="Remover imagem anexada"
                className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[#A8A296] hover:text-rose-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {recorderPhase !== 'idle' && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-[#10131C] border border-[#D4AF37]/30">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#F3D578] shrink-0">
                  <Mic className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[#F4EFE6]">
                    {recorderPhase === 'recording' && 'Gravando...'}
                    {recorderPhase === 'paused' && 'Pausado'}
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
                  className="w-full sm:w-44 h-7"
                />
              )}

              <div className="flex flex-wrap items-center gap-1">
                {recorderPhase === 'recording' && (
                  <button
                    type="button"
                    onClick={pauseRecording}
                    className="min-h-[30px] px-2 py-1 rounded-lg ps-outline-button text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Pause className="w-3 h-3" />
                    <span>Pausar</span>
                  </button>
                )}

                {recorderPhase === 'paused' && (
                  <button
                    type="button"
                    onClick={resumeRecording}
                    className="min-h-[30px] px-2 py-1 rounded-lg ps-outline-button text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>Continuar</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={deleteRecording}
                  className="min-h-[30px] px-2 py-1 rounded-lg border border-rose-500/35 bg-rose-950/30 text-rose-200 hover:bg-rose-950/50 text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Apagar</span>
                </button>

                <button
                  type="button"
                  disabled={sending}
                  onClick={sendAudioRecording}
                  className="ps-gold-button min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Send className="w-3 h-3" />
                  <span>Enviar</span>
                </button>
              </div>
            </div>
          )}

          {/* Compact Composer Bar */}
          <div className="flex items-center gap-1 rounded-xl bg-[#111520] border border-[#D4AF37]/28 focus-within:border-[#D4AF37]/65 px-1.5 py-1 transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImagePick}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              title="Anexar imagem"
              aria-label="Anexar imagem"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#E6C567] hover:bg-white/[0.06] shrink-0 transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
            </button>

            {recorderPhase === 'idle' && (
              <button
                type="button"
                onClick={startRecording}
                disabled={sending}
                title="Gravar áudio"
                aria-label="Gravar áudio"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#E6C567] hover:bg-white/[0.06] shrink-0 transition-colors"
              >
                <Mic className="w-4 h-4" />
              </button>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={handleTextareaChange}
              onKeyDown={handleComposerKeyDown}
              placeholder="Digite sua dúvida..."
              disabled={sending}
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-[13px] text-[#F4EFE6] placeholder:text-[#6E6A63] focus:outline-none resize-none overflow-hidden py-1.5 px-1 min-h-[32px] max-h-[80px] leading-[18px]"
            />

            <button
              type="submit"
              disabled={
                sending ||
                (!inputText.trim() &&
                  !attachedImage &&
                  recorderPhase === 'idle')
              }
              aria-label="Enviar mensagem"
              className="ps-gold-button w-8 h-8 inline-flex items-center justify-center rounded-lg shrink-0 disabled:opacity-45"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
