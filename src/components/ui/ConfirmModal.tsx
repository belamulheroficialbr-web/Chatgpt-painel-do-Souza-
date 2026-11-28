import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  danger = false,
  busy = false,
}: ConfirmModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="md" busy={busy}>
      <div className="space-y-5">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              danger
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                : 'bg-[#D4AF37]/10 border-[#D4AF37]/30 text-[#E6C567]'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-sm text-[#D5CFC4] leading-relaxed">{description}</p>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t ps-hairline">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="ps-outline-button min-h-[44px] px-4 py-2 rounded-xl text-sm"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={
              danger
                ? 'min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white transition-all disabled:opacity-50'
                : 'ps-gold-button min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold'
            }
          >
            {busy ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
