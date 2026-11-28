import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Smile, X } from 'lucide-react';
import {
  EMOJI_CATEGORIES,
  EmojiCategoryId,
  loadRecentEmojis,
  normalizeSearchText,
  recordRecentEmoji,
  UNICODE_EMOJI_CATALOG,
} from '../../data/unicodeEmojis';
import { useOverlayDismiss } from '../../hooks/useOverlayDismiss';

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  disabled?: boolean;
  buttonClassName?: string;
}

export function EmojiPickerPopover({
  onSelect,
  disabled = false,
  buttonClassName = '',
}: EmojiPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [activeCat, setActiveCat] = useState<EmojiCategoryId>('rostos');
  const [searchQuery, setSearchQuery] = useState('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() =>
    loadRecentEmojis()
  );
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({
    top: 160,
    left: 16,
    width: 312,
    maxHeight: 296,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useOverlayDismiss({
    open,
    onDismiss: () => setOpen(false),
    containerRef: popoverRef,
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

    const width = Math.min(312, vw - 24);
    const maxHeight = Math.min(300, Math.max(210, vh - 24));
    const spaceAbove = rect.top - offsetTop - 10;
    const spaceBelow = offsetTop + vh - rect.bottom - 10;

    let top: number;
    if (spaceAbove >= Math.min(maxHeight, 240) || spaceAbove >= spaceBelow) {
      top = Math.max(offsetTop + 10, rect.top - maxHeight - 8);
    } else {
      top = Math.min(
        offsetTop + vh - maxHeight - 10,
        Math.max(offsetTop + 10, rect.bottom + 8)
      );
    }

    const left = Math.max(
      offsetLeft + 12,
      Math.min(rect.left, offsetLeft + vw - width - 12)
    );
    setPos({ top, left, width, maxHeight });
  };

  useLayoutEffect(() => {
    if (!open) return;
    setRecentEmojis(loadRecentEmojis());
    updatePosition();
  }, [open]);

  useEffect(() => {
    if (!open) {
      setSearchQuery('');
      return;
    }
    const onResize = () => updatePosition();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    window.visualViewport?.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('scroll', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('scroll', onResize);
    };
  }, [open]);

  const normalizedQuery = normalizeSearchText(searchQuery);

  const displayedEmojis = useMemo(() => {
    if (normalizedQuery) {
      return UNICODE_EMOJI_CATALOG.filter((entry) =>
        normalizeSearchText(entry.keywords).includes(normalizedQuery)
      ).map((entry) => ({
        emoji: entry.emoji,
        title: entry.name,
      }));
    }

    if (activeCat === 'recentes') {
      return recentEmojis.map((emoji) => {
        const meta = UNICODE_EMOJI_CATALOG.find((e) => e.emoji === emoji);
        return {
          emoji,
          title: meta?.name || 'Emoji recente',
        };
      });
    }

    return UNICODE_EMOJI_CATALOG.filter((e) => e.category === activeCat).map(
      (entry) => ({
        emoji: entry.emoji,
        title: entry.name,
      })
    );
  }, [activeCat, normalizedQuery, recentEmojis]);

  const activeCategoryLabel = normalizedQuery
    ? `Resultados (${displayedEmojis.length})`
    : EMOJI_CATEGORIES.find((c) => c.id === activeCat)?.label || 'Emojis';

  const handlePickEmoji = (emoji: string) => {
    const updated = recordRecentEmoji(emoji);
    setRecentEmojis(updated);
    onSelect(emoji);
  };

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Abrir seletor de emojis"
        title="Emojis"
        className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors shrink-0 disabled:opacity-45 ${
          open
            ? 'bg-[#D4AF37]/20 text-[#F8E49D]'
            : 'text-[#E6C567] hover:bg-white/[0.06]'
        } ${buttonClassName}`}
      >
        <Smile className="w-[18px] h-[18px]" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Seletor de emojis"
            style={{
              top: `${pos.top}px`,
              left: `${pos.left}px`,
              width: `${pos.width}px`,
              maxHeight: `${pos.maxHeight}px`,
            }}
            className="fixed z-[80] flex flex-col rounded-2xl border border-[#D4AF37]/34 bg-[#11141C]/98 backdrop-blur-xl shadow-[0_22px_55px_rgba(0,0,0,0.88)] p-2.5 gap-2 overflow-hidden"
          >
            {/* Top Search & Close Bar */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#8D877D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pesquisar emoji..."
                  aria-label="Pesquisar emoji"
                  className="w-full rounded-xl bg-[#090B10] border border-[#D4AF37]/25 focus:border-[#D4AF37]/65 pl-8 pr-7 py-1.5 text-xs text-[#F4EFE6] placeholder:text-[#7D7567] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Limpar pesquisa de emoji"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8D877D] hover:text-[#F4EFE6]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar seletor de emojis"
                title="Fechar"
                className="w-8 h-8 rounded-xl inline-flex items-center justify-center text-[#A8A296] hover:text-[#F4EFE6] hover:bg-white/[0.06] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 9 Category Tabs */}
            {!normalizedQuery && (
              <div
                role="tablist"
                aria-label="Categorias de emojis"
                className="flex items-center gap-0.5 overflow-x-auto pb-1 border-b border-[#D4AF37]/15 shrink-0"
              >
                {EMOJI_CATEGORIES.map((cat) => {
                  const active = activeCat === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      title={cat.label}
                      aria-label={cat.label}
                      onClick={() => setActiveCat(cat.id)}
                      className={`min-w-[30px] h-7 px-1.5 rounded-lg text-sm inline-flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-[#D4AF37]/22 ring-1 ring-[#D4AF37]/45'
                          : 'opacity-75 hover:opacity-100 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{cat.icon}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Active Category / Search Status Label */}
            <div className="flex items-center justify-between px-0.5 text-[10px] font-medium uppercase tracking-wider text-[#A8A296] shrink-0">
              <span>{activeCategoryLabel}</span>
              {activeCat === 'recentes' && !normalizedQuery && (
                <span className="text-[10px] lowercase tracking-normal text-[#7D7567]">
                  mais usados
                </span>
              )}
            </div>

            {/* Organized Scrollable Emoji Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              {displayedEmojis.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#8D877D]">
                  Nenhum emoji encontrado para &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
                  {displayedEmojis.map((item, idx) => (
                    <button
                      key={`${item.emoji}-${idx}`}
                      type="button"
                      title={item.title}
                      aria-label={item.title}
                      onClick={() => handlePickEmoji(item.emoji)}
                      className="h-8 rounded-lg text-[19px] leading-none flex items-center justify-center hover:bg-[#D4AF37]/18 active:scale-95 transition-transform"
                    >
                      {item.emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
