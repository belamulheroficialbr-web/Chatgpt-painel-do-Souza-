import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
}: EmptyStateProps) {
  return (
    <div className="ps-surface rounded-2xl px-6 py-12 text-center flex flex-col items-center justify-center">
      <div className="w-14 h-14 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-center mb-4 shadow-[inset_0_1px_0_rgba(243,213,120,0.2)]">
        <Icon className="w-6 h-6 text-[#E6C567]" />
      </div>
      <h3 className="text-base font-semibold text-[#F4EFE6]">{title}</h3>
      <p className="text-sm text-[#A8A296] max-w-md mt-1.5 leading-relaxed">
        {description}
      </p>
      {(actionLabel || secondaryLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="ps-gold-button px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="ps-outline-button px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
