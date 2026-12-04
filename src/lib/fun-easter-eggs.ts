/**
 * On-demand full-screen Canvas 2D milestone celebration engine.
 * Milestones: 520, 666 (headline fog + moonlight + pumpkin rain), 888, 1314, 9999.
 * Creates the Canvas solely for the duration of the effect (<= 2.8s) and guarantees
 * complete DOM removal and rAF cancellation upon completion or cancellation.
 */

export const MILESTONES = [520, 666, 888, 1314, 9999] as const;
export type MilestoneValue = (typeof MILESTONES)[number];

export interface MilestoneOptions {
  reducedMotion?: boolean;
  lang?: 'en' | 'zh';
  onComplete?: () => void;
}

interface Particle {
  kind: 'firefly' | 'pumpkin' | 'coin' | 'comet' | 'mist';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  rotation: number;
  vr: number;
  phase: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

/**
 * Returns the highest milestone crossed between `prevCount` and `nextCount`
 * (`prevCount < m <= nextCount`), or `null` if none.
 */
export function checkMilestoneCrossing(
  prevCount: number,
  nextCount: number,
): MilestoneValue | null {
  if (!Number.isFinite(prevCount) || !Number.isFinite(nextCount)) return null;
  if (nextCount <= prevCount || prevCount < 0) return null;

  let crossed: MilestoneValue | null = null;
  for (const m of MILESTONES) {
    if (prevCount < m && nextCount >= m) {
      crossed = m;
    }
  }
  return crossed;
}

function getMilestoneLabel(milestone: MilestoneValue, lang: 'en' | 'zh'): string {
  const labels: Record<MilestoneValue, { en: string; zh: string }> = {
    520: { en: '520 · Spectral Fireflies', zh: '520 · 幽光萤火' },
    666: { en: '666 · Midnight Awakening', zh: '666 · 午夜降临' },
    888: { en: '888 · Gilded Harvest', zh: '888 · 鎏金南瓜雨' },
    1314: { en: '1314 · Astral Vigil', zh: '1314 · 永恒星河' },
    9999: { en: '9999 · Grand Haunting', zh: '9999 · 万圣终章' },
  };
  return labels[milestone][lang];
}

function drawPumpkinGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rotation: number,
  alpha: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;

  // Soft outer glow
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 0.7;

  // Pumpkin lobes
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.72, size * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stem
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(-size * 0.1, -size * 0.76, size * 0.2, size * 0.26);

  // Carved eyes & grin cutout
  ctx.fillStyle = '#1b0d24';
  ctx.beginPath();
  ctx.moveTo(-size * 0.34, -size * 0.04);
  ctx.lineTo(-size * 0.16, -size * 0.22);
  ctx.lineTo(-size * 0.08, -size * 0.02);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size * 0.34, -size * 0.04);
  ctx.lineTo(size * 0.16, -size * 0.22);
  ctx.lineTo(size * 0.08, -size * 0.02);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, size * 0.1, size * 0.32, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.lineWidth = Math.max(1.5, size * 0.11);
  ctx.strokeStyle = '#1b0d24';
  ctx.stroke();

  ctx.restore();
}

