import {
  PersistedThemePreferences,
  ThemeCustomization,
  ThemePresetDefinition,
} from '../types/theme';

export const DEFAULT_THEME_ID = 'premium-gold';

const BASE_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'premium-gold',
    name: 'Premium Gold',
    description: 'Preto profundo com ouro metálico e brilho cinematográfico.',
    swatches: ['#060709', '#D4AF37', '#F3D578'],
    config: {
      presetId: 'premium-gold',
      mode: 'dark',
      colors: {
        accent: '#D4AF37',
        accentBright: '#F3D578',
        accentDeep: '#9A7B2C',
        textPrimary: '#F4EFE6',
        textSecondary: '#A8A296',
      },
      background: {
        baseColor: '#060709',
        secondaryColor: '#0D1017',
        style: 'cinematic-3d',
      },
      cards: {
        cardColor: '#0D1017',
        opacity: 82,
        blur: 18,
        borderStyle: 'glow',
      },
      buttons: {
        style: 'metallic',
        radius: 12,
        textColor: '#090A0D',
      },
      effects3d: {
        wavesEnabled: true,
        particlesEnabled: true,
        reflectionsEnabled: true,
        intensity: 85,
      },
      animations: {
        enabled: true,
        speed: 'normal',
      },
    },
  },
  {
    id: 'roxo-elegance',
    name: 'Roxo Elegance',
    description: 'Obsidiana violácea com reflexos ametista e acabamento acetinado.',
    swatches: ['#090512', '#A855F7', '#E9D5FF'],
    config: {
      presetId: 'roxo-elegance',
      mode: 'dark',
      colors: {
        accent: '#A855F7',
        accentBright: '#E9D5FF',
        accentDeep: '#6B21A8',
        textPrimary: '#F5F0FF',
        textSecondary: '#B8ACC9',
      },
      background: {
        baseColor: '#080510',
        secondaryColor: '#130A22',
        style: 'cinematic-3d',
      },
      cards: {
        cardColor: '#120B20',
        opacity: 80,
        blur: 18,
        borderStyle: 'glow',
      },
      buttons: {
        style: 'metallic',
        radius: 14,
        textColor: '#FFFFFF',
      },
      effects3d: {
        wavesEnabled: true,
        particlesEnabled: true,
        reflectionsEnabled: true,
        intensity: 85,
      },
      animations: {
        enabled: true,
        speed: 'normal',
      },
    },
  },
  {
    id: 'blue-ocean',
    name: 'Blue Ocean',
    description: 'Azul abissal profundo com ondas safira e luz cristalina.',
    swatches: ['#050A14', '#38BDF8', '#BAE6FD'],
    config: {
      presetId: 'blue-ocean',
      mode: 'dark',
      colors: {
        accent: '#38BDF8',
        accentBright: '#BAE6FD',
        accentDeep: '#0369A1',
        textPrimary: '#EEF6FF',
        textSecondary: '#9CB2C9',
      },
      background: {
        baseColor: '#050912',
        secondaryColor: '#0A172B',
        style: 'cinematic-3d',
      },
      cards: {
        cardColor: '#0A1526',
        opacity: 80,
        blur: 18,
        borderStyle: 'glow',
      },
      buttons: {
        style: 'metallic',
        radius: 12,
        textColor: '#041320',
      },
      effects3d: {
        wavesEnabled: true,
        particlesEnabled: true,
        reflectionsEnabled: true,
        intensity: 85,
      },
      animations: {
        enabled: true,
        speed: 'normal',
      },
    },
  },
  {
    id: 'clean-nature',
    name: 'Clean Nature',
    description: 'Verde floresta noturno com esmeralda luminosa e serenidade.',
    swatches: ['#050D09', '#10B981', '#A7F3D0'],
    config: {
      presetId: 'clean-nature',
      mode: 'dark',
      colors: {
        accent: '#10B981',
        accentBright: '#A7F3D0',
        accentDeep: '#047857',
        textPrimary: '#EFF8F3',
        textSecondary: '#9AB8A9',
      },
      background: {
        baseColor: '#050C08',
        secondaryColor: '#0B1C14',
        style: 'cinematic-3d',
      },
      cards: {
        cardColor: '#0A1912',
        opacity: 80,
        blur: 16,
        borderStyle: 'subtle',
      },
      buttons: {
        style: 'metallic',
        radius: 12,
        textColor: '#031A11',
      },
      effects3d: {
        wavesEnabled: true,
        particlesEnabled: true,
        reflectionsEnabled: true,
        intensity: 80,
      },
      animations: {
        enabled: true,
        speed: 'slow',
      },
    },
  },
  {
    id: 'claro',
    name: 'Claro',
    description: 'Marfim luminoso com cartões translúcidos e detalhes em ouro.',
    swatches: ['#F6F4EE', '#B8860B', '#1C1917'],
    config: {
      presetId: 'claro',
      mode: 'light',
      colors: {
        accent: '#B8860B',
        accentBright: '#D4AF37',
        accentDeep: '#7C5806',
        textPrimary: '#1C1917',
        textSecondary: '#57534E',
      },
      background: {
        baseColor: '#F6F4EE',
        secondaryColor: '#EBE5D8',
        style: 'cinematic-3d',
      },
      cards: {
        cardColor: '#FFFFFF',
        opacity: 88,
        blur: 16,
        borderStyle: 'crisp',
      },
      buttons: {
        style: 'solid',
        radius: 12,
        textColor: '#FFFFFF',
      },
      effects3d: {
        wavesEnabled: true,
        particlesEnabled: true,
        reflectionsEnabled: true,
        intensity: 70,
      },
      animations: {
        enabled: true,
        speed: 'normal',
      },
    },
  },
];

