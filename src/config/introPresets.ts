import {
  CinematicIntroConfig,
  CinematicIntroStyleId,
  IntroModelPhoto,
  IntroPalettePreset,
  IntroStyleDefinition,
  IntroTransitionStyle,
} from '../types/intro';

export const INTRO_STORAGE_KEY = 'ps_bela_mulher_intro_v1';
export const INTRO_SESSION_SEEN_KEY = 'ps_bela_mulher_intro_seen_v1';

export const DEFAULT_INTRO_MODEL_PHOTOS: IntroModelPhoto[] = [
  {
    id: 'model-female-editorial',
    url: '/src/assets/images/intro_model_female_editorial_1795812489342.jpg',
    caption: 'Editorial Beleza Feminina',
  },
  {
    id: 'model-male-editorial',
    url: '/src/assets/images/intro_model_male_editorial_1795812489945.jpg',
    caption: 'Editorial Estilo Masculino',
  },
  {
    id: 'model-duo-editorial',
    url: '/src/assets/images/intro_model_duo_editorial_1795812490472.jpg',
    caption: 'Campanha Bela Mulher',
  },
];

export const INTRO_STYLE_DEFINITIONS: IntroStyleDefinition[] = [
  {
    id: 'neon-futurista',
    name: 'Neon futurista',
    tagline: 'Fitas luminosas 3D em azul, ciano e roxo',
    description:
      'Ondas tridimensionais translúcidas com feixes neon, rastro estelar e profundidade espacial cinematográfica.',
    defaultPaletteId: 'cyber-prism',
    recommendedTransition: 'prism',
  },
  {
    id: 'luxo-dourado',
    name: 'Luxo dourado',
    tagline: 'Ondas metálicas, partículas e reflexos em ouro',
    description:
      'Assinatura ouro 24k sobre obsidiana profunda, com partículas flutuantes e iluminação de alta joalheria.',
    defaultPaletteId: 'imperial-gold',
    recommendedTransition: 'fade',
  },
  {
    id: 'rosa-glamour',
    name: 'Rosa glamour',
    tagline: 'Luzes rosas, véus luminosos e partículas',
    description:
      'Atmosfera editorial sofisticada com iluminação rosê, brilhos cintilantes e profundidade aveludada.',
    defaultPaletteId: 'rose-quartz',
    recommendedTransition: 'zoom-blur',
  },
  {
    id: 'modelos-cinematograficos',
    name: 'Modelos cinematográficos',
    tagline: 'Fotografias de modelos com câmera 3D simulada',
    description:
      'Sequência editorial com retratos de modelos masculinos e femininos, movimentos de câmera e transições suaves.',
    defaultPaletteId: 'editorial-amber',
    recommendedTransition: 'curtain',
  },
  {
    id: 'prata-cristal',
    name: 'Prata e cristal',
    tagline: 'Efeitos metálicos prateados e prismas cristalinos',
    description:
      'Facetas cristalinas em rotação espacial, reflexos platinados e brilho frio de alta definição.',
    defaultPaletteId: 'platinum-frost',
    recommendedTransition: 'prism',
  },
  {
    id: 'personalizada',
    name: 'Personalizada',
    tagline: 'Fotografias, cores, fundo e logotipo do ADM',
    description:
      'Combine suas próprias fotografias, imagem de fundo, logotipo e paleta sob medida.',
    defaultPaletteId: 'custom-signature',
    recommendedTransition: 'fade',
  },
];