function createParticles(
  milestone: MilestoneValue,
  width: number,
  height: number,
  reducedMotion: boolean,
): Particle[] {
  const areaFactor = Math.min(1.35, Math.max(0.55, (width * height) / (1440 * 900)));
  const scale = (reducedMotion ? 0.45 : 1) * areaFactor;
  const particles: Particle[] = [];

  if (milestone === 520) {
    const count = Math.round(52 * scale);
    const colors = ['#ff5c93', '#ffb86c', '#e0aaff', '#7df9ff'];
    for (let i = 0; i < count; i += 1) {
      particles.push({
        kind: 'firefly',
        x: Math.random() * width,
        y: height * (0.45 + Math.random() * 0.6),
        vx: (Math.random() - 0.5) * 45,
        vy: -(48 + Math.random() * 95),
        size: 3.5 + Math.random() * 4.5,
        alpha: 0.75 + Math.random() * 0.25,
        rotation: 0,
        vr: 0,
        phase: Math.random() * Math.PI * 2,
        color: colors[i % colors.length],
        trail: [],
      });
    }
    return particles;
  }

  if (milestone === 666 || milestone === 9999) {
    // Rolling gothic mist clouds
    const mistCount = Math.round((milestone === 9999 ? 16 : 14) * scale);
    for (let i = 0; i < mistCount; i += 1) {
      particles.push({
        kind: 'mist',
        x: Math.random() * width,
        y: height * (0.35 + Math.random() * 0.65),
        vx: (i % 2 === 0 ? 1 : -1) * (24 + Math.random() * 32),
        vy: -8 - Math.random() * 12,
        size: 150 + Math.random() * 140,
        alpha: 0.24 + Math.random() * 0.16,
        rotation: 0,
        vr: 0,
        phase: Math.random() * Math.PI * 2,
        color: i % 2 === 0 ? 'rgba(139, 92, 246, 0.36)' : 'rgba(255, 138, 43, 0.24)',
        trail: [],
      });
    }

    // Pumpkin rune rain
    const pumpkinCount = Math.round((milestone === 9999 ? 44 : 38) * scale);
    const pumpkinColors = ['#ff8a2b', '#ffb347', '#ff2d70', '#a855f7'];
    for (let i = 0; i < pumpkinCount; i += 1) {
      particles.push({
        kind: 'pumpkin',
        x: Math.random() * width,
        y: -40 - Math.random() * height * 0.55,
        vx: (Math.random() - 0.5) * 75,
        vy: 190 + Math.random() * 210,
        size: 14 + Math.random() * 13,
        alpha: 0.92,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 4.2,
        phase: Math.random() * Math.PI * 2,
        color: pumpkinColors[i % pumpkinColors.length],
        trail: [],
      });
    }
  }

  if (milestone === 888) {
    const coinCount = Math.round(54 * scale);
    for (let i = 0; i < coinCount; i += 1) {
      particles.push({
        kind: 'coin',
        x: Math.random() * width,
        y: -30 - Math.random() * height * 0.5,
        vx: (Math.random() - 0.5) * 55,
        vy: 230 + Math.random() * 200,
        size: 8 + Math.random() * 7,
        alpha: 0.92,
        rotation: Math.random() * Math.PI * 2,
        vr: 4 + Math.random() * 5,
        phase: Math.random() * Math.PI * 2,
        color: i % 3 === 0 ? '#ffd166' : '#f59e0b',
        trail: [],
      });
    }
  }

  if (milestone === 1314 || milestone === 9999) {
    const cometCount = Math.round((milestone === 9999 ? 24 : 36) * scale);
    const colors = ['#7df9ff', '#c084fc', '#f472b6', '#f8fafc'];
    for (let i = 0; i < cometCount; i += 1) {
      particles.push({
        kind: 'comet',
        x: Math.random() * width,
        y: Math.random() * height * 0.45,
        vx: (Math.random() > 0.35 ? 1 : -1) * (140 + Math.random() * 180),
        vy: 90 + Math.random() * 130,
        size: 3 + Math.random() * 3.5,
        alpha: 0.95,
        rotation: 0,
        vr: 0,
        phase: Math.random() * Math.PI * 2,
        color: colors[i % colors.length],
        trail: [],
      });
    }
  }

  return particles;
}

/**
 * Triggers a full-screen Canvas celebration for `milestone`.
 * Returns a cancel/cleanup function that immediately aborts and disposes the Canvas.
 */
