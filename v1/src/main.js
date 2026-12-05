// Jerzyk: bootstrap, input, tool handling and the frame loop.
import * as THREE from 'three';
import { WALL, TABLE, SPRAY, MARKER, INTRO } from './config.js';
import { Paint } from './paint.js';
import { createRoom, baseView } from './scene.js';
import { createTools, createMist } from './tools.js';
import { runLock, runIntro, createHud, isTouch } from './ui.js';
import { createAudio } from './audio.js';
import { createStore } from './store.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const audio = createAudio();
const paint = new Paint(renderer);
const store = createStore(paint);
paint.track = store.mark;

let room = null;
let scene = null;
let camera = null;
let tools = [];
let mist = null;
let state = 'boot';
let held = null;
let aspect = 1;
let force = 4;
let lastRender = 0;
let idleSince = 0;
let saveClock = 0;
let firstPick = true;
let firstSpray = true;
let wallId = localStorage.getItem('jerzyk.wall') || 'beton';

const view = { px: 0, py: 0, dolly: 0, tx: 0, ty: 0, td: 0 };
const introCam = { on: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34 };
const aim = new THREE.Vector2(0, 1.35);
const pts = new Map();
let paintId = null;
let sprayOn = false;
let sprayDelay = 0;
let gesture = null;
let gestureLock = false;
let panDrag = null;

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const TIP_DIR = new THREE.Vector3(-0.3, 0.36, -0.88).normalize();
const Q_MARK = new THREE.Quaternion().setFromUnitVectors(UP, TIP_DIR);

const tweens = [];
const easeIO = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - (1 - k) ** 3;
const linear = (k) => k;
function tween(dur, fn, ease = easeIO) {
  return new Promise((res) => tweens.push({ t: 0, dur, fn, ease, res }));
}
function stepTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(tw.t / tw.dur, 1);
    tw.fn(tw.ease(k), k);
    if (k >= 1) {
      tweens.splice(i, 1);
      tw.res();
    }
  }
}

const hud = createHud({
  slider(v) {
    if (!held) return;
    held.setting = v;
    force = 2;
  },
  photo,
  export: () => exportPaint(),
  wall: async (id) => {
    wallId = await room.setWall(id);
    localStorage.setItem('jerzyk.wall', wallId);
    hud.wall(wallId);
    force = 6;
  },
  sound() {
    audio.unlock();
    audio.setEnabled(!audio.enabled);
    hud.sound(audio.enabled);
  },
  intro() {
    if (held) putBack(held);
    playIntro();
  },
  clear() {
    paint.clear();
    store.wipe();
    hud.flash();
    force = 6;
  },
  table() {
    view.tx = 0;
    view.ty = 0;
    view.td = 0;
  },
});

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  aspect = w / h;
  const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, Math.sqrt(2.6e6 / (w * h))));
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  if (camera) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  force = 4;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));

function settingToDist(v) {
  return SPRAY.dMin + (SPRAY.dMax - SPRAY.dMin) * v ** 1.25;
}
function distToSetting(d) {
  return ((d - SPRAY.dMin) / (SPRAY.dMax - SPRAY.dMin)) ** (1 / 1.25);
}

function updateCamera(dt) {
  const b = baseView(aspect);
  if (introCam.on) {
    camera.position.copy(introCam.pos);
    camera.fov = introCam.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(introCam.look);
    return true;
  }
  const k = 1 - Math.exp(-dt * 11);
  const dx = view.tx - view.px, dy = view.ty - view.py, dd = view.td - view.dolly;
  view.px += dx * k;
  view.py += dy * k;
  view.dolly += dd * k;
  const maxD = b.z - 0.8;
  const kd = Math.min(view.dolly / maxD, 1);
  const cy = Math.min(Math.max(b.y + view.py, 0.5), 2.3);
  camera.position.set(view.px, cy, b.z - view.dolly);
  if (camera.fov !== b.fov) {
    camera.fov = b.fov;
    camera.updateProjectionMatrix();
  }
  tmpV.set(view.px, b.lookY + (cy - b.y) + (b.y - b.lookY) * kd, 0);
  camera.lookAt(tmpV);
  const home = Math.abs(view.tx) < 0.03 && Math.abs(view.ty) < 0.03 && view.td < 0.03;
  hud.table(!home && state === 'play');
  return Math.abs(dx) + Math.abs(dy) + Math.abs(dd) > 0.0005;
}