export const INTRO_PALETTE_PRESETS: IntroPalettePreset[] = [
  {
    id: 'cyber-prism',
    name: 'Ciano, Azul & Violeta',
    styleIds: ['neon-futurista', 'personalizada'],
    colors: {
      primary: '#22D3EE',
      secondary: '#3B82F6',
      accent: '#A855F7',
      background: '#050711',
    },
  },
  {
    id: 'electric-aurora',
    name: 'Aurora Elétrica',
    styleIds: ['neon-futurista', 'personalizada'],
    colors: {
      primary: '#38BDF8',
      secondary: '#6366F1',
      accent: '#E879F9',
      background: '#04060E',
    },
  },
  {
    id: 'imperial-gold',
    name: 'Ouro Imperial 24k',
    styleIds: ['luxo-dourado', 'modelos-cinematograficos', 'personalizada'],
    colors: {
      primary: '#FBE79C',
      secondary: '#D4AF37',
      accent: '#9A7222',
      background: '#060709',
    },
  },
  {
    id: 'champagne-noir',
    name: 'Champagne & Bronze',
    styleIds: ['luxo-dourado', 'modelos-cinematograficos', 'personalizada'],
    colors: {
      primary: '#F5DEC0',
      secondary: '#C89B54',
      accent: '#7C5425',
      background: '#080605',
    },
  },
  {
    id: 'rose-quartz',
    name: 'Rosa Glamour & Rubi',
    styleIds: ['rosa-glamour', 'personalizada'],
    colors: {
      primary: '#FBCFE8',
      secondary: '#EC4899',
      accent: '#9D174D',
      background: '#0C050A',
    },
  },
  {
    id: 'blush-gold',
    name: 'Rosê Gold Editorial',
    styleIds: ['rosa-glamour', 'modelos-cinematograficos', 'personalizada'],
    colors: {
      primary: '#FDE2E4',
      secondary: '#E5989B',
      accent: '#D4AF37',
      background: '#0A0608',
    },
  },
  {
    id: 'editorial-amber',
    name: 'Passarela Obsidiana',
    styleIds: ['modelos-cinematograficos', 'personalizada'],
    colors: {
      primary: '#F8E49D',
      secondary: '#D4AF37',
      accent: '#E2E8F0',
      background: '#050608',
    },
  },
  {
    id: 'platinum-frost',
    name: 'Prata & Cristal',
    styleIds: ['prata-cristal', 'personalizada'],
    colors: {
      primary: '#F8FAFC',
      secondary: '#CBD5E1',
      accent: '#7DD3FC',
      background: '#06090F',
    },
  },
  {
    id: 'custom-signature',
    name: 'Assinatura Bela Mulher',
    styleIds: ['personalizada'],
    colors: {
      primary: '#F8E49D',
      secondary: '#D4AF37',
      accent: '#22D3EE',
      background: '#060709',
    },
  },
];

export const INTRO_TRANSITION_OPTIONS: Array<{
  id: IntroTransitionStyle;
  label: string;
  description: string;
}> = [
  {
    id: 'fade',
    label: 'Dissolução suave',
    description: 'Saída gradual elegante sem cortes bruscos',
  },
  {
    id: 'zoom-blur',
    label: 'Zoom cinematográfico',
    description: 'Aproximação de câmera com suavização luminosa',
  },
  {
    id: 'curtain',
    label: 'Cortina editorial',
    description: 'Abertura teatral dupla revelando o conteúdo',
  },
  {
    id: 'prism',
    label: 'Varredura de luz',
    description: 'Feixe luminoso diagonal de transição rápida',
  },
];

export function getIntroStyleDefinition(
  styleId: CinematicIntroStyleId
): IntroStyleDefinition {
  return (
    INTRO_STYLE_DEFINITIONS.find((s) => s.id === styleId) ??
    INTRO_STYLE_DEFINITIONS[0]
  );
}

export function getIntroPaletteById(paletteId: string): IntroPalettePreset {
  return (
    INTRO_PALETTE_PRESETS.find((p) => p.id === paletteId) ??
    INTRO_PALETTE_PRESETS[0]
  );
}

export function createDefaultIntroConfig(
  styleId: CinematicIntroStyleId = 'neon-futurista'
): CinematicIntroConfig {
  const def = getIntroStyleDefinition(styleId);
  const palette = getIntroPaletteById(def.defaultPaletteId);
  return {
    enabled: true,
    published: true,
    styleId: def.id,
    paletteId: palette.id,
    colors: { ...palette.colors },
    effects: {
      ribbons3d: true,
      particles: true,
      cameraMotion: true,
      reflections: true,
      intensity: 85,
    },
    transition: def.recommendedTransition,
    durationSeconds: 5.5,
    sessionOnly: true,
    brandName: 'BELA MULHER',
    slogan: 'Salão & Estética',
    logoUrl: '',
    customBackgroundUrl: '',
    modelPhotos: DEFAULT_INTRO_MODEL_PHOTOS.map((m) => ({ ...m })),
    updatedAt: new Date().toISOString(),
  };
}

function isValidHex(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function isSafeClientMedia(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)
  );
}

