import * as React from 'react';

/**
 * Glass Folder Cards — نسخهٔ فارسی، راست‌به‌چپ و هماهنگ با سیستم طراحی اپل.
 * سه لایه: پنل پشتی با بافت هنری تولیدشده روی canvas، برگه‌های داخل پوشه،
 * و پنل شیشه‌ای مات جلو که با حرکت نشانگر یا لمس باز می‌شود.
 * بدون هیچ وابستگی خارجی یا تصویر بیرونی.
 */

export type ArtPreset = 'aurora' | 'ember' | 'dusk' | 'glacier' | 'verdant' | 'sapphire';

export type ArtRecipe = {
  style: 'marble' | 'streak';
  colors: string[];
  scale?: number;
  warp?: number;
  angle?: number;
  gloss?: number;
  veins?: number;
};

export type FolderArt = ArtPreset | ArtRecipe | 'none';

export type FolderFile = {
  name: string;
  meta?: string;
  art?: ArtPreset | ArtRecipe;
  image?: string;
};

export type GlassFolderProps = {
  label: string;
  meta?: string;
  tone?: 'light' | 'dark';
  art?: FolderArt;
  seed?: number;
  files?: FolderFile[];
  /** اکشن هنگام کلیک روی پوشه (مثلاً بازکردن فلش‌کارت‌های همان درس). */
  onOpen?: () => void;
  /** عرض به پیکسل؛ ارتفاع به‌صورت خودکار مقیاس می‌شود. */
  width?: number;
  appear?: boolean;
  appearDelay?: number;
  className?: string;
  style?: React.CSSProperties;
};

export const ART_PRESETS: Record<ArtPreset, ArtRecipe> = {
  sapphire: {
    style: 'streak',
    colors: ['#0a1628', '#103566', '#0071e3', '#2997ff', '#7ac1ff', '#e8f3ff'],
    scale: 0.72,
    warp: 1.5,
    angle: -0.52,
    gloss: 0.28,
    veins: 0,
  },
  aurora: {
    style: 'streak',
    colors: ['#f4efe9', '#e9c2b8', '#c2433f', '#2a1e2a', '#22395e', '#6f97c2', '#e5edf4'],
    scale: 0.7,
    warp: 1.4,
    angle: -0.62,
    gloss: 0.18,
    veins: 0,
  },
  ember: {
    style: 'marble',
    colors: ['#07090c', '#16252c', '#3d5f68', '#1a1416', '#a3201a', '#ef4a2b', '#ff8a5c'],
    scale: 0.62,
    warp: 3.2,
    angle: -0.5,
    gloss: 0.55,
    veins: 0.6,
  },
  dusk: {
    style: 'marble',
    colors: ['#120c18', '#3e2850', '#8f6c9c', '#2b1a24', '#b3502f', '#eab08a', '#fbe7d2'],
    scale: 0.75,
    warp: 3.6,
    angle: 0.8,
    gloss: 0.5,
    veins: 0.5,
  },
  glacier: {
    style: 'streak',
    colors: ['#f7f8fa', '#d9e2ea', '#9fb4c7', '#e8edf2', '#bccbd8', '#ffffff'],
    scale: 0.7,
    warp: 1.6,
    angle: 0.35,
    gloss: 0.25,
    veins: 0,
  },
  verdant: {
    style: 'marble',
    colors: ['#070b08', '#173024', '#4f7a5a', '#141812', '#a7843a', '#e9cf87', '#fbf3d6'],
    scale: 0.7,
    warp: 3.4,
    angle: 2.1,
    gloss: 0.5,
    veins: 0.5,
  },
};

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = /^[0-9a-f]{6}$/i.test(h) ? parseInt(h, 16) : 0x808080;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function makeFbm(seed: number): (x: number, y: number, octaves: number) => number {
  const r = rng(seed);
  const perm = new Uint8Array(512);
  const grad = new Float32Array(512);
  const p: number[] = [];
  for (let i = 0; i < 256; i++) p.push(i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) {
    const a = r() * Math.PI * 2;
    grad[i * 2] = Math.cos(a);
    grad[i * 2 + 1] = Math.sin(a);
  }
  const noise = (x: number, y: number): number => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const X = xi & 255;
    const Y = yi & 255;
    const h00 = perm[X + perm[Y]] * 2;
    const h10 = perm[X + 1 + perm[Y]] * 2;
    const h01 = perm[X + perm[Y + 1]] * 2;
    const h11 = perm[X + 1 + perm[Y + 1]] * 2;
    const d00 = grad[h00] * xf + grad[h00 + 1] * yf;
    const d10 = grad[h10] * (xf - 1) + grad[h10 + 1] * yf;
    const d01 = grad[h01] * xf + grad[h01 + 1] * (yf - 1);
    const d11 = grad[h11] * (xf - 1) + grad[h11 + 1] * (yf - 1);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    return d00 + u * (d10 - d00) + v * (d01 - d00 + u * (d11 - d01 - d10 + d00));
  };
  return (x, y, octaves) => {
    let sum = 0;
    let amp = 0.5;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise(x, y);
      const nx = 1.6 * x + 1.2 * y + 7.1;
      y = -1.2 * x + 1.6 * y + 3.3;
      x = nx;
      amp *= 0.5;
    }
    return sum;
  };
}

