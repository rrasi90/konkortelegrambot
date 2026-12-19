import * as React from 'react';

/**
 * PlasmaFlowShader — پس‌زمینهٔ زندهٔ GLSL (domain-warped fBM plasma) بدون وابستگی خارجی.
 * دقیقاً همان شیدر ارسالی کاربر را با WebGL خالص (بدون نیاز به three/motion) اجرا می‌کند:
 *   - نسخهٔ شب (تیره): آبی یاقوتی عمیق روی بوم ابسیدین (#05070c) با درخشش ملایم #2b8aff
 *   - نسخهٔ روز (روشن): بوم معدنی #f0f3f8 با موج‌های بسیار نرم آبی کبالت
 *   - توقف خودکار در پس‌زمینهٔ مرورگر (visibilitychange)
 *   - احترام کامل به prefers-reduced-motion (فقط یک فریم ثابت)
 */

export interface PlasmaFlowShaderProps {
  /** سه‌رنگ اصلی شیدر: پایه، میانی، هایلایت */
  colors?: [string, string, string];
  /** سرعت حرکت: 0.5 آرام، 1 عادی، 2 سریع */
  speed?: number;
  /** شدت رگه‌های روشن (0 تا 1.5) */
  intensity?: number;
  /** دانهٔ فیلم ظریف (0 تا 0.15) */
  grain?: number;
  /** جایگاه پس‌زمینه: fixed تمام‌صفحه پشت کل برنامه */
  fixed?: boolean;
  className?: string;
}

export const PLASMA_DARK_COLORS: [string, string, string] = ['#05070c', '#0e244d', '#2b8aff'];
export const PLASMA_LIGHT_COLORS: [string, string, string] = ['#f0f3f8', '#dbe6f7', '#86b8f5'];

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
uniform float uIntensity;
uniform float uGrain;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += amp * noise(p);
    p = rot * p * 2.02 + 3.1;
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(uRes.x / max(uRes.y, 1.0), 1.0) * 2.2;
  float t = uTime * 0.08;

  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t));
  vec2 r = vec2(
    fbm(p + 3.5 * q + vec2(1.7, 9.2) + t * 1.4),
    fbm(p + 3.5 * q + vec2(8.3, 2.8) - t * 1.1)
  );
  float f = fbm(p + 3.0 * r);

  vec3 col = mix(uA, uB, clamp(f * f * 2.4, 0.0, 1.0));
  col = mix(col, uC, clamp(length(q) * length(r) * 0.9 * uIntensity, 0.0, 1.0));
  col += uC * pow(clamp(r.x * r.y * 1.6, 0.0, 1.0), 3.0) * 0.55 * uIntensity;

  // وینیِت نرم برای خوانایی بهتر متن و کارت‌ها روی لبه‌ها
  float vig = smoothstep(1.25, 0.25, length((uv - 0.5) * vec2(1.15, 1.35)));
  col = mix(uA, col, 0.35 + 0.65 * vig);

  col += (hash(uv * uRes + fract(uTime)) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export const PlasmaFlowShader: React.FC<PlasmaFlowShaderProps> = ({
  colors = PLASMA_DARK_COLORS,
  speed = 0.65,
  intensity = 0.78,
  grain = 0.03,
  fixed = true,
  className,
}) => {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const uniformsRef = React.useRef<{
    uTime: WebGLUniformLocation | null;
    uRes: WebGLUniformLocation | null;
    uA: WebGLUniformLocation | null;
    uB: WebGLUniformLocation | null;
    uC: WebGLUniformLocation | null;
    uIntensity: WebGLUniformLocation | null;
    uGrain: WebGLUniformLocation | null;
  } | null>(null);
  const glRef = React.useRef<WebGLRenderingContext | null>(null);
  const paramsRef = React.useRef({ colors, speed, intensity, grain });
  paramsRef.current = { colors, speed, intensity, grain };

  const [c1, c2, c3] = colors;

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: false,
      });
    } catch {
      return;
    }
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uniforms = {
      uTime: gl.getUniformLocation(program, 'uTime'),
      uRes: gl.getUniformLocation(program, 'uRes'),
      uA: gl.getUniformLocation(program, 'uA'),
      uB: gl.getUniformLocation(program, 'uB'),
      uC: gl.getUniformLocation(program, 'uC'),
      uIntensity: gl.getUniformLocation(program, 'uIntensity'),
      uGrain: gl.getUniformLocation(program, 'uGrain'),
    };
    glRef.current = gl;
    uniformsRef.current = uniforms;

    let time = 12;
    let raf = 0;
    let last = performance.now();
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const applyUniforms = () => {
      const p = paramsRef.current;
      const a = hexToRgb(p.colors[0]);
      const b = hexToRgb(p.colors[1]);
      const c = hexToRgb(p.colors[2]);
      gl!.uniform3f(uniforms.uA, a[0], a[1], a[2]);
      gl!.uniform3f(uniforms.uB, b[0], b[1], b[2]);
      gl!.uniform3f(uniforms.uC, c[0], c[1], c[2]);
      gl!.uniform1f(uniforms.uIntensity, p.intensity);
      gl!.uniform1f(uniforms.uGrain, p.grain);
    };

    const draw = () => {
      applyUniforms();
      gl!.uniform1f(uniforms.uTime, time);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl!.viewport(0, 0, w, h);
      gl!.uniform2f(uniforms.uRes, w, h);
      draw();
    };

    const loop = (now: number) => {
      const dt = Math.min(now - last, 64) / 1000;
      last = now;
      time += dt * paramsRef.current.speed;
      draw();
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      if (still || raf || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    resize();
    start();

    const onVisibility = () => (document.hidden ? stop() : start());
    const onContextLost = (event: Event) => {
      event.preventDefault();
      stop();
    };
    const onContextRestored = () => {
      resize();
      start();
    };
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    return () => {
      stop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      canvas.removeEventListener('webglcontextrestored', onContextRestored, false);
      gl!.deleteBuffer(buf);
      gl!.deleteProgram(program);
      gl!.deleteShader(vs);
      gl!.deleteShader(fs);
      glRef.current = null;
      uniformsRef.current = null;
    };
  }, []);

  // بازرندر فوری هنگام تغییر تم (روز ↔ شب) حتی در حالت reduced-motion
  React.useEffect(() => {
    const gl = glRef.current;
    const u = uniformsRef.current;
    if (!gl || !u) return;
    const a = hexToRgb(c1);
    const b = hexToRgb(c2);
    const c = hexToRgb(c3);
    gl.uniform3f(u.uA, a[0], a[1], a[2]);
    gl.uniform3f(u.uB, b[0], b[1], b[2]);
    gl.uniform3f(u.uC, c[0], c[1], c[2]);
    gl.uniform1f(u.uIntensity, intensity);
    gl.uniform1f(u.uGrain, grain);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }, [c1, c2, c3, intensity, grain]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={[
        fixed ? 'fixed inset-0 -z-10 h-full w-full pointer-events-none' : 'absolute inset-0 -z-10 h-full w-full pointer-events-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ backgroundColor: c1 }}
    />
  );
};

export default PlasmaFlowShader;
