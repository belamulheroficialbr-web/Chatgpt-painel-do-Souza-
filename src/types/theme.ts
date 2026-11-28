export type ThemeTargetProfile = 'admin' | 'cliente' | 'profissional';

export type ThemeScopeMode = 'global' | 'independent';

export type ThemeBrightnessMode = 'dark' | 'light';

export type BackgroundStyle = 'cinematic-3d' | 'gradient' | 'solid';

export type CardBorderStyle = 'glow' | 'subtle' | 'crisp';

export type ButtonStyle = 'metallic' | 'solid' | 'outline-glow';

export type AnimationSpeed = 'slow' | 'normal' | 'dynamic';

export interface ThemeCustomization {
  presetId: string;
  mode: ThemeBrightnessMode;
  colors: {
    accent: string;
    accentBright: string;
    accentDeep: string;
    textPrimary: string;
    textSecondary: string;
  };
  background: {
    baseColor: string;
    secondaryColor: string;
    style: BackgroundStyle;
  };
  cards: {
    cardColor: string;
    opacity: number; // 45..100
    blur: number; // 0..24
    borderStyle: CardBorderStyle;
  };
  buttons: {
    style: ButtonStyle;
    radius: number; // 8..24
    textColor: string;
  };
  effects3d: {
    wavesEnabled: boolean;
    particlesEnabled: boolean;
    reflectionsEnabled: boolean;
    intensity: number; // 0..100
  };
  animations: {
    enabled: boolean;
    speed: AnimationSpeed;
  };
}

export interface ThemePresetDefinition {
  id: string;
  name: string;
  description: string;
  swatches: [string, string, string];
  config: ThemeCustomization;
}

export interface PersistedThemePreferences {
  version: 1;
  scopeMode: ThemeScopeMode;
  globalConfig: ThemeCustomization;
  profiles: Record<ThemeTargetProfile, ThemeCustomization>;
  updatedAt: string;
}
