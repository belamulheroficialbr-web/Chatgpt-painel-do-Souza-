import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { isTopOverlay, registerOverlayTop } from '../../hooks/useOverlayDismiss';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'md' | 'lg' | 'xl';
  busy?: boolean;
  isDirty?: boolean;
  preventOutsideClose?: boolean;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  busy = false,
  isDirty = false,
  preventOutsideClose = false,
  children,
}: ModalProps) {
  const modalId = useId();
  const [discardWarn, setDiscardWarn] = useState(false);
  const pointerDownOnBackdropRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setDiscardWarn(false);
      pointerDownOnBackdropRef.current = false;
      return;
    }
    const unregister = registerOverlayTop(modalId);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (!isTopOverlay(modalId)) return;
      if (busy) return;
      e.stopPropagation();
      if (preventOutsideClose || isDirty) {
        setDiscardWarn(true);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      unregister();
      window.removeEventListener('keydown', handleKey, true);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose, busy, isDirty, preventOutsideClose, modalId]);

  if (!open) return null;

  const widthClass =
    size === 'xl' ? 'max-w-4xl' : size === 'lg' ? 'max-w-2xl' : 'max-w-lg';

  const handleBackdropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownOnBackdropRef.current = e.target === e.currentTarget;
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !pointerDownOnBackdropRef.current) return;
    pointerDownOnBackdropRef.current = false;
    if (busy) return;
    if (preventOutsideClose || isDirty) {
      setDiscardWarn(true);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onPointerDown={handleBackdropPointerDown}
      onClick={handleBackdropClick}
    >
      <div
        className={`w-full ${widthClass} ps-surface rounded-2xl overflow-hidden max-h-[90vh] flex flex-col`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 border-b ps-hairline">
          <div className="min-w-0">
            <h2 id="modal-title" className="text-base sm:text-lg font-semibold text-[#F4EFE6]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs sm:text-sm text-[#A8A296] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/5 transition-colors shrink-0 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {discardWarn && (
          <div className="px-5 sm:px-6 py-2.5 bg-[#1A150B] border-b border-[#D4AF37]/30 flex flex-wrap items-center justify-between gap-2 text-xs text-[#F3D578]">
            <span>Há alterações não salvas. Deseja descartar e fechar?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDiscardWarn(false)}
                className="px-2.5 py-1 rounded-lg ps-outline-button text-xs"
              >
                Continuar editando
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscardWarn(false);
                  onClose();
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-medium"
              >
                Descartar e fechar
              </button>
            </div>
          </div>
        )}

        <div className="p-5 sm:p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
