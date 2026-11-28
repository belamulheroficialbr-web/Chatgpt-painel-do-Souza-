import { AuthRole } from '../store/useAuth';
import { BELA_MULHER_ASSETS } from '../config/belaMulher';

export const DEFAULT_ROLE_AVATARS: Record<AuthRole, string> = {
  admin: '/src/assets/images/avatar_souza_1795465996556.jpg',
  cliente: BELA_MULHER_ASSETS.clienteHeroBanner,
  profissional: BELA_MULHER_ASSETS.profissionalHeroBanner,
};

export function getInitials(name?: string | null, fallback = 'BM'): string {
  const clean = (name || '').trim();
  if (!clean) return fallback;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function isCustomAvatarUrl(url?: string | null): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  return true;
}

/**
 * Resolves the canonical avatar URL from the single source of truth.
 * Keeps role default avatar when the user has not registered a custom photo.
 */
export function resolveAvatarUrl(
  avatarUrl?: string | null,
  role: AuthRole = 'cliente',
  options?: { allowRoleDefault?: boolean }
): string {
  const clean = (avatarUrl || '').trim();
  if (clean) return clean;
  if (options?.allowRoleDefault === false) return '';
  if (role === 'admin') return DEFAULT_ROLE_AVATARS.admin;
  return '';
}

export function resolveAdminEmblemUrl(avatarUrl?: string | null): string {
  const clean = (avatarUrl || '').trim();
  if (clean) return clean;
  return '/src/assets/images/ps_logo_emblem_1795465994967.jpg';
}
