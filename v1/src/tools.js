// Jerzyk: the physical tools — three Dope Classic cans and the Dripper marker, built from primitives.
import * as THREE from 'three';
import { TOOLS, TABLE } from './config.js';

const loader = new THREE.TextureLoader();

function label(name, aniso) {
  const t = loader.load(`assets/label/${name}.jpg`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function lathe(points, segments = 48) {
  return new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), segments);
}

function shadow(m) {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildCan(def, labelTex, shared) {
  const g = new THREE.Group();
  const body = shadow(new THREE.Mesh(
    new THREE.CylinderGeometry(0.0325, 0.0325, 0.145, 56, 1, true),
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.42, metalness: 0.2, envMapIntensity: 1.5 }),
  ));
  body.material.color.setRGB(1.5, 1.5, 1.5);
  body.position.y = 0.0785;
  body.rotation.y = Math.PI * 0.94;
  g.add(body);
  g.add(shadow(new THREE.Mesh(
    lathe([[0, 0.0045], [0.026, 0.0045], [0.0302, 0.0008], [0.0326, 0.0018], [0.0331, 0.0062]]), shared.metal)));
  g.add(shadow(new THREE.Mesh(
    lathe([[0.0325, 0.1505], [0.0337, 0.152], [0.0338, 0.1552], [0.0322, 0.157], [0.0312, 0.1562]]), shared.metal)));
  g.add(shadow(new THREE.Mesh(
    lathe([[0.0314, 0.1558], [0.0306, 0.1635], [0.0282, 0.1705], [0.0243, 0.176], [0.02, 0.1792], [0.0168, 0.1802]]),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(def.dome).multiplyScalar(1.5), roughness: 0.62, metalness: 0.05 }),
  )));
  g.add(shadow(new THREE.Mesh(
    lathe([[0.0168, 0.1802], [0.0168, 0.183], [0.013, 0.1842], [0.006, 0.1842], [0.0036, 0.186], [0.0036, 0.189]]), shared.metal)));

  const nozzle = new THREE.Group();
  nozzle.add(shadow(new THREE.Mesh(
    lathe([[0.0036, 0.1862], [0.0124, 0.1862], [0.0126, 0.1958], [0.0108, 0.1972], [0.0106, 0.2035], [0.0096, 0.2044], [0, 0.2044]], 32),
    shared.blue)));
  const insert = new THREE.Mesh(new THREE.CylinderGeometry(0.0031, 0.0031, 0.003, 16), shared.insert);
  insert.rotation.x = Math.PI / 2;
  insert.position.set(0, 0.2, -0.0104);
  nozzle.add(insert);
  g.add(nozzle);

  const cap = new THREE.Group();
  const capMesh = new THREE.Mesh(
    lathe([[0.0188, 0], [0.0188, 0.044], [0.0178, 0.0455], [0, 0.0455]], 40), shared.clear);
  capMesh.renderOrder = 5;
  cap.add(capMesh);
  cap.position.y = 0.181;
  g.add(cap);

  return { group: g, cap, nozzle, outlet: new THREE.Vector3(0, 0.2, -0.0125), height: 0.2265, capRest: new THREE.Vector3(0, 0.181, 0) };
}

