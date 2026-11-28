import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  cloneThemeConfig,
  createDefaultThemePreferences,
  DEFAULT_THEME_ID,
  getThemePresetById,
  hexRgba,
  normalizeThemeConfig,
} from '../config/themeRegistry';
import {
  PersistedThemePreferences,
  ThemeCustomization,
  ThemeScopeMode,
  ThemeTargetProfile,
} from '../types/theme';
import { AppRoute } from './useRouter';

const THEME_STORAGE_KEY = 'ps_bela_mulher_themes_v1';

interface LivePreviewState {
  target: ThemeTargetProfile | 'global';
  config: ThemeCustomization;
}

interface ThemeContextValue {
  savedPreferences: PersistedThemePreferences;
  appliedPreferences: PersistedThemePreferences;
  livePreview: LivePreviewState | null;
  activeRouteProfile: ThemeTargetProfile | null;
  activeThemeConfig: ThemeCustomization;
  hasUnsavedChanges: boolean;
  getEffectiveConfigForProfile: (profile: ThemeTargetProfile) => ThemeCustomization;
  getSavedConfigForProfile: (profile: ThemeTargetProfile) => ThemeCustomization;
  applyTheme: (target: ThemeTargetProfile | 'global', config: ThemeCustomization) => void;
  saveTheme: (
    target: ThemeTargetProfile | 'global',
    config: ThemeCustomization,
    scopeModeOverride?: ThemeScopeMode
  ) => void;
  setScopeMode: (mode: ThemeScopeMode, persistImmediately?: boolean) => void;
  restoreDefault: (target: ThemeTargetProfile | 'global', persistImmediately?: boolean) => void;
  setLivePreview: (preview: LivePreviewState | null) => void;
  syncRoute: (route: AppRoute) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function parseStoredPreferences(): PersistedThemePreferences {
  const defaults = createDefaultThemePreferences();
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedThemePreferences>;
    return {
      version: 1,
      scopeMode:
        parsed.scopeMode === 'global' || parsed.scopeMode === 'independent'
          ? parsed.scopeMode
          : defaults.scopeMode,
      globalConfig: normalizeThemeConfig(parsed.globalConfig),
      profiles: {
        admin: normalizeThemeConfig(parsed.profiles?.admin),
        cliente: normalizeThemeConfig(parsed.profiles?.cliente),
        profissional: normalizeThemeConfig(parsed.profiles?.profissional),
      },
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : defaults.updatedAt,
    };
  } catch {
    return defaults;
  }
}

export function resolveProfileFromRoute(route: AppRoute): ThemeTargetProfile | null {
  if (route === '/adm' || route === '/entrar/adm') return 'admin';
  if (route === '/cliente' || route === '/entrar/cliente') return 'cliente';
  if (route === '/profissional' || route === '/entrar/profissional') {
    return 'profissional';
  }
  return null;
}

