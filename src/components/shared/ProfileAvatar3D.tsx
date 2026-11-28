import React, { useEffect, useState } from 'react';
import { AuthRole } from '../../store/useAuth';
import { getInitials, resolveAvatarUrl } from '../../utils/avatar';

interface ProfileAvatar3DProps {
  src?: string | null;
  name?: string | null;
  role?: AuthRole;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'rounded';
  status?: 'online' | 'busy' | 'offline' | 'none';
  fallbackUrl?: string;
  accentColor?: string;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<ProfileAvatar3DProps['size']>, string> = {
  xs: 'w-8 h-8 text-[10px]',
  sm: 'w-10 h-10 text-xs',
  md: 'w-11 h-11 text-xs',
  lg: 'w-14 h-14 text-sm',
  xl: 'w-20 h-20 text-lg',
};

const STATUS_DOT_MAP: Record<Exclude<NonNullable<ProfileAvatar3DProps['status']>, 'none'>, string> = {
  online: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]',
  busy: 'bg-[#E6C567] shadow-[0_0_8px_rgba(230,197,103,0.75)]',
  offline: 'bg-[#6E6A63]',
};

/**
 * Reusable 3D metallic-gold framed identity avatar.
 * Automatically syncs with the user's registered photo or preserves the default avatar/initials.
 */
export function ProfileAvatar3D({
  src,
  name,
  role = 'cliente',
  size = 'sm',
  shape = 'rounded',
  status = 'none',
  fallbackUrl,
  accentColor = '#D4AF37',
  className = '',
}: ProfileAvatar3DProps) {
  const resolved = resolveAvatarUrl(src, role) || fallbackUrl || '';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolved]);

  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-xl';
  const sizeClass = SIZE_MAP[size];
  const initials = getInitials(name, role === 'admin' ? 'PS' : 'BM');

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${sizeClass} ${shapeClass} ${className}`}
      style={{
        background: `linear-gradient(145deg, ${accentColor}55 0%, #141720 48%, ${accentColor}30 100%)`,
        padding: '1.5px',
        boxShadow: `0 8px 20px -8px ${accentColor}66, inset 0 1px 0 rgba(255,245,210,0.28)`,
      }}
    >
      <div
        className={`w-full h-full ${shapeClass} overflow-hidden bg-gradient-to-br from-[#151923] via-[#0B0D13] to-[#060709] flex items-center justify-center relative`}
      >
        {resolved && !imgFailed ? (
          <img
            src={resolved}
            alt={name || 'Avatar de perfil'}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span
            className="font-display font-bold tracking-tight text-[#F3D578]"
            aria-label={name || 'Avatar padrão'}
          >
            {initials}
          </span>
        )}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.06] to-white/[0.16]"
        />
      </div>

      {status !== 'none' && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#080A0E] ${STATUS_DOT_MAP[status]}`}
        />
      )}
    </div>
  );
}
