import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ServerEnvConfig {
  port: number;
  nodeEnv: string;
  appUrl: string;
  geminiApiKey: string;
  groqApiKey: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  adminUserId: string;
  adminDefaultEmail: string;
  adminLegacyPasscode: string;
}

export function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('://')) {
    return `https${trimmed}`;
  }
  if (!/^https?:\/\//i.test(trimmed) && trimmed.includes('.')) {
    return `https://${trimmed.replace(/^\/+/, '')}`;
  }
  return trimmed;
}

export function getServerEnv(): ServerEnvConfig {
  return {
    port: Number(process.env.PORT) || 3000,
    nodeEnv: (process.env.NODE_ENV || 'development').trim(),
    appUrl: (process.env.APP_URL || '').trim(),
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    groqApiKey: (process.env.GROQ_API_KEY || '').trim(),
    supabaseUrl: normalizeSupabaseUrl(process.env.VITE_SUPABASE_URL || ''),
    supabaseAnonKey: (process.env.VITE_SUPABASE_ANON_KEY || '').trim(),
    adminUserId: (process.env.ADMIN_USER_ID || '').trim(),
    adminDefaultEmail: (
      process.env.ADMIN_EMAIL || 'belamulheroficial.br@gmail.com'
    )
      .trim()
      .toLowerCase(),
    adminLegacyPasscode: (process.env.ADMIN_PASSCODE || '').trim(),
  };
}

export function getServerEnvStatus() {
  const env = getServerEnv();
  return {
    supabaseUrlConfigured: Boolean(env.supabaseUrl),
    supabaseAnonKeyConfigured: Boolean(env.supabaseAnonKey),
    supabaseConfigured: Boolean(env.supabaseUrl && env.supabaseAnonKey),
    adminUserIdConfigured: Boolean(env.adminUserId),
    geminiConfigured: Boolean(env.geminiApiKey),
    groqConfigured: Boolean(env.groqApiKey),
    appUrlConfigured: Boolean(env.appUrl),
  };
}

export function getPublicRuntimeConfig() {
  const env = getServerEnv();
  return {
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.supabaseAnonKey,
    supabaseConfigured: Boolean(env.supabaseUrl && env.supabaseAnonKey),
  };
}

let cachedServerSupabase: SupabaseClient | null = null;
let cachedKey = '';

export function getServerSupabaseClient(): SupabaseClient | null {
  const { supabaseUrl, supabaseAnonKey } = getServerEnv();
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const cacheSignature = `${supabaseUrl}|${supabaseAnonKey.slice(0, 8)}`;
  if (!cachedServerSupabase || cachedKey !== cacheSignature) {
    try {
      cachedServerSupabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      cachedKey = cacheSignature;
    } catch {
      return null;
    }
  }
  return cachedServerSupabase;
}
