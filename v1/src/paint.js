// Jerzyk: paint engine — GPU stamp accumulation, a CPU wet-film grid and drip particles that run in real time.
import * as THREE from 'three';
import { WALL, FLUIDS, SPRAY, MARKER } from './config.js';

const MAX_STAMPS = 6000;
const MAX_DRIPS = 240;
const V_MIN = 0.7;

const HASH = /* glsl */`
uint pcg(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
float rnd(uvec2 p, uint seed) {
  return float(pcg(p.x + pcg(p.y + pcg(seed)))) * (1.0 / 4294967295.0);
}
float hash1(float x) {
  return float(pcg(uint(int(x) + 32768))) * (1.0 / 4294967295.0);
}
`;

const VERT = /* glsl */`
attribute vec4 aPos;
attribute vec4 aCol;
attribute vec4 aMisc;
uniform vec2 uWall;
varying vec2 vP;
varying vec3 vCol;
varying float vAmount;
varying float vKind;
varying float vSeed;
varying float vAng;
varying vec2 vParam;
void main() {
  float ext = aPos.w < 0.5 ? 2.7 : 1.2;
  vP = position.xy * ext;
  vec2 w = aPos.xy + position.xy * aPos.z * ext;
  vCol = aCol.rgb;
  vAmount = aCol.a;
  vKind = aPos.w;
  vSeed = aMisc.x;
  vAng = aMisc.y;
  vParam = aMisc.zw;
  gl_Position = vec4(w / uWall * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FRAG = /* glsl */`
