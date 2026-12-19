import * as React from 'react';

/**
 * LiquidNavbar — نوار پایین شیشه‌ای با افکت قطرهٔ آب متحرک (الهام‌گرفته از Nimbus UI · Waterline).
 * شخصی‌سازی‌شده برای مینی‌اپ فارسی و راست‌به‌چپ با پالت روشن/تیرهٔ اپل.
 * بدون هیچ وابستگی خارجی غیر از React.
 */

export type LiquidFx = 'glow' | 'pop' | 'wave' | 'drop' | 'none';

export type LiquidNavItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
  fx?: LiquidFx;
};

export interface LiquidNavbarProps {
  items: LiquidNavItem[];
  activeIndex: number;
  onChange: (index: number, item: LiquidNavItem) => void;
  tone?: 'light' | 'dark';
  ariaLabel?: string;
  className?: string;
}

const PAD = 14;

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FRAG = `precision highp float;
uniform vec2 uRes;uniform float uDpr;uniform float uTime;uniform vec4 uPill;
uniform vec4 uBlob[6];uniform float uSy[6];uniform vec4 uRip[6];uniform vec3 uMouse;uniform float uDark;uniform float uAmb;
float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sdCap(vec2 p,vec4 B,float sy){p-=B.xy;p.y/=sy;p.x=max(abs(p.x)-B.z,0.);return(length(p)-B.w)*min(1.,sy);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float dropD(vec2 p){float d=1e4;for(int i=0;i<6;i++){if(uBlob[i].w>.5){d=smin(d,sdCap(p,uBlob[i],uSy[i]),13.);}}return d;}
float pillD(vec2 p){vec2 h=uPill.zw*.5;return sdRB(p-uPill.xy-h,h,h.y);}
float lens(float d,float w){float t=clamp(-d/w,0.,1.);return sqrt(1.-(1.-t)*(1.-t));}
float waves(vec2 p){float w=0.;
 for(int i=0;i<6;i++){vec4 R=uRip[i];if(R.w>0.){float x=length(p-R.xy)-R.z*240.;w+=R.w*exp(-R.z*1.7)*sin(x*.3)*exp(-x*x/700.);}}
 vec2 m=p-uMouse.xy;w+=uMouse.z*3.2*exp(-dot(m,m)/1000.);
 w+=uAmb*(sin(p.x*.05+uTime*1.1)*.4+sin(p.x*.12-uTime*.8+p.y*.2)*.2);return w;}
float H(vec2 p){float dp=pillD(p);return lens(dp,uPill.w*.36)*2.2+lens(dropD(p),11.)*7.2+waves(p)*smoothstep(0.,7.,-dp);}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;
 float dp=pillD(p);float dd=dropD(p);
 float h0=H(p);vec3 n=normalize(vec3(h0-H(p+vec2(1.,0.)),h0-H(p+vec2(0.,1.)),1.));
 vec3 V=vec3(0.,0.,1.);
 float spec=pow(max(dot(reflect(-normalize(vec3(-.45,-.8,.85)),n),V),0.),64.);
 float spec2=pow(max(dot(reflect(-normalize(vec3(.6,.75,.7)),n),V),0.),20.)*.28;
 float fres=clamp((1.-n.z)*3.8,0.,1.);
 float pm=smoothstep(1.,-1.,dp);float dm=smoothstep(1.,-1.,dd)*smoothstep(1.,-2.,dp);
 float sh=smoothstep(9.,-9.,dropD(p-vec2(0.,4.)))*(1.-dm)*pm*(.10+.08*uDark);
 vec3 c=vec3(0.,.18,.42)*sh;float a=sh;
 float pa=clamp(pm*(fres*.36+spec*.75+spec2),0.,1.);
 vec3 accent=mix(vec3(0.,.443,.890),vec3(.161,.592,1.),uDark);
 c=mix(vec3(1.),accent,.32*fres)*pa+c*(1.-pa);a=pa+a*(1.-pa);
 float rim=dm*(1.-smoothstep(0.,8.,-dd));
 float cres=dm*smoothstep(.12,.55,dot(n.xy,normalize(vec2(.55,.85))))*smoothstep(0.,3.,-dd);
 float body=.5+.5*clamp(-n.y*3.,-1.,1.);
 vec3 tint=mix(vec3(.82,.92,1.),vec3(.18,.46,.82),uDark);
 float da=dm*(.28+.16*body)*(1.-.18*uDark);vec3 dc=mix(tint,vec3(1.),body*.45);
 float la=rim*.24;vec3 lc=mix(vec3(0.,.443,.890),vec3(.25,.65,1.),uDark);dc=lc*la+dc*da*(1.-la);da=la+da*(1.-la);
 la=clamp(cres*.62,0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
 la=clamp(dm*(spec*1.1+spec2*.45),0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
 c=dc+c*(1.-da);a=da+a*(1.-da);
 gl_FragColor=vec4(c,a);
}`;