export function normalizeIntroConfig(
  raw?: Partial<CinematicIntroConfig> | null
): CinematicIntroConfig {
  const styleId: CinematicIntroStyleId =
    raw?.styleId &&
    INTRO_STYLE_DEFINITIONS.some((s) => s.id === raw.styleId)
      ? raw.styleId
      : 'neon-futurista';

  const base = createDefaultIntroConfig(styleId);
  if (!raw || typeof raw !== 'object') return base;

  const transition: IntroTransitionStyle =
    raw.transition &&
    INTRO_TRANSITION_OPTIONS.some((t) => t.id === raw.transition)
      ? raw.transition
      : base.transition;

  const duration = Number(raw.durationSeconds);
  const clampedDuration = Number.isFinite(duration)
    ? Math.min(10, Math.max(3, Math.round(duration * 2) / 2))
    : base.durationSeconds;

  const intensity = Number(raw.effects?.intensity);
  const clampedIntensity = Number.isFinite(intensity)
    ? Math.min(100, Math.max(40, Math.round(intensity)))
    : base.effects.intensity;

  const rawPhotos: unknown[] = Array.isArray(raw.modelPhotos)
    ? raw.modelPhotos
    : [];
  const validPhotos: IntroModelPhoto[] = [];
  for (let i = 0; i < rawPhotos.length; i += 1) {
    const entry = rawPhotos[i];
    if (typeof entry === 'string' && isSafeClientMedia(entry)) {
      validPhotos.push({ id: `model-${i + 1}`, url: entry.trim() });
    } else if (entry && typeof entry === 'object') {
      const obj = entry as { id?: unknown; url?: unknown; caption?: unknown };
      if (typeof obj.url === 'string' && isSafeClientMedia(obj.url)) {
        validPhotos.push({
          id:
            typeof obj.id === 'string' && obj.id.trim()
              ? obj.id.trim()
              : `model-${i + 1}`,
          url: obj.url.trim(),
          caption: typeof obj.caption === 'string' ? obj.caption.slice(0, 60) : '',
        });
      }
    }
  }

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    published: typeof raw.published === 'boolean' ? raw.published : base.published,
    styleId,
    paletteId:
      typeof raw.paletteId === 'string' && raw.paletteId.trim()
        ? raw.paletteId.trim()
        : base.paletteId,
    colors: {
      primary: isValidHex(raw.colors?.primary)
        ? raw.colors!.primary.toUpperCase()
        : base.colors.primary,
      secondary: isValidHex(raw.colors?.secondary)
        ? raw.colors!.secondary.toUpperCase()
        : base.colors.secondary,
      accent: isValidHex(raw.colors?.accent)
        ? raw.colors!.accent.toUpperCase()
        : base.colors.accent,
      background: isValidHex(raw.colors?.background)
        ? raw.colors!.background.toUpperCase()
        : base.colors.background,
    },
    effects: {
      ribbons3d:
        typeof raw.effects?.ribbons3d === 'boolean'
          ? raw.effects.ribbons3d
          : base.effects.ribbons3d,
      particles:
        typeof raw.effects?.particles === 'boolean'
          ? raw.effects.particles
          : base.effects.particles,
      cameraMotion:
        typeof raw.effects?.cameraMotion === 'boolean'
          ? raw.effects.cameraMotion
          : base.effects.cameraMotion,
      reflections:
        typeof raw.effects?.reflections === 'boolean'
          ? raw.effects.reflections
          : base.effects.reflections,
      intensity: clampedIntensity,
    },
    transition,
    durationSeconds: clampedDuration,
    sessionOnly:
      typeof raw.sessionOnly === 'boolean' ? raw.sessionOnly : base.sessionOnly,
    brandName:
      typeof raw.brandName === 'string' && raw.brandName.trim()
        ? raw.brandName.trim().slice(0, 48)
        : base.brandName,
    slogan:
      typeof raw.slogan === 'string' && raw.slogan.trim()
        ? raw.slogan.trim().slice(0, 96)
        : base.slogan,
    logoUrl: isSafeClientMedia(raw.logoUrl) ? raw.logoUrl.trim() : '',
    customBackgroundUrl: isSafeClientMedia(raw.customBackgroundUrl)
      ? raw.customBackgroundUrl.trim()
      : '',
    modelPhotos:
      validPhotos.length > 0
        ? validPhotos.slice(0, 12)
        : styleId === 'personalizada'
          ? []
          : base.modelPhotos,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt
        : base.updatedAt,
  };
}