precision highp float;
uniform float uPass;
uniform float uCover;
varying vec2 vP;
varying vec3 vCol;
varying float vAmount;
varying float vKind;
varying float vSeed;
varying float vAng;
varying vec2 vParam;
${HASH}
void main() {
  float r = length(vP);
  uvec2 cell = uvec2(gl_FragCoord.xy);
  uint seed = uint(vSeed);
  float a = 0.0;
  float wet = 0.0;
  float bulge = 0.0;
  float thick = 0.0;
  if (vKind < 0.5) {
    float dusty = vParam.x;
    float spit = vParam.y;
    float core = exp(-r * r * 1.15);
    float halo = (0.018 + 0.075 * dusty) * exp(-r * r * 0.32);
    float h = vAmount * (core + halo);
    float pc = 1.0 - exp(-h / uCover);
    float n1 = rnd(cell, seed);
    a = step(n1, pc) * (0.8 + 0.2 * rnd(cell, seed + 77u));
    uvec2 c2 = cell / 3u;
    float n2 = rnd(c2, seed + 191u);
    float pd = (0.0035 + 0.02 * dusty + 0.05 * spit) * (core * 0.5 + halo * 16.0) * min(vAmount / 0.004, 1.6);
    vec2 jit = vec2(rnd(c2, seed + 5u), rnd(c2, seed + 9u)) - 0.5;
    float dd = length(fract(gl_FragCoord.xy / 3.0) - 0.5 - jit * 0.45);
    float drop = step(n2, pd) * smoothstep(0.36, 0.2, dd);
    a = max(a, drop);
    wet = clamp(h / 0.04, 0.0, 1.0);
    thick = h * 1.5;
  } else if (vKind < 1.5) {
    vec2 dir = vec2(cos(vAng), sin(vAng));
    float q = dot(vP, vec2(-dir.y, dir.x));
    uint ss = uint(vParam.y);
    float edgeN = rnd(cell / 2u, ss);
    float disc = smoothstep(1.0, 0.84, r + (edgeN - 0.5) * 0.12);
    float sx = q * 7.0 + vParam.y * 0.37;
    float fl = floor(sx);
    float s = mix(hash1(fl), hash1(fl + 1.0), smoothstep(0.0, 1.0, sx - fl));
    float grain = rnd(cell, ss + 3u);
    float cov = smoothstep(0.0, 0.3, vAmount * 1.25 - s * 0.85 - grain * 0.4 + 0.12);
    a = disc * cov;
    wet = a;
    thick = 0.04 * a;
  } else {
    float edge = smoothstep(1.0, 0.7, r);
    a = edge;
    wet = edge;
    bulge = vAmount * sqrt(max(0.0, 1.0 - r * r));
    thick = vParam.x * edge;
  }
  if (uPass < 0.5) gl_FragColor = vec4(vCol * a, a);
  else gl_FragColor = vec4(wet, bulge, thick, 0.0);
}
`;

function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function h2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >>> 13)) * 1274126177 | 0;
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967295;
}

export class Paint {
  constructor(renderer) {
    this.renderer = renderer;
    const gl = renderer.getContext();
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.tw = maxTex >= 4096 ? 4096 : 2048;
    this.th = this.tw / 2;
    const opts = {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
      colorSpace: THREE.NoColorSpace,
    };
    this.colorRT = new THREE.WebGLRenderTarget(this.tw, this.th, opts);
    this.auxRT = new THREE.WebGLRenderTarget(this.tw, this.th, opts);
    this.colorRT.texture.wrapS = this.colorRT.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.auxRT.texture.wrapS = this.auxRT.texture.wrapT = THREE.ClampToEdgeWrapping;

    this.gw = 832;
    this.gh = 416;
    this.cell = WALL.w / this.gw;
    this.cellMM2 = (this.cell * 1000) ** 2;
    const n = this.gw * this.gh;
    this.h = new Float32Array(n);
    this.tt = new Float32Array(n);
    this.fl = new Uint8Array(n);
    this.cr = new Float32Array(n);
    this.cg = new Float32Array(n);
    this.cb = new Float32Array(n);
    this.brk = new Float32Array(n);
    this.flag = new Uint8Array(n);
    this.chX = new Float32Array(n);
    this.chT = new Float32Array(n).fill(-1e9);
    for (let j = 0; j < this.gh; j++) {
      for (let i = 0; i < this.gw; i++) {
        this.brk[j * this.gw + i] = 0.72 + 0.56 * (0.6 * vnoise(i * 0.31, j * 0.31) + 0.4 * h2(i, j));
      }
    }
    this.cand = [];
    this.drips = [];
    this.now = 0;
    this.wetUntil = 0;
    this.dryAcc = 0;
    this.track = null;
    this.changed = 0;
    this.seed = 1;
    this._pool = 0;
    this._poolSeed = -1;
    this._lastAng = 0;

    this.count = 0;
    this.aPos = new Float32Array(MAX_STAMPS * 4);
    this.aCol = new Float32Array(MAX_STAMPS * 4);
    this.aMisc = new Float32Array(MAX_STAMPS * 4);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.bPos = new THREE.InstancedBufferAttribute(this.aPos, 4).setUsage(THREE.DynamicDrawUsage);
    this.bCol = new THREE.InstancedBufferAttribute(this.aCol, 4).setUsage(THREE.DynamicDrawUsage);
    this.bMisc = new THREE.InstancedBufferAttribute(this.aMisc, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPos', this.bPos);
    g.setAttribute('aCol', this.bCol);
    g.setAttribute('aMisc', this.bMisc);
    g.instanceCount = 0;
    this.geo = g;

    const uniforms = () => ({
      uWall: { value: new THREE.Vector2(WALL.w, WALL.h) },
      uPass: { value: 0 },
      uCover: { value: SPRAY.hCover },
    });
    this.matColor = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: uniforms(),
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.matAux = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: uniforms(),
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.matAux.uniforms.uPass.value = 1;
    this.mesh = new THREE.Mesh(g, this.matColor);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.dryMat = new THREE.ShaderMaterial({
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform vec4 uSub; void main(){ gl_FragColor = uSub; }',
      uniforms: { uSub: { value: new THREE.Vector4(1 / 255, 12 / 255, 0, 0) } },
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    });
    const dq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.dryMat);
    dq.frustumCulled = false;
    this.dryScene = new THREE.Scene();
    this.dryScene.add(dq);

    this.blitMat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D uTex; uniform float uPremult; varying vec2 vUv; void main(){ vec4 c = texture2D(uTex, vUv); gl_FragColor = vec4(c.rgb * mix(1.0, c.a, uPremult), c.a); }',
      uniforms: { uTex: { value: null }, uPremult: { value: 0 } },
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    });
    const bq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMat);
    bq.frustumCulled = false;
    this.blitScene = new THREE.Scene();
    this.blitScene.add(bq);

    this.clear();
  }

  clear() {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const col = new THREE.Color();
    r.getClearColor(col);
    const alpha = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.colorRT);
    r.clear(true, false, false);
    r.setRenderTarget(this.auxRT);
    r.clear(true, false, false);
    r.setRenderTarget(prev);
    r.setClearColor(col, alpha);
    this.h.fill(0);
    this.tt.fill(this.now);
    this.drips.length = 0;
    this.cand.length = 0;
    this.flag.fill(0);
    this.chT.fill(-1e9);
    this.count = 0;
    this.wetUntil = 0;
    this.changed++;
  }

  get busy() {
    return this.drips.length > 0 || this.now < this.wetUntil || this.count > 0;
  }

  _push(x, y, radius, kind, r, g, b, amount, seed, ang, p1, p2) {
    if (this.count >= MAX_STAMPS) return;
    if (this.track) this.track(x, y, radius * 3);
    const o = this.count * 4;
    this.aPos[o] = x; this.aPos[o + 1] = y; this.aPos[o + 2] = radius; this.aPos[o + 3] = kind;
    this.aCol[o] = r; this.aCol[o + 1] = g; this.aCol[o + 2] = b; this.aCol[o + 3] = amount;
    this.aMisc[o] = seed; this.aMisc[o + 1] = ang; this.aMisc[o + 2] = p1; this.aMisc[o + 3] = p2;
    this.count++;
  }

  _touch(k) {
    const dt = this.now - this.tt[k];
    if (dt > 0) {
      const v = this.h[k] - FLUIDS[this.fl[k]].evap * dt;
      this.h[k] = v > 0 ? v : 0;
      this.tt[k] = this.now;
    }
  }

  _deposit(k, add, fluid, col) {
    this._touch(k);
    if (this.fl[k] !== fluid) {
      this.h[k] *= 0.5;
      this.fl[k] = fluid;
    }
    const h0 = this.h[k];
    const h1 = h0 + add;
    const m = add / (h1 > 1e-6 ? h1 : 1e-6);
    this.cr[k] += (col[0] - this.cr[k]) * m;
    this.cg[k] += (col[1] - this.cg[k]) * m;
    this.cb[k] += (col[2] - this.cb[k]) * m;
    this.h[k] = h1;
    if (h1 > FLUIDS[fluid].hBreak * this.brk[k] && !this.flag[k]) {
      this.flag[k] = 1;
      this.cand.push(k);
    }
  }

  spray(x, y, dist, dt, color, pressure, spit) {
    const d = Math.min(Math.max(dist, SPRAY.dMin), SPRAY.dMax);
    const R = SPRAY.r0 + SPRAY.rK * d;
    const dusty = Math.min(Math.max((d - 0.18) / 0.27, 0), 1);
    const eff = 1 - 0.55 * dusty;
    const A = SPRAY.flow * pressure * eff * dt / (Math.PI * R * R * 1e6) * 1.15;
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    this._push(x, y, R, 0, color[0], color[1], color[2], A, this.seed % 16777216, 0, dusty, spit);
    const halo = 0.018 + 0.075 * dusty;
    const c = this.cell;
    const ext = 2.0 * R;
    const i0 = Math.max(0, Math.floor((x - ext) / c)), i1 = Math.min(this.gw - 1, Math.floor((x + ext) / c));
    const j0 = Math.max(0, Math.floor((y - ext) / c)), j1 = Math.min(this.gh - 1, Math.floor((y + ext) / c));
    const iR2 = 1 / (R * R);
    for (let j = j0; j <= j1; j++) {
      const dy = (j + 0.5) * c - y;
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * c - x;
        const r2 = (dx * dx + dy * dy) * iR2;
        if (r2 > 4) continue;
        const add = A * (Math.exp(-1.15 * r2) + halo * Math.exp(-0.32 * r2));
        if (add < 2e-5) continue;
        this._deposit(j * this.gw + i, add, 0, color);
      }
    }
    this.wetUntil = this.now + 27;
  }

  mark(x0, y0, x1, y1, dt, squeeze, color, strokeSeed) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const lenMM = len * 1000;
    const Q = MARKER.qBase + MARKER.qSqueeze * squeeze * squeeze;
    const speed = lenMM / Math.max(dt, 1e-4);
    const T = Q / (10 * speed + 300);
    const ink = T / MARKER.hFull;
    const ang = len > 1e-6 ? Math.atan2(dy, dx) : this._lastAng;
    this._lastAng = ang;
    if (strokeSeed !== this._poolSeed) { this._poolSeed = strokeSeed; this._pool = 0; }
    if (speed < 30) this._pool = Math.min(this._pool + Q * dt, 160);
    else this._pool *= Math.exp(-lenMM / 5);
    const nib = MARKER.nib * (1 + 0.5 * (1 - Math.exp(-this._pool / 34)));
    const n = Math.max(1, Math.ceil(len / 0.0011));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      this._push(x0 + dx * t, y0 + dy * t, nib, 1, color[0], color[1], color[2], ink, 0, ang, 0, strokeSeed);
    }
    const vol = Q * dt;
    const c = this.cell;
    const m = Math.max(1, Math.ceil(len / (c * 0.6)));
    const per = vol / m;
    for (let s = 1; s <= m; s++) {
      const t = s / m;
      const px = x0 + dx * t, py = y0 + dy * t;
      const i = Math.floor(px / c), j = Math.floor(py / c);
      if (i < 1 || j < 0 || i >= this.gw - 1 || j >= this.gh) continue;
      const fx = px / c - i - 0.5;
      const side = fx > 0 ? 1 : -1;
      const wSide = Math.abs(fx) * 0.8;
      this._deposit(j * this.gw + i, per * (1 - wSide) / this.cellMM2 * 0.62, 1, color);
      this._deposit(j * this.gw + i + side, per * wSide / this.cellMM2 * 0.62, 1, color);
    }
    this.wetUntil = this.now + 27;
  }

  _spawn() {
    const cand = this.cand;
    if (!cand.length) return;
    const gw = this.gw, gh = this.gh;
    for (let n = 0; n < cand.length; n++) {
      const k = cand[n];
      this.flag[k] = 0;
      if (this.drips.length >= MAX_DRIPS) continue;
      this._touch(k);
      const fi = this.fl[k];
      const f = FLUIDS[fi];
      if (this.h[k] <= f.hBreak * this.brk[k]) continue;
      const ci = k % gw, cj = (k / gw) | 0;
      const rc = fi === 0 ? 3 : 2;
      let V = 0, r = 0, g = 0, b = 0;
      for (let pass = 0; pass < 2; pass++) {
        for (let dj = -rc; dj <= rc; dj++) {
          const j = cj + dj;
          if (j < 0 || j >= gh) continue;
          for (let di = -rc; di <= rc; di++) {
            const i = ci + di;
            if (i < 0 || i >= gw || di * di + dj * dj > rc * rc + 1) continue;
            const q = j * gw + i;
            if (pass === 0) this._touch(q);
            if (this.fl[q] !== fi) continue;
            const ex = this.h[q] - f.hHold;
            if (ex <= 0) continue;
            if (pass === 0) {
              const vol = ex * this.cellMM2;
              V += vol;
              r += this.cr[q] * vol; g += this.cg[q] * vol; b += this.cb[q] * vol;
            } else this.h[q] = f.hHold;
          }
        }
        if (V < (fi === 0 ? 7 : 2.5)) break;
      }
      if (V < (fi === 0 ? 7 : 2.5)) continue;
      const wsum = V;
      this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
      const jx = ((this.seed >>> 8) / 16777216 - 0.5) * this.cell * 0.7;
      this.drips.push({
        x: (ci + 0.5) * this.cell + jx,
        y: (cj + 0.5) * this.cell,
        V, v: 0, fl: fi,
        r: r / wsum, g: g / wsum, b: b / wsum,
        sx: 0, sy: 0, first: true, k: -1, wet: 0,
              });
    }
    cand.length = 0;
  }

  _stepDrips(dt) {
    const drips = this.drips;
    const c = this.cell, gw = this.gw, gh = this.gh;
    for (let n = drips.length - 1; n >= 0; n--) {
      const d = drips[n];
      const f = FLUIDS[d.fl];
      const w = Math.min(Math.max(f.w0 * Math.pow(d.V / 20, 0.36), f.wMin), f.wMax);
      const i = Math.floor(d.x / c), j = Math.floor(d.y / c);
      if (j < 0 || i < 1 || i >= gw - 1 || j >= gh) {
        drips.splice(n, 1);
        continue;
      }
      const kc = j * gw + i;
      let chBest = 1e9, chX = 0;
      for (let ii = i - 1; ii <= i + 1; ii++) {
        const k = j * gw + ii;
        if (this.now - this.chT[k] < 18) {
          const dxc = Math.abs(this.chX[k] - d.x);
          if (dxc < chBest) { chBest = dxc; chX = this.chX[k]; }
        }
      }
      if (d.k !== kc) {
        d.k = kc;
        for (let ii = i - 1; ii <= i + 1; ii++) {
          const k = j * gw + ii;
          this._touch(k);
          if (this.fl[k] !== d.fl) continue;
          const ex = this.h[k] - f.hHold * 0.55;
          if (ex > 0) {
            const take = ex * (ii === i ? 0.9 : 0.5);
            const vol = take * this.cellMM2;
            const m = vol / (d.V + vol);
            d.r += (this.cr[k] - d.r) * m; d.g += (this.cg[k] - d.g) * m; d.b += (this.cb[k] - d.b) * m;
            d.V += vol;
            this.h[k] -= take;
          }
        }
        d.wet = Math.min(1, this.h[kc] / f.hTrail);
        if (this.h[kc] < f.hTrail) {
          this.h[kc] = f.hTrail;
          this.fl[kc] = d.fl;
          this.cr[kc] = d.r; this.cg[kc] = d.g; this.cb[kc] = d.b;
        }
      }
      const wetCh = d.wet;
      const rough = 0.6 + 0.8 * vnoise(d.x * 110, d.y * 110);
      let vT = f.vRef * Math.pow(d.V / 20, 0.7) * rough * (1 + 0.7 * wetCh);
      if (vT > f.vMax) vT = f.vMax;
      d.v += (vT - d.v) * (1 - Math.exp(-dt / f.tau));
      const ds = d.v * dt;
      d.V -= f.hTrail * (1 - wetCh) * w * 0.72 * ds + d.V * f.skin * dt;
      const drift = (vnoise(d.x * 46, d.y * 20) - 0.5) * f.meander;
      d.x += drift * ds * 0.001;
      if (chBest < c * 1.2) d.x += (chX - d.x) * (1 - Math.exp(-ds / 4));
      d.y -= ds * 0.001;
      this.chX[kc] = d.x;
      this.chT[kc] = this.now;
      const rad = w * 0.0004;
      if (d.first) {
        d.first = false;
        d.sx = d.x; d.sy = d.y;
      }
      const gap = Math.hypot(d.x - d.sx, d.y - d.sy);
      const step = rad * 0.7;
      if (gap >= step) {
        const cnt = Math.min(24, Math.floor(gap / step));
        for (let s = 1; s <= cnt; s++) {
          const t = s / cnt;
          this._push(d.sx + (d.x - d.sx) * t, d.sy + (d.y - d.sy) * t, rad, 2, d.r, d.g, d.b,
            0.22 + 0.2 * Math.min(d.V / 40, 1), 0, 0, 0.035, 0);
        }
        d.sx = d.x; d.sy = d.y;
      }
      if (d.V <= V_MIN || d.y <= 0.002) {
        this._push(d.x, d.y, rad * 1.5, 2, d.r, d.g, d.b, 0.6, 0, 0, 0.55, 0);
        drips.splice(n, 1);
      }
    }
    const m = drips.length;
    for (let a = 0; a < m; a++) {
      const A = drips[a];
      if (A.V <= 0) continue;
      for (let b = a + 1; b < m; b++) {
        const B = drips[b];
        if (B.V <= 0 || A.fl !== B.fl) continue;
        const dy = Math.abs(A.y - B.y);
        if (dy > 0.008) continue;
        if (Math.abs(A.x - B.x) > 0.0042) continue;
        const lo = A.y < B.y ? A : B, hi = lo === A ? B : A;
        const t = hi.V / (lo.V + hi.V);
        lo.r += (hi.r - lo.r) * t; lo.g += (hi.g - lo.g) * t; lo.b += (hi.b - lo.b) * t;
        lo.V += hi.V;
        lo.v = Math.max(lo.v, hi.v);
        hi.V = 0;
      }
    }
    for (let n = drips.length - 1; n >= 0; n--) if (drips[n].V <= 0) drips.splice(n, 1);
    if (drips.length) {
      this.wetUntil = Math.max(this.wetUntil, this.now + 27);
    }
  }

  update(dt) {
    this.now += dt;
    this._spawn();
    if (this.drips.length) this._stepDrips(dt);
    const r = this.renderer;
    let drew = false;
    const prev = r.getRenderTarget();
    const auto = r.autoClear;
    r.autoClear = false;
    if (this.count > 0) {
      this.bPos.clearUpdateRanges(); this.bCol.clearUpdateRanges(); this.bMisc.clearUpdateRanges();
      this.bPos.addUpdateRange(0, this.count * 4);
      this.bCol.addUpdateRange(0, this.count * 4);
      this.bMisc.addUpdateRange(0, this.count * 4);
      this.bPos.needsUpdate = true; this.bCol.needsUpdate = true; this.bMisc.needsUpdate = true;
      this.geo.instanceCount = this.count;
      this.mesh.material = this.matColor;
      r.setRenderTarget(this.colorRT);
      r.render(this.scene, this.cam);
      this.mesh.material = this.matAux;
      r.setRenderTarget(this.auxRT);
      r.render(this.scene, this.cam);
      this.count = 0;
      this.changed++;
      drew = true;
    }
    if (this.now < this.wetUntil + 0.5) {
      this.dryAcc += dt;
      if (this.dryAcc >= 0.1) {
        this.dryAcc = Math.min(this.dryAcc - 0.1, 0.1);
        r.setRenderTarget(this.auxRT);
        r.render(this.dryScene, this.cam);
        drew = true;
      }
    }
    if (drew) {
      r.setRenderTarget(prev);
    }
    r.autoClear = auto;
    return drew;
  }

  readColor(x, y, w, h) {
    const buf = new Uint8Array(w * h * 4);
    this.renderer.readRenderTargetPixels(this.colorRT, x, y, w, h, buf);
    return buf;
  }

  readAux(x, y, w, h) {
    const buf = new Uint8Array(w * h * 4);
    this.renderer.readRenderTargetPixels(this.auxRT, x, y, w, h, buf);
    return buf;
  }

  restore(colorTex, auxTex) {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const auto = r.autoClear;
    r.autoClear = false;
    this.blitMat.uniforms.uTex.value = colorTex;
    this.blitMat.uniforms.uPremult.value = 1;
    r.setRenderTarget(this.colorRT);
    r.render(this.blitScene, this.cam);
    if (auxTex) {
      this.blitMat.uniforms.uTex.value = auxTex;
      this.blitMat.uniforms.uPremult.value = 0;
      r.setRenderTarget(this.auxRT);
      r.render(this.blitScene, this.cam);
    }
    r.setRenderTarget(prev);
    r.autoClear = auto;
    this.changed++;
  }
}
