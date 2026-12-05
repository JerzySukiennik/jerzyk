// Jerzyk: wall persistence — paint tiles saved to IndexedDB while idle and restored on load.
import * as THREE from 'three';
import { WALL } from './config.js';

const DB = 'jerzyk-wall';
const STORE = 'tiles';
const TILE = 1024;

function open() {
  return new Promise((resolve) => {
    let req;
    try {
      req = indexedDB.open(DB, 1);
    } catch (e) {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

function tx(db, mode, fn) {
  return new Promise((resolve) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out && out.result);
    t.onerror = () => resolve(null);
    t.onabort = () => resolve(null);
  });
}

function toBlob(pixels, w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d');
  const img = c.createImageData(w, h);
  const row = w * 4;
  for (let y = 0; y < h; y++) img.data.set(pixels.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  c.putImageData(img, 0, 0);
  return new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
}

export function createStore(paint) {
  const cols = paint.tw / TILE, rows = paint.th / TILE;
  const dirty = new Set();
  let dbp = open();
  let saving = false;

  function mark(x, y, r) {
    const u0 = Math.floor((x - r) / WALL.w * cols), u1 = Math.floor((x + r) / WALL.w * cols);
    const v0 = Math.floor((y - r) / WALL.h * rows), v1 = Math.floor((y + r) / WALL.h * rows);
    for (let v = Math.max(0, v0); v <= Math.min(rows - 1, v1); v++) {
      for (let u = Math.max(0, u0); u <= Math.min(cols - 1, u1); u++) dirty.add(v * cols + u);
    }
  }

  function markAll() {
    for (let i = 0; i < cols * rows; i++) dirty.add(i);
  }

  async function saveOne() {
    if (saving || !dirty.size) return false;
    const db = await dbp;
    if (!db) { dirty.clear(); return false; }
    saving = true;
    const id = dirty.values().next().value;
    dirty.delete(id);
    const u = id % cols, v = (id / cols) | 0;
    const px = paint.readColor(u * TILE, v * TILE, TILE, TILE);
    let empty = true;
    for (let i = 3; i < px.length; i += 4) if (px[i] !== 0) { empty = false; break; }
    const key = `${paint.tw}:${id}`;
    if (empty) {
      await tx(db, 'readwrite', (s) => s.delete(key));
    } else {
      for (let i = 0; i < px.length; i += 4) {
        const al = px[i + 3];
        if (al > 0 && al < 255) {
          const k = 255 / al;
          px[i] = Math.min(255, px[i] * k);
          px[i + 1] = Math.min(255, px[i + 1] * k);
          px[i + 2] = Math.min(255, px[i + 2] * k);
        }
      }
      const ax = paint.readAux(u * TILE, v * TILE, TILE, TILE);
      for (let i = 0; i < ax.length; i += 4) { ax[i] = 0; ax[i + 1] = 0; ax[i + 3] = 255; }
      const [color, aux] = await Promise.all([toBlob(px, TILE, TILE), toBlob(ax, TILE, TILE)]);
      await tx(db, 'readwrite', (s) => s.put({ color, aux }, key));
    }
    saving = false;
    return true;
  }

  async function load() {
    const db = await dbp;
    if (!db) return false;
    const keys = await tx(db, 'readonly', (s) => s.getAllKeys());
    if (!keys || !keys.length) return false;
    const mine = keys.filter((k) => String(k).startsWith(`${paint.tw}:`));
    if (!mine.length) return false;
    const mk = () => {
      const cv = document.createElement('canvas');
      cv.width = paint.tw;
      cv.height = paint.th;
      return cv;
    };
    const cc = mk(), ac = mk();
    const c2 = cc.getContext('2d'), a2 = ac.getContext('2d');
    a2.fillStyle = '#000';
    for (const key of mine) {
      const rec = await tx(db, 'readonly', (s) => s.get(key));
      if (!rec) continue;
      const id = +String(key).split(':')[1];
      const u = id % cols, v = (id / cols) | 0;
      const y = paint.th - (v + 1) * TILE;
      try {
        const [cb, ab] = await Promise.all([createImageBitmap(rec.color), createImageBitmap(rec.aux)]);
        c2.drawImage(cb, u * TILE, y);
        a2.drawImage(ab, u * TILE, y);
      } catch (e) {
        continue;
      }
    }
    const ct = new THREE.CanvasTexture(cc);
    ct.premultiplyAlpha = false;
    ct.colorSpace = THREE.NoColorSpace;
    ct.minFilter = ct.magFilter = THREE.NearestFilter;
    ct.generateMipmaps = false;
    const at = new THREE.CanvasTexture(ac);
    at.colorSpace = THREE.NoColorSpace;
    at.minFilter = at.magFilter = THREE.NearestFilter;
    at.generateMipmaps = false;
    paint.restore(ct, at);
    ct.dispose();
    at.dispose();
    return true;
  }

  async function wipe() {
    dirty.clear();
    const db = await dbp;
    if (db) await tx(db, 'readwrite', (s) => s.clear());
  }

  return { mark, markAll, saveOne, load, wipe, get pending() { return dirty.size; } };
}
