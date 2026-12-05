// Jerzyk: DOM layer — birthday lock, intro cards, distance slider, menu and hints.
import { LOCK_HASH, LOCK_SALT, WALLS } from './config.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

function sha256(str) {
  const K = new Uint32Array(64);
  const frac = (x) => ((x - Math.floor(x)) * 4294967296) >>> 0;
  let n = 0;
  for (let c = 2; n < 64; c++) {
    let prime = true;
    for (let d = 2; d * d <= c; d++) if (c % d === 0) { prime = false; break; }
    if (prime) K[n++] = frac(Math.cbrt(c));
  }
  const H = new Uint32Array(8);
  n = 0;
  for (let c = 2; n < 8; c++) {
    let prime = true;
    for (let d = 2; d * d <= c; d++) if (c % d === 0) { prime = false; break; }
    if (prime) H[n++] = frac(Math.sqrt(c));
  }
  const bytes = new TextEncoder().encode(str);
  const len = bytes.length;
  const total = ((len + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(total);
  m.set(bytes);
  m[len] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 4, len * 8);
  const w = new Uint32Array(64);
  const rot = (x, r) => (x >>> r) | (x << (32 - r));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rot(e, 6) ^ rot(e, 11) ^ rot(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rot(a, 2) ^ rot(a, 13) ^ rot(a, 22);
      const mj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + mj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
}

function spell(el, text, cls, step, start) {
  el.textContent = '';
  const spans = [];
  for (const chr of text) {
    const s = document.createElement('span');
    s.className = cls;
    s.textContent = chr;
    el.appendChild(s);
    spans.push(s);
  }
  spans.forEach((s, i) => setTimeout(() => s.classList.add('on'), start + i * step));
  return start + spans.length * step;
}

export function runLock(sound) {
  return new Promise((resolve) => {
    const lock = $('lock');
    const slotsEl = $('slots');
    const pad = $('pad');
    document.body.classList.toggle('touch', isTouch);
    lock.classList.add('on');
    slotsEl.textContent = '';
    const slots = [];
    for (let i = 0; i < 8; i++) {
      if (i === 2 || i === 4) {
        const sl = document.createElement('div');
        sl.className = 'slash';
        sl.style.transitionDelay = `${i * 70}ms`;
        slotsEl.appendChild(sl);
      }
      const s = document.createElement('div');
      s.className = 'slot';
      s.innerHTML = '<span class="d"></span><span class="l"></span>';
      s.lastChild.style.transitionDelay = `${i * 70}ms`;
      slotsEl.appendChild(s);
      slots.push(s);
    }
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'x'];
    pad.textContent = '';
    keys.forEach((k, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      if (k === '') b.className = 'empty';
      else if (k === 'x') {
        b.className = 'ghost';
        b.innerHTML = '<svg viewBox="0 0 28 22" width="28" height="22"><path d="M9 2h15a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9l-7-9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M13 7.5l7 7m0-7l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
        b.setAttribute('aria-label', 'Usuń');
      } else b.textContent = k;
      b.dataset.k = k;
      b.style.transitionDelay = `${i * 28}ms`;
      pad.appendChild(b);
    });

    let value = '';
    let busy = true;
    let fails = 0;
    const render = () => {
      slots.forEach((s, i) => {
        const has = i < value.length;
        if (has) s.firstChild.textContent = value[i];
        s.classList.toggle('has', has);
        s.classList.toggle('cur', !busy && i === value.length);
      });
    };
    const submit = async () => {
      busy = true;
      render();
      await wait(260);
      if (sha256(LOCK_SALT + value) === LOCK_HASH) {
        slotsEl.classList.add('good');
        sound && sound('ok');
        cleanup();
        await wait(650);
        lock.classList.add('leave');
        await wait(950);
        lock.classList.remove('on', 'leave');
        resolve();
        return;
      }
      fails++;
      sound && sound('bad');
      slotsEl.classList.add('bad');
      await wait(520);
      value = '';
      slots.forEach((s, i) => { s.style.transitionDelay = `${i * 22}ms`; });
      render();
      await wait(260);
      slotsEl.classList.remove('bad');
      if (fails >= 3) $('fmt').classList.add('on');
      busy = false;
      render();
    };
    const press = (k) => {
      if (busy) return;
      if (k === 'x') value = value.slice(0, -1);
      else if (/^\d$/.test(k) && value.length < 8) value += k;
      else return;
      sound && sound('key');
      render();
      if (value.length === 8) submit();
    };
    const onKey = (e) => {
      if (e.key === 'Backspace') press('x');
      else press(e.key);
    };
    const onPad = (e) => {
      const b = e.target.closest('button');
      if (!b || !b.dataset.k) return;
      e.preventDefault();
      b.classList.add('hit');
      setTimeout(() => b.classList.remove('hit'), 140);
      press(b.dataset.k);
    };
    const cleanup = () => {
      window.removeEventListener('keydown', onKey);
      pad.removeEventListener('pointerdown', onPad);
    };
    window.addEventListener('keydown', onKey);
    pad.addEventListener('pointerdown', onPad);

    const t1 = spell($('greet'), 'Wszystkiego najlepszego', 'ch', 34, 500);
    const t2 = spell($('name'), 'Jerzyk', 'ch', 95, t1 + 150);
    setTimeout(() => slotsEl.classList.add('drawn'), t2 + 650);
    setTimeout(() => pad.classList.add('on'), t2 + 1250);
    setTimeout(() => { busy = false; render(); }, t2 + 1500);
  });
}

export function runIntro(cards, hooks = {}) {
  return new Promise((resolve) => {
    const intro = $('intro');
    const card = $('card');
    intro.classList.add('on');
    let skipped = false;
    let wake = null;
    const sleep = (ms) => new Promise((r) => {
      if (skipped) return r();
      const id = setTimeout(() => { wake = null; r(); }, ms);
      wake = () => { clearTimeout(id); r(); };
    });
    const skip = () => {
      if (skipped) return;
      skipped = true;
      if (wake) wake();
    };
    $('skip').addEventListener('click', skip, { once: true });
    (async () => {
      await sleep(900);
      for (let i = 0; i < cards.length && !skipped; i++) {
        const c = cards[i];
        hooks.onCard && hooks.onCard(i, cards.length);
        card.className = c.sign ? 'sign' : '';
        card.textContent = '';
        const words = c.text.split(' ');
        const spans = words.map((w, k) => {
          const s = document.createElement('span');
          s.className = 'w';
          s.textContent = w + (k < words.length - 1 ? ' ' : '');
          card.appendChild(s);
          return s;
        });
        await sleep(40);
        spans.forEach((s, k) => setTimeout(() => s.classList.add('on'), k * 110));
        await sleep(c.hold * 1000 + spans.length * 110);
        spans.forEach((s, k) => setTimeout(() => s.classList.add('off'), k * 60));
        await sleep(560 + spans.length * 60);
      }
      card.textContent = '';
      intro.classList.remove('on');
      resolve(skipped);
    })();
  });
}

export function createHud(actions) {
  const hud = $('hud');
  const slider = $('slider');
  const track = slider.querySelector('.track');
  const fill = slider.querySelector('.fill');
  const knob = slider.querySelector('.knob');
  const menu = $('menu');
  const menuBtn = $('menuBtn');
  const tableBtn = $('tableBtn');
  const hintEl = $('hint');
  let value = 0.3;
  let hintTimer = 0;

  const paintSlider = () => {
    fill.style.height = `${value * 100}%`;
    knob.style.bottom = `${value * 100}%`;
  };
  const fromEvent = (e) => {
    const r = track.getBoundingClientRect();
    return Math.min(Math.max(1 - (e.clientY - r.top) / r.height, 0), 1);
  };
  let dragId = null;
  slider.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragId = e.pointerId;
    slider.setPointerCapture(dragId);
    slider.classList.add('drag');
    value = fromEvent(e);
    paintSlider();
    actions.slider(value, true);
  });
  slider.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    value = fromEvent(e);
    paintSlider();
    actions.slider(value, true);
  });
  const end = (e) => {
    if (e.pointerId !== dragId) return;
    dragId = null;
    slider.classList.remove('drag');
    actions.slider(value, false);
  };
  slider.addEventListener('pointerup', end);
  slider.addEventListener('pointercancel', end);

  const closeMenu = () => menu.classList.remove('on');
  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.classList.toggle('on');
  });
  menu.addEventListener('pointerdown', (e) => e.stopPropagation());

  const seg = $('wallSeg');
  WALLS.forEach((w) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = w.name;
    b.dataset.wall = w.id;
    b.addEventListener('click', () => actions.wall(w.id));
    seg.appendChild(b);
  });

  menu.querySelectorAll('button[data-act]').forEach((b) => {
    const act = b.dataset.act;
    if (act === 'clear') {
      let timer = 0;
      const stop = () => { clearTimeout(timer); b.classList.remove('holding'); };
      b.addEventListener('pointerdown', () => {
        b.classList.add('holding');
        timer = setTimeout(() => { stop(); closeMenu(); actions.clear(); }, 900);
      });
      b.addEventListener('pointerup', stop);
      b.addEventListener('pointerleave', stop);
      b.addEventListener('pointercancel', stop);
    } else {
      b.addEventListener('click', () => {
        if (act !== 'sound') closeMenu();
        actions[act]();
      });
    }
  });
  tableBtn.addEventListener('click', () => actions.table());

  return {
    show(on) { hud.classList.toggle('on', on); },
    closeMenu,
    get menuOpen() { return menu.classList.contains('on'); },
    setSlider(v) { value = Math.min(Math.max(v, 0), 1); paintSlider(); },
    get slider() { return value; },
    sliderMode(kind) {
      slider.classList.toggle('on', !!kind);
      if (kind === 'can') { $('capTop').textContent = 'daleko'; $('capBottom').textContent = 'blisko'; }
      if (kind === 'marker') { $('capTop').textContent = 'mocno'; $('capBottom').textContent = 'lekko'; }
    },
    table(on) { tableBtn.classList.toggle('on', on); },
    wall(id) { seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.wall === id)); },
    sound(on) {
      menu.querySelector('[data-act="sound"]').classList.toggle('off', !on);
      $('soundLabel').textContent = on ? 'Dźwięk włączony' : 'Dźwięk wyłączony';
    },
    hint(text, ms = 0) {
      clearTimeout(hintTimer);
      if (!text) { hintEl.classList.remove('on'); return; }
      hintEl.textContent = text;
      hintEl.classList.add('on');
      if (ms) hintTimer = setTimeout(() => hintEl.classList.remove('on'), ms);
    },
    flash() {
      const f = $('flash');
      f.classList.remove('on');
      void f.offsetWidth;
      f.classList.add('on');
    },
    scrim(opacity, ms) {
      const s = $('scrim');
      if (ms !== undefined) s.style.transitionDuration = `${ms}ms`;
      s.style.opacity = String(opacity);
    },
  };
}
