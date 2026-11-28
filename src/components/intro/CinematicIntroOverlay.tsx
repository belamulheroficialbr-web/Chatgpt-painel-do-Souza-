import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, RotateCcw, X } from 'lucide-react';
import { hexRgba } from '../../config/themeRegistry';
import { CinematicIntroConfig } from '../../types/intro';
import { CinematicIntroStage } from './CinematicIntroStage';

interface CinematicIntroOverlayProps {
  config: CinematicIntroConfig;
  isPreview?: boolean;
  onComplete: () => void;
}

export function CinematicIntroOverlay({
  config,
  isPreview = false,
  onComplete,
}: CinematicIntroOverlayProps) {
  const [progress, setProgress] = useState(0);
  const [previewCompleted, setPreviewCompleted] = useState(false);
  const [replaySeed, setReplaySeed] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) {
      setReducedMotion(mq.matches);
    }
  }, []);

  const triggerExit = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onCompleteRef.current();
    }, 620);
  }, []);

  const handleReplayPreview = useCallback(() => {
    setPreviewCompleted(false);
    setProgress(0);
    setReplaySeed((s) => s + 1);
  }, []);

  // Timeline driver — never resets on unrelated parent re-renders
  useEffect(() => {
    const totalMs =
      (reducedMotion
        ? Math.min(2.4, config.durationSeconds)
        : config.durationSeconds) * 1000;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(1, elapsed / totalMs);
      setProgress(pct);
      if (pct >= 1) {
        if (isPreview) {
          // Hold on the finale frame during ADM preview until ADM replays or closes
          setPreviewCompleted(true);
        } else {
          triggerExit();
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [config.durationSeconds, reducedMotion, isPreview, replaySeed, triggerExit]);

  // Allow ESC key to skip or exit preview immediately
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerExit();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [triggerExit]);

  const exitStyles = (): React.CSSProperties => {
    if (!exiting) {
      return {
        opacity: 1,
        transform: 'scale(1)',
        filter: 'blur(0px)',
      };
    }

    switch (config.transition) {
      case 'zoom-blur':
        return {
          opacity: 0,
          transform: 'scale(1.07)',
          filter: 'blur(10px)',
          transition: 'opacity 600ms ease, transform 600ms ease, filter 600ms ease',
        };
      case 'prism':
        return {
          opacity: 0,
          transform: 'translate3d(0, -3%, 0) scale(1.02)',
          transition: 'opacity 550ms cubic-bezier(0.22, 1, 0.36, 1), transform 550ms ease',
        };
      case 'curtain':
        return {
          opacity: 0,
          transition: 'opacity 600ms ease',
        };
      case 'fade':
      default:
        return {
          opacity: 0,
          transition: 'opacity 600ms ease',
        };
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Abertura cinematográfica ${config.brandName}`}
      className="fixed inset-0 z-[95] overflow-hidden"
      style={exitStyles()}
    >
      <CinematicIntroStage
        config={config}
        progress={progress}
        reducedMotion={reducedMotion}
      />

      {/* Curtain split panels when transition is curtain and exiting */}
      {config.transition === 'curtain' && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-y-0 left-0 w-1/2 z-20 transition-transform duration-600 ease-in-out"
            style={{
              backgroundColor: config.colors.background,
              transform: exiting ? 'translateX(-100%)' : 'translateX(0%)',
              opacity: exiting ? 0.85 : 0,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-y-0 right-0 w-1/2 z-20 transition-transform duration-600 ease-in-out"
            style={{
              backgroundColor: config.colors.background,
              transform: exiting ? 'translateX(100%)' : 'translateX(0%)',
              opacity: exiting ? 0.85 : 0,
            }}
          />
        </>
      )}

      {/* Discreet Floating Controls HUD */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30 flex flex-wrap items-center justify-end gap-2.5">
        {isPreview && (
          <span
            className="px-3 py-2 rounded-xl bg-black/55 backdrop-blur-md border text-[11px] font-medium text-[#F4EFE6]"
            style={{ borderColor: hexRgba(config.colors.primary, 0.35) }}
          >
            {previewCompleted ? 'Prévia concluída' : 'Prévia em Tela Cheia'}
          </span>
        )}
        {isPreview && previewCompleted && (
          <button
            type="button"
            onClick={handleReplayPreview}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-black/65 hover:bg-black/80 backdrop-blur-md border text-xs font-semibold text-[#F4EFE6] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            style={{ borderColor: hexRgba(config.colors.primary, 0.45) }}
          >
            <RotateCcw className="w-3.5 h-3.5" style={{ color: config.colors.primary }} />
            <span>Repetir</span>
          </button>
        )}
        <button
          type="button"
          onClick={triggerExit}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-md border text-xs font-semibold text-[#F4EFE6] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          style={{ borderColor: hexRgba(config.colors.primary, 0.42) }}
        >
          {isPreview ? (
            <>
              <X className="w-4 h-4" style={{ color: config.colors.primary }} />
              <span>Fechar prévia</span>
            </>
          ) : (
            <>
              <span>Pular abertura</span>
              <FastForward className="w-3.5 h-3.5" style={{ color: config.colors.primary }} />
            </>
          )}
        </button>
      </div>

      {/* Razor-thin bottom progress line */}
      <div className="fixed inset-x-0 bottom-0 h-[3px] bg-white/10 z-30">
        <div
          className="h-full transition-[width] duration-75 ease-linear"
          style={{
            width: `${Math.round(progress * 100)}%`,
            background: `linear-gradient(90deg, ${config.colors.secondary} 0%, ${config.colors.primary} 60%, ${config.colors.accent} 100%)`,
          }}
        />
      </div>
    </div>
  );
}