function clampView() {
  const b = baseView(aspect);
  view.td = Math.min(Math.max(view.td, 0), b.z - 0.8);
  const z = b.z - view.td;
  const hw = z * Math.tan(THREE.MathUtils.degToRad(b.fov / 2)) * aspect;
  const lim = Math.max(0, WALL.w / 2 - hw * 0.62);
  view.tx = Math.min(Math.max(view.tx, -lim), lim);
  const kd = view.td / (b.z - 0.8);
  view.ty = Math.min(Math.max(view.ty, -0.25 - 0.75 * kd), 0.2 + 0.55 * kd);
}

function setRay(x, y) {
  ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}

function wallPoint(x, y) {
  setRay(x, y);
  const o = ray.ray.origin, d = ray.ray.direction;
  if (d.z > -1e-4) return null;
  const t = -o.z / d.z;
  const px = o.x + d.x * t, py = o.y + d.y * t;
  if (Math.abs(px) > WALL.w / 2 || py < 0 || py > WALL.h) return null;
  const hit = ray.intersectObject(room.tableTop, false);
  if (hit.length && hit[0].distance < t) return null;
  return { x: px, y: py };
}

function pickTool(x, y) {
  setRay(x, y);
  const hits = ray.intersectObjects(tools.map((t) => t.hit), false);
  return hits.length ? tools[hits[0].object.userData.tool] : null;
}

function outletWorld(tool, out) {
  return out.copy(tool.outlet).applyQuaternion(tool.group.quaternion).add(tool.group.position);
}

async function pick(tool) {
  if (tool.state !== 'rest') return;
  tool.state = 'busy';
  held = tool;
  hud.sliderMode(tool.def.kind);
  hud.setSlider(tool.setting);
  const g = tool.group;
  const isCan = tool.def.kind === 'can';
  audio.one(isCan ? 'capOff' : 'markerCapOff', isCan ? 0.7 : 0.8);
  scene.attach(tool.cap);
  const c0 = tool.cap.position.clone();
  const c1 = isCan
    ? new THREE.Vector3(tool.rest.x + 0.012, TABLE.top, tool.rest.z - 0.105)
    : new THREE.Vector3(tool.rest.x + 0.05, TABLE.top, tool.rest.z + 0.02);
  tween(0.42, (k) => {
    tool.cap.position.lerpVectors(c0, c1, k);
    tool.cap.position.y += Math.sin(k * Math.PI) * 0.07;
    tool.cap.rotation.z = Math.sin(k * Math.PI) * 0.6;
  });
  await tween(0.24, (k) => { g.position.y = tool.rest.y + 0.12 * k; }, easeOut);
  if (isCan) {
    audio.rattle();
    await tween(0.56, (k, raw) => {
      const env = Math.sin(raw * Math.PI);
      const ph = raw * Math.PI * 2 * 4.5;
      g.rotation.z = Math.sin(ph) * 0.42 * env;
      g.position.y = tool.rest.y + 0.12 + Math.sin(ph + 1) * 0.02 * env;
    }, linear);
    g.rotation.z = 0;
  }
  outletWorld(tool, tool.pos);
  tool.vel.set(0, 0, 0);
  tool.qFrom = g.quaternion.clone();
  tool.arriveT = 0;
  tool.pressure = 0;
  tool.spit = 0;
  tool.gap = 0.03;
  tool.lx = tool.pos.x + WALL.w / 2;
  tool.ly = tool.pos.y;
  if (!isTouch || firstPick) aim.set(view.px, camera.position.y - 0.12);
  tool.state = 'held';
  if (firstPick) {
    firstPick = false;
    hud.hint(isTouch ? 'Dotknij ściany i maluj. Suwak z boku ustawia odległość.' : 'Kliknij i maluj. Scroll ustawia odległość od ściany.', 6500);
  }
}

