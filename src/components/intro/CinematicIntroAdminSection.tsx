import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Eye,
  Film,
  ImagePlus,
  Layers,
  Maximize2,
  Palette,
  Power,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { ConfirmModal } from '../ui/ConfirmModal';
import {
  createDefaultIntroConfig,
  DEFAULT_INTRO_MODEL_PHOTOS,
  getIntroPaletteById,
  getIntroStyleDefinition,
  INTRO_PALETTE_PRESETS,
  INTRO_STYLE_DEFINITIONS,
  INTRO_TRANSITION_OPTIONS,
  normalizeIntroConfig,
} from '../../config/introPresets';
import { useIntroStore } from '../../store/useIntroStore';
import {
  CinematicIntroConfig,
  CinematicIntroStyleId,
  IntroTransitionStyle,
} from '../../types/intro';
import { createId } from '../../utils/formatters';
import { uploadToStorage, validateClientMediaFile } from '../../utils/storageUpload';
import { ResilientImage } from '../ui/ResilientImage';
import { CinematicIntroStage } from './CinematicIntroStage';

type IntroControlTab = 'estilo' | 'midia' | 'efeitos' | 'identidade';

async function fileToOptimizedDataUrl(
  file: File,
  options: { maxDim?: number; preserveAlpha?: boolean } = {}
): Promise<string> {
  const maxDim = options.maxDim ?? 1280;
  const preserveAlpha = Boolean(options.preserveAlpha);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo local.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const isPng =
          preserveAlpha &&
          (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png'));
        resolve(
          canvas.toDataURL(
            isPng ? 'image/png' : 'image/jpeg',
            isPng ? undefined : 0.8
          )
        );
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function CinematicIntroAdminSection() {
  const {
    introConfig,
    openFullscreenPreview,
    saveIntroConfig,
    restoreDefaultIntro,
  } = useIntroStore();

  const [draft, setDraft] = useState<CinematicIntroConfig>(() =>
    normalizeIntroConfig(introConfig)
  );
  const dirtyRef = useRef(false);
  const [activeTab, setActiveTab] = useState<IntroControlTab>('estilo');
  const [previewProgress, setPreviewProgress] = useState(0.66);
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'info' | 'err';
    msg: string;
  } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!dirtyRef.current) {
      setDraft(normalizeIntroConfig(introConfig));
    }
  }, [introConfig]);

  const updateDraft = (
    updater: (prev: CinematicIntroConfig) => CinematicIntroConfig
  ) => {
    dirtyRef.current = true;
    setDraft(updater);
  };

  // Animate mini preview gently so ADM sees motion live
  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const cycle = ((now - start) / (draft.durationSeconds * 1000)) % 1;
      setPreviewProgress(0.35 + cycle * 0.65);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [draft.durationSeconds]);

  const showToast = (msg: string, type: 'ok' | 'info' | 'err' = 'ok') => {
    setFeedback({ type, msg });
    window.setTimeout(() => setFeedback(null), 5000);
  };

  const handleSelectStyle = (styleId: CinematicIntroStyleId) => {
    const def = getIntroStyleDefinition(styleId);
    const palette = getIntroPaletteById(def.defaultPaletteId);
    updateDraft((prev) => ({
      ...prev,
      styleId,
      paletteId: palette.id,
      colors: { ...palette.colors },
      transition: def.recommendedTransition,
      modelPhotos:
        styleId === 'modelos-cinematograficos' && prev.modelPhotos.length === 0
          ? DEFAULT_INTRO_MODEL_PHOTOS.map((m) => ({ ...m }))
          : prev.modelPhotos,
    }));
  };

  const handleSelectPalette = (paletteId: string) => {
    const preset = getIntroPaletteById(paletteId);
    updateDraft((prev) => ({
      ...prev,
      paletteId: preset.id,
      colors: { ...preset.colors },
    }));
  };

  const uploadMediaWithFallback = async (
    file: File,
    slotLabel: 'models' | 'background' | 'logo'
  ): Promise<string | null> => {
    const validation = validateClientMediaFile(file, { allowVideo: false });
    if (!validation.ok) {
      showToast(validation.error, 'err');
      return null;
    }

    setUploadingSlot(slotLabel);
    try {
      const storageRes = await uploadToStorage({
        bucket: 'salon-media',
        folder: 'intro',
        file,
      });

      if (storageRes.ok && storageRes.url) {
        return storageRes.url;
      }

      const fallbackUrl = await fileToOptimizedDataUrl(file, {
        maxDim: slotLabel === 'logo' ? 512 : 1280,
        preserveAlpha: slotLabel === 'logo',
      });
      return fallbackUrl;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao processar arquivo.',
        'err'
      );
      return null;
    } finally {
      setUploadingSlot(null);
    }
  };

  const handlePersist = async (
    nextConfig: CinematicIntroConfig,
    successMessage: string
  ) => {
    setSaving(true);
    const res = await saveIntroConfig(nextConfig);
    setSaving(false);
    if (!res.ok) {
      showToast(res.error || 'Erro ao salvar configuração.', 'err');
      return;
    }
    dirtyRef.current = false;
    if (res.saved) {
      setDraft(res.saved);
    }
    showToast(successMessage, 'ok');
  };

  const handleUploadModelPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const uploaded: Array<{ id: string; url: string; caption: string }> = [];

    for (let i = 0; i < Math.min(files.length, 6); i += 1) {
      const file = files[i];
      const url = await uploadMediaWithFallback(file, 'models');
      if (url) {
        uploaded.push({
          id: createId('intro-model'),
          url,
          caption: file.name.replace(/\.[^.]+$/, '').slice(0, 40),
        });
      }
    }

    if (uploaded.length > 0) {
      const next: CinematicIntroConfig = {
        ...draft,
        modelPhotos: [...uploaded, ...draft.modelPhotos].slice(0, 12),
      };
      setDraft(next);
      await handlePersist(
        next,
        `${uploaded.length} fotografia(s) enviada(s) e salva(s) na abertura.`
      );
    }
  };

  const handleUploadBackground = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const url = await uploadMediaWithFallback(file, 'background');
    if (url) {
      const next: CinematicIntroConfig = {
        ...draft,
        customBackgroundUrl: url,
      };
      setDraft(next);
      await handlePersist(next, 'Imagem de fundo personalizada salva.');
    }
  };

  const handleUploadLogo = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const url = await uploadMediaWithFallback(file, 'logo');
    if (url) {
      const next: CinematicIntroConfig = {
        ...draft,
        logoUrl: url,
      };
      setDraft(next);
      await handlePersist(next, 'Logotipo personalizado salvo para a abertura.');
    }
  };

  const handleSaveDraft = () =>
    handlePersist(
      draft,
      'Configurações da abertura cinematográfica salvas.'
    );

  const handlePublish = () => {
    const next: CinematicIntroConfig = {
      ...draft,
      enabled: true,
      published: true,
    };
    setDraft(next);
    void handlePersist(
      next,
      'Abertura cinematográfica publicada e ativa para clientes e visitantes.'
    );
  };

  const handleDisable = () => {
    const next: CinematicIntroConfig = {
      ...draft,
      enabled: false,
    };
    setDraft(next);
    void handlePersist(
      next,
      'Abertura cinematográfica desativada. A interface principal abrirá diretamente.',
    );
  };

  const handleRestoreDefault = async () => {
    setConfirmResetOpen(false);
    setSaving(true);
    const res = await restoreDefaultIntro();
    setSaving(false);
    if (!res.ok) {
      showToast(res.error || 'Erro ao restaurar padrão.', 'err');
      return;
    }
    dirtyRef.current = false;
    setDraft(res.saved ?? createDefaultIntroConfig('neon-futurista'));
    showToast('Abertura restaurada para o padrão Neon Futurista Bela Mulher.');
  };

  const sortedPalettes = useMemo(() => {
    return [...INTRO_PALETTE_PRESETS].sort((a, b) => {
      const aMatch = a.styleIds.includes(draft.styleId) ? 0 : 1;
      const bMatch = b.styleIds.includes(draft.styleId) ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [draft.styleId]);

  const currentStyleDef = getIntroStyleDefinition(draft.styleId);

  return (
    <div className="space-y-6">
      {/* Status & Quick Actions Bar */}
      <div className="ps-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-lg font-bold text-[#F4EFE6]">
              Central de Abertura Cinematográfica
            </h2>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                draft.enabled && draft.published
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/35 text-amber-300'
              }`}
            >
              {draft.enabled && draft.published
                ? 'Ativa e Publicada'
                : !draft.enabled
                  ? 'Desativada'
                  : 'Rascunho'}
            </span>
          </div>
          <p className="text-xs text-[#A8A296]">
            Controle estilos 3D, fotografias de modelos, paletas, efeitos, duração e identidade exibidos antes da interface principal sem interferir nos logins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openFullscreenPreview(draft)}
            className="ps-gold-button min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Maximize2 className="w-4 h-4" />
            <span>Pré-visualizar em Tela Cheia</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Live Mini-Stage Preview + 6 Styles + Behavior Toggles */}
        <aside className="xl:col-span-5 space-y-5">
          {/* Interactive Mini Stage */}
          <div className="ps-surface rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b ps-hairline flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-[#E6C567]" />
                <span className="text-xs font-semibold text-[#F4EFE6]">
                  Prévia ao Vivo — {currentStyleDef.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openFullscreenPreview(draft)}
                className="text-[11px] font-medium text-[#E6C567] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Tela cheia</span>
              </button>
            </div>

            <div className="relative aspect-video w-full bg-[#050608]">
              <CinematicIntroStage
                config={draft}
                progress={previewProgress}
                reducedMotion={false}
                compact
              />
            </div>

            <div className="p-4 space-y-3 border-t ps-hairline">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-[#F4EFE6] block">
                    Exibir abertura ao entrar no app
                  </span>
                  <span className="text-[11px] text-[#8D877D] block">
                    Reproduz antes da vitrine principal sem bloquear logins
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#D4AF37]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-[#F4EFE6] block">
                    Apenas na primeira entrada da sessão
                  </span>
                  <span className="text-[11px] text-[#8D877D] block">
                    Evita repetir durante a navegação na mesma sessão
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draft.sessionOnly}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      sessionOnly: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#D4AF37]"
                />
              </label>
            </div>
          </div>

          {/* 6 Selectable Opening Styles */}
          <div className="ps-surface rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D5CFC4]">
              Estilos de Abertura (6 disponíveis)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2.5">
              {INTRO_STYLE_DEFINITIONS.map((styleDef) => {
                const active = draft.styleId === styleDef.id;
                const pal = getIntroPaletteById(styleDef.defaultPaletteId);
                return (
                  <button
                    key={styleDef.id}
                    type="button"
                    onClick={() => handleSelectStyle(styleDef.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37]/12 shadow-[0_8px_24px_-12px_rgba(212,175,55,0.45)]'
                        : 'border-[#D4AF37]/15 bg-[#090B0E]/70 hover:border-[#D4AF37]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-5 h-5 rounded-lg border border-white/15 shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${pal.colors.primary}, ${pal.colors.secondary}, ${pal.colors.accent})`,
                          }}
                        />
                        <span className="text-xs font-bold text-[#F4EFE6] truncate">
                          {styleDef.name}
                        </span>
                      </div>
                      {active && (
                        <Check className="w-4 h-4 text-[#E6C567] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#9E978B] mt-1.5 leading-snug">
                      {styleDef.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Column: Detailed Configuration Tabs + Save / Publish / Disable */}
        <section className="xl:col-span-7 ps-surface rounded-2xl p-4 sm:p-6 space-y-6">
          {/* Tab Strip */}
          <div className="flex flex-wrap gap-2 border-b ps-hairline pb-4">
            {(
              [
                { id: 'estilo', label: 'Paletas & Cores', icon: Palette },
                { id: 'midia', label: 'Modelos, Fundo & Logo', icon: Camera },
                { id: 'efeitos', label: 'Efeitos & Duração', icon: Wand2 },
                { id: 'identidade', label: 'Identidade Final', icon: Sparkles },
              ] as Array<{
                id: IntroControlTab;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
              }>
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 border transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F4EFE6]'
                      : 'border-[#D4AF37]/15 text-[#A8A296] hover:text-[#F4EFE6]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab 1: Paletas & Cores */}
          {activeTab === 'estilo' && (
            <div className="space-y-5">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D5CFC4] mb-3">
                  Paletas Cinematográficas Prontas
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {sortedPalettes.map((pal) => {
                    const selected = draft.paletteId === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => handleSelectPalette(pal.id)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          selected
                            ? 'border-[#D4AF37] bg-[#D4AF37]/12'
                            : 'border-[#D4AF37]/15 bg-[#090B0E]/70 hover:border-[#D4AF37]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F4EFE6]">
                            {pal.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-white/15"
                              style={{ backgroundColor: pal.colors.primary }}
                            />
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-white/15"
                              style={{ backgroundColor: pal.colors.secondary }}
                            />
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-white/15"
                              style={{ backgroundColor: pal.colors.accent }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t ps-hairline space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D5CFC4]">
                  Ajuste Fino de Cores
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {(
                    [
                      { key: 'primary', label: 'Cor Principal (Brilho / Fitas)' },
                      { key: 'secondary', label: 'Cor Secundária (Gradiente)' },
                      { key: 'accent', label: 'Cor de Destaque (Reflexos)' },
                      { key: 'background', label: 'Fundo Base da Cena' },
                    ] as const
                  ).map((field) => (
                    <label key={field.key} className="block space-y-1.5">
                      <span className="text-xs font-medium text-[#D5CFC4]">
                        {field.label}
                      </span>
                      <div className="flex items-center gap-2 ps-input rounded-xl px-2.5 py-1.5 min-h-[44px]">
                        <input
                          type="color"
                          value={draft.colors[field.key]}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              paletteId: 'custom',
                              colors: {
                                ...prev.colors,
                                [field.key]: e.target.value.toUpperCase(),
                              },
                            }))
                          }
                          className="w-8 h-7 rounded-lg cursor-pointer bg-transparent border-0 p-0 shrink-0"
                        />
                        <input
                          type="text"
                          value={draft.colors[field.key]}
                          maxLength={7}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            if (/^#[0-9A-F]{0,6}$/.test(val)) {
                              updateDraft((prev) => ({
                                ...prev,
                                paletteId: 'custom',
                                colors: {
                                  ...prev.colors,
                                  [field.key]: val,
                                },
                              }));
                            }
                          }}
                          className="flex-1 bg-transparent text-xs font-mono uppercase focus:outline-none min-w-0"
                        />
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Modelos, Fundo & Logotipo */}
          {activeTab === 'midia' && (
            <div className="space-y-6">
              {/* Model Photographs Manager */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D5CFC4]">
                      Fotografias de Modelos (Masculinos & Femininos)
                    </h4>
                    <p className="text-[11px] text-[#8D877D] mt-0.5">
                      Usadas em “Modelos cinematográficos” e “Personalizada”.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next: CinematicIntroConfig = {
                          ...draft,
                          modelPhotos: DEFAULT_INTRO_MODEL_PHOTOS.map((m) => ({
                            ...m,
                          })),
                        };
                        setDraft(next);
                        void handlePersist(next, 'Modelos padrão restaurados e salvos.');
                      }}
                      className="ps-outline-button min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-medium whitespace-nowrap shrink-0"
                    >
                      Restaurar modelos padrão
                    </button>
                    <button
                      type="button"
                      onClick={() => modelInputRef.current?.click()}
                      disabled={uploadingSlot === 'models'}
                      className="ps-gold-button min-h-[38px] px-3.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>
                        {uploadingSlot === 'models'
                          ? 'Enviando...'
                          : 'Enviar fotos'}
                      </span>
                    </button>
                    <input
                      ref={modelInputRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadModelPhotos(e.target.files);
                        e.currentTarget.value = '';
                      }}
                    />
                  </div>
                </div>

                {draft.modelPhotos.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-[#D4AF37]/25 text-center space-y-2">
                    <p className="text-xs text-[#A8A296]">
                      Nenhuma fotografia selecionada no momento.
                    </p>
                    <button
                      type="button"
                      onClick={() => modelInputRef.current?.click()}
                      className="ps-outline-button min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium"
                    >
                      Enviar primeira fotografia
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {draft.modelPhotos.map((photo, idx) => (
                      <div
                        key={`${photo.id}-${idx}`}
                        className="group relative rounded-xl overflow-hidden border border-[#D4AF37]/20 bg-[#090B0E] aspect-video"
                      >
                        <ResilientImage
                          src={photo.url}
                          alt={photo.caption || `Modelo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[#F4EFE6] truncate">
                            {photo.caption || `Modelo ${idx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const next: CinematicIntroConfig = {
                                ...draft,
                                modelPhotos: draft.modelPhotos.filter(
                                  (_, pIdx) => pIdx !== idx
                                ),
                              };
                              setDraft(next);
                              void handlePersist(next, 'Fotografia removida.');
                            }}
                            aria-label="Remover fotografia"
                            className="p-1.5 rounded-lg bg-black/70 text-red-300 hover:bg-red-500/20 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Background + Custom Logo */}
              <div className="pt-4 border-t ps-hairline grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-[#D4AF37]/18 bg-[#090B0E]/75 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F4EFE6]">
                      Imagem de Fundo Personalizada
                    </span>
                    {draft.customBackgroundUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          const next: CinematicIntroConfig = {
                            ...draft,
                            customBackgroundUrl: '',
                          };
                          setDraft(next);
                          void handlePersist(next, 'Imagem de fundo removida.');
                        }}
                        className="text-[11px] text-red-300 hover:underline"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                  {draft.customBackgroundUrl ? (
                    <div className="rounded-xl overflow-hidden aspect-video border border-[#D4AF37]/20">
                      <ResilientImage
                        src={draft.customBackgroundUrl}
                        alt="Fundo personalizado"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#8D877D]">
                      Opcional para o estilo Personalizada.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => bgInputRef.current?.click()}
                    disabled={uploadingSlot === 'background'}
                    className="ps-outline-button w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#E6C567]" />
                    <span>
                      {uploadingSlot === 'background'
                        ? 'Enviando...'
                        : 'Enviar imagem de fundo'}
                    </span>
                  </button>
                  <input
                    ref={bgInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadBackground(e.target.files);
                      e.currentTarget.value = '';
                    }}
                  />
                </div>

                <div className="p-4 rounded-xl border border-[#D4AF37]/18 bg-[#090B0E]/75 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F4EFE6]">
                      Logotipo da Abertura
                    </span>
                    {draft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          const next: CinematicIntroConfig = {
                            ...draft,
                            logoUrl: '',
                          };
                          setDraft(next);
                          void handlePersist(next, 'Logotipo padrão restaurado.');
                        }}
                        className="text-[11px] text-red-300 hover:underline"
                      >
                        Usar padrão
                      </button>
                    )}
                  </div>
                  {draft.logoUrl ? (
                    <div className="w-20 h-20 rounded-2xl overflow-hidden border border-[#D4AF37]/30 mx-auto">
                      <ResilientImage
                        src={draft.logoUrl}
                        alt="Logotipo personalizado"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#8D877D]">
                      Usando emblema Bela Mulher padrão caso nenhum logotipo seja enviado.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    disabled={uploadingSlot === 'logo'}
                    className="ps-outline-button w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#E6C567]" />
                    <span>
                      {uploadingSlot === 'logo'
                        ? 'Enviando...'
                        : 'Enviar logotipo'}
                    </span>
                  </button>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadLogo(e.target.files);
                      e.currentTarget.value = '';
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Efeitos, Transições & Duração */}
          {activeTab === 'efeitos' && (
            <div className="space-y-5">
              {/* Duration & Intensity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-2 p-3.5 rounded-xl border border-[#D4AF37]/15 bg-[#090B0E]/70">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#D5CFC4] inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#E6C567]" />
                      Duração da abertura
                    </span>
                    <span className="font-mono text-[#E6C567] font-semibold">
                      {draft.durationSeconds.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={10}
                    step={0.5}
                    value={draft.durationSeconds}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        durationSeconds: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#D4AF37] cursor-pointer"
                  />
                </label>

                <label className="block space-y-2 p-3.5 rounded-xl border border-[#D4AF37]/15 bg-[#090B0E]/70">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#D5CFC4] inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#E6C567]" />
                      Intensidade visual
                    </span>
                    <span className="font-mono text-[#E6C567] font-semibold">
                      {draft.effects.intensity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    step={5}
                    value={draft.effects.intensity}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        effects: {
                          ...prev.effects,
                          intensity: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-[#D4AF37] cursor-pointer"
                  />
                </label>
              </div>

              {/* Effect Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      key: 'ribbons3d',
                      label: 'Fitas & Ondas 3D luminosas',
                      desc: 'Camadas tridimensionais contínuas em profundidade',
                    },
                    {
                      key: 'particles',
                      label: 'Partículas luminosas',
                      desc: 'Poeira estelar e bokeh em perspectiva Z',
                    },
                    {
                      key: 'cameraMotion',
                      label: 'Movimento de câmera 3D',
                      desc: 'Zoom suave e deslocamento cinematográfico',
                    },
                    {
                      key: 'reflections',
                      label: 'Reflexos & iluminação',
                      desc: 'Varreduras anamórficas e brilho volumétrico',
                    },
                  ] as const
                ).map((fx) => (
                  <label
                    key={fx.key}
                    className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-[#D4AF37]/15 bg-[#090B0E]/70 cursor-pointer"
                  >
                    <div>
                      <span className="text-xs font-semibold text-[#F4EFE6] block">
                        {fx.label}
                      </span>
                      <span className="text-[11px] text-[#8D877D] block mt-0.5">
                        {fx.desc}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.effects[fx.key]}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          effects: {
                            ...prev.effects,
                            [fx.key]: e.target.checked,
                          },
                        }))
                      }
                      className="w-4 h-4 accent-[#D4AF37] mt-0.5 shrink-0"
                    />
                  </label>
                ))}
              </div>

              {/* Transition Selector */}
              <div className="space-y-2.5 pt-2">
                <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D5CFC4]">
                  Transição Final para a Interface
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {INTRO_TRANSITION_OPTIONS.map((opt) => {
                    const selected = draft.transition === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            transition: opt.id as IntroTransitionStyle,
                          }))
                        }
                        className={`p-3 rounded-xl border text-left transition-all ${
                          selected
                            ? 'border-[#D4AF37] bg-[#D4AF37]/12'
                            : 'border-[#D4AF37]/15 bg-[#090B0E]/70 hover:border-[#D4AF37]/35'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#F4EFE6]">
                          {opt.label}
                        </div>
                        <div className="text-[11px] text-[#8D877D] mt-0.5">
                          {opt.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tab 4: Identidade Final */}
          {activeTab === 'identidade' && (
            <div className="space-y-4">
              <p className="text-xs text-[#A8A296]">
                Personalize o título e o slogan revelados no encerramento cinematográfico da abertura.
              </p>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Nome principal exibido no final
                </span>
                <input
                  type="text"
                  maxLength={48}
                  value={draft.brandName}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, brandName: e.target.value }))
                  }
                  placeholder="Bela Mulher"
                  className="ps-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-sm"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Slogan de assinatura
                </span>
                <input
                  type="text"
                  maxLength={96}
                  value={draft.slogan}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, slogan: e.target.value }))
                  }
                  placeholder="Estética de Alto Padrão & Beleza Exclusiva"
                  className="ps-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-sm"
                />
              </label>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-4 border-t ps-hairline space-y-3">
            {feedback && (
              <div
                role="status"
                className={`px-3.5 py-2.5 rounded-xl text-xs border ${
                  feedback.type === 'err'
                    ? 'bg-red-500/10 border-red-500/35 text-red-300'
                    : feedback.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-[#D4AF37]/10 border-[#D4AF37]/30 text-[#F3D578]'
                }`}
              >
                {feedback.msg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  disabled={saving}
                  className="ps-outline-button min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar padrão</span>
                </button>

                {draft.enabled && (
                  <button
                    type="button"
                    onClick={handleDisable}
                    disabled={saving}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/18 text-red-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>Desativar</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={saving}
                  className="ps-outline-button min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>{saving ? 'Salvando...' : 'Salvar'}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={saving}
                  className="ps-gold-button min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{saving ? 'Publicando...' : 'Publicar Abertura'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <ConfirmModal
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={handleRestoreDefault}
        title="Restaurar Abertura Padrão"
        description="Deseja restaurar a abertura cinematográfica para o estilo padrão Neon Futurista Bela Mulher?"
        confirmLabel="Restaurar Padrão"
      />
    </div>
  );
}
