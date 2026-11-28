import React from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

export interface UploadStatusState {
  status: 'idle' | 'uploading' | 'success' | 'error';
  progress: number;
  message?: string;
}

export const INITIAL_UPLOAD_STATUS: UploadStatusState = {
  status: 'idle',
  progress: 0,
};

export function UploadStatusBanner({
  state,
  className = '',
}: {
  state: UploadStatusState;
  className?: string;
}) {
  if (state.status === 'idle') return null;

  if (state.status === 'uploading') {
    const pct = Math.max(0, Math.min(100, Math.round(state.progress)));
    return (
      <div
        className={`rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-2.5 space-y-1.5 ${className}`}
      >
        <div className="flex items-center justify-between gap-2 text-xs text-[#F8E49D]">
          <span className="inline-flex items-center gap-2 font-medium truncate">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="truncate">
              {state.message || 'Enviando arquivo para o Supabase Storage...'}
            </span>
          </span>
          <span className="font-mono tabular-nums shrink-0">{pct}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#9A7422] via-[#D4AF37] to-[#F8E49D] transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  if (state.status === 'success') {
    return (
      <div
        className={`rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300 flex items-center gap-2 ${className}`}
      >
        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
        <span>{state.message || 'Arquivo enviado com sucesso.'}</span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300 flex items-start gap-2 ${className}`}
    >
      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
      <span>{state.message || 'Não foi possível concluir o envio do arquivo.'}</span>
    </div>
  );
}
