// Jerzyk: the room — paintable back wall, floor, table, lights and the camera rig.
import * as THREE from 'three';
import { WALL, ROOM, TABLE, WALLS } from './config.js';

const loader = new THREE.TextureLoader();

function tex(url, srgb, repeatX, repeatY, aniso) {
  return new Promise((resolve) => {
    loader.load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = aniso;
      resolve(t);
    }, undefined, () => resolve(null));
  });
}

async function pbr(name, rx, ry, aniso) {
  const [map, normalMap, roughnessMap] = await Promise.all([
    tex(`assets/tex/${name}_diff.jpg`, true, rx, ry, aniso),
    tex(`assets/tex/${name}_nor.jpg`, false, rx, ry, aniso),
    tex(`assets/tex/${name}_rough.jpg`, false, rx, ry, aniso),
  ]);
  return { map, normalMap, roughnessMap };
}

function environment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(10, 6, 10),
    new THREE.MeshBasicMaterial({ color: 0x2a2a2c, side: THREE.BackSide }),
  );
  s.add(box);
  const panel = (w, h, x, y, z, rx, ry, c) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    s.add(m);
  };
  panel(5, 3, -1, 2.9, 1.5, Math.PI / 2, 0, new THREE.Color(7, 6.8, 6.4));
  panel(2.4, 3.2, -4.9, 0.6, 1, 0, Math.PI / 2, new THREE.Color(3.2, 3.4, 3.8));
  panel(3, 2, 2, 0.5, 4.9, 0, Math.PI, new THREE.Color(1.6, 1.5, 1.4));
  panel(9, 9, 0, -2.9, 0, -Math.PI / 2, 0, new THREE.Color(0.5, 0.48, 0.46));
  const rt = pm.fromScene(s, 0.03);
  pm.dispose();
  return rt.texture;
}