export function triggerFullscreenEasterEgg(
  milestone: MilestoneValue,
  options: MilestoneOptions = {},
): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    options.onComplete?.();
    return () => {};
  }

  const prefersReduced =
    options.reducedMotion ??
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const lang = options.lang ?? 'en';
  const durationMs = prefersReduced ? 1150 : 2650;

  // Ensure only one milestone canvas exists at a time
  document
    .querySelectorAll('canvas[data-haunted-milestone="true"]')
    .forEach((existing) => existing.remove());

  const canvas = document.createElement('canvas');
  canvas.dataset.hauntedMilestone = 'true';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    pointerEvents: 'none',
    zIndex: '9500',
  });
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    options.onComplete?.();
    return () => {};
  }

  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  let width = window.innerWidth;
  let height = window.innerHeight;
  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  const particles = createParticles(milestone, width, height, prefersReduced);
  const label = getMilestoneLabel(milestone, lang);

  let rafId = 0;
  let disposed = false;
  let elapsed = 0;
  let lastTs = performance.now();
  let isPaused = document.visibilityState === 'hidden';

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', resize);
    ctx.clearRect(0, 0, width, height);
    canvas.remove();
    options.onComplete?.();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      isPaused = true;
    } else {
      isPaused = false;
      lastTs = performance.now();
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', resize);

  const frame = (now: number) => {
    if (disposed) return;
    const rawDt = (now - lastTs) / 1000;
    lastTs = now;

    if (!isPaused) {
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      elapsed += dt * 1000;
      const progress = Math.min(1, elapsed / durationMs);
      const fadeOut = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;

      ctx.clearRect(0, 0, width, height);

      // Headline 666 moonlight radial flash in the opening 480ms
      if ((milestone === 666 || milestone === 9999) && progress < 0.38) {
        const flashAlpha = Math.sin((progress / 0.38) * Math.PI) * 0.28;
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.22,
          20,
          width * 0.5,
          height * 0.22,
          Math.max(width, height) * 0.72,
        );
        grad.addColorStop(0, `rgba(226, 232, 255, ${flashAlpha.toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(147, 51, 234, ${(flashAlpha * 0.45).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(12, 8, 19, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      for (const p of particles) {
        p.phase += dt * 3.5;

        if (p.kind === 'mist') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const grad = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.size);
          grad.addColorStop(0, p.color);
          grad.addColorStop(1, 'rgba(12, 8, 19, 0)');
          ctx.save();
          ctx.globalAlpha = p.alpha * fadeOut;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === 'firefly') {
          p.x += (p.vx + Math.sin(p.phase) * 28) * dt;
          p.y += p.vy * dt;
          const pulse = 0.55 + 0.45 * Math.sin(p.phase * 1.4);
          ctx.save();
          ctx.globalAlpha = p.alpha * pulse * fadeOut;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = p.size * 3.2;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === 'pumpkin') {
          p.x += (p.vx + Math.sin(p.phase) * 24) * dt;
          p.y += p.vy * dt;
          p.rotation += p.vr * dt;
          drawPumpkinGlyph(ctx, p.x, p.y, p.size, p.rotation, p.alpha * fadeOut, p.color);
          continue;
        }

        if (p.kind === 'coin') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rotation += p.vr * dt;
          const scaleX = Math.max(0.22, Math.abs(Math.cos(p.rotation)));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(scaleX, 1);
          ctx.globalAlpha = p.alpha * fadeOut;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 10;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fff5cc';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
          continue;
        }

        if (p.kind === 'comet') {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 9) p.trail.shift();
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          ctx.save();
          for (let ti = 0; ti < p.trail.length; ti += 1) {
            const pt = p.trail[ti];
            const ratio = (ti + 1) / p.trail.length;
            ctx.globalAlpha = p.alpha * ratio * 0.45 * fadeOut;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, p.size * ratio * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = p.alpha * fadeOut;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 14;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Subtle translucent milestone pill near upper center
      const pillAlpha = progress < 0.14 ? progress / 0.14 : fadeOut;
      if (pillAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = pillAlpha * 0.92;
        ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';
        const metrics = ctx.measureText(label);
        const padX = 20;
        const boxW = metrics.width + padX * 2;
        const boxH = 38;
        const bx = (width - boxW) / 2;
        const by = Math.max(24, height * 0.11);

        ctx.fillStyle = 'rgba(20, 12, 32, 0.78)';
        ctx.strokeStyle = milestone === 666 ? 'rgba(255, 138, 43, 0.68)' : 'rgba(255, 45, 112, 0.58)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 999);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8f4ff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, width / 2, by + boxH / 2 + 0.5);
        ctx.restore();
      }

      if (elapsed >= durationMs) {
        cleanup();
        return;
      }
    }

    rafId = requestAnimationFrame(frame);
  };

  rafId = requestAnimationFrame(frame);
  return cleanup;
}