async function putBack(tool) {
  if (tool.state !== 'held') return;
  if (held === tool) {
    held = null;
    stopSpray();
    hud.sliderMode(null);
  }
  tool.state = 'returning';
  const g = tool.group;
  const p0 = g.position.clone(), q0 = g.quaternion.clone();
  const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, tool.restYaw, 0));
  await tween(0.5, (k) => {
    g.position.lerpVectors(p0, tool.rest, k);
    g.position.y += Math.sin(k * Math.PI) * 0.1;
    g.quaternion.slerpQuaternions(q0, q1, k);
  });
  audio.one('put', 0.55, tool.def.kind === 'can' ? 1 : 1.6);
  const c0 = tool.cap.position.clone();
  const c1 = tool.rest.clone().add(tool.capRest);
  await tween(0.34, (k) => {
    tool.cap.position.lerpVectors(c0, c1, k);
    tool.cap.position.y += Math.sin(k * Math.PI) * 0.06;
    tool.cap.rotation.z = Math.sin(k * Math.PI) * 0.4;
  });
  g.attach(tool.cap);
  tool.cap.position.copy(tool.capRest);
  tool.cap.rotation.set(0, 0, 0);
  audio.one(tool.def.kind === 'can' ? 'capOn' : 'markerCapOn', 0.7);
  tool.state = 'rest';
}

function onToolTap(tool) {
  if (tools.some((t) => t.state === 'busy')) return;
  if (tool.state === 'held') {
    putBack(tool);
    return;
  }
  if (tool.state !== 'rest') return;
  if (held && held.state === 'held') putBack(held);
  pick(tool);
}

function startSpray(id) {
  paintId = id;
  sprayOn = true;
  sprayDelay = isTouch ? 0.07 : 0;
  if (held) {
    held.spit = 1;
    held.strokeSeed = 1 + Math.floor(Math.random() * 900000);
    held.fresh = true;
  }
  if (firstSpray) {
    firstSpray = false;
    setTimeout(() => hud.hint(''), 1200);
  }
}

function stopSpray() {
  paintId = null;
  sprayOn = false;
}

