import React, { useEffect, useRef } from 'react';
import type { OceanThemeId } from '../types';
import { OCEAN_THEMES } from '../utils/ocean';

interface OceanBackgroundProps {
  themeId: OceanThemeId;
  paused?: boolean;
}

export const OceanBackground: React.FC<OceanBackgroundProps> = ({ themeId, paused = false }) => {
  const theme = OCEAN_THEMES[themeId];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);
  const pausedRef = useRef(paused);

  useEffect(() => {
    themeRef.current = OCEAN_THEMES[themeId];
  }, [themeId]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastDraw = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    resize();
    window.addEventListener('resize', resize);

    const renderWaves = (nowMs: number) => {
      const currentTheme = themeRef.current;
      const t = nowMs * 0.001;
      const horizonY = height * 0.24;

      ctx.clearRect(0, 0, width, height);

      // Subtle caustic light ribbons
      ctx.strokeStyle = currentTheme.causticColor;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 5; i += 1) {
        const yBase = horizonY + 42 + i * ((height - horizonY) / 5.4);
        ctx.beginPath();
        for (let x = 0; x <= width; x += 48) {
          const wave =
            Math.sin(x * 0.0045 + t * (0.35 + i * 0.05) + i * 1.4) * (7 + i * 1.4) +
            Math.cos(x * 0.002 - t * 0.22 + i) * 4;
          const y = yBase + wave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Gentle layered wave crests
      const waveLayers = 4;
      for (let layer = 0; layer < waveLayers; layer += 1) {
        const layerProgress = layer / waveLayers;
        const baseY = horizonY + 14 + layerProgress * (height - horizonY) * 0.72;
        const amp = 8 + layer * 4;
        const freq = 0.0038 - layer * 0.0005;
        const speed = (0.32 + layer * 0.1) * (layer % 2 === 0 ? 1 : -0.8);

        ctx.beginPath();
        for (let x = 0; x <= width; x += 36) {
          const y =
            baseY +
            Math.sin(x * freq + t * speed + layer * 2.1) * amp +
            Math.cos(x * freq * 1.8 - t * speed * 0.6) * (amp * 0.35);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = currentTheme.waveCrest;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    };

    const tick = (nowMs: number) => {
      if (!pausedRef.current && nowMs - lastDraw >= 45) {
        lastDraw = nowMs;
        renderWaves(nowMs);
      }
      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    renderWaves(0);
    if (!prefersReducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none"
      style={{
        background: `linear-gradient(180deg, ${theme.skyTop} 0%, ${theme.horizonGlow} 22%, ${theme.waterTop} 28%, ${theme.waterMid} 62%, ${theme.waterDeep} 100%)`,
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: theme.isLight
            ? 'radial-gradient(circle at 72% 18%, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 45%)'
            : 'radial-gradient(circle at 72% 18%, rgba(182, 232, 248, 0.16) 0%, rgba(0,0,0,0) 45%)',
        }}
      />
      <canvas
        ref={canvasRef}
        data-testid="ocean-canvas"
        className="absolute inset-0 pointer-events-none"
      />
    </div>
  );
};
