import { assets } from '../systems/assets.js';
import * as THREE from 'three';
import { rng } from '../core/helpers.js';
import { BRIDGE, H } from './land.js';
import { scene, uTime } from '../core/renderer.js';
import { NOISE, TX } from '../render/textures.js';
import { Builder, M } from '../render/builder.js';
import { rockGeo } from './vegetationGeo.js';
import { lantern } from './cabin.js';

/* ===================== 14. structures you can build ===================== */
let flameMat;
function makeFlame(s) {
  if (!flameMat)
    flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime, tN: { value: NOISE } },
      vertexShader: `varying vec2 vU; void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `uniform float uTime; uniform sampler2D tN; varying vec2 vU; void main(){
   float n=texture2D(tN,vec2(vU.x*0.8,vU.y*0.7-uTime*0.8)).r, m=texture2D(tN,vec2(vU.x*1.9+0.3,vU.y*1.5-uTime*1.4)).a;
   float x=abs(vU.x-0.5+(n-0.5)*0.35*vU.y)*2.0; float f=clamp((1.0-vU.y*(0.75+m*0.7))-x*x*(1.0+vU.y),0.0,1.0); f*=smoothstep(0.0,0.12,vU.y)*(0.5+n);
   gl_FragColor=vec4(mix(vec3(2.6,0.45,0.03),vec3(4.0,2.2,0.6),smoothstep(0.35,0.8,f)),smoothstep(0.02,0.45,f));}`,
    });
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75 * s, 1.1 * s), flameMat);
    m.rotation.y = i * 1.047;
    m.position.y = 0.55 * s;
    g.add(m);
  }
  return g;
}
/* clones share the loaded geometry, which must never be disposed */
function shared(proto) {
  const g = proto.clone(true);
  g.traverse((o) => (o.userData.shared = true));
  return g;
}

const BUILDS = {
  palisade: {
    name: 'Palisade wall',
    wall: true,
    cost: { log: 4, fiber: 2 },
    desc: 'Sharpened logs, 2.4 m. Holds back the Hollowed.',
    r: 0,
    hp: 220,
    make() {
      // textured logs from the engine's own materials, so walls match the fences and the cabin
      const b = new Builder(),
        r = rng(11);
      for (let i = 0; i < 10; i++) {
        const x = i * 0.245 - 1.1,
          h = 1.85 + r() * 0.25;
        b.cyl(M.log, 0.11, 0.125, h, x, h / 2 - 0.05, 0, 0, r() * 6, 0, 9);
        b.add(new THREE.ConeGeometry(0.11, 0.26, 9), M.end, x, h + 0.08, 0);
      }
      for (const y of [0.55, 1.4]) b.box(M.trim, 2.45, 0.11, 0.07, 0, y, -0.13);
      return b.build();
    },
  },
  stonewall: {
    name: 'Stone wall',
    wall: true,
    cost: { stone: 8, log: 1 },
    desc: 'Three times as tough as timber.',
    r: 0,
    hp: 650,
    make() {
      const b = new Builder(),
        rk = rockGeo(91, 1),
        r = rng(29);
      for (let row = 0; row < 5; row++)
        for (let i = 0; i < 6; i++) {
          const x = -1.0 + i * 0.4 + (row % 2 ? 0.09 : -0.09);
          b.add(rk, row % 2 ? M.stone : M.stoneD, x, 0.18 + row * 0.34, (r() - 0.5) * 0.05, r() * 0.3, r() * 6.3, r() * 0.3, 0.25, 0.21, 0.22);
        }
      b.box(M.stoneD, 2.34, 1.7, 0.2, 0, 0.86, 0); // solid core behind the facing stones
      b.box(M.trim, 2.45, 0.09, 0.42, 0, 1.78, 0);
      return b.build();
    },
  },
  gate: {
    name: 'Timber gate',
    wall: true,
    cost: { log: 4, plank: 4, rope: 1 },
    desc: 'A door for your wall. E opens and shuts it.',
    r: 0,
    hp: 260,
    make() {
      const posts = new Builder(),
        leaf = new Builder();
      for (const x of [-1.15, 1.15]) posts.cyl(M.bark, 0.13, 0.15, 2.2, x, 1.05, 0, 0, 0, 0, 10);
      posts.box(M.trim, 2.5, 0.14, 0.16, 0, 2.18, 0);
      // the leaf is built around its hinge so it can swing
      for (let i = 0; i < 7; i++) leaf.box(M.plank, 0.27, 1.75, 0.08, 0.17 + i * 0.29, 0.93, 0);
      for (const y of [0.45, 1.4]) leaf.box(M.trim, 2.02, 0.13, 0.05, 1.03, y, 0.07);
      leaf.box(M.trim, 2.15, 0.1, 0.04, 1.03, 0.93, 0.075, 0, 0, 0.44);
      leaf.box(M.metal, 0.09, 0.2, 0.05, 1.85, 1.0, -0.06);
      const root = new THREE.Group(),
        door = leaf.build();
      door.position.x = -1.02;
      door.name = 'leaf';
      root.add(posts.build(), door);
      return root;
    },
  },
  spikes: {
    name: 'Spike trap',
    cost: { log: 3, stone: 2 },
    desc: 'Wounds and slows whatever walks over it. Wears out.',
    r: 0,
    hp: 60,
    make: () => shared(assets.spikes),
  },
  campfire: {
    name: 'Campfire',
    cost: { log: 3, stone: 5 },
    desc: 'Warmth and cooking.',
    r: 0.7,
    make() {
      const b = new Builder(),
        rk = rockGeo(44, 2),
        r = rng(3);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * 6.283;
        b.add(rk, M.stoneD, Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55, 0, r() * 6, 0, 0.15, 0.17, 0.14);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * 6.283;
        b.log(M.bark, 0.065, 0.75, Math.cos(a) * 0.17, 0.24, Math.sin(a) * 0.17, -a, 0, 0.55);
      }
      for (let i = 0; i < 14; i++) b.add(rk, M.ember, (r() - 0.5) * 0.55, 0.04, (r() - 0.5) * 0.55, 0, r() * 6, 0, 0.06, 0.05, 0.06);
      const g = b.build();
      g.add(makeFlame(1));
      g.userData.light = { x: 0, y: 0.8, z: 0, color: 0xff7a25, power: 9, range: 12, flicker: 0.12 };
      return g;
    },
  },
  fence: {
    name: 'Split-rail fence',
    cost: { log: 2 },
    desc: 'A 2.4 m section.',
    r: 0,
    make() {
      const b = new Builder();
      for (const x of [-1.2, 0, 1.2]) {
        b.cyl(M.bark, 0.07, 0.09, 1.25, x, 0.5, 0, 0, 0, 0, 9);
        b.add(new THREE.CircleGeometry(0.07, 9), M.end, x, 1.127, 0, -Math.PI / 2);
      }
      for (const y of [0.42, 0.85]) b.log(M.log, 0.055, 2.55, 0, y, 0.06, 0, 0, 0.015);
      return b.build();
    },
  },
  post: {
    name: 'Lantern post',
    cost: { log: 1, plank: 2, iron: 1 },
    desc: 'Light for the night.',
    r: 0.2,
    make() {
      const b = new Builder();
      b.cyl(M.bark, 0.08, 0.11, 2.2, 0, 1.1, 0, 0, 0, 0, 10);
      b.box(M.trim, 0.7, 0.09, 0.09, 0.3, 2.12, 0);
      b.box(M.trim, 0.05, 0.55, 0.05, 0.2, 1.9, 0, 0, 0, -0.75);
      b.cyl(M.metal, 0.008, 0.008, 0.18, 0.56, 1.98, 0);
      lantern(b, 0.56, 1.44, 0);
      const g = b.build();
      g.userData.light = { x: 0.56, y: 1.6, z: 0, color: 0xff9035, power: 7, range: 11, flicker: 0.03 };
      return g;
    },
  },
  bench: {
    name: 'Log bench',
    cost: { log: 2, plank: 1 },
    desc: 'Sit by the lake to rest.',
    r: 0.5,
    make() {
      const b = new Builder();
      b.log(M.log, 0.2, 1.9, 0, 0.48, 0, 0);
      b.box(M.plank, 1.85, 0.06, 0.34, 0, 0.66, 0);
      for (const x of [-0.65, 0.65]) {
        b.cyl(M.bark, 0.14, 0.17, 0.4, x, 0.2, 0);
        b.cyl(M.log, 0.045, 0.045, 0.75, x, 0.9, -0.24, -0.18);
      }
      for (const y of [0.98, 1.2]) b.box(M.plank, 1.85, 0.13, 0.045, 0, y, -0.29, -0.18);
      return b.build();
    },
  },
  crate: {
    name: 'Supply crate',
    cost: { plank: 4 },
    desc: 'Decor and storage.',
    r: 0.45,
    make() {
      const b = new Builder();
      b.box(M.plank, 0.8, 0.66, 0.8, 0, 0.33, 0, 0, 0, 0, 1);
      for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) b.box(M.trim, 0.1, 0.7, 0.1, x, 0.35, z);
      for (const y of [0.05, 0.63])
        for (const s of [-0.41, 0.41]) {
          b.box(M.trim, 0.86, 0.09, 0.04, 0, y, s);
          b.box(M.trim, 0.04, 0.09, 0.86, s, y, 0);
        }
      for (const s of [-0.415, 0.415]) b.box(M.trim, 0.92, 0.08, 0.025, 0, 0.34, s, 0, 0, 0.66);
      return b.build();
    },
  },
};
let wheelMesh;
const SITES = [
  {
    id: 'bridge',
    name: 'River footbridge',
    x: BRIDGE.x - BRIDGE.dx * 9,
    z: BRIDGE.z - BRIDGE.dz * 9,
    cost: { log: 10, plank: 14, rope: 3 },
    desc: 'Reach the east bank and whatever your father left there.',
  },
  {
    id: 'sawmill',
    name: 'Water sawmill',
    x: 43,
    z: -7,
    cost: { log: 20, plank: 20, stone: 15, iron: 4 },
    desc: 'The river turns the wheel: 1 log gives 4 planks.',
  },
  { id: 'shed', name: 'Woodshed', x: -27, z: -15.5, cost: { log: 12, plank: 8 }, desc: 'Dry wood sells for 20% more.' },
  { id: 'tower', name: 'Lookout tower', x: -40, z: 24, cost: { log: 18, plank: 10, rope: 2 }, desc: 'See the whole valley.' },
];
function structure(id) {
  const b = new Builder(),
    g = new THREE.Group();
  if (id === 'bridge') {
    const L = BRIDGE.len,
      y = BRIDGE.y,
      ry = Math.atan2(-BRIDGE.dz, BRIDGE.dx);
    for (let x = -L / 2 + 0.15; x < L / 2; x += 0.3) b.box(M.plank, 0.27, 0.09, 2, x, -0.045, 0, 0, 0, 0, 0.8);
    for (const s of [-0.82, 0.82]) {
      b.log(M.log, 0.17, L + 0.4, 0, -0.26, s);
      for (let i = 0; i <= 6; i++) {
        const x = -L / 2 + (i * L) / 6;
        b.cyl(M.bark, 0.07, 0.08, 1.05, x, 0.5, s * 1.18);
      }
      b.log(M.log, 0.07, L + 0.2, 0, 1.03, s * 1.18);
      b.log(M.log, 0.05, L, 0, 0.55, s * 1.18);
    }
    for (const x of [-3, 3]) for (const s of [-0.8, 0.8]) b.cyl(M.bark, 0.16, 0.19, 3.4, x, -1.95, s);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.box(M.plank, 0.42, 0.12, 2, s * (L / 2 + 0.22 + i * 0.4), -0.12 - i * 0.16, 0);
    g.add(b.build());
    g.position.set(BRIDGE.x, y, BRIDGE.z);
    g.rotation.y = ry;
  } else if (id === 'sawmill') {
    for (const x of [-2.4, 2.4]) for (const z of [-1.8, 1.8]) b.cyl(M.bark, 0.15, 0.18, 3.1, x, 1.45, z);
    for (const s of [-1, 1]) {
      b.box(M.shingle, 6, 0.09, 2.6, 0, 3.45, s * 1.05, s * 0.48, 0, 0, 0.7);
      b.log(M.log, 0.11, 5.4, 0, 2.95, s * 1.8);
    }
    b.log(M.log, 0.1, 5.8, 0, 4.03, 0);
    b.box(M.plank, 5, 0.1, 3.8, 0, 0.02, 0);
    b.box(M.trim, 3.4, 0.14, 0.7, 0, 0.85, 0);
    for (const x of [-1.5, 1.5]) for (const z of [-0.28, 0.28]) b.box(M.trim, 0.12, 0.8, 0.12, x, 0.42, z);
    b.log(M.bark, 0.24, 2.4, -0.6, 1.15, 0);
    b.cyl(M.steel, 0.55, 0.55, 0.025, 0.85, 1.05, 0, Math.PI / 2, 0, 0, 40);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * 6.283;
      b.add(
        new THREE.ConeGeometry(0.045, 0.09, 3),
        M.steel,
        0.85 + Math.cos(a) * 0.57,
        1.05 + Math.sin(a) * 0.57,
        0,
        0,
        0,
        a - Math.PI / 2,
        1,
        1,
        0.3,
      );
    }
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) b.box(M.plank, 2.2, 0.07, 0.24, -0.4, 0.12 + r * 0.09, -1.4 + i * 0.27);
    const ry = 0.38;
    g.add(b.build());
    g.position.set(43, H(43, -7) + 0.05, -7);
    g.rotation.y = ry;
    const w = new Builder();
    for (const z of [-0.4, 0.4]) {
      w.add(new THREE.TorusGeometry(1.9, 0.09, 8, 40), M.trim, 0, 0, z);
      for (let i = 0; i < 8; i++) w.box(M.trim, 3.8, 0.11, 0.08, 0, 0, z, 0, 0, (i * Math.PI) / 8);
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.283;
      w.box(M.plank, 0.6, 0.06, 0.86, Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0, 0, 0, a);
    }
    w.cyl(M.metal, 0.13, 0.13, 1.4, 0, 0, 0, Math.PI / 2);
    wheelMesh = w.build();
    wheelMesh.position.set(48.9, 1.55, -9.35);
    wheelMesh.rotation.y = ry + Math.PI / 2;
    const ax = new Builder();
    ax.cyl(M.log, 0.11, 0.11, 5.2, 46.5, 1.55, -8.4, 0, ry, Math.PI / 2);
    ax.cyl(M.bark, 0.14, 0.17, 2.4, 45.6, 0.6, -8.05);
    const extra = ax.build();
    scene.add(wheelMesh, extra);
  } else if (id === 'shed') {
    for (const x of [-1.7, 1.7]) for (const z of [-0.8, 0.8]) b.cyl(M.bark, 0.11, 0.12, z > 0 ? 2.4 : 2, x, z > 0 ? 1.2 : 1, z);
    b.box(M.shingle, 4.1, 0.09, 2.3, 0, 2.32, 0, -0.26, 0, 0, 0.7);
    for (let i = 0; i < 12; i++) b.box(M.plank, 0.26, 1.8, 0.05, -1.55 + i * 0.282, 0.95, -0.85);
    const r = rng(12);
    for (let row = 0; row < 7; row++)
      for (let i = 0; i < 15 - (row % 2); i++)
        b.log(M.bark, 0.1 + r() * 0.012, 0.9, -1.45 + i * 0.205 + (row % 2) * 0.1, 0.13 + row * 0.19, -0.2, Math.PI / 2);
    g.add(b.build());
    g.position.set(-27, H(-27, -15.5), -15.5);
    g.rotation.y = 0.55;
  } else {
    const hh = 6;
    for (const x of [-1, 1])
      for (const z of [-1, 1]) b.cyl(M.bark, 0.13, 0.19, hh + 0.3, x * 1.35, hh / 2, z * 1.35, z * 0.055, 0, -x * 0.055, 10);
    for (let i = 0; i < 3; i++)
      for (let s = 0; s < 4; s++) {
        const a = (s * Math.PI) / 2,
          d = 1.5 - i * 0.11;
        for (const k of [-1, 1]) b.box(M.trim, 3.3 - i * 0.2, 0.09, 0.07, Math.sin(a) * d, 1.1 + i * 1.8, Math.cos(a) * d, 0, a, k * 0.52);
      }
    b.box(M.plank, 3.2, 0.12, 3.2, 0, hh, 0);
    for (const x of [-1.45, 1.45]) for (const z of [-1.45, 1.45]) b.cyl(M.log, 0.07, 0.07, 2.2, x, hh + 1.1, z);
    for (const s of [-1.45, 1.45]) {
      b.box(M.trim, 3, 0.1, 0.08, 0, hh + 1, s);
      b.box(M.trim, 0.08, 0.1, 3, s, hh + 1, 0);
    }
    b.add(new THREE.ConeGeometry(2.6, 1.3, 4), M.shingle, 0, hh + 2.8, 0, 0, Math.PI / 4, 0);
    for (let i = 0; i < 18; i++) b.box(M.plank, 0.6, 0.06, 0.12, 0, 0.3 + i * 0.32, 1.75 - i * 0.018);
    for (const x of [-0.33, 0.33]) b.box(M.trim, 0.07, 6.2, 0.07, x, 3.05, 1.6, -0.055, 0, 0);
    lantern(b, 1.1, hh + 0.1, 1.1);
    g.add(b.build());
    g.position.set(-40, H(-40, 24) - 0.05, 24);
  }
  return g;
}
const siteMarks = {};
function buildSiteMarkers() {
  for (const s of SITES) {
    const y = H(s.x, s.z),
      b = new Builder();
    for (const [dx, dz] of [
      [-1.3, -1.3],
      [1.3, -1.3],
      [1.3, 1.3],
      [-1.3, 1.3],
    ]) {
      b.cyl(M.log, 0.035, 0.05, 0.7, s.x + dx, H(s.x + dx, s.z + dz) + 0.3, s.z + dz, 0, 0, 0, 7);
      b.cyl(M.cloth, 0.052, 0.052, 0.1, s.x + dx, H(s.x + dx, s.z + dz) + 0.6, s.z + dz);
    }
    b.cyl(M.log, 0.05, 0.06, 1.1, s.x, y + 0.55, s.z);
    const g = b.build();
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.6, 0.06),
      new THREE.MeshStandardMaterial({ map: TX.sign(s.name.replace(' ', '\n')) }),
    );
    sign.position.set(s.x, y + 1.25, s.z + 0.03);
    sign.castShadow = true;
    g.add(sign);
    scene.add(g);
    siteMarks[s.id] = g;
  }
}

export { BUILDS, wheelMesh, SITES, structure, siteMarks, buildSiteMarkers };