// Extensible registry: future themes can be added declaratively or via registerThemePreset()
export const THEME_PRESETS: ThemePresetDefinition[] = [...BASE_PRESETS];

export function registerThemePreset(preset: ThemePresetDefinition): void {
  const existingIdx = THEME_PRESETS.findIndex((p) => p.id === preset.id);
  if (existingIdx >= 0) {
    THEME_PRESETS[existingIdx] = preset;
  } else {
    THEME_PRESETS.push(preset);
  }
}

export function getThemePresetById(id: string): ThemePresetDefinition {
  return (
    THEME_PRESETS.find((p) => p.id === id) ??
    THEME_PRESETS[0]
  );
}

export function cloneThemeConfig(config: ThemeCustomization): ThemeCustomization {
  return {
    presetId: config.presetId,
    mode: config.mode,
    colors: { ...config.colors },
    background: { ...config.background },
    cards: { ...config.cards },
    buttons: { ...config.buttons },
    effects3d: { ...config.effects3d },
    animations: { ...config.animations },
  };
}

export function createDefaultThemePreferences(): PersistedThemePreferences {
  const defaultCfg = getThemePresetById(DEFAULT_THEME_ID).config;
  return {
    version: 1,
    scopeMode: 'independent',
    globalConfig: cloneThemeConfig(defaultCfg),
    profiles: {
      admin: cloneThemeConfig(defaultCfg),
      cliente: cloneThemeConfig(defaultCfg),
      profissional: cloneThemeConfig(defaultCfg),
    },
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeThemeConfig(
  raw: Partial<ThemeCustomization> | undefined | null
): ThemeCustomization {
  const fallback = getThemePresetById(raw?.presetId || DEFAULT_THEME_ID).config;
  if (!raw || typeof raw !== 'object') {
    return cloneThemeConfig(fallback);
  }

  return {
    presetId: typeof raw.presetId === 'string' ? raw.presetId : fallback.presetId,
    mode: raw.mode === 'light' || raw.mode === 'dark' ? raw.mode : fallback.mode,
    colors: {
      accent: isValidHex(raw.colors?.accent) ? raw.colors!.accent : fallback.colors.accent,
      accentBright: isValidHex(raw.colors?.accentBright)
        ? raw.colors!.accentBright
        : fallback.colors.accentBright,
      accentDeep: isValidHex(raw.colors?.accentDeep)
        ? raw.colors!.accentDeep
        : fallback.colors.accentDeep,
      textPrimary: isValidHex(raw.colors?.textPrimary)
        ? raw.colors!.textPrimary
        : fallback.colors.textPrimary,
      textSecondary: isValidHex(raw.colors?.textSecondary)
        ? raw.colors!.textSecondary
        : fallback.colors.textSecondary,
    },
    background: {
      baseColor: isValidHex(raw.background?.baseColor)
        ? raw.background!.baseColor
        : fallback.background.baseColor,
      secondaryColor: isValidHex(raw.background?.secondaryColor)
        ? raw.background!.secondaryColor
        : fallback.background.secondaryColor,
      style:
        raw.background?.style === 'solid' ||
        raw.background?.style === 'gradient' ||
        raw.background?.style === 'cinematic-3d'
          ? raw.background.style
          : fallback.background.style,
    },
    cards: {
      cardColor: isValidHex(raw.cards?.cardColor)
        ? raw.cards!.cardColor
        : fallback.cards.cardColor,
      opacity: clampNum(raw.cards?.opacity, 45, 100, fallback.cards.opacity),
      blur: clampNum(raw.cards?.blur, 0, 24, fallback.cards.blur),
      borderStyle:
        raw.cards?.borderStyle === 'glow' ||
        raw.cards?.borderStyle === 'subtle' ||
        raw.cards?.borderStyle === 'crisp'
          ? raw.cards.borderStyle
          : fallback.cards.borderStyle,
    },
    buttons: {
      style:
        raw.buttons?.style === 'metallic' ||
        raw.buttons?.style === 'solid' ||
        raw.buttons?.style === 'outline-glow'
          ? raw.buttons.style
          : fallback.buttons.style,
      radius: clampNum(raw.buttons?.radius, 6, 24, fallback.buttons.radius),
      textColor: isValidHex(raw.buttons?.textColor)
        ? raw.buttons!.textColor
        : fallback.buttons.textColor,
    },
    effects3d: {
      wavesEnabled:
        typeof raw.effects3d?.wavesEnabled === 'boolean'
          ? raw.effects3d.wavesEnabled
          : fallback.effects3d.wavesEnabled,
      particlesEnabled:
        typeof raw.effects3d?.particlesEnabled === 'boolean'
          ? raw.effects3d.particlesEnabled
          : fallback.effects3d.particlesEnabled,
      reflectionsEnabled:
        typeof raw.effects3d?.reflectionsEnabled === 'boolean'
          ? raw.effects3d.reflectionsEnabled
          : fallback.effects3d.reflectionsEnabled,
      intensity: clampNum(
        raw.effects3d?.intensity,
        0,
        100,
        fallback.effects3d.intensity
      ),
    },
    animations: {
      enabled:
        typeof raw.animations?.enabled === 'boolean'
          ? raw.animations.enabled
          : fallback.animations.enabled,
      speed:
        raw.animations?.speed === 'slow' ||
        raw.animations?.speed === 'normal' ||
        raw.animations?.speed === 'dynamic'
          ? raw.animations.speed
          : fallback.animations.speed,
    },
  };
}

export function isValidHex(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = isValidHex(hex) ? hex.replace('#', '') : 'D4AF37';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

export function hexRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}
