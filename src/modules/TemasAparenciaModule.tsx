import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Film,
  Globe,
  Layers,
  Lock,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Moon,
  User,
  Wand2,
} from 'lucide-react';
import { AdminFullScreenGoldBackdrop } from '../components/auth/AdminFullScreenGoldBackdrop';
import { CinematicIntroAdminSection } from '../components/intro/CinematicIntroAdminSection';
import { ProfileAvatar3D } from '../components/shared/ProfileAvatar3D';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import {
  cloneThemeConfig,
  DEFAULT_THEME_ID,
  getThemePresetById,
  hexRgba,
  THEME_PRESETS,
} from '../config/themeRegistry';
import { AuthRole, useAuth } from '../store/useAuth';
import { usePanelStore } from '../store/usePanelStore';
import { useThemeStore } from '../store/useThemeStore';
import { DEFAULT_ROLE_AVATARS } from '../utils/avatar';
import {
  AnimationSpeed,
  BackgroundStyle,
  ButtonStyle,
  CardBorderStyle,
  ThemeCustomization,
  ThemeScopeMode,
  ThemeTargetProfile,
} from '../types/theme';

type EditorTab = 'cores' | 'fundos' | 'cartoes' | 'botoes' | 'efeitos';
type PreviewMode = 'login' | 'painel';

const TARGET_OPTIONS: Array<{
  id: ThemeTargetProfile;
  label: string;
  subtitle: string;
}> = [
  { id: 'admin', label: 'ADM', subtitle: 'Painel & Login ADM' },
  { id: 'cliente', label: 'Cliente', subtitle: 'Portal & Login Cliente' },
  { id: 'profissional', label: 'Profissional', subtitle: 'Portal & Login Profissional' },
];