type ArtJob = {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  step: (rows: number) => boolean;
};

function createArtJob(width: number, height: number, recipe: ArtRecipe, seed: number): ArtJob {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const colors = recipe.colors.length >= 2 ? recipe.colors : ['#111111', '#eeeeee'];
  const stops = colors.map((c, i) => ({ t: i / (colors.length - 1), c: hexToRgb(c) }));
  const scale = recipe.scale ?? 0.7;
  const warp = recipe.warp ?? 3;
  const gloss = recipe.gloss ?? 0.4;
  const veins = recipe.veins ?? 0;
  const streak = recipe.style === 'streak';
  const fbm = makeFbm(seed * 977 + 13);
  const r = rng(seed + 1);
  const ox = r() * 50;
  const oy = r() * 50;
  const angle = (recipe.angle ?? 0) + (r() - 0.5) * 0.5;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const m = Math.min(w, h);
  const gw = Math.ceil(w / 2) + 3;
  const gh = Math.ceil(h / 2) + 3;
  const G = new Float32Array(gw * gh);
  const GQ = new Float32Array(gw * gh);
  const F = new Float32Array(w * h);
  const Q = new Float32Array(w * h);
  const pixels = new Uint8ClampedArray(w * h * 4);
  let row = 0;

  const field = (gy: number) => {
    for (let gx = 0; gx < gw; gx++) {
      const u = ((gx - 1) * 2 - w / 2) / m;
      const v = ((gy - 1) * 2 - h / 2) / m;
      let px = (u * ca - v * sa) * scale;
      let py = (u * sa + v * ca) * scale;
      if (streak) {
        px *= 0.14;
        py *= 2.2;
      }
      px += ox;
      py += oy;
      const qx = fbm(px, py, 3);
      const qy = fbm(px + 5.2, py + 1.3, 3);
      const rx = fbm(px + warp * qx + 1.7, py + warp * qy + 9.2, 3);
      const ry = fbm(px + warp * qx + 8.3, py + warp * qy + 2.8, 3);
      G[gy * gw + gx] = fbm(px + warp * rx, py + warp * ry, 4);
      GQ[gy * gw + gx] = Math.sqrt(qx * qx + qy * qy);
    }
  };

  const upsample = () => {
    const cr = (a: number, b: number, c: number, d: number) => (-a + 9 * b + 9 * c - d) / 16;
    const T = new Float32Array(w * gh);
    for (let gy = 0; gy < gh; gy++) {
      const rOff = gy * gw;
      for (let x = 0; x < w; x++) {
        const c = (x >> 1) + 1;
        T[gy * w + x] = x & 1 ? cr(G[rOff + c - 1], G[rOff + c], G[rOff + c + 1], G[rOff + c + 2]) : G[rOff + c];
      }
    }
    for (let y = 0; y < h; y++) {
      const c = (y >> 1) + 1;
      for (let x = 0; x < w; x++) {
        F[y * w + x] =
          y & 1 ? cr(T[(c - 1) * w + x], T[c * w + x], T[(c + 1) * w + x], T[(c + 2) * w + x]) : T[c * w + x];
        const gx = (x >> 1) + 1;
        const q0 = GQ[c * gw + gx];
        const qx = x & 1 ? (q0 + GQ[c * gw + gx + 1]) / 2 : q0;
        const q1 = y & 1 ? (x & 1 ? (GQ[(c + 1) * gw + gx] + GQ[(c + 1) * gw + gx + 1]) / 2 : GQ[(c + 1) * gw + gx]) : qx;
        Q[y * w + x] = (qx + q1) / 2;
      }
    }
  };

  const colorize = () => {
    const sample: number[] = [];
    const stride = Math.max(1, Math.floor(F.length / 4096));
    for (let i = 0; i < F.length; i += stride) sample.push(F[i]);
    sample.sort((a, b) => a - b);
    const lo = sample[Math.floor(sample.length * 0.02)];
    const hi = sample[Math.floor(sample.length * 0.98)];
    const k = 1 / (hi - lo || 1);
    const lx = -0.55;
    const ly = -0.65;
    const lz = 0.52;
    const slope = k * m * 0.012;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        let t = (F[i] - lo) * k;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        let j = 1;
        while (j < stops.length - 1 && stops[j].t < t) j++;
        const a = stops[j - 1];
        const b = stops[j];
        let f = (t - a.t) / (b.t - a.t || 1);
        f = f < 0 ? 0 : f > 1 ? 1 : f;
        f = f * f * (3 - 2 * f);
        const gx = (F[x < w - 1 ? i + 1 : i] - F[x > 0 ? i - 1 : i]) * slope;
        const gy = (F[y < h - 1 ? i + w : i] - F[y > 0 ? i - w : i]) * slope;
        const nd = (-gx * lx - gy * ly + lz) / Math.sqrt(gx * gx + gy * gy + 1);
        const spec = Math.pow(nd > 0 ? nd : 0, 24) * gloss * 255;
        const silk = 1 + 0.035 * Math.sin(t * 150 + Q[i] * 24);
        const vein = veins * Math.max(0, 1 - Math.abs(Q[i] - 0.42) * 14) * 0.6;
        const lit = (0.82 + 0.28 * nd) * silk * (1 - vein);
        pixels[i * 4] = (a.c[0] + (b.c[0] - a.c[0]) * f) * lit + spec;
        pixels[i * 4 + 1] = (a.c[1] + (b.c[1] - a.c[1]) * f) * lit + spec;
        pixels[i * 4 + 2] = (a.c[2] + (b.c[2] - a.c[2]) * f) * lit + spec;
        pixels[i * 4 + 3] = 255;
      }
    }
  };

  const step = (rows: number): boolean => {
    if (row >= gh) return true;
    const end = Math.min(gh, row + Math.max(1, rows));
    while (row < end) field(row++);
    if (row < gh) return false;
    upsample();
    colorize();
    return true;
  };

  return { width: w, height: h, pixels, step };
}

