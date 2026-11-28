import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ServerDatabase, ServerSession } from './db.ts';
import { writeDb } from './db.ts';
import { getServerEnv } from './env.ts';

export const SALON_MEDIA_BUCKET = 'salon-media';
export const USER_UPLOADS_BUCKET = 'user-uploads';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const ALLOWED_VIDEO_MIMES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

export interface MediaValidationResult {
  ok: boolean;
  error?: string;
  mediaType?: 'image' | 'video';
  contentType?: string;
  ext?: string;
}

function matchesMagicBytes(buf: Buffer, contentType: string): boolean {
  if (buf.length < 12) return false;
  if (contentType === 'image/jpeg' || contentType === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (contentType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (contentType === 'image/gif') {
    const hdr = buf.subarray(0, 6).toString('ascii');
    return hdr === 'GIF87a' || hdr === 'GIF89a';
  }
  if (contentType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (contentType === 'video/mp4' || contentType === 'video/quicktime') {
    return buf.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (contentType === 'video/webm') {
    return (
      buf[0] === 0x1a &&
      buf[1] === 0x45 &&
      buf[2] === 0xdf &&
      buf[3] === 0xa3
    );
  }
  return false;
}

export function validateMediaUpload(
  buf: Buffer,
  rawMimeType: string,
  allowVideo: boolean
): MediaValidationResult {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return { ok: false, error: 'O arquivo enviado está vazio.' };
  }

  const cleanMime = String(rawMimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (ALLOWED_IMAGE_MIMES[cleanMime]) {
    if (buf.length > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        error: 'A imagem excede o limite máximo de 10 MB.',
      };
    }
    if (!matchesMagicBytes(buf, cleanMime)) {
      return {
        ok: false,
        error: 'O conteúdo do arquivo não corresponde a uma imagem válida (JPG, PNG, WebP ou GIF).',
      };
    }
    return {
      ok: true,
      mediaType: 'image',
      contentType: cleanMime === 'image/jpg' ? 'image/jpeg' : cleanMime,
      ext: ALLOWED_IMAGE_MIMES[cleanMime],
    };
  }

  if (allowVideo && ALLOWED_VIDEO_MIMES[cleanMime]) {
    if (buf.length > MAX_VIDEO_BYTES) {
      return {
        ok: false,
        error: 'O vídeo excede o limite máximo de 50 MB.',
      };
    }
    if (!matchesMagicBytes(buf, cleanMime)) {
      return {
        ok: false,
        error: 'O conteúdo do arquivo não corresponde a um vídeo válido (MP4, WebM ou MOV).',
      };
    }
    return {
      ok: true,
      mediaType: 'video',
      contentType: cleanMime,
      ext: ALLOWED_VIDEO_MIMES[cleanMime],
    };
  }

  return {
    ok: false,
    error: allowVideo
      ? 'Tipo de arquivo não permitido. Use imagens (JPG, PNG, WebP, GIF) ou vídeos (MP4, WebM, MOV).'
      : 'Tipo de arquivo não permitido. Use apenas imagens (JPG, PNG, WebP ou GIF).',
  };
}

export function sanitizeFolderSegment(rawFolder: string, fallback: string): string {
  const cleaned = String(rawFolder || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned || fallback;
}

export function sanitizeFileName(rawName: string, ext: string): string {
  const decoded = (() => {
    try {
      return decodeURIComponent(rawName || '');
    } catch {
      return rawName || '';
    }
  })();
  const base = decoded
    .replace(/\.[^/.]+$/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return `${stamp}-${base || 'arquivo'}.${ext}`;
}

export function sanitizeRelativeStoragePath(rawPath: string): string | null {
  const normalized = String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!normalized) return null;
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (part === '.' || part === '..' || !/^[a-zA-Z0-9._-]+$/.test(part)) {
      return null;
    }
  }
  return parts.join('/');
}

export function createUserScopedSupabaseClient(
  accessToken: string
): SupabaseClient | null {
  const { supabaseUrl, supabaseAnonKey } = getServerEnv();
  if (!supabaseUrl || !supabaseAnonKey || !accessToken) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function getSessionSupabaseContext(
  db: ServerDatabase,
  session: ServerSession
): Promise<{
  supabase: SupabaseClient | null;
  supabaseUserId: string | null;
  error?: string;
}> {
  const env = getServerEnv();
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    return {
      supabase: null,
      supabaseUserId: null,
      error: 'Configuração do Supabase não encontrada no servidor.',
    };
  }

  let accessToken = session.supabaseAccessToken || '';
  let refreshToken = session.supabaseRefreshToken || '';
  let expiresAt = session.supabaseExpiresAt || 0;
  let supabaseUserId = session.supabaseUserId || '';

  const nowSec = Math.floor(Date.now() / 1000);
  if (accessToken && expiresAt && expiresAt - nowSec < 60 && refreshToken) {
    try {
      const authClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      const { data, error } = await authClient.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (!error && data.session) {
        accessToken = data.session.access_token;
        refreshToken = data.session.refresh_token;
        expiresAt = data.session.expires_at || nowSec + 3600;
        supabaseUserId = data.user?.id || supabaseUserId;
        session.supabaseAccessToken = accessToken;
        session.supabaseRefreshToken = refreshToken;
        session.supabaseExpiresAt = expiresAt;
        session.supabaseUserId = supabaseUserId;
        writeDb(db);
      }
    } catch {
      // Keep existing token; Supabase will reject if expired
    }
  }

  if (!accessToken || !supabaseUserId) {
    return {
      supabase: null,
      supabaseUserId: null,
      error:
        session.supabaseAuthNotice ||
        'Sessão Supabase Auth não está ativa para este usuário. Entre novamente com suas credenciais confirmadas para habilitar o armazenamento.',
    };
  }

  return {
    supabase: createUserScopedSupabaseClient(accessToken),
    supabaseUserId,
  };
}

export function extractBucketPathFromUrl(
  url: string,
  bucket: 'salon-media' | 'user-uploads'
): string | null {
  const trimmed = String(url || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const marker =
      bucket === SALON_MEDIA_BUCKET
        ? `/storage/v1/object/public/${SALON_MEDIA_BUCKET}/`
        : `/storage/v1/object/sign/${USER_UPLOADS_BUCKET}/`;
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    const rawPath = decodeURIComponent(parsed.pathname.slice(idx + marker.length));
    return sanitizeRelativeStoragePath(rawPath);
  } catch {
    return null;
  }
}

function isSignedUrlExpiringSoon(url: string): boolean {
  try {
    const parsed = new URL(url);
    const token = parsed.searchParams.get('token');
    if (!token) return true;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    const nowSec = Math.floor(Date.now() / 1000);
    return payload.exp - nowSec < 3600;
  } catch {
    return false;
  }
}

export async function refreshSignedMediaUrlIfNeeded(
  supabase: SupabaseClient,
  supabaseUserId: string,
  url: string
): Promise<string> {
  const objectPath = extractBucketPathFromUrl(url, USER_UPLOADS_BUCKET);
  if (!objectPath) return url;
  if (!objectPath.startsWith(`${supabaseUserId}/`)) return url;
  if (!isSignedUrlExpiringSoon(url)) return url;

  const { data, error } = await supabase.storage
    .from(USER_UPLOADS_BUCKET)
    .createSignedUrl(objectPath, 60 * 60 * 24 * 7);
  if (error || !data?.signedUrl) return url;
  return data.signedUrl;
}
