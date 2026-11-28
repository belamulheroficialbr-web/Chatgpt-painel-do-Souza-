import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, SlidersHorizontal, X } from 'lucide-react';
import { useOverlayDismiss } from '../../hooks/useOverlayDismiss';

interface ChatCompactMenuProps {
  ariaLabel?: string;
  label?: string;
  title?: string;
  icon?: 'more' | 'sliders';
  activeDot?: boolean;
  align?: 'left' | 'right' | 'center';
  compact?: boolean;
  children: (close: () => void) => React.ReactNode;
}

export function ChatCompactMenu({
  ariaLabel = 'Abrir menu do chat',
  label,
  title = 'Opções, histórico e ferramentas',
  icon = 'more',
  activeDot = false,
  align = 'center',
  compact = false,
  children,
}: ChatCompactMenuProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({
    top: 80,
    left: 12,
    width: 320,
    maxHeight: 380,
  });

  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useOverlayDismiss({
    open,
    onDismiss: () => setOpen(false),
    containerRef: menuRef,
    ignoreRefs: [triggerRef],
  });

  const updatePosition = () => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vv = window.visualViewport;
    const vw = vv?.width || window.innerWidth;
    const vh = vv?.height || window.innerHeight;
    const offsetTop = vv?.offsetTop || 0;
    const offsetLeft = vv?.offsetLeft || 0;

    const width = Math.min(316, vw - 24);
    const spaceBelow = offsetTop + vh - rect.bottom - 16;
    const maxHeight = Math.max(
      220,
      Math.min(420, spaceBelow >= 220 ? spaceBelow : vh - 32)
    );
    const top =
      spaceBelow >= 240
        ? rect.bottom + 8
        : Math.max(
            offsetTop + 12,
            Math.min(rect.bottom + 8, offsetTop + vh - maxHeight - 12)
          );

    let left: number;
    if (vw < 640 || align === 'center') {
      left = offsetLeft + (vw - width) / 2;
    } else if (align === 'left') {
      left = rect.left;
    } else {
      left = rect.right - width;
    }

    left = Math.max(offsetLeft + 12, Math.min(left, offsetLeft + vw - width - 12));
    setMenuPos({ top, left, width, maxHeight });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    window.visualViewport?.addEventListener('resize', handleReposition);
    window.visualViewport?.addEventListener('scroll', handleReposition);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      window.visualViewport?.removeEventListener('resize', handleReposition);
      window.visualViewport?.removeEventListener('scroll', handleReposition);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align]);

  const Icon = icon === 'sliders' ? SlidersHorizontal : MoreVertical;
  const heightCls = compact ? 'min-h-[32px]' : 'min-h-[36px]';
  const widthCls = label ? 'px-2.5' : compact ? 'w-8' : 'w-9';

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={ariaLabel}
        title={title}
        className={`relative ${heightCls} ${widthCls} rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
          open
            ? 'bg-[#D4AF37]/18 border-[#D4AF37]/50 text-[#F8E49D]'
            : 'bg-[#111520] border-[#D4AF37]/25 text-[#E8DEC8] hover:border-[#D4AF37]/55 hover:text-[#F8E49D]'
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        {label && <span className="hidden sm:inline whitespace-nowrap">{label}</span>}
        {activeDot && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#D4AF37]"
          />
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              maxHeight: `${menuPos.maxHeight}px`,
            }}
            className="fixed overflow-y-auto rounded-2xl bg-[#10131C]/98 backdrop-blur-md border border-[#D4AF37]/30 shadow-[0_24px_60px_rgba(0,0,0,0.94)] p-2.5 z-[80] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 px-1.5 pb-1.5 border-b ps-hairline">
              <span className="text-[11px] font-semibold text-[#E6C567] truncate">
                {title}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar menu"
                className="p-1 rounded-lg text-[#8D877D] hover:text-[#F4EFE6]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {children(() => setOpen(false))}
          </div>,
          document.body
        )}
    </div>
  );
}
