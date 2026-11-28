import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pause,
  Play,
  ShoppingBag,
} from 'lucide-react';
import { BELA_MULHER_ASSETS } from '../../config/belaMulher';
import type { Category, Product, VitrineConfig } from '../../types/panel';
import { formatCurrency } from '../../utils/formatters';
import { ResilientImage } from '../ui/ResilientImage';

interface VitrineProductCarouselProps {
  products: Product[];
  categories: Category[];
  vitrine?: VitrineConfig | null;
  addedProductId?: string | null;
  onAddToBag: (product: Product) => void;
  onViewDetails: (product: Product) => void;
  compact?: boolean;
}

export function VitrineProductCarousel({
  products,
  categories,
  vitrine,
  addedProductId,
  onAddToBag,
  onViewDetails,
  compact = false,
}: VitrineProductCarouselProps) {
  const enabled = vitrine?.productCarouselEnabled !== false;
  const autoplay = vitrine?.productCarouselAutoplay !== false;
  const intervalMs = Math.max(
    2000,
    Math.min(15000, Number(vitrine?.productCarouselDurationMs) || 4000)
  );
  const title =
    vitrine?.productCarouselTitle?.trim() || 'Destaques em Movimento';

  const carouselProducts = useMemo(() => {
    const mode = vitrine?.productCarouselMode || 'all';
    if (mode === 'custom' && Array.isArray(vitrine?.productCarouselItemIds)) {
      const byId = new Map(products.map((p) => [p.id, p]));
      const ordered = vitrine.productCarouselItemIds
        .map((id) => byId.get(id))
        .filter((p): p is Product => Boolean(p));
      if (ordered.length > 0) return ordered;
    }
    if (mode === 'featured') {
      const featured = products.filter((p) => p.featured);
      if (featured.length > 0) return featured;
    }
    return [...products].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [products, vitrine?.productCarouselMode, vitrine?.productCarouselItemIds]);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);

  const scrollStep = useCallback(
    (direction: -1 | 1) => {
      const el = trackRef.current;
      if (!el) return;
      const cardWidth = compact ? 220 : 280;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 4) return;

      if (direction === 1 && el.scrollLeft >= maxScroll - 8) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else if (direction === -1 && el.scrollLeft <= 8) {
        el.scrollTo({ left: maxScroll, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: direction * cardWidth, behavior: 'smooth' });
      }
    },
    [compact]
  );

  useEffect(() => {
    if (!enabled || !autoplay || hoverPaused || manualPaused) return;
    if (carouselProducts.length <= 1) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      scrollStep(1);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [enabled, autoplay, hoverPaused, manualPaused, carouselProducts.length, intervalMs, scrollStep]);

  if (!enabled || carouselProducts.length === 0) {
    return null;
  }

  return (
    <section
      id="carrossel-produtos"
      aria-label={title}
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocus={() => setHoverPaused(true)}
      onBlur={() => setHoverPaused(false)}
      className="space-y-4 pt-2"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-[#E6C567]">
            Seleção da Vitrine
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F4EFE6]">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {autoplay && carouselProducts.length > 1 && (
            <button
              type="button"
              onClick={() => setManualPaused((p) => !p)}
              aria-label={
                manualPaused
                  ? 'Retomar carrossel de produtos'
                  : 'Pausar carrossel de produtos'
              }
              className="min-h-[38px] px-3 rounded-xl ps-outline-button text-xs inline-flex items-center gap-1.5"
            >
              {manualPaused ? (
                <>
                  <Play className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>Mover</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 text-[#E6C567]" />
                  <span>Pausar</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => scrollStep(-1)}
            aria-label="Produtos anteriores"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl ps-outline-button"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollStep(1)}
            aria-label="Próximos produtos"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl ps-outline-button"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth"
      >
        {carouselProducts.map((product) => {
          const finalPrice =
            product.promoPrice && product.promoPrice > 0
              ? product.promoPrice
              : product.price;
          const hasPromo =
            product.promoPrice !== null &&
            product.promoPrice > 0 &&
            product.promoPrice < product.price;
          const outOfStock = product.stock <= 0;
          const justAdded = addedProductId === product.id;
          const categoryName =
            categories.find((c) => c.id === product.categoryId)?.name ||
            'Curadoria';

          return (
            <article
              key={product.id}
              className={`snap-start shrink-0 ps-surface-interactive rounded-2xl overflow-hidden flex flex-col ${
                compact
                  ? 'w-[220px]'
                  : 'w-[76vw] sm:w-[270px] lg:w-[290px]'
              }`}
            >
              <button
                type="button"
                onClick={() => onViewDetails(product)}
                className="aspect-[4/3] bg-[#0A0C10] overflow-hidden text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                <ResilientImage
                  src={product.imageUrl || BELA_MULHER_ASSETS.promoSerum}
                  alt={product.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  fallbackLabel={product.name}
                />
              </button>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] text-[#8D877D] truncate">
                    {categoryName}
                    {' · '}
                    {outOfStock ? 'Sob consulta' : `${product.stock} disp.`}
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-semibold text-[#F4EFE6] truncate">
                    {product.name}
                  </h3>
                </div>

                <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                  <div className="flex items-baseline gap-2 font-mono tabular-nums">
                    <span className="text-base font-bold text-[#F3D578]">
                      {formatCurrency(finalPrice)}
                    </span>
                    {hasPromo && (
                      <span className="text-xs text-[#6E6A63] line-through">
                        {formatCurrency(product.price)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onViewDetails(product)}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl ps-outline-button text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#E6C567]" />
                      <span>Detalhes</span>
                    </button>

                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => onAddToBag(product)}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl ps-gold-button text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      {justAdded ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Adicionado</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Adicionar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
