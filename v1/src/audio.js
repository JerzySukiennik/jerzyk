// Jerzyk: sound — recorded spray hiss, can rattle, caps and marker, mixed with Web Audio.

const FILES = {
  spray: 'assets/sfx/spray-loop.mp3',
  rattle1: 'assets/sfx/rattle-1.mp3',
  rattle2: 'assets/sfx/rattle-2.mp3',
  capOff: 'assets/sfx/cap-off.mp3',
  capOn: 'assets/sfx/cap-on.mp3',
  markerCapOff: 'assets/sfx/marker-cap-off.mp3',
  markerCapOn: 'assets/sfx/marker-cap-on.mp3',
  put: 'assets/sfx/put.mp3',
  marker: 'assets/sfx/marker-loop.mp3',
  key: 'assets/sfx/key.mp3',
  ok: 'assets/sfx/ok.mp3',
  bad: 'assets/sfx/bad.mp3',
  shutter: 'assets/sfx/shutter.mp3',
};

const LOOP_PAD = 0.12;
const LOOP_LEN = { spray: 2.8, marker: 1.7 };

export function createAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = Ctx ? new Ctx() : null;
  const buffers = {};
  let enabled = localStorage.getItem('jerzyk.sound') !== '0';
  const master = ctx ? ctx.createGain() : null;
  if (ctx) {
    master.gain.value = enabled ? 1 : 0;
    master.connect(ctx.destination);
  }
  const loops = {};

  async function load() {
    if (!ctx) return;
    await Promise.all(Object.entries(FILES).map(async ([name, url]) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const data = await res.arrayBuffer();
        buffers[name] = await new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail));
      } catch (e) {
        return;
      }
    }));
  }

  function unlock() {
    if (ctx && ctx.state !== 'running') ctx.resume();
  }

  function one(name, gain = 1, rate = 1) {
    if (!ctx || !buffers[name]) return;
    const src = ctx.createBufferSource();
    src.buffer = buffers[name];
    src.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(master);
    src.start();
  }

  function loop(name) {
    if (loops[name] || !ctx || !buffers[name]) return loops[name];
    const src = ctx.createBufferSource();
    src.buffer = buffers[name];
    src.loop = true;
    src.loopStart = LOOP_PAD;
    src.loopEnd = Math.min(LOOP_PAD + LOOP_LEN[name], src.buffer.duration);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 12000;
    filter.Q.value = 0.4;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(filter).connect(g).connect(master);
    src.start(0, LOOP_PAD + Math.random() * LOOP_LEN[name] * 0.8);
    loops[name] = { src, filter, g, level: 0 };
    return loops[name];
  }

  function spray(level, dist) {
    if (level <= 0 && !loops.spray) return;
    const l = loop('spray');
    if (!l) return;
    const t = ctx.currentTime;
    l.g.gain.setTargetAtTime(level * 0.9, t, level > l.level ? 0.012 : 0.03);
    l.level = level;
    l.filter.frequency.setTargetAtTime(14000 - dist * 9000, t, 0.05);
    l.src.playbackRate.setTargetAtTime(1.04 - dist * 0.12, t, 0.05);
  }

  function marker(level) {
    if (level <= 0 && !loops.marker) return;
    const l = loop('marker');
    if (!l) return;
    const t = ctx.currentTime;
    const v = Math.min(level, 1);
    l.g.gain.setTargetAtTime(v * 0.85, t, 0.04);
    l.level = v;
    l.src.playbackRate.setTargetAtTime(0.85 + v * 0.3, t, 0.06);
  }

  function rattle() {
    one(Math.random() < 0.5 ? 'rattle1' : 'rattle2', 0.8);
  }

  function setEnabled(on) {
    enabled = on;
    localStorage.setItem('jerzyk.sound', on ? '1' : '0');
    if (ctx) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.03);
  }

  return { load, unlock, one, spray, marker, rattle, setEnabled, get enabled() { return enabled; } };
}
