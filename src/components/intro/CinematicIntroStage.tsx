import React, { useEffect, useMemo, useRef } from 'react';
import { hexRgba } from '../../config/themeRegistry';
import { CinematicIntroConfig } from '../../types/intro';
import { BELA_MULHER_ASSETS } from '../../config/belaMulher';
import { STUDIO_ASSETS } from '../../store/usePanelStore';
import { ResilientImage } from '../ui/ResilientImage';

interface CinematicIntroStageProps {
  config: CinematicIntroConfig;
  progress: number; // 0..1
  reducedMotion: boolean;
  compact?: boolean;
}

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  hueIndex: 0 | 1 | 2;
  twinklePhase: number;
}

interface CrystalShard {
  angle: number;
  radius: number;
  speed: number;
  scale: number;
  sides: number;
  z: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function CinematicIntroStage({
  config,
  progress,
  reducedMotion,
  compact = false,
}: CinematicIntroStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const { colors, effects, styleId } = config;
  const intensityScale = clamp(effects.intensity / 100, 0.4, 1);

  const activePhotos = useMemo(() => {
    const list = [...config.modelPhotos];
    if (
      styleId === 'personalizada' &&
      config.customBackgroundUrl &&
      !list.some((p) => p.url === config.customBackgroundUrl)
    ) {
      list.unshift({
        id: 'custom-bg',
        url: config.customBackgroundUrl,
        caption: config.brandName,
      });
    }
    return list;
  }, [config.modelPhotos, config.customBackgroundUrl, config.brandName, styleId]);

  const showPhotoLayer =
    (styleId === 'modelos-cinematograficos' && activePhotos.length > 0) ||
    (styleId === 'personalizada' &&
      (Boolean(config.customBackgroundUrl) || activePhotos.length > 0));

  // Determine which photo(s) are active during photo sequence (0..0.78)
  const photoSequenceProgress = clamp(progress / 0.78, 0, 1);
  const currentPhotoIndex =
    activePhotos.length > 0
      ? Math.min(
          activePhotos.length - 1,
          Math.floor(photoSequenceProgress * activePhotos.length)
        )
      : 0;

  // Finale brand reveal starts around 62% of duration
  const finaleOpacity = reducedMotion
    ? 1
    : clamp((progress - 0.56) / 0.2, 0, 1);
  const finaleScale = reducedMotion
    ? 1
    : 0.92 + clamp((progress - 0.56) / 0.24, 0, 1) * 0.08;

  // Draw real-time 3D ribbons, light streaks, particles, and crystal facets
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let startTime = performance.now();

    const particleCount = compact ? 38 : 95;
    const particles: Particle3D[] = Array.from({ length: particleCount }, (_, i) => ({
      x: (Math.random() - 0.5) * 2.2,
      y: (Math.random() - 0.5) * 1.6,
      z: Math.random() * 1.8 + 0.25,
      vx: (Math.random() - 0.5) * 0.0005,
      vy: (Math.random() - 0.5) * 0.0004,
      vz: -(0.0012 + Math.random() * 0.0022),
      size: 1.2 + Math.random() * 3.1,
      hueIndex: (i % 3) as 0 | 1 | 2,
      twinklePhase: Math.random() * Math.PI * 2,
    }));

    const shards: CrystalShard[] = Array.from({ length: compact ? 8 : 16 }, (_, i) => ({
      angle: (i / (compact ? 8 : 16)) * Math.PI * 2,
      radius: 0.22 + (i % 4) * 0.14,
      speed: (i % 2 === 0 ? 1 : -1) * (0.18 + (i % 3) * 0.08),
      scale: 18 + (i % 5) * 14,
      sides: i % 2 === 0 ? 4 : 6,
      z: 0.5 + (i % 4) * 0.25,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const paletteList = [colors.primary, colors.secondary, colors.accent];

    const renderFrame = (now: number) => {
      const elapsed = reducedMotion ? 1.4 : (now - startTime) * 0.001;
      const p = progressRef.current;

      ctx.clearRect(0, 0, width, height);

      // Camera simulated pan & breath
      const camX =
        effects.cameraMotion && !reducedMotion
          ? Math.sin(elapsed * 0.65) * width * 0.03
          : 0;
      const camY =
        effects.cameraMotion && !reducedMotion
          ? Math.cos(elapsed * 0.52) * height * 0.025
          : 0;
      const camZoom =
        effects.cameraMotion && !reducedMotion
          ? 1 + Math.sin(p * Math.PI) * 0.08
          : 1;

      const cx = width * 0.5 + camX;
      const cy = height * 0.5 + camY;

      // 1. Volumetric ambient glows
      if (effects.reflections) {
        const glowRadius = Math.max(width, height) * 0.62 * camZoom;
        const g1 = ctx.createRadialGradient(
          cx - width * 0.18,
          cy - height * 0.12,
          10,
          cx - width * 0.18,
          cy - height * 0.12,
          glowRadius
        );
        g1.addColorStop(0, hexRgba(colors.primary, 0.22 * intensityScale));
        g1.addColorStop(0.5, hexRgba(colors.secondary, 0.11 * intensityScale));
        g1.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, width, height);

        const g2 = ctx.createRadialGradient(
          cx + width * 0.22,
          cy + height * 0.16,
          10,
          cx + width * 0.22,
          cy + height * 0.16,
          glowRadius * 0.85
        );
        g2.addColorStop(0, hexRgba(colors.accent, 0.24 * intensityScale));
        g2.addColorStop(0.55, hexRgba(colors.secondary, 0.08 * intensityScale));
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. 3D Sweeping Luminous Ribbons / Metallic Waves
      if (effects.ribbons3d) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const ribbonCount =
          styleId === 'neon-futurista'
            ? 6
            : styleId === 'modelos-cinematograficos'
              ? 3
              : 5;
        const steps = compact ? 42 : 76;

        for (let r = 0; r < ribbonCount; r += 1) {
          const ratio = r / ribbonCount;
          const color = paletteList[r % paletteList.length];
          const ribbonAlpha =
            (styleId === 'modelos-cinematograficos' ? 0.24 : 0.42) *
            intensityScale;

          // Build 3D projected spine points
          const spine: Array<{ sx: number; sy: number; thickness: number }> = [];
          for (let s = 0; s <= steps; s += 1) {
            const t = s / steps;
            const worldX = (t - 0.5) * 2.4;
            const phase = elapsed * (0.85 + r * 0.14) + r * 1.25;
            const waveA = Math.sin(t * Math.PI * 2.4 + phase);
            const waveB = Math.cos(t * Math.PI * 1.6 - phase * 0.72);
            const worldY =
              (waveA * 0.34 + waveB * 0.18) *
              (styleId === 'neon-futurista' ? 1.12 : 0.85) +
              (ratio - 0.45) * 0.45;
            const worldZ =
              1.15 + Math.cos(t * Math.PI * 2 + phase * 0.9) * 0.48 + r * 0.12;

            const perspective = (1.35 * camZoom) / Math.max(0.45, worldZ);
            const sx = cx + worldX * width * 0.48 * perspective;
            const sy = cy + worldY * height * 0.44 * perspective;
            const baseWidth =
              styleId === 'neon-futurista'
                ? compact
                  ? 14
                  : 26
                : compact
                  ? 18
                  : 32;
            const envelope = Math.sin(t * Math.PI);
            spine.push({
              sx,
              sy,
              thickness: baseWidth * perspective * (0.35 + envelope * 0.85),
            });
          }

          // Outer glow halo stroke
          ctx.beginPath();
          for (let s = 0; s < spine.length; s += 1) {
            const pt = spine[s];
            if (s === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.strokeStyle = hexRgba(color, ribbonAlpha * 0.36);
          ctx.lineWidth = (compact ? 18 : 34) * (1 - ratio * 0.25);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();

          // Luminous sculpted core ribbon
          ctx.beginPath();
          for (let s = 0; s < spine.length; s += 1) {
            const pt = spine[s];
            if (s === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          const grad = ctx.createLinearGradient(0, cy - height * 0.35, width, cy + height * 0.35);
          grad.addColorStop(0, hexRgba(colors.primary, ribbonAlpha * 0.2));
          grad.addColorStop(0.5, hexRgba(color, ribbonAlpha * 0.95));
          grad.addColorStop(1, hexRgba(colors.accent, ribbonAlpha * 0.25));
          ctx.strokeStyle = grad;
          ctx.lineWidth = compact ? 3.5 : 6.5;
          ctx.stroke();

          // Specular razor highlight inside neon/metallic ribbon
          ctx.beginPath();
          for (let s = 0; s < spine.length; s += 1) {
            const pt = spine[s];
            if (s === 0) ctx.moveTo(pt.sx, pt.sy - 1.5);
            else ctx.lineTo(pt.sx, pt.sy - 1.5);
          }
          ctx.strokeStyle = hexRgba('#FFFFFF', 0.32 * intensityScale);
          ctx.lineWidth = compact ? 1.1 : 1.8;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Faceted Crystal Reflections (especially Prata e Cristal & Neon)
      if (
        effects.reflections &&
        (styleId === 'prata-cristal' || styleId === 'neon-futurista')
      ) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const shard of shards) {
          const theta = shard.angle + elapsed * shard.speed;
          const dist = Math.min(width, height) * shard.radius * camZoom;
          const sx = cx + Math.cos(theta) * dist;
          const sy = cy + Math.sin(theta * 0.85) * dist * 0.68;
          const rSize = shard.scale * (compact ? 0.58 : 1);

          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(theta * 1.4);
          ctx.beginPath();
          for (let v = 0; v < shard.sides; v += 1) {
            const a = (v / shard.sides) * Math.PI * 2;
            const px = Math.cos(a) * rSize;
            const py = Math.sin(a) * rSize * 0.62;
            if (v === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = hexRgba(
            styleId === 'prata-cristal' ? '#FFFFFF' : colors.primary,
            0.22 * intensityScale
          );
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = hexRgba(colors.secondary, 0.08 * intensityScale);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 4. Anamorphic Specular Sweep Bar
      if (effects.reflections) {
        const sweepX = ((elapsed * 0.24) % 1.6 - 0.3) * width;
        const sweepGrad = ctx.createLinearGradient(sweepX - 180, 0, sweepX + 180, height);
        sweepGrad.addColorStop(0, 'rgba(255,255,255,0)');
        sweepGrad.addColorStop(0.5, hexRgba(colors.primary, 0.1 * intensityScale));
        sweepGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // 5. 3D Depth Particles / Bokeh Stardust
      if (effects.particles) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const pt of particles) {
          if (!reducedMotion) {
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.z += pt.vz;
            if (pt.z < 0.18) {
              pt.z = 2.0;
              pt.x = (Math.random() - 0.5) * 2.2;
              pt.y = (Math.random() - 0.5) * 1.6;
            }
          }
          const proj = (1.15 * camZoom) / pt.z;
          const sx = cx + pt.x * width * 0.45 * proj;
          const sy = cy + pt.y * height * 0.45 * proj;
          if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) {
            continue;
          }
          const twinkle =
            0.45 + 0.55 * Math.sin(elapsed * 2.8 + pt.twinklePhase);
          const alpha = clamp((1.9 - pt.z) * 0.48 * twinkle * intensityScale, 0, 0.85);
          const radius = pt.size * proj * (compact ? 0.65 : 1);
          const col = paletteList[pt.hueIndex];

          const pGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 2.4);
          pGrad.addColorStop(0, hexRgba('#FFFFFF', alpha * 0.9));
          pGrad.addColorStop(0.35, hexRgba(col, alpha * 0.8));
          pGrad.addColorStop(1, hexRgba(col, 0));
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(sx, sy, radius * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    if (reducedMotion) {
      renderFrame(performance.now());
    } else {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [colors, effects, styleId, intensityScale, reducedMotion, compact]);

  const resolvedLogo =
    config.logoUrl ||
    BELA_MULHER_ASSETS.chatbotAvatar ||
    STUDIO_ASSETS.logoEmblem;

  return (
    <div
      className="relative w-full h-full overflow-hidden select-none"
      style={{ backgroundColor: colors.background }}
    >
      {/* Layer 1: Deep Atmospheric Gradient Base */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 20% 25%, ${hexRgba(
            colors.primary,
            0.22 * intensityScale
          )} 0%, transparent 55%), radial-gradient(circle at 80% 75%, ${hexRgba(
            colors.accent,
            0.24 * intensityScale
          )} 0%, transparent 55%), linear-gradient(160deg, ${colors.background} 0%, #030407 100%)`,
        }}
      />

      {/* Layer 2: Cinematic Model / Custom Photo Sequence with Simulated 3D Camera Motion */}
      {showPhotoLayer && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {activePhotos.map((photo, idx) => {
            const isActive = idx === currentPhotoIndex;
            const panSign = idx % 2 === 0 ? 1 : -1;
            const localScale =
              effects.cameraMotion && !reducedMotion
                ? isActive
                  ? 1.04 + progress * 0.12
                  : 1.16
                : 1.02;
            const localX =
              effects.cameraMotion && !reducedMotion
                ? panSign * (progress - 0.5) * 3.5
                : 0;

            return (
              <div
                key={`${photo.id}-${idx}`}
                className="absolute inset-0 transition-opacity duration-1000 ease-out"
                style={{
                  opacity: isActive ? 0.82 : 0,
                  transform: `translate3d(${localX}%, 0, 0) scale(${localScale})`,
                  transition:
                    'opacity 900ms cubic-bezier(0.22, 1, 0.36, 1), transform 120ms linear',
                }}
              >
                <img
                  src={photo.url}
                  alt={photo.caption || config.brandName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            );
          })}

          {/* Editorial Scrim & Cinematic Vignette for Depth */}
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at center, rgba(4,5,8,0.22) 0%, rgba(4,5,8,0.72) 72%, rgba(3,4,6,0.92) 100%)`,
            }}
          />
        </div>
      )}

      {/* Layer 3: Real-time 3D Ribbons, Particles & Crystal Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Layer 4: Subtle Film Vignette for Finale Contrast */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-700"
        style={{
          opacity: 0.35 + finaleOpacity * 0.45,
          background:
            'radial-gradient(circle at center, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.82) 100%)',
        }}
      />

      {/* Layer 5: Finale Bela Mulher Brand Identity Reveal (Semantic DOM) */}
      <div
        className="relative z-10 w-full h-full flex flex-col items-center justify-center px-6 text-center pointer-events-none"
        style={{
          opacity: finaleOpacity,
          transform: `scale(${finaleScale})`,
          transition: reducedMotion ? 'none' : 'transform 300ms ease-out',
        }}
      >
        {/* Luminous Halo Crest */}
        <div className="relative mb-5">
          <div
            className="absolute -inset-4 rounded-full blur-2xl"
            style={{
              background: `radial-gradient(circle, ${hexRgba(
                colors.primary,
                0.55
              )} 0%, ${hexRgba(colors.accent, 0.25)} 55%, transparent 75%)`,
            }}
          />
          <div
            className={`relative ${
              compact ? 'w-16 h-16' : 'w-24 h-24 sm:w-28 sm:h-28'
            } rounded-3xl overflow-hidden border p-1 shadow-2xl`}
            style={{
              borderColor: hexRgba(colors.primary, 0.65),
              backgroundColor: 'rgba(6, 7, 10, 0.72)',
              boxShadow: `0 22px 54px -14px ${hexRgba(colors.secondary, 0.65)}`,
            }}
          >
            <ResilientImage
              src={resolvedLogo}
              alt={config.brandName}
              className="w-full h-full object-cover rounded-2xl"
            />
          </div>
        </div>

        <p
          className={`${
            compact ? 'text-[9px]' : 'text-[10px] sm:text-xs'
          } uppercase tracking-[0.38em] font-medium mb-2`}
          style={{ color: colors.primary }}
        >
          Bem-vinda à Experiência
        </p>

        <h1
          className={`font-display font-bold tracking-tight leading-none ${
            compact
              ? 'text-2xl'
              : 'text-4xl sm:text-6xl md:text-7xl'
          }`}
          style={{
            backgroundImage: `linear-gradient(135deg, #FFFFFF 0%, ${colors.primary} 48%, ${colors.secondary} 100%)`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: `drop-shadow(0 8px 28px ${hexRgba(colors.secondary, 0.45)})`,
          }}
        >
          {config.brandName || 'BELA MULHER'}
        </h1>

        <div
          className="h-[1px] w-24 sm:w-36 my-4"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${colors.primary} 50%, transparent 100%)`,
          }}
        />

        <p
          className={`${
            compact ? 'text-[11px] max-w-[220px]' : 'text-sm sm:text-base max-w-xl'
          } text-[#F4EFE6]/90 font-light tracking-wide leading-relaxed`}
        >
          {config.slogan || 'Salão & Estética'}
        </p>
      </div>
    </div>
  );
}