function stepHeld(tool, dt) {
  const isCan = tool.def.kind === 'can';
  tool.arriveT = Math.min(tool.arriveT + dt / 0.5, 1);
  const arr = easeIO(tool.arriveT);
  const n = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / n;
  const om = 9 + 51 * arr;
  const wantZ = isCan ? settingToDist(tool.setting) : (sprayOn && sprayDelay <= 0 ? 0 : 0.035);
  let moved = 0;
  const col = tool.def.color;
  for (let s = 0; s < n; s++) {
    const p = tool.pos, v = tool.vel;
    const omz = isCan ? om : om * 1.6;
    v.x += (om * om * (aim.x - p.x) - 2 * om * v.x) * h;
    v.y += (om * om * (aim.y - p.y) - 2 * om * v.y) * h;
    v.z += (omz * omz * (wantZ - p.z) - 2 * omz * v.z) * h;
    p.x += v.x * h;
    p.y += v.y * h;
    p.z += v.z * h;
    if (p.z < 0) { p.z = 0; if (v.z < 0) v.z = 0; }
    moved += Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z);
    const wx = p.x + WALL.w / 2, wy = p.y;
    if (isCan) {
      const want = sprayOn && sprayDelay <= 0 && tool.arriveT >= 1 ? 1 : 0;
      tool.pressure += (want - tool.pressure) * (1 - Math.exp(-h / (want ? 0.028 : 0.02)));
      tool.spit *= Math.exp(-h / 0.05);
      if (tool.pressure > 0.03 && p.z < SPRAY.dMax + 0.1) {
        if (tool.fresh) { tool.lx = wx; tool.ly = wy; tool.fresh = false; }
        const R = SPRAY.r0 + SPRAY.rK * p.z;
        const seg = Math.hypot(wx - tool.lx, wy - tool.ly);
        const m = Math.min(10, Math.max(1, Math.ceil(seg / (0.3 * R))));
        for (let q = 1; q <= m; q++) {
          const t = q / m;
          paint.spray(tool.lx + (wx - tool.lx) * t, tool.ly + (wy - tool.ly) * t, p.z, h / m, col, tool.pressure, tool.spit);
        }
      }
      tool.lx = wx;
      tool.ly = wy;
    } else {
      const contact = sprayOn && sprayDelay <= 0 && p.z < 0.004 && tool.arriveT >= 1;
      if (contact) {
        if (tool.fresh) { tool.lx = wx; tool.ly = wy; tool.fresh = false; }
        paint.mark(tool.lx, tool.ly, wx, wy, h, tool.setting, col, tool.strokeSeed);
        tool.speed = Math.hypot(wx - tool.lx, wy - tool.ly) / h;
      } else tool.speed = 0;
      tool.lx = wx;
      tool.ly = wy;
    }
  }
  if (sprayDelay > 0) sprayDelay -= dt;

  const g = tool.group;
  const lk = 1 - Math.exp(-dt * 14);
  tool.lean.x += (THREE.MathUtils.clamp(-tool.vel.x * 0.12, -0.3, 0.3) - tool.lean.x) * lk;
  tool.lean.y += (THREE.MathUtils.clamp(tool.vel.y * 0.1, -0.25, 0.25) - tool.lean.y) * lk;
  if (isCan) {
    tmpQ.setFromEuler(new THREE.Euler(tool.lean.y, 0, tool.lean.x));
    g.quaternion.slerpQuaternions(tool.qFrom, tmpQ, arr);
  } else {
    tmpQ.setFromEuler(new THREE.Euler(tool.lean.y * 0.6, 0, tool.lean.x * 0.6)).multiply(Q_MARK);
    g.quaternion.slerpQuaternions(tool.qFrom, tmpQ, arr);
  }
  tmpV.copy(tool.outlet).applyQuaternion(g.quaternion);
  g.position.set(tool.pos.x - tmpV.x, tool.pos.y - tmpV.y, tool.pos.z - tmpV.z);

  if (isCan) {
    const dn = (tool.pos.z - SPRAY.dMin) / (SPRAY.dMax - SPRAY.dMin);
    audio.spray(tool.pressure > 0.05 ? tool.pressure : 0, Math.min(Math.max(dn, 0), 1));
    tool.nozzle.position.y = -0.0022 * tool.pressure;
    const a = tool.pressure;
    mist.visible = a > 0.03;
    if (mist.visible) {
      const R = (SPRAY.r0 + SPRAY.rK * tool.pos.z) * 1.55;
      mist.position.set(tool.pos.x, tool.pos.y, tool.pos.z);
      mist.scale.set(R, R, Math.max(tool.pos.z, 0.01));
      mist.material.uniforms.uAlpha.value = a * 0.34;
      mist.material.uniforms.uColor.value.setRGB(col[0], col[1], col[2]).convertSRGBToLinear().lerp(new THREE.Color(0.5, 0.5, 0.5), 0.3);
    }
  } else {
    audio.marker(tool.speed ? Math.min(tool.speed / 0.6, 1) * 0.9 + 0.1 : 0);
  }
  return moved > 0.002 || tool.arriveT < 1 || (isCan && tool.pressure > 0.01);
}

canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'play') return;
  audio.unlock();
  if (hud.menuOpen) {
    hud.closeMenu();
    return;
  }
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { force = 1; }
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (e.pointerType === 'mouse' && e.button !== 0) {
    panDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty };
    return;
  }
  if (pts.size === 2) {
    stopSpray();
    gestureLock = true;
    const [a, b] = [...pts.values()];
    gesture = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, tx: view.tx, ty: view.ty, td: view.td };
    return;
  }
  if (pts.size > 2 || gestureLock) return;
  const tool = pickTool(e.clientX, e.clientY);
  if (tool) {
    onToolTap(tool);
    return;
  }
  if (held && held.state === 'held') {
    const w = wallPoint(e.clientX, e.clientY);
    if (w) {
      aim.set(w.x, w.y);
      if (isTouch && e.pointerType !== 'mouse') {
        held.pos.set(w.x, w.y, held.def.kind === 'can' ? settingToDist(held.setting) : 0.035);
        held.vel.set(0, 0, 0);
        held.arriveT = 1;
      }
      startSpray(e.pointerId);
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (state !== 'play') return;
  const p = pts.get(e.pointerId);
  if (p) {
    p.x = e.clientX;
    p.y = e.clientY;
  }
  if (panDrag && panDrag.id === e.pointerId) {
    const b = baseView(aspect);
    const mpp = 2 * (b.z - view.td) * Math.tan(THREE.MathUtils.degToRad(b.fov / 2)) / window.innerHeight;
    view.tx = panDrag.tx - (e.clientX - panDrag.x) * mpp;
    view.ty = panDrag.ty + (e.clientY - panDrag.y) * mpp;
    clampView();
    return;
  }
  if (gesture && pts.size >= 2) {
    const [a, b2] = [...pts.values()];
    const d = Math.hypot(a.x - b2.x, a.y - b2.y);
    const cx = (a.x + b2.x) / 2, cy = (a.y + b2.y) / 2;
    const b = baseView(aspect);
    const z0 = b.z - gesture.td;
    const z = Math.min(Math.max(z0 * gesture.d / Math.max(d, 1), 0.8), b.z);
    view.td = b.z - z;
    const mpp = 2 * z * Math.tan(THREE.MathUtils.degToRad(b.fov / 2)) / window.innerHeight;
    view.tx = gesture.tx - (cx - gesture.cx) * mpp;
    view.ty = gesture.ty + (cy - gesture.cy) * mpp;
    clampView();
    return;
  }
  if (!held || held.state !== 'held') return;
  if (e.pointerType === 'mouse' || e.pointerId === paintId) {
    const w = wallPoint(e.clientX, e.clientY);
    if (w) aim.set(w.x, w.y);
    force = 2;
  }
});

function onUp(e) {
  pts.delete(e.pointerId);
  if (panDrag && panDrag.id === e.pointerId) panDrag = null;
  if (pts.size < 2) gesture = null;
  if (pts.size === 0) gestureLock = false;
  if (e.pointerId === paintId) stopSpray();
}
canvas.addEventListener('pointerup', onUp);
['pointerup', 'touchend', 'click'].forEach((type) => window.addEventListener(type, () => audio.unlock(), { passive: true }));
canvas.addEventListener('pointercancel', onUp);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state !== 'play') return;
  if (e.ctrlKey || !held) {
    view.td -= e.deltaY * (e.ctrlKey ? 0.012 : 0.0022);
    clampView();
    return;
  }
  held.setting = Math.min(Math.max(held.setting + e.deltaY * 0.0011, 0), 1);
  hud.setSlider(held.setting);
  force = 2;
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (state !== 'play') return;
  if (e.key >= '1' && e.key <= '4') onToolTap(tools[+e.key - 1]);
  else if (e.key === 'Escape') {
    if (held) putBack(held);
    view.tx = view.ty = view.td = 0;
  } else if (e.key === 'ArrowLeft') view.tx -= 0.15;
  else if (e.key === 'ArrowRight') view.tx += 0.15;
  else if (e.key === 'ArrowUp') view.ty += 0.1;
  else if (e.key === 'ArrowDown') view.ty -= 0.1;
  else if (e.key === '+' || e.key === '=') view.td += 0.2;
  else if (e.key === '-') view.td -= 0.2;
  else return;
  clampView();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopSpray();
    audio.spray(0, 0);
    audio.marker(0);
    flushSave();
  } else force = 6;
});
document.addEventListener('gesturestart', (e) => e.preventDefault());

async function flushSave() {
  let guard = 16;
  while (store.pending && guard-- > 0) await store.saveOne();
}