const recipeOf = (art: ArtPreset | ArtRecipe): ArtRecipe =>
  typeof art === 'string' ? ART_PRESETS[art] : art;

type Painted = HTMLCanvasElement;
const artCache = new Map<string, Promise<Painted>>();
const queue: { job: ArtJob; done: (c: Painted) => void }[] = [];
let pumping = false;

function pump() {
  if (pumping) return;
  pumping = true;
  const tick = () => {
    const until = performance.now() + 7;
    while (queue.length && performance.now() < until) {
      const head = queue[0];
      if (head.job.step(4)) {
        queue.shift();
        const c = document.createElement('canvas');
        c.width = head.job.width;
        c.height = head.job.height;
        c.getContext('2d')?.putImageData(
          new ImageData(head.job.pixels as Uint8ClampedArray<ArrayBuffer>, c.width, c.height),
          0,
          0
        );
        head.done(c);
      }
    }
    if (queue.length) requestAnimationFrame(tick);
    else pumping = false;
  };
  requestAnimationFrame(tick);
}

function paint(recipe: ArtRecipe, seed: number, w: number, h: number): Promise<Painted> {
  const key = JSON.stringify([recipe, seed, w, h]);
  let p = artCache.get(key);
  if (!p) {
    p = new Promise<Painted>((done) => {
      queue.push({ job: createArtJob(w, h, recipe, seed), done });
      pump();
    });
    artCache.set(key, p);
  }
  return p;
}