function buildDripper(labelTex, shared) {
  const g = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0f, roughness: 0.24, metalness: 0.1, envMapIntensity: 2 });
  g.add(shadow(new THREE.Mesh(
    lathe([[0, 0], [0.0112, 0], [0.0129, 0.0018], [0.013, 0.086], [0.0119, 0.0902], [0.0098, 0.092]], 40), black)));
  const lab = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01308, 0.01308, 0.08, 40, 1, true),
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.3, metalness: 0.1, envMapIntensity: 2 }),
  );
  lab.material.color.setRGB(1.5, 1.5, 1.5);
  lab.position.y = 0.045;
  lab.rotation.y = Math.PI * 1.3;
  g.add(lab);

  const collarGeo = new THREE.CylinderGeometry(0.0134, 0.0134, 0.0155, 72, 1, false);
  const p = collarGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const rr = Math.hypot(x, z);
    if (rr < 0.001) continue;
    const a = Math.atan2(z, x);
    const k = 1 + 0.022 * Math.sign(Math.sin(a * 36));
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  collarGeo.computeVertexNormals();
  const collar = shadow(new THREE.Mesh(collarGeo, shared.white));
  collar.position.y = 0.0998;
  g.add(collar);

  const neck = new THREE.Mesh(lathe([[0.0118, 0.1075], [0.009, 0.109], [0.0068, 0.1125], [0.0058, 0.1135]], 24), shared.white);
  g.add(neck);
  const nib = new THREE.Mesh(
    lathe([[0.0052, 0.1125], [0.0052, 0.1195], [0.0044, 0.1218], [0.0026, 0.123], [0, 0.1233]], 20),
    new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.95 }),
  );
  g.add(nib);

  const cap = new THREE.Group();
  cap.add(shadow(new THREE.Mesh(
    lathe([[0.0131, 0], [0.0126, 0.0055], [0.0086, 0.0155], [0.0078, 0.02], [0.0056, 0.0218], [0, 0.0218]], 36), shared.white)));
  cap.position.y = 0.1075;
  g.add(cap);

  return { group: g, cap, outlet: new THREE.Vector3(0, 0.1233, 0), height: 0.1295, capRest: new THREE.Vector3(0, 0.1075, 0) };
}

export function createTools(scene, renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const shared = {
    metal: new THREE.MeshStandardMaterial({ color: 0xdfe2e6, roughness: 0.26, metalness: 1, envMapIntensity: 2.6 }),
    blue: new THREE.MeshStandardMaterial({ color: new THREE.Color(0x2f8fe6).multiplyScalar(1.5), roughness: 0.45 }),
    insert: new THREE.MeshStandardMaterial({ color: new THREE.Color(0xcfeede).multiplyScalar(1.4), roughness: 0.5 }),
    white: new THREE.MeshStandardMaterial({ color: new THREE.Color(0xf1f1ee).multiplyScalar(1.45), roughness: 0.42 }),
    clear: new THREE.MeshPhysicalMaterial({
      color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 3,
    }),
  };
  const labels = {
    dope_dark: label('dope_dark', aniso),
    dope_light: label('dope_light', aniso),
    dripper: label('dripper', aniso),
  };
  const tools = [];
  for (let i = 0; i < TOOLS.length; i++) {
    const def = TOOLS[i];
    const built = def.kind === 'can' ? buildCan(def, labels[def.label], shared) : buildDripper(labels.dripper, shared);
    const rest = new THREE.Vector3(def.x, TABLE.top, TABLE.z + (i % 2 ? 0.035 : -0.02));
    const restYaw = (i * 1.7 % 1 - 0.5) * 0.5;
    built.group.position.copy(rest);
    built.group.rotation.y = restYaw;
    scene.add(built.group);
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(def.kind === 'can' ? 0.052 : 0.04, def.kind === 'can' ? 0.052 : 0.04, built.height + 0.05, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.set(rest.x, rest.y + built.height / 2, rest.z);
    hit.userData.tool = i;
    scene.add(hit);
    tools.push({
      ...built, def, index: i, rest, restYaw, hit,
      state: 'rest',
      pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      dist: 0, lean: new THREE.Vector2(),
    });
  }
  return tools;
}

export function createMist() {
  const geo = new THREE.CylinderGeometry(1, 0.03, 1, 28, 8, true);
  geo.translate(0, 0.5, 0);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uAlpha;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        float along = vUv.y;
        float streak = noise(vec2(vUv.x * 46.0, along * 5.0 - uTime * 22.0));
        float body = noise(vec2(vUv.x * 9.0 + uTime * 2.0, along * 2.0 - uTime * 9.0));
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float a = (0.35 + 0.65 * streak) * (0.5 + 0.5 * body);
        a *= smoothstep(0.0, 0.12, along) * (0.35 + 0.65 * (1.0 - along));
        a *= 0.45 + 0.55 * (1.0 - facing);
        gl_FragColor = vec4(uColor, a * uAlpha);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.visible = false;
  m.renderOrder = 4;
  m.frustumCulled = false;
  return m;
}