export async function createRoom(renderer, paint) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0b0c);
  scene.environment = environment(renderer);
  scene.environmentIntensity = 0.24;

  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 30);

  const key = new THREE.SpotLight(0xfff6ec, 31, 14, 0.6, 1, 1.5);
  key.position.set(-1.5, 2.5, 4.2);
  key.target.position.set(0.1, 1.28, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1.2;
  key.shadow.camera.far = 9;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xdfe6ff, 0.2);
  fill.position.set(2.6, 2.2, 3);
  scene.add(fill);
  const lights = { key, fill, keyBase: 31, fillBase: 0.2, envBase: 0.24 };

  const paintU = {
    uPaint: { value: paint.colorRT.texture },
    uAux: { value: paint.auxRT.texture },
  };

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  wallMat.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = paintU.uPaint;
    sh.uniforms.uAux = paintU.uAux;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPaintUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaintUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vPaintUv;
        uniform sampler2D uPaint;
        uniform sampler2D uAux;
        float jzCov;
        float jzWet;
        float jzHeight;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 ddx = dFdx(vPaintUv) * 0.35;
          vec2 ddy = dFdy(vPaintUv) * 0.35;
          vec4 pc = 0.25 * (texture2D(uPaint, vPaintUv + ddx + ddy) + texture2D(uPaint, vPaintUv - ddx - ddy)
            + texture2D(uPaint, vPaintUv + ddx - ddy) + texture2D(uPaint, vPaintUv - ddx + ddy));
          vec4 ax = texture2D(uAux, vPaintUv);
          jzCov = pc.a;
          jzWet = ax.r;
          jzHeight = ax.b * 0.00042 + ax.g * 0.0011;
          vec3 pl = pow(pc.rgb / max(pc.a, 0.0001), vec3(2.2));
          pl *= mix(1.0, 0.8, jzWet);
          float lum = dot(diffuseColor.rgb, vec3(0.3333));
          pl *= mix(1.0, 0.78 + 0.5 * lum, 0.3 * (1.0 - jzWet));
          diffuseColor.rgb = mix(diffuseColor.rgb, pl, jzCov);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, mix(0.66, 0.13, jzWet), jzCov);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 jv = normalize(vViewPosition);
          vec3 jh = normalize(normalize(vec3(-0.3, 0.5, 0.8)) + jv);
          float js = pow(max(dot(normal, jh), 0.0), 46.0);
          totalEmissiveRadiance += vec3(0.34, 0.34, 0.36) * js * jzWet * jzCov;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sp = -vViewPosition;
          vec3 dpx = dFdx(sp);
          vec3 dpy = dFdy(sp);
          float hx = dFdx(jzHeight);
          float hy = dFdy(jzHeight);
          vec3 r1 = cross(dpy, normal);
          vec3 r2 = cross(normal, dpx);
          float det = dot(dpx, r1) * faceDirection;
          vec3 grad = sign(det) * (hx * r1 + hy * r2);
          normal = normalize(abs(det) * normal - grad);
        }`);
  };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(WALL.w, WALL.h), wallMat);
  wall.position.set(WALL.w / 2, WALL.h / 2, 0);
  wall.receiveShadow = true;
  const world = new THREE.Group();
  world.position.x = -WALL.w / 2;
  world.add(wall);
  scene.add(world);

  const wallSets = {};
  async function setWall(id) {
    const def = WALLS.find((w) => w.id === id) || WALLS[0];
    if (!wallSets[def.id]) {
      wallSets[def.id] = await pbr(def.id, WALL.w / def.repeat, WALL.h / def.repeat, aniso);
    }
    const set = wallSets[def.id];
    wallMat.map = set.map;
    wallMat.normalMap = set.normalMap;
    wallMat.roughnessMap = set.roughnessMap;
    wallMat.normalScale.set(def.normal, def.normal);
    wallMat.color.setRGB(def.tint[0], def.tint[1], def.tint[2]);
    wallMat.needsUpdate = true;
    return def.id;
  }

  const [side, floorSet, tableSet] = await Promise.all([
    pbr('tynk', ROOM.depth / 2.2, WALL.h / 2.2, aniso),
    pbr('podloga', WALL.w / 2.4, ROOM.depth / 2.4, aniso),
    pbr('stol', 1, 0.5, aniso),
  ]);
  const sideMat = new THREE.MeshStandardMaterial({ ...side, roughness: 1 });
  sideMat.color.setRGB(0.95, 0.94, 0.93);
  const mkSide = (x, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.depth, WALL.h), sideMat);
    m.position.set(x, WALL.h / 2, ROOM.depth / 2);
    m.rotation.y = ry;
    m.receiveShadow = true;
    scene.add(m);
  };
  mkSide(-WALL.w / 2, Math.PI / 2);
  mkSide(WALL.w / 2, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(WALL.w, ROOM.depth), new THREE.MeshStandardMaterial({ color: 0x8a8987, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, WALL.h, ROOM.depth / 2);
  scene.add(ceil);
  const floorMat = new THREE.MeshStandardMaterial({ ...floorSet, roughness: 1 });
  floorMat.color.setRGB(1.25, 1.23, 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(WALL.w, ROOM.depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, ROOM.depth / 2);
  floor.receiveShadow = true;
  scene.add(floor);

  const table = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({ ...tableSet, roughness: 0.9 });
  topMat.color.setRGB(1.42, 1.36, 1.26);
  const top = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w, 0.032, TABLE.d), topMat);
  top.position.set(0, TABLE.top - 0.016, TABLE.z);
  top.castShadow = true;
  top.receiveShadow = true;
  table.add(top);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.5, metalness: 0.7 });
  const legH = TABLE.top - 0.032;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, legH, 0.035), legMat);
      leg.position.set(sx * (TABLE.w / 2 - 0.06), legH / 2, TABLE.z + sz * (TABLE.d / 2 - 0.06));
      leg.castShadow = true;
      table.add(leg);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, TABLE.d - 0.12), legMat);
    bar.position.set(sx * (TABLE.w / 2 - 0.06), legH - 0.03, TABLE.z);
    table.add(bar);
  }
  scene.add(table);

  await setWall('beton');

  return { scene, camera, wall, wallMat, table, tableTop: top, lights, setWall };
}

export function baseView(aspect) {
  const t = Math.min(Math.max((aspect - 0.62) / (1.35 - 0.62), 0), 1);
  const s = t * t * (3 - 2 * t);
  const mix = (a, b) => a + (b - a) * s;
  return {
    fov: mix(56, 42),
    z: mix(2.6, 3.0),
    y: mix(1.5, 1.55),
    lookY: mix(1.12, 1.15),
  };
}