function ArtCanvas({
  art,
  seed,
  w,
  h,
  density,
  className,
}: {
  art: ArtPreset | ArtRecipe;
  seed: number;
  w: number;
  h: number;
  density: number;
  className?: string;
}) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = React.useState(false);
  const recipe = recipeOf(art);
  const key = JSON.stringify(recipe);
  const pw = Math.round(w * density);
  const ph = Math.round(h * density);

  React.useEffect(() => {
    let live = true;
    setReady(false);
    paint(JSON.parse(key) as ArtRecipe, seed, pw, ph).then((src) => {
      const c = ref.current;
      if (!live || !c) return;
      c.width = src.width;
      c.height = src.height;
      c.getContext('2d')?.drawImage(src, 0, 0);
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [key, seed, pw, ph]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={className}
      data-ready={ready || undefined}
      style={{ width: w, height: h, maxWidth: 'none' }}
    />
  );
}

const W = 340;
const H = 256;
const HEADROOM = 36;
const FRONT_TOP = 68;
const FRONT_H = H - FRONT_TOP;

const BACK_PATH =
  'M0 52A22 22 0 0 1 22 30L146 30C170 30 172 0 198 0L318 0A22 22 0 0 1 340 22L340 234A22 22 0 0 1 318 256L22 256A22 22 0 0 1 0 234Z';
const FRONT_PATH =
  'M0 22A22 22 0 0 1 22 0L118 0C144 0 146 28 172 28L318 28A22 22 0 0 1 340 50L340 ' +
  (FRONT_H - 22) +
  'A22 22 0 0 1 318 ' +
  FRONT_H +
  'L22 ' +
  FRONT_H +
  'A22 22 0 0 1 0 ' +
  (FRONT_H - 22) +
  'Z';

export const GlassFolder: React.FC<GlassFolderProps> = ({
  label,
  meta,
  tone = 'dark',
  art = 'sapphire',
  seed = 3,
  files = [],
  onOpen,
  width = 260,
  appear = true,
  appearDelay = 0,
  className,
  style,
}) => {
  const uid = React.useId().replace(/:/g, '');
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [entered, setEntered] = React.useState(!appear);

  const k = width / W;
  const density =
    Math.min(1.5, Math.max(1, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)) * k;

  React.useEffect(() => {
    if (!appear) return;
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setEntered(true);
      return;
    }
    let t = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        t = window.setTimeout(() => setEntered(true), appearDelay);
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(t);
    };
  }, [appear, appearDelay]);

  const visible = files.slice(0, 3);

  return (
    <div
      ref={rootRef}
      dir="rtl"
      className={'gf-root' + (className ? ' ' + className : '')}
      data-tone={tone}
      data-entered={entered || undefined}
      style={{ width, height: (H + HEADROOM) * k, ...style }}
    >
      <style>{GF_CSS}</style>
      <div
        className="gf-stage"
        style={{ transform: `translateY(${HEADROOM * k}px) scale(${k})` }}
      >
        <div className="gf-shadow" aria-hidden="true" />

        <div className="gf-back" style={{ clipPath: `path('${BACK_PATH}')` }} aria-hidden="true">
          {art !== 'none' && (
            <ArtCanvas className="gf-art" art={art} seed={seed} w={W + 20} h={H + 20} density={density} />
          )}
          <div className="gf-back-sheen" />
        </div>

        <svg className="gf-rim gf-back-rim" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <path d={BACK_PATH} />
        </svg>

        <div className="gf-files" aria-hidden="true">
          {visible.map((file, idx) => {
            const jitter = rng(hashString(file.name) + idx);
            const depth = visible.length - 1 - idx;
            const spread = (idx - (visible.length - 1) / 2) * 14;
            return (
              <div
                key={idx}
                className="gf-sheet"
                style={
                  {
                    '--gf-jx': `${((jitter() - 0.5) * 6 + spread).toFixed(1)}px`,
                    '--gf-jr': `${((jitter() - 0.5) * 3).toFixed(1)}deg`,
                    '--gf-depth': depth,
                    zIndex: idx + 1,
                  } as React.CSSProperties
                }
              >
                <span className="gf-sheet-head">
                  <span className="gf-sheet-name">{file.name}</span>
                  {file.meta && <span className="gf-sheet-meta">{file.meta}</span>}
                </span>
                <span className="gf-lines">
                  <i style={{ width: '80%' }} />
                  <i style={{ width: '92%' }} />
                  <i style={{ width: '60%' }} />
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="gf-front"
          style={{ clipPath: `path('${FRONT_PATH}')` }}
          onClick={onOpen}
          aria-label={`بازکردن فلش‌کارت‌های ${label}${meta ? ` — ${meta}` : ''}`}
        >
          <span className="gf-tint" aria-hidden="true" />
          <svg className="gf-rim gf-front-rim" viewBox={`0 0 ${W} ${FRONT_H}`} aria-hidden="true">
            <defs>
              <linearGradient id={`gf-rim-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.8" />
                <stop offset="0.4" stopColor="#fff" stopOpacity="0.24" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.1" />
              </linearGradient>
            </defs>
            <path d={FRONT_PATH} stroke={`url(#gf-rim-${uid})`} />
          </svg>
          <span className="gf-label">
            <span className="gf-title">{label}</span>
            {meta && <span className="gf-meta">{meta}</span>}
          </span>
        </button>
      </div>
    </div>
  );
};

const GF_CSS = `
.gf-root {
  --gf-ease: cubic-bezier(.22, 1, .36, 1);
  --gf-spring: cubic-bezier(.34, 1.36, .5, 1);
  --gf-hinge: 0deg;
  --gf-lift: 28px;
  --gf-ink: #1d1d1f;
  --gf-ink-soft: rgba(29, 29, 31, .62);
  position: relative;
  display: inline-block;
  flex: none;
  vertical-align: top;
  font-family: inherit;
  isolation: isolate;
}
.gf-root[data-tone="dark"] {
  --gf-ink: #f5f5f7;
  --gf-ink-soft: rgba(245, 245, 247, .66);
}
.gf-root:hover,
.gf-root:focus-within {
  --gf-hinge: -10deg;
  --gf-lift: -24px;
}
.gf-stage {
  position: absolute;
  left: 0;
  top: 0;
  width: 340px;
  height: 256px;
  transform-origin: 0 0;
}
.gf-shadow {
  position: absolute;
  left: 18px;
  right: 18px;
  bottom: -4px;
  height: 52px;
  border-radius: 36px;
  background: rgba(16, 18, 24, .28);
  filter: blur(20px);
}
.gf-root[data-tone="dark"] .gf-shadow {
  background: rgba(0, 0, 0, .58);
}
.gf-back {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: linear-gradient(180deg, #f2f2f7 0%, #e5e5ea 100%);
}
.gf-root[data-tone="dark"] .gf-back {
  background: linear-gradient(180deg, #2c2c2e 0%, #141416 100%);
}
.gf-art {
  position: absolute;
  left: -10px;
  top: -10px;
  max-width: none;
  object-fit: cover;
  opacity: 0;
  transition: opacity .8s var(--gf-ease);
}
.gf-art[data-ready] {
  opacity: 1;
}
.gf-back-sheen {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(255,255,255,.18) 0%, rgba(255,255,255,0) 32%);
}
.gf-rim {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
  fill: none;
}
.gf-back-rim { width: 340px; height: 256px; }
.gf-back-rim path { stroke: rgba(255,255,255,.4); stroke-width: 1; }
.gf-root[data-tone="dark"] .gf-back-rim path { stroke: rgba(255,255,255,.16); }
.gf-files {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  clip-path: inset(-200px -200px 10px -200px);
}
.gf-sheet {
  position: absolute;
  left: 34px;
  top: 84px;
  width: 272px;
  height: 158px;
  border-radius: 16px;
  background: linear-gradient(180deg, #ffffff 0%, #f5f5f7 100%);
  box-shadow: 0 0 0 .5px rgba(0,0,0,.1), 0 10px 22px -8px rgba(0,0,0,.22);
  transform-origin: 50% 100%;
  transform:
    translate(var(--gf-jx, 0px), calc(var(--gf-lift) + var(--gf-depth, 0) * -12px))
    rotate(var(--gf-jr, 0deg));
  transition: transform .65s var(--gf-spring), opacity .6s var(--gf-ease);
}
.gf-root[data-tone="dark"] .gf-sheet {
  background: linear-gradient(180deg, #2c2c30 0%, #1c1c1f 100%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 0 0 .5px rgba(255,255,255,.08), 0 12px 24px -8px rgba(0,0,0,.6);
}
.gf-sheet-head {
  position: absolute;
  inset-inline: 14px;
  top: 12px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  white-space: nowrap;
}
.gf-sheet-name {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 13px;
  font-weight: 700;
  color: #1d1d1f;
}
.gf-sheet-meta {
  flex: none;
  font-size: 11px;
  color: rgba(29,29,31,.55);
}
.gf-root[data-tone="dark"] .gf-sheet-name { color: #f5f5f7; }
.gf-root[data-tone="dark"] .gf-sheet-meta { color: rgba(245,245,247,.62); }
.gf-lines {
  position: absolute;
  inset-inline: 14px;
  top: 42px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.gf-lines i {
  display: block;
  height: 5px;
  border-radius: 3px;
  background: rgba(29,29,31,.08);
}
.gf-root[data-tone="dark"] .gf-lines i { background: rgba(255,255,255,.1); }
.gf-front {
  all: unset;
  box-sizing: border-box;
  position: absolute;
  left: 0;
  top: 68px;
  width: 340px;
  height: 188px;
  z-index: 10;
  cursor: pointer;
  -webkit-backdrop-filter: blur(22px) saturate(1.5);
  backdrop-filter: blur(22px) saturate(1.5);
  transform-origin: 50% 100%;
  transform: perspective(760px) rotateX(var(--gf-hinge));
  transition: transform .65s var(--gf-spring), opacity .6s var(--gf-ease);
}
.gf-front:active {
  transform: perspective(760px) rotateX(-6deg) scale(0.985);
}
.gf-front:focus-visible {
  outline: 2px solid #0071e3;
  outline-offset: 4px;
}
.gf-tint {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,.58) 45%, rgba(255,255,255,.94) 100%);
}
.gf-root[data-tone="dark"] .gf-tint {
  background: linear-gradient(180deg, rgba(22,22,26,.24) 0%, rgba(18,18,22,.68) 46%, rgba(11,11,13,.95) 100%);
}
.gf-front-rim { width: 340px; height: 188px; }
.gf-front-rim path { stroke-width: 2.2; }
.gf-root[data-tone="dark"] .gf-front-rim { opacity: .6; }
.gf-label {
  position: absolute;
  inset-inline-start: 26px;
  inset-inline-end: 26px;
  bottom: 28px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: start;
  color: var(--gf-ink);
}
.gf-title {
  font-size: 20px;
  font-weight: 800;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gf-meta {
  font-size: 14px;
  font-weight: 600;
  color: var(--gf-ink-soft);
}
.gf-root:not([data-entered]) .gf-back,
.gf-root:not([data-entered]) .gf-front { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .gf-root *, .gf-root *::before, .gf-root *::after {
    transition-duration: 0s !important;
    animation: none !important;
  }
}
`;
export default GlassFolder;