async function photo() {
  const hidden = [];
  if (held) {
    hidden.push(held.group);
    held.group.visible = false;
  }
  const mv = mist.visible;
  mist.visible = false;
  renderer.render(scene, camera);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.93));
  hidden.forEach((o) => { o.visible = true; });
  mist.visible = mv;
  force = 3;
  hud.flash();
  audio.one('shutter', 0.5);
  if (!blob) return;
  const file = new File([blob], 'jerzyk-sciana.jpg', { type: 'image/jpeg' });
  if (isTouch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function setLights(k) {
  const l = room.lights;
  l.key.intensity = l.keyBase * k;
  l.fill.intensity = l.fillBase * k;
  scene.environmentIntensity = l.envBase * (0.25 + 0.75 * k);
}

async function playIntro() {
  state = 'intro';
  hud.show(false);
  hud.hint('');
  const wide = aspect > 1;
  const b = baseView(aspect);
  const a0 = new THREE.Vector3(-0.3, TABLE.top + 0.17, TABLE.z + 0.52);
  const a1 = new THREE.Vector3(0.3, TABLE.top + 0.2, TABLE.z + 0.6);
  const l0 = new THREE.Vector3(-0.22, TABLE.top + 0.1, TABLE.z);
  const l1 = new THREE.Vector3(0.2, TABLE.top + 0.1, TABLE.z);
  const end = new THREE.Vector3(0, b.y, b.z);
  const endLook = new THREE.Vector3(0, b.lookY, 0);
  const fov0 = wide ? 34 : 46;
  view.px = view.py = view.dolly = view.tx = view.ty = view.td = 0;
  introCam.on = true;
  introCam.pos.copy(a0);
  introCam.look.copy(l0);
  introCam.fov = fov0;
  setLights(0);
  hud.scrim(1, 0);
  await new Promise((r) => setTimeout(r, 60));
  hud.scrim(0.52, 2600);
  const total = INTRO.reduce((s, c) => s + c.hold + 1.1, 0) + 0.9;
  let truck = true;
  tween(2.8, (k) => setLights(k), easeOut);
  tween(total + 2.4, (k, raw) => {
    if (!truck) return;
    introCam.pos.lerpVectors(a0, a1, raw);
    introCam.look.lerpVectors(l0, l1, raw);
  }, linear);
  await runIntro(INTRO);
  truck = false;
  hud.scrim(0, 1500);
  const p0 = introCam.pos.clone(), k0 = introCam.look.clone();
  setLights(1);
  await tween(2.3, (k) => {
    introCam.pos.lerpVectors(p0, end, k);
    introCam.pos.y += Math.sin(k * Math.PI) * 0.12;
    introCam.look.lerpVectors(k0, endLook, k);
    introCam.fov = fov0 + (b.fov - fov0) * k;
  });
  introCam.on = false;
  enterPlay();
}

function enterPlay() {
  state = 'play';
  setLights(1);
  hud.scrim(0, 900);
  hud.show(true);
  hud.wall(wallId);
  hud.sound(audio.enabled);
  if (firstPick) setTimeout(() => { if (firstPick) hud.hint(isTouch ? 'Dotknij puszki na stole' : 'Kliknij puszkę na stole'); }, 900);
  localStorage.setItem('jerzyk.unlocked', '1');
  force = 6;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (state === 'boot' || state === 'lock') return;
  stepTweens(dt);
  const camMoving = updateCamera(dt);
  let moving = false;
  if (held && held.state === 'held') moving = stepHeld(held, dt);
  else {
    mist.visible = false;
    audio.spray(0, 0);
    audio.marker(0);
  }
  if (mist.visible) mist.material.uniforms.uTime.value = now / 1000;
  const drew = paint.update(dt);
  const drying = paint.busy;
  const active = tweens.length > 0 || camMoving || moving || drew || paint.drips.length > 0 || pts.size > 0 || state === 'intro' || force > 0;
  if (active) idleSince = now;
  if (active || (drying && now - lastRender > 66) || now - lastRender > 2000) {
    renderer.render(scene, camera);
    lastRender = now;
    if (force > 0) force--;
  }
  if (state === 'play' && store.pending && now - idleSince > 1400 && now - saveClock > 220) {
    saveClock = now;
    store.saveOne();
  }
}

async function boot() {
  resize();
  if (params.has('studio')) document.getElementById('exportBtn').hidden = false;
  const lockNeeded = localStorage.getItem('jerzyk.unlocked') !== '1' || params.has('lock');
  const sound = (name) => {
    audio.unlock();
    audio.one(name, name === 'key' ? 0.35 : 0.5);
  };
  const lockDone = lockNeeded ? (state = 'lock', runLock(sound)) : Promise.resolve();
  audio.load();
  room = await createRoom(renderer, paint);
  scene = room.scene;
  camera = room.camera;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  wallId = await room.setWall(wallId);
  tools = createTools(scene, renderer);
  tools.forEach((t) => { t.setting = t.def.kind === 'can' ? distToSetting(SPRAY.dDefault) : MARKER.squeezeDefault; });
  mist = createMist();
  scene.add(mist);
  updateCamera(0);
  try {
    await renderer.compileAsync(scene, camera);
  } catch (e) {
    renderer.compile(scene, camera);
  }
  await store.load();
  await lockDone;
  if (lockNeeded || params.has('intro')) playIntro();
  else {
    state = 'play';
    enterPlay();
  }
}

function pathPoint(pts, u) {
  const n = pts.length;
  if (n === 1) return pts[0];
  const f = Math.min(Math.max(u, 0), 1) * (n - 1);
  const i = Math.min(Math.floor(f), n - 2);
  const t = f - i;
  const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)];
  const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
}