function applyCssVariablesToRoot(
  activeProfile: ThemeTargetProfile | null,
  cfg: ThemeCustomization
) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (!activeProfile) {
    root.removeAttribute('data-ps-themed');
    root.removeAttribute('data-ps-mode');
    root.removeAttribute('data-ps-profile');
    root.style.colorScheme = 'dark';
    return;
  }

  const isLight = cfg.mode === 'light';
  const accent = cfg.colors.accent;
  const accentBright = cfg.colors.accentBright;
  const accentDeep = cfg.colors.accentDeep;
  const cardAlpha = cfg.cards.opacity / 100;

  root.setAttribute('data-ps-themed', 'true');
  root.setAttribute('data-ps-mode', cfg.mode);
  root.setAttribute('data-ps-profile', activeProfile);
  root.style.colorScheme = cfg.mode;

  root.style.setProperty('--ps-bg', cfg.background.baseColor);
  root.style.setProperty('--ps-bg-secondary', cfg.background.secondaryColor);
  root.style.setProperty(
    '--ps-bg-gradient',
    cfg.background.style === 'solid'
      ? cfg.background.baseColor
      : `radial-gradient(circle at 50% 0%, ${hexRgba(accent, isLight ? 0.12 : 0.18)} 0%, ${cfg.background.secondaryColor} 45%, ${cfg.background.baseColor} 100%)`
  );

  root.style.setProperty(
    '--ps-sidebar-bg',
    isLight
      ? '#FFFFFF'
      : cfg.background.baseColor
  );
  root.style.setProperty(
    '--ps-header-bg',
    isLight
      ? 'rgba(255, 255, 255, 0.88)'
      : hexRgba(cfg.background.baseColor, 0.88)
  );

  root.style.setProperty(
    '--ps-surface-bg',
    hexRgba(cfg.cards.cardColor, cardAlpha)
  );
  root.style.setProperty(
    '--ps-surface-bg-strong',
    hexRgba(cfg.cards.cardColor, Math.min(1, cardAlpha + 0.1))
  );
  root.style.setProperty(
    '--ps-surface-bg-subtle',
    isLight
      ? 'rgba(24, 22, 20, 0.04)'
      : hexRgba(cfg.cards.cardColor, Math.max(0.42, cardAlpha - 0.14))
  );
  root.style.setProperty(
    '--ps-hover-surface',
    isLight ? 'rgba(24, 22, 20, 0.05)' : 'rgba(255, 255, 255, 0.05)'
  );

  root.style.setProperty('--ps-card-blur', `${cfg.cards.blur}px`);
  root.style.setProperty(
    '--ps-card-border',
    cfg.cards.borderStyle === 'glow'
      ? hexRgba(accent, isLight ? 0.42 : 0.34)
      : cfg.cards.borderStyle === 'crisp'
        ? isLight
          ? 'rgba(28, 25, 23, 0.15)'
          : hexRgba(accentBright, 0.28)
        : isLight
          ? 'rgba(28, 25, 23, 0.1)'
          : hexRgba(accent, 0.15)
  );
  root.style.setProperty(
    '--ps-hairline-color',
    isLight ? 'rgba(28, 25, 23, 0.11)' : hexRgba(accent, 0.14)
  );
  root.style.setProperty(
    '--ps-card-shadow',
    isLight
      ? `0 18px 40px -22px rgba(28, 25, 23, 0.16), 0 0 38px -22px ${hexRgba(accent, cfg.cards.borderStyle === 'glow' ? 0.25 : 0.1)}`
      : `0 26px 60px -24px rgba(0, 0, 0, 0.92), 0 0 56px -24px ${hexRgba(accent, cfg.cards.borderStyle === 'glow' ? 0.34 : 0.15)}`
  );

  root.style.setProperty('--ps-accent', accent);
  root.style.setProperty('--ps-accent-bright', accentBright);
  root.style.setProperty('--ps-accent-deep', accentDeep);
  root.style.setProperty(
    '--ps-accent-soft',
    hexRgba(accent, isLight ? 0.12 : 0.16)
  );

  root.style.setProperty('--ps-text-primary', cfg.colors.textPrimary);
  root.style.setProperty('--ps-text-secondary', cfg.colors.textSecondary);
  root.style.setProperty(
    '--ps-text-muted',
    isLight ? '#78716C' : hexRgba(cfg.colors.textSecondary, 0.72)
  );
  root.style.setProperty(
    '--ps-input-bg',
    isLight ? '#FFFFFF' : '#090B0F'
  );
  root.style.setProperty(
    '--ps-input-border',
    isLight ? 'rgba(28, 25, 23, 0.18)' : hexRgba(accent, 0.2)
  );

  const btnBg =
    cfg.buttons.style === 'solid'
      ? accent
      : cfg.buttons.style === 'outline-glow'
        ? `linear-gradient(135deg, ${hexRgba(accent, 0.22)} 0%, ${hexRgba(accentDeep, 0.36)} 100%)`
        : `linear-gradient(135deg, ${accentBright} 0%, ${accent} 52%, ${accentDeep} 100%)`;

  root.style.setProperty('--ps-button-bg', btnBg);
  root.style.setProperty(
    '--ps-button-text',
    cfg.buttons.style === 'outline-glow'
      ? cfg.colors.textPrimary
      : cfg.buttons.textColor
  );
  root.style.setProperty(
    '--ps-button-border',
    cfg.buttons.style === 'outline-glow'
      ? hexRgba(accent, 0.78)
      : hexRgba(accentBright, 0.52)
  );
  root.style.setProperty('--ps-button-radius', `${cfg.buttons.radius}px`);
  root.style.setProperty(
    '--ps-button-shadow',
    `0 10px 24px -10px ${hexRgba(accent, isLight ? 0.34 : 0.48)}`
  );

  root.style.setProperty(
    '--ps-anim-play',
    cfg.animations.enabled ? 'running' : 'paused'
  );
  root.style.setProperty(
    '--ps-anim-duration',
    cfg.animations.speed === 'slow'
      ? '12s'
      : cfg.animations.speed === 'dynamic'
        ? '4.4s'
        : '7.5s'
  );
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [savedPreferences, setSavedPreferences] =
    useState<PersistedThemePreferences>(() => parseStoredPreferences());
  const [appliedPreferences, setAppliedPreferences] =
    useState<PersistedThemePreferences>(() => parseStoredPreferences());
  const [livePreview, setLivePreview] = useState<LivePreviewState | null>(null);
  const [activeRouteProfile, setActiveRouteProfile] =
    useState<ThemeTargetProfile | null>(() => {
      if (typeof window === 'undefined') return null;
      return resolveProfileFromRoute(window.location.pathname as AppRoute);
    });

  // Keep synchronized across browser tabs
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const next = parseStoredPreferences();
        setSavedPreferences(next);
        setAppliedPreferences(next);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const syncRoute = useCallback((route: AppRoute) => {
    setActiveRouteProfile(resolveProfileFromRoute(route));
  }, []);

  const getEffectiveConfigForProfile = useCallback(
    (profile: ThemeTargetProfile): ThemeCustomization => {
      if (
        livePreview &&
        (livePreview.target === 'global' || livePreview.target === profile)
      ) {
        return livePreview.config;
      }
      if (appliedPreferences.scopeMode === 'global') {
        return appliedPreferences.globalConfig;
      }
      return appliedPreferences.profiles[profile];
    },
    [appliedPreferences, livePreview]
  );

  const getSavedConfigForProfile = useCallback(
    (profile: ThemeTargetProfile): ThemeCustomization => {
      if (savedPreferences.scopeMode === 'global') {
        return savedPreferences.globalConfig;
      }
      return savedPreferences.profiles[profile];
    },
    [savedPreferences]
  );

  const activeThemeConfig = useMemo(() => {
    if (!activeRouteProfile) {
      return getThemePresetById(DEFAULT_THEME_ID).config;
    }
    return getEffectiveConfigForProfile(activeRouteProfile);
  }, [activeRouteProfile, getEffectiveConfigForProfile]);

  useEffect(() => {
    applyCssVariablesToRoot(activeRouteProfile, activeThemeConfig);
  }, [activeRouteProfile, activeThemeConfig]);

  const persistToStorage = useCallback((prefs: PersistedThemePreferences) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, []);

  const applyTheme = useCallback(
    (target: ThemeTargetProfile | 'global', config: ThemeCustomization) => {
      const normalized = normalizeThemeConfig(config);
      setLivePreview(null);
      setAppliedPreferences((prev) => {
        if (target === 'global') {
          return {
            ...prev,
            scopeMode: 'global',
            globalConfig: cloneThemeConfig(normalized),
            profiles: {
              admin: cloneThemeConfig(normalized),
              cliente: cloneThemeConfig(normalized),
              profissional: cloneThemeConfig(normalized),
            },
            updatedAt: new Date().toISOString(),
          };
        }
        return {
          ...prev,
          scopeMode: 'independent',
          profiles: {
            ...prev.profiles,
            [target]: cloneThemeConfig(normalized),
          },
          updatedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const saveTheme = useCallback(
    (
      target: ThemeTargetProfile | 'global',
      config: ThemeCustomization,
      scopeModeOverride?: ThemeScopeMode
    ) => {
      const normalized = normalizeThemeConfig(config);
      setLivePreview(null);
      setAppliedPreferences((prev) => {
        const nextScope =
          scopeModeOverride ?? (target === 'global' ? 'global' : 'independent');
        const next: PersistedThemePreferences =
          target === 'global'
            ? {
                version: 1,
                scopeMode: nextScope,
                globalConfig: cloneThemeConfig(normalized),
                profiles: {
                  admin: cloneThemeConfig(normalized),
                  cliente: cloneThemeConfig(normalized),
                  profissional: cloneThemeConfig(normalized),
                },
                updatedAt: new Date().toISOString(),
              }
            : {
                version: 1,
                scopeMode: nextScope,
                globalConfig: prev.globalConfig,
                profiles: {
                  ...prev.profiles,
                  [target]: cloneThemeConfig(normalized),
                },
                updatedAt: new Date().toISOString(),
              };

        setSavedPreferences(next);
        persistToStorage(next);
        return next;
      });
    },
    [persistToStorage]
  );

  const setScopeMode = useCallback(
    (mode: ThemeScopeMode, persistImmediately = false) => {
      setAppliedPreferences((prev) => {
        const next: PersistedThemePreferences = {
          ...prev,
          scopeMode: mode,
          updatedAt: new Date().toISOString(),
        };
        if (persistImmediately) {
          setSavedPreferences(next);
          persistToStorage(next);
        }
        return next;
      });
    },
    [persistToStorage]
  );

  const restoreDefault = useCallback(
    (target: ThemeTargetProfile | 'global', persistImmediately = true) => {
      const def = cloneThemeConfig(getThemePresetById(DEFAULT_THEME_ID).config);
      setLivePreview(null);
      setAppliedPreferences((prev) => {
        const next: PersistedThemePreferences =
          target === 'global'
            ? createDefaultThemePreferences()
            : {
                ...prev,
                scopeMode: 'independent',
                profiles: {
                  ...prev.profiles,
                  [target]: def,
                },
                updatedAt: new Date().toISOString(),
              };
        if (persistImmediately) {
          setSavedPreferences(next);
          persistToStorage(next);
        }
        return next;
      });
    },
    [persistToStorage]
  );

  const hasUnsavedChanges = useMemo(() => {
    return (
      JSON.stringify({
        scopeMode: appliedPreferences.scopeMode,
        globalConfig: appliedPreferences.globalConfig,
        profiles: appliedPreferences.profiles,
      }) !==
      JSON.stringify({
        scopeMode: savedPreferences.scopeMode,
        globalConfig: savedPreferences.globalConfig,
        profiles: savedPreferences.profiles,
      })
    );
  }, [appliedPreferences, savedPreferences]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      savedPreferences,
      appliedPreferences,
      livePreview,
      activeRouteProfile,
      activeThemeConfig,
      hasUnsavedChanges,
      getEffectiveConfigForProfile,
      getSavedConfigForProfile,
      applyTheme,
      saveTheme,
      setScopeMode,
      restoreDefault,
      setLivePreview,
      syncRoute,
    }),
    [
      savedPreferences,
      appliedPreferences,
      livePreview,
      activeRouteProfile,
      activeThemeConfig,
      hasUnsavedChanges,
      getEffectiveConfigForProfile,
      getSavedConfigForProfile,
      applyTheme,
      saveTheme,
      setScopeMode,
      restoreDefault,
      syncRoute,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useThemeStore(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemeStore deve ser usado dentro de ThemeProvider.');
  }
  return ctx;
}
