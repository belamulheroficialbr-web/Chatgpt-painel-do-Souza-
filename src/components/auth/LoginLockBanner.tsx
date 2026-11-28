import React from 'react';
import { Clock, ShieldAlert } from 'lucide-react';

interface LoginLockBannerProps {
  isLocked: boolean;
  formattedCountdown: string;
  lockLevel: number;
  error?: string;
  attemptsRemaining?: number;
}

export function LoginLockBanner({
  isLocked,
  formattedCountdown,
  lockLevel,
  error,
  attemptsRemaining,
}: LoginLockBannerProps) {
  if (isLocked) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="px-4 py-3.5 rounded-xl bg-amber-500/10 border border-[#D4AF37]/45 text-xs space-y-2 shadow-[0_0_24px_rgba(212,175,55,0.12)]"
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#F3D578] shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1 min-w-0">
            <p className="font-semibold text-[#FFF0BE] leading-snug">
              Acesso temporariamente bloqueado por tentativas incorretas
            </p>
            <p className="text-[#D5CFC4] leading-relaxed">
              Por segurança, novas tentativas ficam bloqueadas até o término do temporizador
              {lockLevel > 1 ? ` (nível ${lockLevel} de proteção progressiva)` : ''}.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-[#D4AF37]/20">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#A8A296]">
            <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Liberação automática em</span>
          </span>
          <span className="font-mono text-sm font-bold tracking-wider text-[#F3D578] tabular-nums px-2.5 py-0.5 rounded-md bg-black/50 border border-[#D4AF37]/35">
            {formattedCountdown}
          </span>
        </div>
      </div>
    );
  }

  if (!error) return null;

  return (
    <div
      role="alert"
      className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 space-y-1"
    >
      <p>{error}</p>
      {typeof attemptsRemaining === 'number' &&
        attemptsRemaining > 0 &&
        attemptsRemaining < 3 && (
          <p className="text-[11px] text-amber-300/90">
            {attemptsRemaining === 1
              ? 'Resta 1 tentativa antes do bloqueio temporário.'
              : `Restam ${attemptsRemaining} tentativas antes do bloqueio temporário.`}
          </p>
        )}
    </div>
  );
}
