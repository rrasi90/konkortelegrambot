import React, { useEffect, useRef, useState } from 'react';

function cn(...classes: Array<string | undefined | false | null>): string {
  return classes.filter(Boolean).join(' ');
}

export interface LiquidGlassLogoRevealProps {
  /** Custom logo SVG or image element rendered inside the liquid-glass reveal. */
  children?: React.ReactNode;
  /** Surface theme. Defaults to dark Apple HIG palette. */
  theme?: 'dark' | 'light';
  /** Duration of the entrance shimmer/reveal animation in milliseconds. */
  durationMs?: number;
  /** Callback invoked when the reveal animation finishes. */
  onComplete?: () => void;
  /** Optional container className. */
  className?: string;
}

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform float u_progress;
uniform float u_dark;
uniform vec2 u_res;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 aspect = vec2(u_res.x / max(u_res.y, 1.0), 1.0);
  vec2 p = (v_uv - 0.5) * aspect;
  float dist = length(p);

  // Subtle organic liquid lens ripple around the centered emblem
  float n = noise(p * 3.2 + vec2(u_time * 0.25, -u_time * 0.18));
  float ringRadius = mix(0.04, 0.42, smoothstep(0.0, 1.0, u_progress));
  float ring = exp(-pow((dist - ringRadius) * 14.0, 2.0));
  float innerGlow = exp(-dist * dist * (u_dark > 0.5 ? 11.0 : 9.0));

  vec3 baseDark = vec3(0.027, 0.035, 0.055);   // #07090e (Obsidian Sapphire)
  vec3 baseLight = vec3(0.953, 0.961, 0.976);  // #f3f5f9 (Mineral Daylight)
  vec3 accentDark = vec3(0.227, 0.608, 1.0);   // #3a9bff
  vec3 accentLight = vec3(0.0, 0.400, 0.863);  // #0066dc

  vec3 bg = mix(baseLight, baseDark, u_dark);
  vec3 accent = mix(accentLight, accentDark, u_dark);

  // Specular sweep across the glass surface
  float sweepPos = mix(-1.1, 1.1, u_progress);
  float sweep = exp(-pow((p.x * 0.85 + p.y * 0.55 - sweepPos) * 4.5, 2.0));

  float fadeOut = 1.0 - smoothstep(0.75, 1.0, u_progress);
  float alphaRing = ring * (0.28 + 0.14 * n) * fadeOut;
  float alphaGlow = innerGlow * (0.16 + 0.08 * n) * (0.65 + 0.35 * fadeOut);
  float alphaSweep = sweep * 0.12 * fadeOut;

  vec3 col = bg;
  col = mix(col, accent, clamp(alphaGlow, 0.0, 0.32));
  col = mix(col, mix(accent, vec3(1.0), 0.55), clamp(alphaRing, 0.0, 0.5));
  col += mix(accent, vec3(1.0), 0.7) * alphaSweep * (u_dark > 0.5 ? 0.9 : 0.45);

  outColor = vec4(col, 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Self-contained WebGL2 Liquid Glass logo reveal tailored to the AEL mini app.
 * Automatically degrades to a pure CSS/SVG animation when WebGL2 is unavailable
 * or when `prefers-reduced-motion: reduce` is enabled.
 */
export const LiquidGlassLogoReveal: React.FC<LiquidGlassLogoRevealProps> = ({
  children,
  theme = 'dark',
  durationMs = 1500,
  onComplete,
  className,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setFallback(true);
      const timer = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete?.();
        }
      }, 320);
      return () => window.clearTimeout(timer);
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      setFallback(true);
      return;
    }

    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      gl = null;
    }

    if (!gl) {
      setFallback(true);
      const timer = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete?.();
        }
      }, durationMs);
      return () => window.clearTimeout(timer);
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vert || !frag) {
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      setFallback(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      setFallback(true);
      return;
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      setFallback(true);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, 'a_pos');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uProgress = gl.getUniformLocation(program, 'u_progress');
    const uDark = gl.getUniformLocation(program, 'u_dark');
    const uRes = gl.getUniformLocation(program, 'u_res');

    gl.useProgram(program);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const resize = () => {
      if (!canvas || !gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
    };

    resize();
    window.addEventListener('resize', resize);

    const start = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      if (!gl || !canvas) return;
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / Math.max(1, durationMs));
      gl.uniform1f(uTime, elapsed / 1000);
      gl.uniform1f(uProgress, progress);
      gl.uniform1f(uDark, theme === 'dark' ? 1.0 : 0.0);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(frame);
      } else if (!completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
      gl?.deleteBuffer(buffer);
      gl?.deleteProgram(program);
    };
  }, [durationMs, onComplete, theme]);

  return (
    <div
      className={cn(
        'relative flex h-full w-full items-center justify-center overflow-hidden',
        theme === 'dark' ? 'bg-[#07090e] text-[#f2f4f8]' : 'bg-[#f3f5f9] text-[#11141c]',
        className
      )}
    >
      {!fallback ? (
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        />
      ) : (
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle at 50% 48%, rgba(58,155,255,0.18), transparent 58%)'
                : 'radial-gradient(circle at 50% 48%, rgba(0,102,220,0.12), transparent 58%)',
          }}
        />
      )}
      <div className="relative z-10 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
};
