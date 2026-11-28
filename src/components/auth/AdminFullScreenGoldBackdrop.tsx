import React, { useEffect, useRef } from 'react';
import { hexRgba } from '../../config/themeRegistry';
import { useThemeStore } from '../../store/useThemeStore';
import { ThemeCustomization } from '../../types/theme';

interface GoldParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  alpha: number;
  kind: 'dust' | 'bokeh' | 'spark';
}

interface RibbonLayer {
  baseY: number;
  amp1: number;
  amp2: number;
  freq1: number;
  freq2: number;
  speed: number;
  phase: number;
  thickness: number;
  tilt: number;
  topColor: string;
  midColor: string;
  botColor: string;
  rimColor: string;
  rimWidth: number;
  rimAlpha: number;
}

interface AdminFullScreenGoldBackdropProps {
  themeOverride?: ThemeCustomization;
  contained?: boolean;
}

export function AdminFullScreenGoldBackdrop({
  themeOverride,
  contained = false,
}: AdminFullScreenGoldBackdropProps = {}) {
  const { activeThemeConfig } = useThemeStore();
  const cfg = themeOverride ?? activeThemeConfig;

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const ctx = canvas.getContext('2d', { alpha: false });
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
    const secBg = cfg.background.secondaryColor;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    const startTime = performance.now();
    let particles: GoldParticle[] = [];

    const buildParticles = (w: number) => {
      const baseCount = w < 420 ? 34 : w < 640 ? 54 : w < 1024 ? 84 : 115;
      const count = Math.max(
        16,
        Math.round(baseCount * (0.45 + intensityFactor * 0.55))
      );
      particles = Array.from({ length: count }, (_, idx) => {
        const kind: GoldParticle['kind'] =
          idx % 7 === 0 ? 'bokeh' : idx % 3 === 0 ? 'spark' : 'dust';
        return {
          x: Math.random(),
          y: Math.random(),
          z: 0.25 + Math.random() * 0.95,
          vx: (Math.random() - 0.5) * 0.00014,
          vy: -0.00009 - Math.random() * 0.00022,
          radius:
            kind === 'bokeh'
              ? 4 + Math.random() * 6
              : kind === 'spark'
                ? 1.5 + Math.random() * 1.9
                : 0.7 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
          alpha:
            kind === 'bokeh'
              ? 0.14 + Math.random() * 0.2
              : 0.28 + Math.random() * 0.6,
          kind,
        };
      });
    };

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      const nextW = contained
        ? Math.max(220, Math.floor(rect.width))
        : Math.max(320, window.innerWidth);
      const nextH = contained
        ? Math.max(180, Math.floor(rect.height))
        : Math.max(480, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      const sizeChangedSignificantly =
        Math.abs(nextW - width) > 120 || particles.length === 0;

      width = nextW;
      height = nextH;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (sizeChangedSignificantly) {
        buildParticles(width);
      }
    };

    resize();
    const ro =
      contained && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resize())
        : null;
    if (ro) ro.observe(wrapper);
    if (!contained) {
      window.addEventListener('resize', resize, { passive: true });
    }

    const drawRibbon = (t: number, layer: RibbonLayer) => {
      const step = width < 640 ? 12 : 10;
      const topPts: Array<{ x: number; y: number }> = [];
      const botPts: Array<{ x: number; y: number }> = [];

      for (let x = -step; x <= width + step; x += step) {
        const nx = x / width;
        const perspective = 1 + (nx - 0.5) * layer.tilt;
        const w1 = Math.sin(nx * layer.freq1 + t * layer.speed + layer.phase);
        const w2 = Math.cos(
          nx * layer.freq2 - t * layer.speed * 0.66 + layer.phase * 1.35
        );
        const crest = 0.5 + 0.5 * w1;
        const cy =
          height * layer.baseY +
          (w1 * layer.amp1 + w2 * layer.amp2) * perspective;
        const thickness =
          layer.thickness * (0.55 + 0.65 * crest) * perspective;

        topPts.push({ x, y: cy - thickness * 0.5 });
        botPts.push({ x, y: cy + thickness * 0.5 });
      }

      const ribbonGrad = ctx.createLinearGradient(
        0,
        height * Math.max(0, layer.baseY - 0.25),
        width,
        height * Math.min(1, layer.baseY + 0.25)
      );
      ribbonGrad.addColorStop(0, layer.botColor);
      ribbonGrad.addColorStop(0.25, layer.midColor);
      ribbonGrad.addColorStop(0.5, layer.topColor);
      ribbonGrad.addColorStop(0.75, layer.midColor);
      ribbonGrad.addColorStop(1, layer.botColor);

      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      for (let i = 1; i < topPts.length; i++) {
        ctx.lineTo(topPts[i].x, topPts[i].y);
      }
      for (let i = botPts.length - 1; i >= 0; i--) {
        ctx.lineTo(botPts[i].x, botPts[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = ribbonGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      for (let i = 1; i < topPts.length; i++) {
        ctx.lineTo(topPts[i].x, topPts[i].y);
      }

      const glintCenter =
        0.5 + 0.38 * Math.sin(t * 0.36 + layer.phase * 0.9);
      const rimGrad = ctx.createLinearGradient(0, 0, width, 0);
      rimGrad.addColorStop(0, hexRgba(accent, 0.08));
      rimGrad.addColorStop(
        Math.max(0.04, glintCenter - 0.16),
        hexRgba(bright, 0.42)
      );
      rimGrad.addColorStop(glintCenter, layer.rimColor);
      rimGrad.addColorStop(
        Math.min(0.96, glintCenter + 0.16),
        hexRgba(bright, 0.42)
      );
      rimGrad.addColorStop(1, hexRgba(accent, 0.08));

      ctx.save();
      ctx.globalAlpha = layer.rimAlpha;
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = layer.rimWidth;
      ctx.stroke();
      ctx.restore();
    };

    const drawDepthPerspectiveGrid = (t: number) => {
      ctx.save();
      const contourCount = 8;
      for (let i = 0; i < contourCount; i++) {
        const ratio = i / (contourCount - 1);
        const yBase = height * (0.12 + ratio * 0.8);
        const step = width < 640 ? 16 : 12;

        ctx.beginPath();
        for (let x = 0; x <= width; x += step) {
          const nx = x / width;
          const depthScale = 0.65 + Math.abs(ratio - 0.5) * 1.1;
          const wave =
            Math.sin(nx * (4.2 + i * 0.45) + t * (0.28 + i * 0.04) + i * 0.85) *
              (height * 0.022 * depthScale) +
            Math.cos(nx * 2.5 - t * 0.2 + i) * (height * 0.01);
          const y = yBase + wave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        const alpha =
          (isLight ? 0.08 : 0.045) + Math.sin(ratio * Math.PI) * 0.06 * intensityFactor;
        ctx.strokeStyle = hexRgba(accent, alpha);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawCinematicBeams = (t: number) => {
      const beamX = width * (0.5 + 0.14 * Math.sin(t * 0.22));
      const topGlow = ctx.createRadialGradient(
        beamX,
        height * 0.14,
        12,
        beamX,
        height * 0.26,
        Math.max(width, height) * 0.65
      );
      topGlow.addColorStop(0, hexRgba(bright, (isLight ? 0.24 : 0.18) * intensityFactor));
      topGlow.addColorStop(0.35, hexRgba(accent, (isLight ? 0.12 : 0.08) * intensityFactor));
      topGlow.addColorStop(0.75, hexRgba(deep, 0.03 * intensityFactor));
      topGlow.addColorStop(1, hexRgba(baseBg, 0));
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, width, height);

      if (cfg.effects3d.reflectionsEnabled) {
        ctx.save();
        const sweepPos = ((t * 0.09) % 1.6) - 0.3;
        const sx0 = width * (sweepPos - 0.25);
        const sx1 = width * (sweepPos + 0.25);
        const beamGrad = ctx.createLinearGradient(sx0, 0, sx1, height);
        beamGrad.addColorStop(0, hexRgba(accent, 0));
        beamGrad.addColorStop(0.5, hexRgba(bright, (isLight ? 0.12 : 0.05) * intensityFactor));
        beamGrad.addColorStop(1, hexRgba(accent, 0));
        ctx.fillStyle = beamGrad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      const footGlow = ctx.createRadialGradient(
        width * (0.5 - 0.12 * Math.sin(t * 0.27)),
        height * 0.92,
        10,
        width * 0.5,
        height * 0.88,
        Math.max(width * 0.62, 280)
      );
      footGlow.addColorStop(0, hexRgba(accent, (isLight ? 0.2 : 0.18) * intensityFactor));
      footGlow.addColorStop(0.5, hexRgba(deep, 0.07 * intensityFactor));
      footGlow.addColorStop(1, hexRgba(baseBg, 0));
      ctx.fillStyle = footGlow;
      ctx.fillRect(0, 0, width, height);
    };

    const drawFrame = (now: number) => {
      const t = animate ? (now - startTime) * 0.001 * speedMult : 2.2;

      // 1. Base studio canvas across 100% of stage
      if (cfg.background.style === 'solid') {
        ctx.fillStyle = baseBg;
        ctx.fillRect(0, 0, width, height);
      } else {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
        bgGrad.addColorStop(0, baseBg);
        bgGrad.addColorStop(0.45, secBg);
        bgGrad.addColorStop(0.78, secBg);
        bgGrad.addColorStop(1, baseBg);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);
      }

      if (cfg.background.style !== 'solid') {
        drawCinematicBeams(t);
      }

      const show3dLayers =
        cfg.background.style === 'cinematic-3d' && intensityFactor > 0.04;

      if (show3dLayers && cfg.effects3d.wavesEnabled) {
        drawDepthPerspectiveGrid(t);

        const waveMult = (isLight ? 0.72 : 1) * intensityFactor;
        const rimWhite = isLight ? hexRgba(bright, 0.95) : '#FFF8DE';

        drawRibbon(t, {
          baseY: 0.17,
          amp1: height * 0.055,
          amp2: height * 0.025,
          freq1: 3.8,
          freq2: 6.4,
          speed: 0.42,
          phase: 0.3,
          thickness: height * 0.095,
          tilt: 0.24,
          topColor: hexRgba(bright, 0.22 * waveMult),
          midColor: hexRgba(accent, 0.14 * waveMult),
          botColor: hexRgba(deep, 0.04 * waveMult),
          rimColor: rimWhite,
          rimWidth: 1.35,
          rimAlpha: 0.65 * Math.min(1, intensityFactor),
        });

        drawRibbon(t, {
          baseY: 0.36,
          amp1: height * 0.072,
          amp2: height * 0.032,
          freq1: 4.6,
          freq2: 7.9,
          speed: -0.51,
          phase: 1.75,
          thickness: height * 0.13,
          tilt: -0.22,
          topColor: hexRgba(bright, 0.28 * waveMult),
          midColor: hexRgba(accent, 0.19 * waveMult),
          botColor: hexRgba(deep, 0.05 * waveMult),
          rimColor: rimWhite,
          rimWidth: 1.5,
          rimAlpha: 0.72 * Math.min(1, intensityFactor),
        });

        drawRibbon(t, {
          baseY: 0.56,
          amp1: height * 0.085,
          amp2: height * 0.036,
          freq1: 5.1,
          freq2: 8.6,
          speed: 0.58,
          phase: 3.1,
          thickness: height * 0.145,
          tilt: 0.19,
          topColor: hexRgba(bright, 0.34 * waveMult),
          midColor: hexRgba(accent, 0.23 * waveMult),
          botColor: hexRgba(deep, 0.06 * waveMult),
          rimColor: rimWhite,
          rimWidth: 1.7,
          rimAlpha: 0.82 * Math.min(1, intensityFactor),
        });

        drawRibbon(t, {
          baseY: 0.78,
          amp1: height * 0.068,
          amp2: height * 0.03,
          freq1: 5.8,
          freq2: 9.8,
          speed: -0.66,
          phase: 4.5,
          thickness: height * 0.115,
          tilt: -0.16,
          topColor: hexRgba(bright, 0.4 * waveMult),
          midColor: hexRgba(accent, 0.26 * waveMult),
          botColor: hexRgba(deep, 0.07 * waveMult),
          rimColor: rimWhite,
          rimWidth: 1.8,
          rimAlpha: 0.88 * Math.min(1, intensityFactor),
        });

        drawRibbon(t, {
          baseY: 0.91,
          amp1: height * 0.036,
          amp2: height * 0.018,
          freq1: 6.4,
          freq2: 11.2,
          speed: 0.74,
          phase: 5.6,
          thickness: height * 0.065,
          tilt: 0.12,
          topColor: hexRgba(bright, 0.34 * waveMult),
          midColor: hexRgba(accent, 0.2 * waveMult),
          botColor: hexRgba(deep, 0.05 * waveMult),
          rimColor: rimWhite,
          rimWidth: 1.4,
          rimAlpha: 0.76 * Math.min(1, intensityFactor),
        });
      }

      if (show3dLayers && cfg.effects3d.reflectionsEnabled) {
        const floorFade = ctx.createLinearGradient(0, height * 0.82, 0, height);
        floorFade.addColorStop(0, hexRgba(baseBg, 0));
        floorFade.addColorStop(0.55, hexRgba(accent, 0.06 * intensityFactor));
        floorFade.addColorStop(1, hexRgba(baseBg, isLight ? 0.4 : 0.72));
        ctx.fillStyle = floorFade;
        ctx.fillRect(0, height * 0.82, width, height * 0.18);
      }

      if (show3dLayers && cfg.effects3d.particlesEnabled) {
        for (const p of particles) {
          if (animate) {
            p.x += p.vx * p.z * speedMult;
            p.y += p.vy * p.z * speedMult;
            if (p.y < -0.04) p.y = 1.04;
            if (p.x < -0.03) p.x = 1.03;
            if (p.x > 1.03) p.x = -0.03;
          }

          const px = p.x * width + Math.sin(t * 0.75 + p.phase) * 9 * p.z;
          const py = p.y * height + Math.cos(t * 0.55 + p.phase) * 3 * p.z;
          const twinkle = 0.52 + 0.48 * Math.sin(t * 1.9 + p.phase);
          const alpha = Math.min(1, p.alpha * twinkle * intensityFactor);
          const r = p.radius * (0.7 + p.z * 0.65);

          const glowRadius = p.kind === 'bokeh' ? r * 3.2 : r * 4.4;
          const grad = ctx.createRadialGradient(px, py, 0, px, py, glowRadius);
          if (p.kind === 'bokeh') {
            grad.addColorStop(0, hexRgba(bright, alpha));
            grad.addColorStop(0.45, hexRgba(accent, alpha * 0.45));
            grad.addColorStop(1, hexRgba(accent, 0));
          } else {
            grad.addColorStop(0, isLight ? hexRgba(accent, alpha) : hexRgba(bright, alpha));
            grad.addColorStop(0.35, hexRgba(accent, alpha * 0.55));
            grad.addColorStop(1, hexRgba(accent, 0));
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, glowRadius, 0, Math.PI * 2);
          ctx.fill();

          if (p.kind === 'spark') {
            ctx.fillStyle = isLight
              ? hexRgba(deep, Math.min(1, alpha * 1.1))
              : `rgba(255, 250, 232, ${Math.min(1, alpha * 1.2)})`;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(0.8, r * 0.6), 0, Math.PI * 2);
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
      if (!contained) {
        window.removeEventListener('resize', resize);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [cfg, contained]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className={
        contained
          ? 'pointer-events-none absolute inset-0 z-0 overflow-hidden'
          : 'pointer-events-none fixed inset-0 z-0 overflow-hidden'
      }
      style={{ backgroundColor: cfg.background.baseColor }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      {cfg.effects3d.reflectionsEnabled && cfg.background.style !== 'solid' && (
        <div
          className="pointer-events-none absolute inset-y-0 w-1/3 ps-gold-sweep-sheen"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${hexRgba(
              cfg.colors.accentBright,
              cfg.mode === 'light' ? 0.14 : 0.055
            )} 50%, transparent 100%)`,
          }}
        />
      )}
    </div>
  );
}
