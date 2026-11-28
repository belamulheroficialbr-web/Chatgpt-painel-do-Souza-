import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface PublicRuntimeConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseConfigured: boolean;
}

let supabaseInstance: SupabaseClient | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;

function normalizeSupabaseUrl(rawUrl: string): string {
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

function createClientFromKeys(url: string, anonKey: string): SupabaseClient | null {
  const cleanUrl = normalizeSupabaseUrl(url);
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey) return null;
  if (!supabaseInstance) {
    try {
      supabaseInstance = createClient(cleanUrl, cleanKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      });
    } catch {
      return null;
    }
  }
  return supabaseInstance;
}

// Immediate initialization from Vite build/dev environment variables
const envUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const envAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
if (envUrl && envAnonKey) {
  createClientFromKeys(envUrl, envAnonKey);
}

export function getSupabaseClient(): SupabaseClient | null {
  return supabaseInstance;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseInstance);
}

/**
 * Ensures Supabase is initialized even in production builds where Secrets
 * are injected only into the Node server runtime (not at static bundle build time).
 */
export async function ensureSupabaseClient(): Promise<SupabaseClient | null> {
  if (supabaseInstance) return supabaseInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch('/api/config/public', { credentials: 'include' });
      if (!res.ok) return null;
      const cfg = (await res.json()) as PublicRuntimeConfig;
      if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
        return createClientFromKeys(cfg.supabaseUrl, cfg.supabaseAnonKey);
      }
      return null;
    } catch {
      return null;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}