type Body = { x: number; v: number };
type Sat = { x: number; y: number; vx: number; vy: number; r: number; k: number };
type Rip = { x: number; y: number; age: number; amp: number };

function makeState() {
  return {
    a: { x: 0, v: 0 } as Body,
    b: { x: 0, v: 0 } as Body,
    sy: { s: 1, v: 0 },
    lead: 0 as 0 | 1,
    lagFrom: 0,
    sats: [] as Sat[],
    rips: [] as Rip[],
    t: { x: 0, cy: 0, q: 0, r: 22 },
    q: 0,
    mouse: { x: 0, y: 0, s: 0, on: false },
    moving: false,
    split: false,
    ready: false,
    w: 0,
    h: 0,
    visible: true,
    reduce: false,
    raf: 0,
    last: 0,
    time: 0,
    glc: null as null | { gl: WebGLRenderingContext; u: Record<string, WebGLUniformLocation | null> },
  };
}

function initGL(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT);
  const fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ['uRes', 'uDpr', 'uTime', 'uPill', 'uBlob', 'uSy', 'uRip', 'uMouse', 'uDark', 'uAmb']) {
    u[n] = gl.getUniformLocation(p, n);
  }
  return { gl, u };
}

export const LiquidNavbar: React.FC<LiquidNavbarProps> = ({
  items,
  activeIndex,
  onChange,
  tone = 'dark',
  ariaLabel = 'ناوبری اصلی',
  className,
}) => {
  const current = Math.max(0, Math.min(items.length - 1, activeIndex));
  const navRef = React.useRef<HTMLElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const dropRef = React.useRef<HTMLSpanElement>(null);
  const itemRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const st = React.useRef(makeState());
  const [gl, setGl] = React.useState<'on' | 'off'>('on');
  const [fx, setFx] = React.useState({ i: -1, n: 0 });
  const darkRef = React.useRef(tone === 'dark' ? 1 : 0);
  darkRef.current = tone === 'dark' ? 1 : 0;

  const draw = React.useCallback(() => {
    const s = st.current;
    const T = s.t;
    const sep = Math.abs(s.a.x - s.b.x);
    const thin = Math.min(sep / (2 * (s.q + T.r) || 1), 1);
    const r = T.r * (1 - 0.28 * thin);
    if (s.glc) {
      const { gl: g, u } = s.glc;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
      g.uniform2f(u.uRes, s.w + PAD * 2, s.h + PAD * 2);
      g.uniform1f(u.uDpr, dpr);
      g.uniform1f(u.uTime, s.time);
      g.uniform4f(u.uPill, PAD, PAD, s.w, s.h);
      const blobs = new Float32Array(24);
      const sy = new Float32Array(6).fill(1);
      const head = s.lead === 0 ? s.a : s.b;
      const tail = s.lead === 0 ? s.b : s.a;
      blobs.set(
        [
          head.x, T.cy, s.q * (1 - 0.25 * thin), T.r * (1 - 0.1 * thin),
          tail.x, T.cy, s.q * (1 - 0.78 * thin), T.r * (1 - 0.45 * thin),
        ],
        0
      );
      sy[0] = sy[1] = s.sy.s;
      s.sats.slice(0, 4).forEach((d, i) => blobs.set([d.x, d.y, 0, d.r], 8 + i * 4));
      g.uniform4fv(u.uBlob, blobs);
      g.uniform1fv(u.uSy, sy);
      const rips = new Float32Array(24);
      s.rips.slice(-6).forEach((p, i) => rips.set([p.x, p.y, p.age, p.amp], i * 4));
      g.uniform4fv(u.uRip, rips);
      g.uniform3f(u.uMouse, s.mouse.x, s.mouse.y, s.mouse.s);
      g.uniform1f(u.uDark, darkRef.current);
      g.uniform1f(u.uAmb, s.reduce ? 0 : 1);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      g.drawArrays(g.TRIANGLES, 0, 3);
    } else if (dropRef.current) {
      const left = Math.min(s.a.x, s.b.x) - s.q - r - PAD;
      const width = sep + 2 * (s.q + r);
      dropRef.current.style.width = `${width}px`;
      dropRef.current.style.transform = `translateX(${left}px) scaleY(${s.sy.s})`;
    }
  }, []);

  const step = React.useCallback((dt: number, now: number) => {
    const s = st.current;
    const T = s.t;
    s.time += dt;
    s.q += (T.q - s.q) * Math.min(1, dt * 12);
    const bodies = [s.a, s.b];
    let still = true;
    if (s.reduce) {
      s.a.x = s.b.x = T.x;
      s.a.v = s.b.v = 0;
      s.sy.s = 1;
      s.sats = [];
    } else {
      bodies.forEach((B, i) => {
        const lead = i === s.lead;
        const k = lead ? 210 : 76;
        const c = lead ? 25 : 13;
        const f = !lead && now < s.lagFrom ? 0.08 : 1;
        B.v += (k * (T.x - B.x) - c * B.v) * dt * f;
        B.x += B.v * dt;
        const lo = PAD + 6 + s.q + T.r - 3;
        const hi = PAD + s.w - 6 - s.q - T.r + 3;
        if (B.x < lo || B.x > hi) {
          s.sy.v -= Math.min(Math.abs(B.v), 900) * 0.0014;
          B.x = Math.max(lo, Math.min(hi, B.x));
          B.v *= -0.24;
        }
        if (Math.abs(T.x - B.x) > 0.3 || Math.abs(B.v) > 3) still = false;
      });
      const L = bodies[s.lead];
      const syT = 1 - 0.18 * Math.min(Math.abs(L.v) / 1500, 1);
      s.sy.v += (280 * (syT - s.sy.s) - 9 * s.sy.v) * dt;
      s.sy.s += s.sy.v * dt;
      if (Math.abs(s.sy.s - 1) > 0.002 || Math.abs(s.sy.v) > 0.02) still = false;
      const sep = Math.abs(s.a.x - s.b.x);
      const r = T.r * (1 - 0.28 * Math.min(sep / (2 * (T.q + T.r) || 1), 1));
      if (!s.split && s.moving && sep - 2 * T.q - 2 * r > -6) {
        s.split = true;
        const lo = bodies[1 - s.lead];
        const hi = bodies[s.lead];
        [0.32, 0.52, 0.74].forEach((t, j) => {
          s.sats.push({
            x: lo.x + (hi.x - lo.x) * t + (Math.random() - 0.5) * 6,
            y: T.cy + (Math.random() - 0.5) * 8,
            vx: (lo.v + hi.v) * 0.45,
            vy: (Math.random() - 0.5) * 50,
            r: 4.5 + Math.random() * 2.5 - j * 0.4,
            k: 75 + Math.random() * 85,
          });
        });
      }
      s.sats = s.sats.filter((d) => {
        d.vx += (d.k * (T.x - d.x) - 9 * d.vx) * dt;
        d.vy += (90 * (T.cy - d.y) - 7 * d.vy) * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.x = Math.max(PAD + 8 + d.r, Math.min(PAD + s.w - 8 - d.r, d.x));
        d.y = Math.max(T.cy - T.r + d.r, Math.min(T.cy + T.r - d.r, d.y));
        if (Math.abs(T.x - d.x) < T.q + T.r * 0.5) d.r -= dt * 26;
        return d.r > 0.6;
      });
      if (s.sats.length) still = false;
    }
    if (s.moving && still) {
      s.moving = false;
      if (s.split || !s.reduce) s.rips.push({ x: T.x, y: T.cy, age: 0, amp: s.split ? 1.1 : 0.65 });
    }
    s.rips.forEach((p) => (p.age += dt));
    s.rips = s.rips.filter((p) => p.age < 2.2);
    const target = s.mouse.on ? 1 : 0;
    s.mouse.s += (target - s.mouse.s) * Math.min(1, dt * 7);
  }, []);

  const loop = React.useCallback(() => {
    const s = st.current;
    if (s.raf) return;
    s.last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - s.last) / 1000, 1 / 30);
      s.last = now;
      step(dt, now);
      draw();
      const busy = s.moving || s.rips.length || s.sats.length || s.mouse.s > 0.01;
      if (s.visible && (!s.reduce || busy)) s.raf = requestAnimationFrame(tick);
      else s.raf = 0;
    };
    s.raf = requestAnimationFrame(tick);
  }, [draw, step]);

  const measure = React.useCallback(() => {
    const nav = navRef.current;
    const el = itemRefs.current[current];
    if (!nav || !el) return;
    const s = st.current;
    s.w = nav.offsetWidth;
    s.h = nav.offsetHeight;
    const T = s.t;
    T.r = el.offsetHeight / 2;
    T.q = Math.max(0, el.offsetWidth / 2 - T.r);
    T.cy = PAD + el.offsetTop + el.offsetHeight / 2;
    const nx = PAD + el.offsetLeft + el.offsetWidth / 2;
    if (!s.ready) {
      s.a.x = s.b.x = nx;
      s.q = T.q;
      s.ready = true;
    } else if (Math.abs(nx - T.x) > 0.5) {
      s.lead = Math.abs(nx - s.a.x) <= Math.abs(nx - s.b.x) ? 0 : 1;
      s.lagFrom = performance.now() + 70;
      s.moving = true;
      s.split = false;
    }
    T.x = nx;
    const cv = canvasRef.current;
    if (cv) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = s.w + PAD * 2;
      const Hh = s.h + PAD * 2;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(Hh * dpr);
        cv.style.width = `${W}px`;
        cv.style.height = `${Hh}px`;
      }
    }
    loop();
  }, [current, loop]);

  React.useEffect(() => {
    const s = st.current;
    s.reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const cv = canvasRef.current;
    s.glc = cv ? initGL(cv) : null;
    if (!s.glc) setGl('off');
    const lost = (e: Event) => {
      e.preventDefault();
      s.glc = null;
      setGl('off');
    };
    cv?.addEventListener('webglcontextlost', lost);
    const io = new IntersectionObserver(([e]) => {
      s.visible = e.isIntersecting;
      if (s.visible) loop();
    });
    if (navRef.current) io.observe(navRef.current);
    const vis = () => {
      s.visible = document.visibilityState === 'visible';
      if (s.visible) loop();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      cv?.removeEventListener('webglcontextlost', lost);
      io.disconnect();
      document.removeEventListener('visibilitychange', vis);
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, [loop]);

  React.useLayoutEffect(() => {
    measure();
  }, [measure, items.length]);

  const measureRef = React.useRef(measure);
  measureRef.current = measure;
  React.useEffect(() => {
    let lastW = -1;
    const ro = new ResizeObserver(() => {
      const w = navRef.current?.offsetWidth ?? 0;
      if (w !== lastW) {
        lastW = w;
        st.current.ready = false;
        measureRef.current();
      }
    });
    if (navRef.current) ro.observe(navRef.current);
    return () => ro.disconnect();
  }, []);

  React.useEffect(() => {
    loop();
  }, [tone, loop]);

  const local = (clientX: number, clientY: number) => {
    const r = navRef.current!.getBoundingClientRect();
    return { x: clientX - r.left + PAD, y: clientY - r.top + PAD };
  };

  const ripple = (x: number, y: number, amp: number) => {
    const s = st.current;
    if (s.reduce) return;
    s.rips.push({ x, y, age: 0, amp });
    loop();
  };

  return (
    <div className="liquid-nav-shell">
      <style dangerouslySetInnerHTML={{ __html: LIQUID_NAV_CSS }} />
      <nav
        ref={navRef}
        dir="rtl"
        className={['liquid-nav', className].filter(Boolean).join(' ')}
        data-tone={tone}
        data-gl={gl}
        aria-label={ariaLabel}
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse') return;
          const p = local(e.clientX, e.clientY);
          st.current.mouse.x = p.x;
          st.current.mouse.y = p.y;
          st.current.mouse.on = true;
          loop();
        }}
        onPointerLeave={() => {
          st.current.mouse.on = false;
          loop();
        }}
        onPointerDown={(e) => {
          const p = local(e.clientX, e.clientY);
          ripple(p.x, p.y, 0.8);
        }}
      >
        <span className="liquid-glass" aria-hidden="true" />
        <canvas className="liquid-water" ref={canvasRef} aria-hidden="true" />
        <span className="liquid-drop" ref={dropRef} aria-hidden="true" />
        {items.map((it, i) => {
          const active = i === current;
          const playing = fx.i === i && (it.fx ?? 'pop') !== 'none';
          return (
            <button
              key={it.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              className="liquid-item"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                setFx((prev) => ({ i, n: prev.n + 1 }));
                onChange(i, it);
              }}
            >
              <span
                className="ln-ico"
                key={playing ? fx.n : 0}
                data-fx={playing ? it.fx ?? 'pop' : undefined}
              >
                {it.icon}
              </span>
              <span className="ln-label">{it.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

const LIQUID_NAV_CSS = `
.liquid-nav-shell {
  position: fixed;
  bottom: max(10px, var(--safe-bottom, 0px));
  inset-inline: 0;
  z-index: 60;
  display: flex;
  justify-content: center;
  padding-inline: 12px;
  pointer-events: none;
}
.liquid-nav {
  --ln-tint: rgba(255, 255, 255, 0.68);
  --ln-fg: #1d1d1f;
  --ln-fg-soft: rgba(29, 29, 31, 0.62);
  --ln-rim: rgba(255, 255, 255, 0.9);
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
  width: min(100%, 420px);
  padding: 5px;
  border-radius: 999px;
  isolation: isolate;
  pointer-events: auto;
  font-family: inherit;
  -webkit-tap-highlight-color: transparent;
}
.liquid-nav[data-tone="dark"] {
  --ln-tint: rgba(28, 28, 30, 0.62);
  --ln-fg: #f5f5f7;
  --ln-fg-soft: rgba(245, 245, 247, 0.62);
  --ln-rim: rgba(255, 255, 255, 0.22);
}
.liquid-glass {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  z-index: -2;
  background: var(--ln-tint);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  backdrop-filter: blur(24px) saturate(180%);
  box-shadow:
    inset 0 1px 1px var(--ln-rim),
    inset 0 0 0 1px rgba(255, 255, 255, 0.14),
    0 12px 32px -12px rgba(0, 0, 0, 0.35);
}
.liquid-water {
  position: absolute;
  left: ${-PAD}px;
  top: ${-PAD}px;
  z-index: -1;
  pointer-events: none;
}
.liquid-nav[data-gl="off"] .liquid-water { display: none; }
.liquid-drop {
  display: none;
  position: absolute;
  top: 5px;
  bottom: 5px;
  left: 0;
  border-radius: 999px;
  z-index: -1;
  pointer-events: none;
  background: rgba(0, 113, 227, 0.14);
  box-shadow: inset 0 1px 1px rgba(255,255,255,0.6), inset 0 0 0 1px rgba(0,113,227,0.28);
}
.liquid-nav[data-tone="dark"] .liquid-drop {
  background: rgba(41, 151, 255, 0.22);
  box-shadow: inset 0 1px 1px rgba(255,255,255,0.25), inset 0 0 0 1px rgba(41,151,255,0.38);
}
.liquid-nav[data-gl="off"] .liquid-drop { display: block; }
.liquid-item {
  flex: 1;
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-height: 48px;
  padding: 4px 6px;
  border: 0;
  border-radius: 999px;
  background: none;
  color: var(--ln-fg-soft);
  font-family: inherit;
  cursor: pointer;
  transition: color 0.22s ease;
}
.liquid-item[aria-current="page"],
.liquid-item:hover {
  color: var(--ln-fg);
}
.liquid-item[aria-current="page"] .ln-ico svg {
  color: var(--brand);
  transform: translateY(-1px) scale(1.06);
}
.liquid-item:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}
.ln-ico { display: inline-flex; }
.ln-ico svg { width: 19px; height: 19px; transition: transform 0.35s cubic-bezier(.3,1.5,.5,1); }
.ln-label { font-size: 11px; font-weight: 700; line-height: 1.1; white-space: nowrap; }
.ln-ico[data-fx="pop"] svg { animation: lnPop .45s cubic-bezier(.3,1.5,.5,1) both; }
.ln-ico[data-fx="glow"] svg { animation: lnHop .65s cubic-bezier(.3,1.4,.5,1) both; }
.ln-ico[data-fx="wave"] svg { animation: lnWave .75s ease-in-out both; transform-origin: 50% 85%; }
.ln-ico[data-fx="drop"] svg { animation: lnDrop .7s cubic-bezier(.4,0,.3,1) both; }
@keyframes lnPop { 0% { transform: scale(.78); } 60% { transform: scale(1.16); } 100% { transform: translateY(-1px) scale(1.06); } }
@keyframes lnHop { 0% { transform: none; } 35% { transform: translateY(-4px) scale(1.04,.96); } 100% { transform: translateY(-1px) scale(1.06); } }
@keyframes lnWave { 0% { transform: none; } 25% { transform: rotate(-12deg); } 50% { transform: rotate(10deg); } 75% { transform: rotate(-6deg); } 100% { transform: translateY(-1px) scale(1.06); } }
@keyframes lnDrop { 0% { transform: none; } 30% { transform: translateY(-6px) scale(.9,1.1); } 55% { transform: translateY(2px) scale(1.18,.84); } 100% { transform: translateY(-1px) scale(1.06); } }
@media (prefers-reduced-motion: reduce) {
  .ln-ico svg { animation: none !important; transition: none !important; }
}
`;

export default LiquidNavbar;