function auto(strokes) {
  const tool = held;
  if (!tool || tool.state !== 'held') return false;
  const dt = 1 / 60;
  const run = (k) => { for (let i = 0; i < k; i++) { stepHeld(tool, dt); paint.update(dt); } };
  tool.arriveT = 1;
  for (const st of strokes) {
    if (st.setting !== undefined) tool.setting = st.setting;
    const first = pathPoint(st.pts, 0);
    aim.set(first[0], first[1]);
    tool.pos.x = first[0];
    tool.pos.y = first[1];
    tool.vel.set(0, 0, 0);
    run(18);
    startSpray(-1);
    sprayDelay = 0;
    const steps = Math.max(1, Math.ceil(st.dur * 60));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const e = st.ease === false ? u : u * u * (3 - 2 * u) * 0.5 + u * 0.5;
      const pt = pathPoint(st.pts, e);
      aim.set(pt[0], pt[1]);
      run(1);
    }
    if (st.hold) run(Math.ceil(st.hold * 60));
    stopSpray();
    run(14);
  }
  force = 4;
  return true;
}

function settle(seconds) {
  const k = Math.ceil(seconds * 60);
  for (let i = 0; i < k; i++) paint.update(1 / 60);
  force = 4;
  return paint.drips.length;
}

async function exportPaint(name) {
  const w = paint.tw, h = paint.th;
  const px = paint.readColor(0, 0, w, h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (px[row + x * 4 + 3] > 6) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const pad = 40;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const c = cv.getContext('2d');
  const img = c.createImageData(cw, ch);
  for (let y = 0; y < ch; y++) {
    const src = (y1 - y) * w * 4 + x0 * 4;
    const dst = y * cw * 4;
    for (let x = 0; x < cw; x++) {
      const a = px[src + x * 4 + 3];
      const k = a > 0 ? 255 / a : 0;
      img.data[dst + x * 4] = Math.min(255, px[src + x * 4] * k);
      img.data[dst + x * 4 + 1] = Math.min(255, px[src + x * 4 + 1] * k);
      img.data[dst + x * 4 + 2] = Math.min(255, px[src + x * 4 + 2] * k);
      img.data[dst + x * 4 + 3] = a;
    }
  }
  c.putImageData(img, 0, 0);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
  if (name) {
    await fetch(`/__save/${name}`, { method: 'POST', body: blob });
    return { w: cw, h: ch, bytes: blob.size };
  }
  const file = new File([blob], 'jerzyk-graffiti.png', { type: 'image/png' });
  if (isTouch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return { w: cw, h: ch, bytes: blob.size };
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return { w: cw, h: ch, bytes: blob.size };
}

async function shot(name) {
  renderer.render(scene, camera);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
  await fetch(`/__save/${name}`, { method: 'POST', body: blob });
  return blob.size;
}

window.jerzyk = { paint, store, renderer, view, aim, auto, settle, exportPaint, shot, clampView, get tools() { return tools; }, get held() { return held; }, get room() { return room; }, get state() { return state; }, pick, putBack, photo };
requestAnimationFrame(frame);
boot();
