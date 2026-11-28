import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { BELA_MULHER_ASSETS, DEFAULT_PROMO_BANNERS } from '../../config/belaMulher';
import type { Banner, BannerTransition, VitrineConfig } from '../../types/panel';
import { ResilientImage } from '../ui/ResilientImage';

interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  targetUrl: string;
  imageUrl: string;
}

interface VitrineHeroBannerCarouselProps {
  banners: Banner[];
  vitrine?: VitrineConfig | null;
  onNavigateTarget?: (targetUrl: string) => void;
  eyebrow?: string;
  compact?: boolean;
}

export function VitrineHeroBannerCarousel({
  banners,
  vitrine,
  onNavigateTarget,
  eyebrow = 'Bela Mulher · Destaque Principal',
  compact = false,
}: VitrineHeroBannerCarouselProps) {
  const slides: HeroSlide[] = useMemo(() => {
    const active = [...banners]
      .filter((b) => b.active)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const heroOnly = active.filter((b) => b.position === 'hero');
    const chosen = heroOnly.length > 0 ? heroOnly : active;

    if (chosen.length > 0) {
      return chosen.map((b) => ({
        id: b.id,
        title: b.title,
        subtitle: b.subtitle || vitrine?.tagline || '',
        ctaText: b.ctaText || 'Explorar coleção',
        targetUrl: b.targetUrl || '#catalogo',
        imageUrl: b.imageUrl || BELA_MULHER_ASSETS.heroBanner,
      }));
    }

    return DEFAULT_PROMO_BANNERS.map((b) => ({
      id: b.id,
      title: b.title,
      subtitle: b.subtitle,
      ctaText: b.ctaText,
      targetUrl: b.targetRoute,
      imageUrl: b.imageUrl,
    }));
  }, [banners, vitrine?.tagline]);

  const autoplayEnabled = vitrine?.bannerAutoplay !== false;
  const durationMs = Math.max(
    2000,
    Math.min(20000, Number(vitrine?.bannerDurationMs) || 5000)
  );
  const transition: BannerTransition = vitrine?.bannerTransition || 'fade';

  const [slideIdx, setSlideIdx] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [manualPaused, setManualPaused] = useState(false);

  const safeIdx = slides.length > 0 ? slideIdx % slides.length : 0;
  const currentSlide = slides[safeIdx] || slides[0];
  const isPaused = !autoplayEnabled || hoverPaused || manualPaused;

  useEffect(() => {
    setSlideIdx(0);
  }, [slides.length]);

  useEffect(() => {
    if (isPaused || slides.length <= 1) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, durationMs);
    return () => window.clearInterval(timer);
  }, [isPaused, slides.length, durationMs]);

  const handleAction = (targetUrl: string) => {
    if (onNavigateTarget) {
      onNavigateTarget(targetUrl);
      return;
    }
    if (targetUrl.startsWith('#') && typeof document !== 'undefined') {
      const targetEl = document.querySelector(targetUrl);
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      aria-label="Banner principal da vitrine"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocus={() => setHoverPaused(true)}
      onBlur={() => setHoverPaused(false)}
      className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/25 bg-[#0B0D12] shadow-2xl"
    >
      <div
        className={`relative w-full overflow-hidden ${
          compact
            ? 'aspect-[16/10] min-h-[220px]'
            : 'aspect-[16/10] sm:aspect-[21/9] min-h-[260px] sm:min-h-[340px] lg:min-h-[410px]'
        }`}
      >
        {transition === 'slide' ? (
          <div
            className="flex w-full h-full transition-transform duration-700 ease-out will-change-transform"
            style={{ transform: `translate3d(-${safeIdx * 100}%, 0, 0)` }}
          >
            {slides.map((slide) => (
              <div key={slide.id} className="w-full h-full shrink-0 relative">
                <ResilientImage
                  src={slide.imageUrl}
                  alt={slide.title}
                  className="w-full h-full object-cover"
                  fallbackLabel={slide.title}
                />
              </div>
            ))}
          </div>
        ) : (
          slides.map((slide, idx) => {
            const active = idx === safeIdx;
            return (
              <div
                key={slide.id}
                aria-hidden={!active}
                className={`absolute inset-0 transition-all duration-700 ease-out will-change-[opacity,transform] ${
                  active
                    ? 'opacity-100 z-[1] scale-100'
                    : transition === 'zoom'
                      ? 'opacity-0 z-0 scale-105 pointer-events-none'
                      : 'opacity-0 z-0 pointer-events-none'
                }`}
              >
                <ResilientImage
                  src={slide.imageUrl}
                  alt={slide.title}
                  className={`w-full h-full object-cover transition-transform duration-[4500ms] ease-out ${
                    transition === 'zoom' && active ? 'scale-[1.04]' : 'scale-100'
                  }`}
                  fallbackLabel={slide.title}
                />
              </div>
            );
          })
        )}

        {/* Measured Contrast Scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-[#060709]/95 via-[#060709]/45 to-black/15"
        />

        {/* Slide Copy & CTA */}
        <div
          className={`absolute inset-x-0 bottom-0 z-[3] ${
            compact ? 'p-4' : 'p-5 sm:p-8 lg:p-10'
          } flex flex-col sm:flex-row sm:items-end justify-between gap-4`}
        >
          <div className="max-w-xl space-y-1.5">
            <div className="text-xs font-medium text-[#E6C567] tracking-wide">
              {eyebrow}
            </div>
            <h2
              className={`font-display font-bold text-[#F4EFE6] leading-tight ${
                compact
                  ? 'text-lg sm:text-xl'
                  : 'text-xl sm:text-3xl lg:text-4xl'
              }`}
            >
              {currentSlide.title}
            </h2>
            {currentSlide.subtitle && (
              <p className="text-xs sm:text-sm text-[#D6CFC2] line-clamp-2 max-w-lg">
                {currentSlide.subtitle}
              </p>
            )}
          </div>

          {currentSlide.ctaText && (
            <button
              type="button"
              onClick={() => handleAction(currentSlide.targetUrl)}
              className="ps-gold-button min-h-[42px] px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <span>{currentSlide.ctaText}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Prev / Next Navigation Arrows */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)
              }
              aria-label="Slide anterior do banner"
              className="hidden sm:inline-flex absolute left-3 top-1/2 -translate-y-1/2 z-[4] min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-black/55 text-[#F4EFE6] border border-white/15 hover:border-[#D4AF37]/60 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
              aria-label="Próximo slide do banner"
              className="hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 z-[4] min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-black/55 text-[#F4EFE6] border border-white/15 hover:border-[#D4AF37]/60 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Carousel Footer Indicators & Autoplay Control */}
      {slides.length > 1 && (
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#090B0F] border-t border-[#D4AF37]/14">
          <div className="flex items-center gap-2">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setSlideIdx(idx)}
                aria-label={`Ir para slide ${idx + 1}: ${slide.title}`}
                className={`h-2 rounded-full transition-all ${
                  idx === safeIdx
                    ? 'w-7 bg-[#D4AF37]'
                    : 'w-2 bg-[#3A3730] hover:bg-[#6E6A63]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-3">
            {autoplayEnabled && (
              <button
                type="button"
                onClick={() => setManualPaused((p) => !p)}
                aria-label={
                  manualPaused
                    ? 'Retomar reprodução automática'
                    : 'Pausar reprodução automática'
                }
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A8A296] hover:text-[#E6C567] transition-colors"
              >
                {manualPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Reproduzir</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pausar</span>
                  </>
                )}
              </button>
            )}
            <span className="font-mono text-xs tabular-nums text-[#8D877D]">
              {safeIdx + 1} / {slides.length}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
