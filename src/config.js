// Jerzyk: shared constants — room, paint surface, tools, fluids, intro copy.

export const WALL = { w: 5.2, h: 2.6 };
export const ROOM = { depth: 5.4 };
export const TABLE = { w: 1.3, d: 0.62, top: 0.76, z: 1.2 };

export const LOCK_HASH = '1ec0afc45015b0783137e8f1182af1c733bb2954e81119e6ec459b6b9dee240a';
export const LOCK_SALT = 'jerzyk-wall:';

export const INTRO = [
  { text: 'Siema, Jerzyk', hold: 1.7 },
  { text: 'Wszystkiego najlepszego', hold: 1.9 },
  { text: 'i wesołych Mikołajek', hold: 1.9 },
  { text: 'Spreje już masz', hold: 1.8 },
  { text: 'Tu masz ścianę', hold: 2.0 },
  { text: 'Jurek', hold: 1.6, sign: true },
];

export const FLUIDS = [
  { hHold: 0.12, hBreak: 0.2, evap: 0.02, hTrail: 0.085, skin: 0.05, vRef: 22, vMax: 120, tau: 0.32, w0: 4.3, wMin: 2.1, wMax: 8, meander: 0.26 },
  { hHold: 0.03, hBreak: 0.06, evap: 0.012, hTrail: 0.062, skin: 0.07, vRef: 85, vMax: 420, tau: 0.14, w0: 3.3, wMin: 1.9, wMax: 6, meander: 0.13 },
];

export const TOOLS = [
  { id: 'green', kind: 'can', name: 'Zielony', color: [0.05, 0.47, 0.27], dome: 0x1f8f58, label: 'dope_dark', x: -0.21 },
  { id: 'red', kind: 'can', name: 'Czerwony', color: [0.74, 0.085, 0.065], dome: 0xc22a1f, label: 'dope_light', x: -0.07 },
  { id: 'black', kind: 'can', name: 'Czarny', color: [0.035, 0.035, 0.04], dome: 0x161616, label: 'dope_dark', x: 0.07 },
  { id: 'dripper', kind: 'marker', name: 'Dripper', color: [0.02, 0.02, 0.028], x: 0.21 },
];

export const SPRAY = {
  flow: 360,
  r0: 0.006,
  rK: 0.11,
  dMin: 0.03,
  dMax: 0.45,
  dDefault: 0.14,
  hCover: 0.011,
};

export const MARKER = {
  nib: 0.005,
  qBase: 55,
  qSqueeze: 900,
  hFull: 0.012,
  squeezeDefault: 0.22,
};

export const WALLS = [
  { id: 'beton', name: 'Beton', repeat: 2.0, normal: 1.0, tint: [1.72, 1.8, 1.92] },
  { id: 'cegla', name: 'Cegła', repeat: 1.8, normal: 1.2, tint: [1.5, 1.5, 1.5] },
  { id: 'tynk', name: 'Tynk', repeat: 2.2, normal: 0.9, tint: [1.45, 1.44, 1.42] },
];
