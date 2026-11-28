import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  createDefaultIntroConfig,
  INTRO_STORAGE_KEY,
  normalizeIntroConfig,
} from '../config/introPresets';
import { CinematicIntroConfig } from '../types/intro';
import { apiRequest } from '../utils/apiClient';

interface IntroContextValue {
  introConfig: CinematicIntroConfig;
  introLoaded: boolean;
  previewConfig: CinematicIntroConfig | null;
  openFullscreenPreview: (config: CinematicIntroConfig) => void;
  closeFullscreenPreview: () => void;
  refreshIntroFromServer: () => Promise<void>;
  saveIntroConfig: (
    next: CinematicIntroConfig
  ) => Promise<{ ok: boolean; error?: string; saved?: CinematicIntroConfig }>;
  restoreDefaultIntro: () => Promise<{ ok: boolean; error?: string; saved?: CinematicIntroConfig }>;
}

const IntroContext = createContext<IntroContextValue | null>(null);

function loadCachedIntro(): CinematicIntroConfig {
  try {
    const raw = localStorage.getItem(INTRO_STORAGE_KEY);
    if (!raw) return createDefaultIntroConfig('neon-futurista');
    return normalizeIntroConfig(JSON.parse(raw) as Partial<CinematicIntroConfig>);
  } catch {
    return createDefaultIntroConfig('neon-futurista');
  }
}

function writeCachedIntro(cfg: CinematicIntroConfig) {
  try {
    localStorage.setItem(INTRO_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota issues
  }
}

export function IntroProvider({ children }: { children: React.ReactNode }) {
  const [introConfig, setIntroConfig] = useState<CinematicIntroConfig>(loadCachedIntro);
  const [introLoaded, setIntroLoaded] = useState(false);
  const [previewConfig, setPreviewConfig] = useState<CinematicIntroConfig | null>(null);

  const refreshIntroFromServer = useCallback(async () => {
    const res = await apiRequest<{ cinematicIntro?: Partial<CinematicIntroConfig> }>(
      '/api/storefront',
      { cache: 'no-store' }
    );
    if (res.ok && res.data?.cinematicIntro) {
      const normalized = normalizeIntroConfig(res.data.cinematicIntro);
      setIntroConfig(normalized);
      writeCachedIntro(normalized);
    }
    setIntroLoaded(true);
  }, []);

  useEffect(() => {
    void refreshIntroFromServer();
  }, [refreshIntroFromServer]);

  const saveIntroConfig = useCallback(
    async (
      next: CinematicIntroConfig
    ): Promise<{ ok: boolean; error?: string; saved?: CinematicIntroConfig }> => {
      const normalized = normalizeIntroConfig({
        ...next,
        updatedAt: new Date().toISOString(),
      });

      const res = await apiRequest<{
        ok: boolean;
        cinematicIntro?: CinematicIntroConfig;
        error?: string;
      }>('/api/admin/cinematic-intro', {
        method: 'PUT',
        body: JSON.stringify({ cinematicIntro: normalized }),
      });

      if (!res.ok) {
        return {
          ok: false,
          error:
            res.error ||
            'Não foi possível salvar a abertura cinematográfica no servidor.',
        };
      }

      const saved = normalizeIntroConfig(res.data?.cinematicIntro ?? normalized);
      setIntroConfig(saved);
      writeCachedIntro(saved);
      return { ok: true, saved };
    },
    []
  );

  const restoreDefaultIntro = useCallback(async () => {
    const def = createDefaultIntroConfig('neon-futurista');
    return saveIntroConfig(def);
  }, [saveIntroConfig]);

  const openFullscreenPreview = useCallback((config: CinematicIntroConfig) => {
    setPreviewConfig(normalizeIntroConfig(config));
  }, []);

  const closeFullscreenPreview = useCallback(() => {
    setPreviewConfig(null);
  }, []);

  return (
    <IntroContext.Provider
      value={{
        introConfig,
        introLoaded,
        previewConfig,
        openFullscreenPreview,
        closeFullscreenPreview,
        refreshIntroFromServer,
        saveIntroConfig,
        restoreDefaultIntro,
      }}
    >
      {children}
    </IntroContext.Provider>
  );
}

export function useIntroStore(): IntroContextValue {
  const ctx = useContext(IntroContext);
  if (!ctx) {
    throw new Error('useIntroStore deve ser usado dentro de IntroProvider.');
  }
  return ctx;
}
