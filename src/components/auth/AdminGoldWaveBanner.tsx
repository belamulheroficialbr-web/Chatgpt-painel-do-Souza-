import React, { useEffect, useRef } from 'react';
import { hexRgba } from '../../config/themeRegistry';
import { useThemeStore } from '../../store/useThemeStore';
import { ThemeCustomization } from '../../types/theme';

interface Particle {
  x: number;
  y: number;
  z: number;
  radius: number;
  vx: number;
  vy: number;
  phase: number;
  alpha: number;
  sparkle: boolean;
}

interface AdminGoldWaveBannerProps {
  themeOverride?: ThemeCustomization;
}

export function AdminGoldWaveBanner({
  themeOverride,
}: AdminGoldWaveBannerProps = {}) {
  const { activeThemeConfig } = useThemeStore();
  const cfg = themeOverride ?? activeThemeConfig;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = cfg.animations.enabled && !systemReducedMotion;
    const speedMult =
      cfg.animations.speed === 'slow'
        ? 0.52
        : cfg.animations.speed === 'dynamic'
          ? 1.65
          : 1;
    const intensityFactor = Math.max(0, Math.min(1.15, cfg.effects3d.intensity / 85));
    const isLight = cfg.mode === 'light';

    const accent = cfg.colors.accent;
    const bright = cfg.colors.accentBright;
    const deep = cfg.colors.accentDeep;
    const baseBg = cfg.background.baseColor;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    const startTime = performance.now();

    const particles: Particle[] = Array.from({ length: 58 }, (_, idx) => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.3 + Math.random() * 0.9,
      radius: idx % 5 === 0 ? 1.8 + Math.random() * 2.2 : 0.7 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.00018,
      vy: -0.00012 - Math.random() * 0.00024,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.65,
      sparkle: idx % 4 === 0,
    }));

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(200, Math.floor(rect.width));
      height = Math.max(110, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resize())
        : null;
    ro?.observe(container);

    const drawRibbonWave = (
      t: number,
      opts: {
        baseY: number;
        amp1: number;
        amp2: number;
        freq1: number;
        freq2: number;
        speed: number;
        phaseOffset: number;
        thickness: number;
        topColor: string;
        midColor: string;
        bottomColor: string;
        crestColor: string;
        crestAlpha: number;
        perspectiveTilt: number;
      }
    ) => {
      const step = Math.max(6, Math.floor(width / 95));
      const ptsTop: Array<{ x: number; y: number }> = [];
      const ptsBot: Array<{ x: number; y: number }> = [];

      for (let x = -step; x <= width + step; x += step) {
        const nx = x / width;
        const persp = 1 + (nx - 0.5) * opts.perspectiveTilt;
        const w1 = Math.sin(nx * opts.freq1 + t * opts.speed + opts.phaseOffset);
        const w2 = Math.cos(
          nx * opts.freq2 - t * opts.speed * 0.68 + opts.phaseOffset * 1.4
        );
        const crestFactor = 0.5 + 0.5 * w1;
        const yCenter =
          height * opts.baseY + (w1 * opts.amp1 + w2 * opts.amp2) * persp;
        const localThickness =
          opts.thickness * (0.62 + 0.55 * crestFactor) * persp;

        ptsTop.push({ x, y: yCenter - localThickness * 0.5 });
        ptsBot.push({ x, y: yCenter + localThickness * 0.5 });
      }

      const grad = ctx.createLinearGradient(
        0,
        height * (opts.baseY - 0.28),
        width,
        height * (opts.baseY + 0.32)
      );
      grad.addColorStop(0, opts.bottomColor);
      grad.addColorStop(0.28, opts.midColor);
      grad.addColorStop(0.5, opts.topColor);
      grad.addColorStop(0.74, opts.midColor);
      grad.addColorStop(1, opts.bottomColor);

      ctx.beginPath();
      ctx.moveTo(ptsTop[0].x, ptsTop[0].y);
      for (let i = 1; i < ptsTop.length; i++) {
        ctx.lineTo(ptsTop[i].x, ptsTop[i].y);
      }
      for (let i = ptsBot.length - 1; i >= 0; i--) {
        ctx.lineTo(ptsBot[i].x, ptsBot[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(ptsTop[0].x, ptsTop[0].y);
      for (let i = 1; i < ptsTop.length; i++) {
        ctx.lineTo(ptsTop[i].x, ptsTop[i].y);
      }
      const rimGrad = ctx.createLinearGradient(0, 0, width, 0);
      const highlightCenter = 0.5 + 0.35 * Math.sin(t * 0.45 + opts.phaseOffset);
      rimGrad.addColorStop(0, hexRgba(accent, 0.12));
      rimGrad.addColorStop(
        Math.max(0.05, highlightCenter - 0.18),
        hexRgba(bright, 0.45)
      );
      rimGrad.addColorStop(highlightCenter, opts.crestColor);
      rimGrad.addColorStop(
        Math.min(0.95, highlightCenter + 0.18),
        hexRgba(bright, 0.45)
      );
      rimGrad.addColorStop(1, hexRgba(accent, 0.12));

      ctx.save();
      ctx.globalAlpha = opts.crestAlpha;
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    };

    const drawFrame = (now: number) => {
      const t = animate ? (now - startTime) * 0.001 * speedMult : 2.1;

      ctx.clearRect(0, 0, width, height);

      if (cfg.background.style !== 'solid') {
        const glowX = width * (0.5 + 0.16 * Math.sin(t * 0.32));
        const glowY = height * 0.48;
        const radial = ctx.createRadialGradient(
          glowX,
          glowY,
          10,
          glowX,
          glowY,
          width * 0.55
        );
        radial.addColorStop(0, hexRgba(accent, 0.18 * intensityFactor));
        radial.addColorStop(0.45, hexRgba(deep, 0.07 * intensityFactor));
        radial.addColorStop(1, hexRgba(baseBg, 0));
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, width, height);
      }

      const show3d = cfg.background.style === 'cinematic-3d' && intensityFactor > 0.04;

      if (show3d && cfg.effects3d.wavesEnabled) {
        ctx.save();
        for (let layer = 0; layer < 4; layer++) {
          ctx.beginPath();
          const baseY = height * (0.38 + layer * 0.075);
          for (let x = 0; x <= width; x += 8) {
            const nx = x / width;
            const y =
              baseY +
              Math.sin(nx * 5.2 + t * (0.45 + layer * 0.08) + layer * 0.9) *
                (10 + layer * 2.5);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = hexRgba(accent, (0.09 + layer * 0.04) * intensityFactor);
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();

        const rimColor = isLight ? hexRgba(bright, 0.95) : '#FFF8DF';

        drawRibbonWave(t, {
          baseY: 0.47,
          amp1: height * 0.14,
          amp2: height * 0.06,
          freq1: 4.4,
          freq2: 7.2,
          speed: 0.62,
          phaseOffset: 0.4,
          thickness: height * 0.19,
          topColor: hexRgba(accent, 0.28 * intensityFactor),
          midColor: hexRgba(deep, 0.18 * intensityFactor),
          bottomColor: hexRgba(deep, 0.06 * intensityFactor),
          crestColor: rimColor,
          crestAlpha: 0.55 * Math.min(1, intensityFactor),
          perspectiveTilt: 0.22,
        });

        drawRibbonWave(t, {
          baseY: 0.55,
          amp1: height * 0.16,
          amp2: height * 0.07,
          freq1: 5.5,
          freq2: 9.0,
          speed: -0.78,
          phaseOffset: 2.1,
          thickness: height * 0.22,
          topColor: hexRgba(bright, 0.52 * intensityFactor),
          midColor: hexRgba(accent, 0.34 * intensityFactor),
          bottomColor: hexRgba(deep, 0.1 * intensityFactor),
          crestColor: rimColor,
          crestAlpha: 0.85 * Math.min(1, intensityFactor),
          perspectiveTilt: -0.18,
        });

        drawRibbonWave(t, {
          baseY: 0.62,
          amp1: height * 0.12,
          amp2: height * 0.055,
          freq1: 6.4,
          freq2: 10.6,
          speed: 0.92,
          phaseOffset: 4.2,
          thickness: height * 0.12,
          topColor: hexRgba(bright, 0.68 * intensityFactor),
          midColor: hexRgba(accent, 0.42 * intensityFactor),
          bottomColor: hexRgba(deep, 0.14 * intensityFactor),
          crestColor: rimColor,
          crestAlpha: 0.95 * Math.min(1, intensityFactor),
          perspectiveTilt: 0.14,
        });
      }

      if (show3d && cfg.effects3d.reflectionsEnabled) {
        const floorGrad = ctx.createLinearGradient(0, height * 0.72, 0, height);
        floorGrad.addColorStop(0, hexRgba(baseBg, 0));
        floorGrad.addColorStop(0.55, hexRgba(accent, 0.07 * intensityFactor));
        floorGrad.addColorStop(1, hexRgba(baseBg, isLight ? 0.35 : 0.72));
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, height * 0.72, width, height * 0.28);
      }

      if (show3d && cfg.effects3d.particlesEnabled) {
        for (const p of particles) {
          if (animate) {
            p.x += p.vx * p.z * speedMult;
            p.y += p.vy * p.z * speedMult;
            if (p.y < -0.05) p.y = 1.05;
            if (p.x < -0.02) p.x = 1.02;
            if (p.x > 1.02) p.x = -0.02;
          }

          const px = p.x * width + Math.sin(t * 0.9 + p.phase) * 5 * p.z;
          const py = p.y * height;
          const twinkle = 0.55 + 0.45 * Math.sin(t * 2.1 + p.phase);
          const alpha = Math.min(1, p.alpha * twinkle * intensityFactor);
          const r = p.radius * p.z;

          const pGlow = ctx.createRadialGradient(px, py, 0, px, py, r * 4.5);
          pGlow.addColorStop(0, isLight ? hexRgba(accent, alpha) : hexRgba(bright, alpha));
          pGlow.addColorStop(0.35, hexRgba(accent, alpha * 0.55));
          pGlow.addColorStop(1, hexRgba(accent, 0));
          ctx.fillStyle = pGlow;
          ctx.beginPath();
          ctx.arc(px, py, r * 4.5, 0, Math.PI * 2);
          ctx.fill();

          if (p.sparkle) {
            ctx.fillStyle = isLight
              ? hexRgba(deep, Math.min(1, alpha * 1.1))
              : `rgba(255, 249, 224, ${Math.min(1, alpha * 1.15)})`;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(0.8, r * 0.65), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (animate && !document.hidden) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const handleVisibilityChange = () => {
      if (!animate) return;
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!animate) {
      drawFrame(startTime);
    } else {
      rafId = requestAnimationFrame(drawFrame);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [cfg]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-32 sm:h-40 lg:h-44 rounded-2xl overflow-hidden border backdrop-blur-md"
      style={{
        borderColor: hexRgba(cfg.colors.accent, 0.3),
        backgroundColor:
          cfg.mode === 'light'
            ? 'rgba(255, 255, 255, 0.42)'
            : hexRgba(cfg.background.baseColor, 0.35),
        boxShadow: `0 24px 56px -24px ${
          cfg.mode === 'light' ? 'rgba(28,25,23,0.18)' : 'rgba(0,0,0,0.85)'
        }, 0 0 42px -22px ${hexRgba(cfg.colors.accent, 0.3)}`,
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background: `linear-gradient(90deg, transparent, ${hexRgba(
            cfg.colors.accentBright,
            0.65
          )}, transparent)`,
        }}
      />

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px"
        style={{
          background: `linear-gradient(90deg, transparent, ${hexRgba(
            cfg.colors.accent,
            0.3
          )}, transparent)`,
        }}
      />

      {cfg.effects3d.reflectionsEnabled && cfg.background.style !== 'solid' && (
        <div
          className="pointer-events-none absolute inset-y-0 w-1/3 ps-gold-sweep-sheen"
          style={{
            background: `linear-gradient(90deg, transparent, ${hexRgba(
              cfg.colors.accentBright,
              0.12
            )}, transparent)`,
          }}
        />
      )}
    </div>
  );
}