export function TemasAparenciaModule() {
  const { user } = useAuth();
  const { state, configSection, setConfigSection } = usePanelStore();
  const {
    appliedPreferences,
    savedPreferences,
    livePreview,
    applyTheme,
    saveTheme,
    setScopeMode,
    restoreDefault,
    setLivePreview,
  } = useThemeStore();

  const [scope, setScope] = useState<ThemeScopeMode>(appliedPreferences.scopeMode);
  const [selectedProfile, setSelectedProfile] = useState<ThemeTargetProfile>('admin');
  const [draft, setDraft] = useState<ThemeCustomization>(() =>
    cloneThemeConfig(
      appliedPreferences.scopeMode === 'global'
        ? appliedPreferences.globalConfig
        : appliedPreferences.profiles.admin
    )
  );
  const studioSection: 'temas' | 'abertura' =
    configSection === 'abertura' ? 'abertura' : 'temas';
  const setStudioSection = (section: 'temas' | 'abertura') => {
    setConfigSection(section);
  };
  const [editorTab, setEditorTab] = useState<EditorTab>('cores');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('login');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'info'; msg: string } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const activeTarget: ThemeTargetProfile | 'global' =
    scope === 'global' ? 'global' : selectedProfile;

  // Sync draft when user switches target or scope
  useEffect(() => {
    const source =
      scope === 'global'
        ? appliedPreferences.globalConfig
        : appliedPreferences.profiles[selectedProfile];
    setDraft(cloneThemeConfig(source));
  }, [scope, selectedProfile, appliedPreferences]);

  // Clear live viewport preview when leaving this module
  useEffect(() => {
    return () => {
      setLivePreview(null);
    };
  }, [setLivePreview]);

  const showToast = (msg: string, type: 'ok' | 'info' = 'ok') => {
    setFeedback({ type, msg });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = getThemePresetById(presetId);
    setDraft(cloneThemeConfig(preset.config));
    if (livePreview) {
      setLivePreview({ target: activeTarget, config: cloneThemeConfig(preset.config) });
    }
  };

  const updateDraft = (updater: (prev: ThemeCustomization) => ThemeCustomization) => {
    setDraft((prev) => {
      const next = updater(prev);
      if (livePreview) {
        setLivePreview({ target: activeTarget, config: next });
      }
      return next;
    });
  };

  const handleToggleLivePreview = () => {
    if (livePreview) {
      setLivePreview(null);
      showToast('Pré-visualização na tela encerrada.', 'info');
    } else {
      setLivePreview({ target: activeTarget, config: draft });
      showToast('Pré-visualização ativa na tela. Clique em Aplicar ou Salvar para manter.', 'info');
    }
  };

  const handleApply = () => {
    applyTheme(activeTarget, draft);
    showToast(
      scope === 'global'
        ? 'Tema aplicado globalmente na sessão atual. Clique em Salvar para fixar permanentemente.'
        : `Tema aplicado para ${TARGET_OPTIONS.find((t) => t.id === selectedProfile)?.label}. Clique em Salvar para fixar.`
    );
  };

  const handleSave = () => {
    saveTheme(activeTarget, draft, scope);
    showToast(
      scope === 'global'
        ? 'Preferências globais salvas permanentemente para ADM, Cliente e Profissional.'
        : `Preferências de ${TARGET_OPTIONS.find((t) => t.id === selectedProfile)?.label} salvas permanentemente.`
    );
  };

  const handleRestoreDefault = () => {
    restoreDefault(activeTarget, true);
    const defaultCfg = cloneThemeConfig(getThemePresetById(DEFAULT_THEME_ID).config);
    setDraft(defaultCfg);
    setConfirmResetOpen(false);
    showToast(
      scope === 'global'
        ? 'Tema padrão Premium Gold restaurado para todos os perfis.'
        : `Tema padrão restaurado para ${TARGET_OPTIONS.find((t) => t.id === selectedProfile)?.label}.`
    );
  };

  const handleScopeChange = (nextScope: ThemeScopeMode) => {
    setScope(nextScope);
    setScopeMode(nextScope, false);
    if (livePreview) {
      setLivePreview({
        target: nextScope === 'global' ? 'global' : selectedProfile,
        config: draft,
      });
    }
  };

  const previewCardStyle = useMemo<React.CSSProperties>(() => {
    const isLight = draft.mode === 'light';
    const alpha = draft.cards.opacity / 100;
    const borderColor =
      draft.cards.borderStyle === 'glow'
        ? hexRgba(draft.colors.accent, 0.42)
        : draft.cards.borderStyle === 'crisp'
          ? isLight
            ? 'rgba(28, 25, 23, 0.16)'
            : hexRgba(draft.colors.accentBright, 0.3)
          : isLight
            ? 'rgba(28, 25, 23, 0.1)'
            : hexRgba(draft.colors.accent, 0.18);

    return {
      backgroundColor: hexRgba(draft.cards.cardColor, alpha),
      backdropFilter: `blur(${draft.cards.blur}px)`,
      WebkitBackdropFilter: `blur(${draft.cards.blur}px)`,
      borderColor,
      boxShadow: `0 22px 46px -20px ${
        isLight ? 'rgba(28,25,23,0.18)' : 'rgba(0,0,0,0.9)'
      }, 0 0 38px -18px ${hexRgba(
        draft.colors.accent,
        draft.cards.borderStyle === 'glow' ? 0.42 : 0.16
      )}`,
      color: draft.colors.textPrimary,
    };
  }, [draft]);

  const previewButtonStyle = useMemo<React.CSSProperties>(() => {
    const accent = draft.colors.accent;
    const bright = draft.colors.accentBright;
    const deep = draft.colors.accentDeep;
    const bg =
      draft.buttons.style === 'solid'
        ? accent
        : draft.buttons.style === 'outline-glow'
          ? `linear-gradient(135deg, ${hexRgba(accent, 0.22)} 0%, ${hexRgba(deep, 0.36)} 100%)`
          : `linear-gradient(135deg, ${bright} 0%, ${accent} 52%, ${deep} 100%)`;

    return {
      background: bg,
      color:
        draft.buttons.style === 'outline-glow'
          ? draft.colors.textPrimary
          : draft.buttons.textColor,
      border: `1px solid ${
        draft.buttons.style === 'outline-glow'
          ? hexRgba(accent, 0.78)
          : hexRgba(bright, 0.52)
      }`,
      borderRadius: `${draft.buttons.radius}px`,
      boxShadow: `0 10px 22px -10px ${hexRgba(accent, 0.45)}`,
    };
  }, [draft]);

  const savedLabelForProfile = (p: ThemeTargetProfile) => {
    const cfg =
      savedPreferences.scopeMode === 'global'
        ? savedPreferences.globalConfig
        : savedPreferences.profiles[p];
    return getThemePresetById(cfg.presetId).name;
  };

  const previewRole: AuthRole =
    scope === 'global' || selectedProfile === 'admin'
      ? 'admin'
      : selectedProfile === 'cliente'
        ? 'cliente'
        : 'profissional';

  const previewAvatarSrc =
    previewRole === 'admin'
      ? user?.avatarUrl || state.account.avatarUrl || DEFAULT_ROLE_AVATARS.admin
      : DEFAULT_ROLE_AVATARS[previewRole];

  const previewAvatarName =
    previewRole === 'admin'
      ? state.account.ownerName || user?.name || 'Souza'
      : previewRole === 'cliente'
        ? 'Cliente Bela Mulher'
        : 'Profissional Bela Mulher';

  return (
    <div className="space-y-6">
      {/* Unified Studio Navigation: Temas e Cores vs ABERTURA CINEMATOGRÁFICA */}
      <div className="ps-surface rounded-2xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setStudioSection('temas')}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center sm:justify-start gap-2 transition-all whitespace-nowrap shrink-0 ${
              studioSection === 'temas'
                ? 'ps-gold-button'
                : 'ps-outline-button text-[#E6DFD3]'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>Temas e Cores</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioSection('abertura')}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold tracking-wide inline-flex items-center justify-center sm:justify-start gap-2 transition-all whitespace-nowrap shrink-0 ${
              studioSection === 'abertura'
                ? 'ps-gold-button'
                : 'border border-[#D4AF37]/45 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#F8E49D]'
            }`}
          >
            <Film className="w-4 h-4" />
            <span>ABERTURA CINEMATOGRÁFICA</span>
          </button>
        </div>

        <span className="text-[11px] text-[#9E978B] px-1 hidden md:inline">
          Central exclusiva ADM
        </span>
      </div>

      {studioSection === 'abertura' ? (
        <CinematicIntroAdminSection />
      ) : (
        <>
      {/* Header & Global vs Independent Scope Bar */}
      <div className="ps-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Palette className="w-5 h-5 text-[#E6C567]" />
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#F4EFE6]">
                Temas e Aparência
              </h2>
            </div>
            <p className="text-xs text-[#A8A296]">
              Escolha temas prontos ou personalize cores, fundos, cartões, botões, efeitos 3D e animações para cada perfil ou globalmente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setStudioSection('abertura')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/12 hover:bg-[#D4AF37]/22 text-[#F8E49D] text-xs font-bold tracking-wide inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Film className="w-3.5 h-3.5" />
              <span>ABERTURA CINEMATOGRÁFICA</span>
            </button>

            {/* Scope Selector */}
            <div className="inline-flex items-center p-1 rounded-xl bg-[#090B0F] border border-[#D4AF37]/20">
              <button
                type="button"
                onClick={() => handleScopeChange('independent')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  scope === 'independent'
                    ? 'bg-[#D4AF37] text-[#090A0D] font-semibold'
                    : 'text-[#A8A296] hover:text-[#F4EFE6]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Por Perfil</span>
              </button>
              <button
                type="button"
                onClick={() => handleScopeChange('global')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  scope === 'global'
                    ? 'bg-[#D4AF37] text-[#090A0D] font-semibold'
                    : 'text-[#A8A296] hover:text-[#F4EFE6]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Aplicar Globalmente</span>
              </button>
            </div>
          </div>
        </div>

        {/* Target Profile Picker (when Independent mode is active) */}
        {scope === 'independent' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {TARGET_OPTIONS.map((item) => {
              const active = selectedProfile === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedProfile(item.id)}
                  className={`text-left rounded-xl p-3.5 border transition-all ${
                    active
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                      : 'border-[#D4AF37]/16 bg-[#090B0F]/60 hover:border-[#D4AF37]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#F4EFE6]">
                      {item.label}
                    </span>
                    <span className="text-[11px] font-medium text-[#E6C567]">
                      {savedLabelForProfile(item.id)}
                    </span>
                  </div>
                  <div className="text-xs text-[#8D877D] mt-0.5">
                    {item.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="ps-surface-subtle rounded-xl px-4 py-3 text-xs text-[#A8A296] flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-[#E6C567] shrink-0" />
            <span>
              Modo Global ativo: aplicar ou salvar atualizará simultaneamente ADM, Cliente e Profissional.
            </span>
          </div>
        )}
      </div>

      {/* Ready Theme Presets Grid */}
      <section className="ps-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#E6C567]" />
            <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
              Temas Prontos
            </h3>
          </div>
          <span className="text-xs text-[#8D877D]">
            {THEME_PRESETS.length} temas disponíveis
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {THEME_PRESETS.map((preset) => {
            const isSelected = draft.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`text-left rounded-xl p-3.5 border transition-all flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-[#D4AF37] bg-[#D4AF37]/12'
                    : 'border-[#D4AF37]/16 bg-[#090B0F]/60 hover:border-[#D4AF37]/45'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {preset.swatches.map((hex, idx) => (
                        <span
                          key={idx}
                          className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 text-[#E6C567] shrink-0" />
                    )}
                  </div>
                  <div className="text-sm font-semibold text-[#F4EFE6]">
                    {preset.name}
                  </div>
                  <p className="text-[11px] text-[#A8A296] leading-snug">
                    {preset.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Split: Live Interactive Preview + Customization Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Live Preview Stage */}
        <section className="xl:col-span-5 ps-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#E6C567]" />
              <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                Pré-visualização
              </h3>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#090B0F] border border-[#D4AF37]/20">
              <button
                type="button"
                onClick={() => setPreviewMode('login')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  previewMode === 'login'
                    ? 'bg-[#D4AF37] text-[#090A0D] font-semibold'
                    : 'text-[#A8A296]'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('painel')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  previewMode === 'painel'
                    ? 'bg-[#D4AF37] text-[#090A0D] font-semibold'
                    : 'text-[#A8A296]'
                }`}
              >
                Painel
              </button>
            </div>
          </div>

          {/* Live 3D Backdrop + Card Preview Frame */}
          <div
            className="relative rounded-2xl overflow-hidden border min-h-[340px] p-4 sm:p-5 flex items-center justify-center"
            style={{
              borderColor: hexRgba(draft.colors.accent, 0.35),
              backgroundColor: draft.background.baseColor,
            }}
          >
            <AdminFullScreenGoldBackdrop contained themeOverride={draft} />

            {previewMode === 'login' ? (
              <div
                className="relative z-10 w-full max-w-[300px] rounded-2xl border p-4 space-y-3"
                style={previewCardStyle}
              >
                <div
                  className="rounded-xl p-3 border flex items-center gap-3"
                  style={{
                    background: `linear-gradient(135deg, ${hexRgba(
                      draft.colors.accent,
                      0.24
                    )}, ${hexRgba(draft.background.secondaryColor, 0.8)})`,
                    borderColor: hexRgba(draft.colors.accent, 0.32),
                  }}
                >
                  <ProfileAvatar3D
                    src={previewAvatarSrc}
                    name={previewAvatarName}
                    role={previewRole}
                    size="sm"
                    shape="circle"
                    accentColor={draft.colors.accent}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-xs font-bold tracking-tight truncate"
                      style={{ color: draft.colors.accentBright }}
                    >
                      {scope === 'global'
                        ? 'Bela Mulher · Acesso'
                        : selectedProfile === 'admin'
                          ? state.brandConfig.appName
                          : selectedProfile === 'cliente'
                            ? 'Bela Mulher · Cliente'
                            : 'Bela Mulher · Profissional'}
                    </div>
                    <div
                      className="text-[10px] truncate opacity-80"
                      style={{ color: draft.colors.textSecondary }}
                    >
                      {previewAvatarName}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div
                    className="text-[11px] font-medium"
                    style={{ color: draft.colors.textSecondary }}
                  >
                    Usuário
                  </div>
                  <div
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs"
                    style={{
                      backgroundColor:
                        draft.mode === 'light' ? '#FFFFFF' : '#090B0F',
                      borderColor: hexRgba(draft.colors.accent, 0.25),
                      color: draft.colors.textPrimary,
                    }}
                  >
                    <User
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: draft.colors.accent }}
                    />
                    <span className="truncate opacity-80">usuario@bela</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div
                    className="text-[11px] font-medium"
                    style={{ color: draft.colors.textSecondary }}
                  >
                    Senha
                  </div>
                  <div
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs"
                    style={{
                      backgroundColor:
                        draft.mode === 'light' ? '#FFFFFF' : '#090B0F',
                      borderColor: hexRgba(draft.colors.accent, 0.25),
                      color: draft.colors.textPrimary,
                    }}
                  >
                    <Lock
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: draft.colors.accent }}
                    />
                    <span>••••••••</span>
                  </div>
                </div>

                <div className="pt-1 space-y-2">
                  <div
                    className="w-full py-2 text-center text-xs font-semibold"
                    style={previewButtonStyle}
                  >
                    Entrar
                  </div>
                  <div
                    className="text-center text-[11px] font-medium"
                    style={{ color: draft.colors.accent }}
                  >
                    Redefinir senha
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="relative z-10 w-full rounded-2xl border p-4 space-y-3"
                style={previewCardStyle}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-current/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProfileAvatar3D
                      src={previewAvatarSrc}
                      name={previewAvatarName}
                      role={previewRole}
                      size="sm"
                      shape="circle"
                      status="online"
                      accentColor={draft.colors.accent}
                    />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-bold truncate"
                        style={{ color: draft.colors.accentBright }}
                      >
                        Resumo do Painel
                      </div>
                      <div
                        className="text-[11px] truncate"
                        style={{ color: draft.colors.textSecondary }}
                      >
                        {previewAvatarName}
                      </div>
                    </div>
                  </div>
                  <span
                    className="px-2.5 py-1 text-[11px] font-semibold shrink-0"
                    style={previewButtonStyle}
                  >
                    Ação
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className="rounded-xl p-2.5 border"
                    style={{
                      backgroundColor: hexRgba(
                        draft.cards.cardColor,
                        Math.min(1, draft.cards.opacity / 100 + 0.06)
                      ),
                      borderColor: hexRgba(draft.colors.accent, 0.22),
                    }}
                  >
                    <div
                      className="text-[10px]"
                      style={{ color: draft.colors.textSecondary }}
                    >
                      Atendimentos
                    </div>
                    <div
                      className="text-base font-bold font-mono tabular-nums mt-0.5"
                      style={{ color: draft.colors.textPrimary }}
                    >
                      42
                    </div>
                  </div>
                  <div
                    className="rounded-xl p-2.5 border"
                    style={{
                      backgroundColor: hexRgba(
                        draft.cards.cardColor,
                        Math.min(1, draft.cards.opacity / 100 + 0.06)
                      ),
                      borderColor: hexRgba(draft.colors.accent, 0.22),
                    }}
                  >
                    <div
                      className="text-[10px]"
                      style={{ color: draft.colors.textSecondary }}
                    >
                      Vitrine Ativa
                    </div>
                    <div
                      className="text-base font-bold font-mono tabular-nums mt-0.5"
                      style={{ color: draft.colors.accent }}
                    >
                      100%
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleLivePreview}
            className="w-full ps-outline-button min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2"
          >
            {livePreview ? (
              <>
                <EyeOff className="w-4 h-4 text-[#E6C567]" />
                <span>Encerrar Pré-visualização na Tela</span>
              </>
            ) : (
              <>
                <Eye className="w-4 h-4 text-[#E6C567]" />
                <span>Pré-visualizar na Tela Real</span>
              </>
            )}
          </button>
        </section>

        {/* Right: Granular Customization Panel */}
        <section className="xl:col-span-7 ps-surface rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-[#E6C567]" />
              <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                Personalização Detalhada
              </h3>
            </div>

            {/* Brightness Mode Quick Switch */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#090B0F] border border-[#D4AF37]/20">
              <button
                type="button"
                onClick={() =>
                  updateDraft((prev) => ({
                    ...prev,
                    mode: 'dark',
                    background: {
                      ...prev.background,
                      baseColor: prev.mode === 'light' ? '#060709' : prev.background.baseColor,
                      secondaryColor: prev.mode === 'light' ? '#0D1017' : prev.background.secondaryColor,
                    },
                    cards: {
                      ...prev.cards,
                      cardColor: prev.mode === 'light' ? '#0D1017' : prev.cards.cardColor,
                    },
                    colors: {
                      ...prev.colors,
                      textPrimary: prev.mode === 'light' ? '#F4EFE6' : prev.colors.textPrimary,
                      textSecondary: prev.mode === 'light' ? '#A8A296' : prev.colors.textSecondary,
                    },
                  }))
                }
                className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
                  draft.mode === 'dark'
                    ? 'bg-[#D4AF37] text-[#090A0D] font-semibold'
                    : 'text-[#A8A296]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Escuro</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  updateDraft((prev) => ({
                    ...prev,
                    mode: 'light',
                    background: {
                      ...prev.background,
                      baseColor: prev.mode === 'dark' ? '#F6F4EE' : prev.background.baseColor,
                      secondaryColor: prev.mode === 'dark' ? '#EBE5D8' : prev.background.secondaryColor,
                    },
                    cards: {
                      ...prev.cards,
                      cardColor: prev.mode === 'dark' ? '#FFFFFF' : prev.cards.cardColor,
                    },
                    colors: {
                      ...prev.colors,
                      textPrimary: prev.mode === 'dark' ? '#1C1917' : prev.colors.textPrimary,
                      textSecondary: prev.mode === 'dark' ? '#57534E' : prev.colors.textSecondary,
                    },
                    buttons: {
                      ...prev.buttons,
                      textColor: prev.mode === 'dark' ? '#FFFFFF' : prev.buttons.textColor,
                    },
                  }))
                }
                className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
                  draft.mode === 'light'
                    ? 'bg-[#D4AF37] text-[#090A0D] font-semibold'
                    : 'text-[#A8A296]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Claro</span>
              </button>
            </div>
          </div>

          {/* Section Sub-tabs */}
          <div className="flex flex-wrap gap-1.5 pb-3 border-b ps-hairline">
            {(
              [
                { id: 'cores', label: 'Cores' },
                { id: 'fundos', label: 'Fundos' },
                { id: 'cartoes', label: 'Cartões' },
                { id: 'botoes', label: 'Botões' },
                { id: 'efeitos', label: 'Efeitos 3D e Animações' },
              ] as Array<{ id: EditorTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEditorTab(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  editorTab === tab.id
                    ? 'bg-[#D4AF37] text-[#090A0D] font-semibold'
                    : 'bg-[#090B0F]/60 text-[#A8A296] hover:text-[#F4EFE6]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: CORES */}
          {editorTab === 'cores' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ColorField
                label="Cor Principal (Destaque)"
                value={draft.colors.accent}
                onChange={(val) =>
                  updateDraft((p) => ({
                    ...p,
                    colors: { ...p.colors, accent: val },
                  }))
                }
              />
              <ColorField
                label="Cor Brilho / Reflexo"
                value={draft.colors.accentBright}
                onChange={(val) =>
                  updateDraft((p) => ({
                    ...p,
                    colors: { ...p.colors, accentBright: val },
                  }))
                }
              />
              <ColorField
                label="Cor Profunda / Sombra"
                value={draft.colors.accentDeep}
                onChange={(val) =>
                  updateDraft((p) => ({
                    ...p,
                    colors: { ...p.colors, accentDeep: val },
                  }))
                }
              />
              <ColorField
                label="Texto Principal"
                value={draft.colors.textPrimary}
                onChange={(val) =>
                  updateDraft((p) => ({
                    ...p,
                    colors: { ...p.colors, textPrimary: val },
                  }))
                }
              />
              <ColorField
                label="Texto Secundário"
                value={draft.colors.textSecondary}
                onChange={(val) =>
                  updateDraft((p) => ({
                    ...p,
                    colors: { ...p.colors, textSecondary: val },
                  }))
                }
              />
            </div>
          )}

          {/* TAB 2: FUNDOS */}
          {editorTab === 'fundos' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ColorField
                  label="Cor de Fundo Base"
                  value={draft.background.baseColor}
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      background: { ...p.background, baseColor: val },
                    }))
                  }
                />
                <ColorField
                  label="Cor de Fundo Secundária"
                  value={draft.background.secondaryColor}
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      background: { ...p.background, secondaryColor: val },
                    }))
                  }
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Estilo do Fundo
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'cinematic-3d', label: '3D Cinematográfico' },
                      { id: 'gradient', label: 'Degradê Iluminado' },
                      { id: 'solid', label: 'Cor Sólida' },
                    ] as Array<{ id: BackgroundStyle; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          background: { ...p.background, style: opt.id },
                        }))
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                        draft.background.style === opt.id
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F4EFE6]'
                          : 'border-[#D4AF37]/18 text-[#A8A296] hover:text-[#F4EFE6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CARTÕES */}
          {editorTab === 'cartoes' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ColorField
                  label="Cor do Cartão"
                  value={draft.cards.cardColor}
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      cards: { ...p.cards, cardColor: val },
                    }))
                  }
                />

                <div className="space-y-2">
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Estilo da Borda
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'glow', label: 'Brilho' },
                        { id: 'subtle', label: 'Sutil' },
                        { id: 'crisp', label: 'Nítida' },
                      ] as Array<{ id: CardBorderStyle; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            cards: { ...p.cards, borderStyle: opt.id },
                          }))
                        }
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-medium ${
                          draft.cards.borderStyle === opt.id
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F4EFE6]'
                            : 'border-[#D4AF37]/18 text-[#A8A296]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <RangeField
                  label="Opacidade / Translucidez"
                  value={draft.cards.opacity}
                  min={45}
                  max={100}
                  unit="%"
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      cards: { ...p.cards, opacity: val },
                    }))
                  }
                />
                <RangeField
                  label="Desfoque (Efeito Vidro)"
                  value={draft.cards.blur}
                  min={0}
                  max={24}
                  unit="px"
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      cards: { ...p.cards, blur: val },
                    }))
                  }
                />
              </div>
            </div>
          )}

          {/* TAB 4: BOTÕES */}
          {editorTab === 'botoes' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#D5CFC4]">
                  Estilo dos Botões
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'metallic', label: 'Metálico 3D' },
                      { id: 'solid', label: 'Sólido Limpo' },
                      { id: 'outline-glow', label: 'Contorno Luminoso' },
                    ] as Array<{ id: ButtonStyle; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          buttons: { ...p.buttons, style: opt.id },
                        }))
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium ${
                        draft.buttons.style === opt.id
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F4EFE6]'
                          : 'border-[#D4AF37]/18 text-[#A8A296]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <RangeField
                  label="Arredondamento"
                  value={draft.buttons.radius}
                  min={6}
                  max={24}
                  unit="px"
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      buttons: { ...p.buttons, radius: val },
                    }))
                  }
                />
                <ColorField
                  label="Texto do Botão Principal"
                  value={draft.buttons.textColor}
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      buttons: { ...p.buttons, textColor: val },
                    }))
                  }
                />
              </div>
            </div>
          )}

          {/* TAB 5: EFEITOS 3D E ANIMAÇÕES */}
          {editorTab === 'efeitos' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToggleField
                  label="Ondas Metálicas 3D"
                  checked={draft.effects3d.wavesEnabled}
                  onChange={(checked) =>
                    updateDraft((p) => ({
                      ...p,
                      effects3d: { ...p.effects3d, wavesEnabled: checked },
                    }))
                  }
                />
                <ToggleField
                  label="Partículas Luminosas"
                  checked={draft.effects3d.particlesEnabled}
                  onChange={(checked) =>
                    updateDraft((p) => ({
                      ...p,
                      effects3d: { ...p.effects3d, particlesEnabled: checked },
                    }))
                  }
                />
                <ToggleField
                  label="Reflexos Cinematográficos"
                  checked={draft.effects3d.reflectionsEnabled}
                  onChange={(checked) =>
                    updateDraft((p) => ({
                      ...p,
                      effects3d: { ...p.effects3d, reflectionsEnabled: checked },
                    }))
                  }
                />
                <ToggleField
                  label="Animações em Movimento Contínuo"
                  checked={draft.animations.enabled}
                  onChange={(checked) =>
                    updateDraft((p) => ({
                      ...p,
                      animations: { ...p.animations, enabled: checked },
                    }))
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <RangeField
                  label="Intensidade dos Efeitos 3D"
                  value={draft.effects3d.intensity}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(val) =>
                    updateDraft((p) => ({
                      ...p,
                      effects3d: { ...p.effects3d, intensity: val },
                    }))
                  }
                />

                <div className="space-y-2">
                  <span className="text-xs font-medium text-[#D5CFC4]">
                    Velocidade das Animações
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'slow', label: 'Suave' },
                        { id: 'normal', label: 'Normal' },
                        { id: 'dynamic', label: 'Dinâmica' },
                      ] as Array<{ id: AnimationSpeed; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            animations: { ...p.animations, speed: opt.id },
                          }))
                        }
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-medium ${
                          draft.animations.speed === opt.id
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F4EFE6]'
                            : 'border-[#D4AF37]/18 text-[#A8A296]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Action Bar: Pré-visualizar / Aplicar / Salvar / Restaurar padrão */}
          <div className="pt-4 border-t ps-hairline space-y-3">
            {feedback && (
              <div
                role="status"
                className={`px-3.5 py-2.5 rounded-xl text-xs border ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-[#D4AF37]/10 border-[#D4AF37]/30 text-[#F3D578]'
                }`}
              >
                {feedback.msg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="ps-outline-button min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar padrão</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleApply}
                  className="ps-outline-button min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>Aplicar</span>
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  className="ps-gold-button min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar</span>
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
        title="Restaurar Padrão Premium Gold"
        description={
          scope === 'global'
            ? 'Deseja restaurar o tema padrão Premium Gold para ADM, Cliente e Profissional?'
            : `Deseja restaurar o tema padrão Premium Gold para ${
                TARGET_OPTIONS.find((t) => t.id === selectedProfile)?.label
              }?`
        }
        confirmLabel="Restaurar Padrão"
      />
        </>
      )}
    </div>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[#D5CFC4]">{label}</span>
      <div className="flex items-center gap-2 ps-input rounded-xl px-2.5 py-1.5 min-h-[44px]">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="w-8 h-7 rounded-lg cursor-pointer bg-transparent border-0 p-0 shrink-0"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            const val = e.target.value;
            if (/^#[0-9a-fA-F]{0,6}$/.test(val)) {
              onChange(val.toUpperCase());
            }
          }}
          className="flex-1 bg-transparent text-xs font-mono uppercase focus:outline-none min-w-0"
          maxLength={7}
        />
      </div>
    </label>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#D5CFC4]">{label}</span>
        <span className="font-mono tabular-nums text-[#E6C567]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#D4AF37] cursor-pointer"
      />
    </label>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl ps-surface-subtle cursor-pointer min-h-[44px]">
      <span className="text-xs font-medium text-[#D5CFC4]">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 accent-[#D4AF37] shrink-0"
      />
    </label>
  );
}
