export type CinematicIntroStyleId =
  | 'neon-futurista'
  | 'luxo-dourado'
  | 'rosa-glamour'
  | 'modelos-cinematograficos'
  | 'prata-cristal'
  | 'personalizada';

export type IntroTransitionStyle = 'fade' | 'zoom-blur' | 'curtain' | 'prism';

export interface IntroColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
}

export interface IntroPalettePreset {
  id: string;
  name: string;
  styleIds: CinematicIntroStyleId[];
  colors: IntroColors;
}

export interface IntroEffectsConfig {
  ribbons3d: boolean;
  particles: boolean;
  cameraMotion: boolean;
  reflections: boolean;
  intensity: number; // 40..100
}

export interface IntroModelPhoto {
  id: string;
  url: string;
  caption?: string;
}

export interface CinematicIntroConfig {
  enabled: boolean;
  published: boolean;
  styleId: CinematicIntroStyleId;
  paletteId: string;
  colors: IntroColors;
  effects: IntroEffectsConfig;
  transition: IntroTransitionStyle;
  durationSeconds: number; // 3..10
  sessionOnly: boolean;
  brandName: string;
  slogan: string;
  logoUrl: string;
  customBackgroundUrl: string;
  modelPhotos: IntroModelPhoto[];
  updatedAt: string;
}

export interface IntroStyleDefinition {
  id: CinematicIntroStyleId;
  name: string;
  tagline: string;
  description: string;
  defaultPaletteId: string;
  recommendedTransition: IntroTransitionStyle;
}
