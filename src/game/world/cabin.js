import { addContactRect, contactPlane } from './contact.js';
import * as THREE from 'three';
import { lerp, rng } from '../core/helpers.js';
import { CABIN, DOCK } from './land.js';
import { scene } from '../core/renderer.js';
import { canvasTex, TX } from '../render/textures.js';
import { Builder, M } from '../render/builder.js';
import { addEmitter } from '../render/lights.js';
import { rockGeo } from './vegetationGeo.js';

/* ===================== 12. cabin, dock, boat ===================== */
const cabin = new THREE.Group(),
  walls = [],
  dynGlow = [];
let door;
let smoke = [];
function cabinWorld(lx, lz) {
  const c = Math.cos(CABIN.ry),
    s = Math.sin(CABIN.ry);
  return [CABIN.x + lx * c + lz * s, CABIN.z - lx * s + lz * c];
}
function cabinLocal(x, z) {
  const c = Math.cos(CABIN.ry),
    s = Math.sin(CABIN.ry),
    dx = x - CABIN.x,
    dz = z - CABIN.z;
  return [dx * c - dz * s, dx * s + dz * c];
}
function windowUnit(b, x, y, z, ry) {
  const c = Math.cos(ry),
    s = Math.sin(ry);
  const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const bx = (mat, w, h, d, lx, ly, lz) => {
    const p = P(lx, ly, lz);
    b.box(mat, w, h, d, p[0], p[1], p[2], 0, ry, 0, 1);
  };
  b.add(new THREE.PlaneGeometry(0.92, 0.82), M.glow, ...P(0, 0, 0.085), 0, ry, 0);
  b.add(new THREE.PlaneGeometry(0.92, 0.82), M.pane, ...P(0, 0, -0.165), 0, ry + Math.PI, 0);
  for (const [w, h, lx, ly] of [
    [1.18, 0.13, 0, 0.47],
    [1.18, 0.13, 0, -0.47],
    [0.13, 0.96, -0.52, 0],
    [0.13, 0.96, 0.52, 0],
    [0.055, 0.82, 0, 0],
    [0.92, 0.055, 0, 0],
  ]) {
    bx(M.trim, w, h, 0.14, lx, ly, 0.13);
    bx(M.trim, w, h, 0.08, lx, ly, -0.19);
  }
  bx(M.plank, 1.34, 0.09, 0.26, 0, -0.57, 0.17);
  bx(M.plank, 1.32, 0.11, 0.18, 0, 0.59, 0.14);
  for (const sd of [-1, 1]) {
    bx(M.plank, 0.42, 0.94, 0.07, sd * 0.82, 0, 0.13);
    bx(M.trim, 0.4, 0.09, 0.04, sd * 0.82, 0.3, 0.18);
    bx(M.trim, 0.4, 0.09, 0.04, sd * 0.82, -0.3, 0.18);
  }
}
function buildCabin() {
  const b = new Builder(),
    W = 6.4,
    D = 5,
    HW = W / 2,
    HD = D / 2,
    LR = 0.15,
    ROWS = 10,
    WH = ROWS * LR * 1.9;
  const r = rng(61);
  cabin.position.set(CABIN.x, CABIN.floor, CABIN.z);
  cabin.rotation.y = CABIN.ry;
  scene.add(cabin);
  /* foundation stones */
  const st = rockGeo(33, 2);
  for (const [x0, z0, x1, z1] of [
    [-HW, -HD, HW, -HD],
    [-HW, HD, HW, HD],
    [-HW, -HD, -HW, HD],
    [HW, -HD, HW, HD],
  ]) {
    const len = Math.hypot(x1 - x0, z1 - z0),
      n = Math.ceil(len / 0.42);
    for (let row = 0; row < 3; row++)
      for (let i = 0; i <= n; i++) {
        const t = (i + (row % 2) * 0.5) / n;
        if (t > 1) continue;
        b.add(
          st,
          row % 2 ? M.stone : M.stoneD,
          lerp(x0, x1, t),
          -0.14 - row * 0.27,
          lerp(z0, z1, t),
          r() * 0.3,
          r() * 6,
          r() * 0.3,
          0.26 + r() * 0.07,
          0.25,
          0.25 + r() * 0.05,
        );
      }
  }
  b.box(M.plank, W, 0.12, D, 0, -0.06, 0);
  /* log walls with gaps for door and windows */
  const wallRow = (y, z, axis, holes, len) => {
    let segs = [[-len / 2, len / 2]];
    for (const h of holes) {
      if (y < h[2] || y > h[3]) continue;
      const out = [];
      for (const [a, c] of segs) {
        if (h[1] <= a || h[0] >= c) {
          out.push([a, c]);
          continue;
        }
        if (h[0] > a) out.push([a, h[0]]);
        if (h[1] < c) out.push([h[1], c]);
      }
      segs = out;
    }
    for (const [a, c] of segs) {
      const ea = a <= -len / 2 + 0.01 ? a - 0.28 : a,
        ec = c >= len / 2 - 0.01 ? c + 0.28 : c,
        l = ec - ea,
        m = (ea + ec) / 2;
      if (axis === 'x') b.log(M.log, LR + r() * 0.012, l, m, y, z, 0);
      else b.log(M.log, LR + r() * 0.012, l, z, y, m, Math.PI / 2);
    }
  };
  for (let i = 0; i < ROWS; i++) {
    const y = LR + i * LR * 1.9;
    wallRow(
      y,
      HD,
      'x',
      [
        [-0.62, 0.62, -1, 2.25],
        [-2.5, -1.4, 0.8, 1.85],
        [1.4, 2.5, 0.8, 1.85],
      ],
      W,
    );
    wallRow(y, -HD, 'x', [[0.6, 1.7, 0.8, 1.85]], W);
    wallRow(y + LR * 0.95, -HW, 'z', [], D);
    wallRow(y + LR * 0.95, HW, 'z', [[-0.55, 0.55, 0.9, 1.95]], D);
  }
  windowUnit(b, -1.95, 1.32, HD, 0);
  windowUnit(b, 1.95, 1.32, HD, 0);
  windowUnit(b, 1.15, 1.32, -HD, Math.PI);
  windowUnit(b, HW, 1.42, 0, Math.PI / 2);
  for (const x of [-0.68, 0.68]) b.box(M.trim, 0.14, 2.3, 0.38, x, 1.13, HD);
  b.box(M.trim, 1.55, 0.17, 0.4, 0, 2.33, HD);
  /* gables */
  const PITCH = 0.62,
    RISE = (HD + 0.1) * Math.tan(PITCH);
  for (const x of [-HW, HW])
    for (let i = 0; i < 8; i++) {
      const y = WH + i * 0.26 + 0.14,
        l = D * (1 - (y - WH + 0.1) / (RISE + 0.05));
      if (l > 0.2) b.log(M.log, 0.14, l, x, y, 0, Math.PI / 2);
    }
  /* roof boards, shingle rows, beams */
  const slope = (HD + 0.65) / Math.cos(PITCH),
    ROW = 13;
  for (const s of [-1, 1]) {
    b.box(
      M.plank,
      W + 1.1,
      0.07,
      slope,
      0,
      WH + RISE - (Math.sin(PITCH) * slope) / 2 + 0.03,
      (s * Math.cos(PITCH) * slope) / 2,
      s * PITCH,
      0,
      0,
    );
    for (let i = 0; i < ROW; i++) {
      const d = slope - ((i + 0.5) * slope) / ROW;
      const g = new THREE.BoxGeometry(W + 1.16, 0.035, (slope / ROW) * 1.28);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 3 + i * 0.37, uv.getY(k));
      b.add(g, M.shingle, 0, WH + RISE - Math.sin(PITCH) * d + 0.11, s * Math.cos(PITCH) * d, s * (PITCH - 0.07), 0, 0);
    }
    for (const x of [-HW - 0.55, HW + 0.55])
      b.box(
        M.trim,
        0.09,
        0.2,
        slope + 0.05,
        x,
        WH + RISE - (Math.sin(PITCH) * slope) / 2,
        (s * Math.cos(PITCH) * slope) / 2,
        s * PITCH,
        0,
        0,
      );
  }
  b.log(M.log, 0.11, W + 1.25, 0, WH + RISE + 0.1, 0);
  for (const z of [-HD + 0.05, 0, HD - 0.05]) b.log(M.log, 0.09, W, 0, WH + 0.02, z);
  /* chimney */
  for (let row = 0; row < 20; row++) {
    const y = row * 0.23 + 0.1;
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) {
        if (y < 2.2 && i === 1) continue;
        b.add(
          st,
          (i + j + row) % 2 ? M.stone : M.stoneD,
          -HW + 0.02 + j * 0.3 - 0.28,
          y,
          -1.25 + i * 0.3 + (row % 2) * 0.06,
          r() * 0.15,
          r() * 0.4,
          r() * 0.15,
          0.21,
          0.19,
          0.2,
        );
      }
  }
  b.box(M.stoneD, 0.95, 0.14, 1.15, -HW - 0.12, 4.72, -0.95);
  b.cyl(M.metal, 0.17, 0.2, 0.3, -HW - 0.12, 4.95, -0.95);
  /* porch */
  const PD = 1.8;
  b.box(M.plank, W + 0.4, 0.1, PD, 0, -0.06, HD + PD / 2);
  for (const x of [-HW - 0.05, -1, 1, HW + 0.05]) {
    b.cyl(M.bark, 0.09, 0.1, 2.35, x, 1.15, HD + PD - 0.12, 0, 0, 0, 10);
    b.cyl(M.stone, 0.15, 0.19, 0.55, x, -0.36, HD + PD - 0.12);
  }
  b.box(M.trim, W + 0.5, 0.16, 0.16, 0, 2.36, HD + PD - 0.12);
  b.box(M.shingle, W + 0.7, 0.07, PD + 0.45, 0, 2.56, HD + PD / 2, 0.17, 0, 0, 0.7);
  for (const s of [-1, 1]) {
    b.box(M.trim, 2, 0.09, 0.1, s * 2.2, 0.92, HD + PD - 0.12);
    for (let i = 0; i < 8; i++) b.box(M.plank, 0.07, 0.86, 0.05, s * (1.3 + i * 0.25), 0.45, HD + PD - 0.12);
  }
  for (let i = 0; i < 3; i++) b.box(M.plank, 1.7, 0.1, 0.36, 0, -0.24 - i * 0.19, HD + PD + 0.16 + i * 0.31);
  /* firewood stack, chopping block, barrel, tools */
  for (let row = 0; row < 5; row++)
    for (let i = 0; i < 9 - (row % 2); i++)
      b.log(M.bark, 0.095 + r() * 0.02, 0.55, HW + 0.55, -0.42 + row * 0.175, -1.7 + i * 0.2 + (row % 2) * 0.1, r() * 0.1 - 0.05);
  b.cyl(M.bark, 0.3, 0.34, 0.55, HW + 0.9, -0.33, 1.5, 0, 0, 0, 16);
  b.add(new THREE.CircleGeometry(0.3, 16), M.end, HW + 0.9, -0.053, 1.5, -Math.PI / 2);
  b.cyl(M.trim, 0.025, 0.028, 0.72, HW + 1.02, 0.2, 1.5, 0, 0, -0.55);
  b.box(M.steel, 0.22, 0.13, 0.045, HW + 0.82, 0.06, 1.5, 0, 0, -0.55);
  b.cyl(M.plank, 0.3, 0.27, 0.82, -HW + 0.3, 0.4, HD + 0.45, 0, 0, 0, 18);
  for (const y of [0.12, 0.4, 0.68]) b.add(new THREE.TorusGeometry(0.3, 0.018, 6, 24), M.metal, -HW + 0.3, y, HD + 0.45, Math.PI / 2);
  /* --- interior --- */
  /* bed */
  b.box(M.trim, 2.15, 0.28, 1.15, -2, 0.28, -1.75);
  for (const x of [-3.05, -0.95]) for (const z of [-2.3, -1.2]) b.cyl(M.log, 0.07, 0.07, x < -2 ? 1 : 0.65, x, x < -2 ? 0.5 : 0.33, z);
  b.box(M.linen, 2.02, 0.18, 1.04, -2, 0.5, -1.75);
  b.box(M.cloth, 1.45, 0.07, 1.1, -1.68, 0.62, -1.75, 0, 0, 0, 1);
  b.add(new THREE.SphereGeometry(0.3, 18, 12), M.linen, -2.72, 0.66, -1.75, 0, 0, 0, 0.8, 0.32, 1.25);
  /* table and chair */
  b.box(M.plank, 1.25, 0.07, 0.8, 1.95, 0.78, -1.6);
  for (const x of [1.42, 2.48]) for (const z of [-1.92, -1.28]) b.cyl(M.log, 0.05, 0.04, 0.76, x, 0.38, z);
  b.box(M.plank, 0.46, 0.06, 0.46, 1.7, 0.47, -0.82);
  for (const x of [1.5, 1.9]) for (const z of [-1.02, -0.62]) b.cyl(M.log, 0.028, 0.028, z > -0.8 ? 1 : 0.46, x, z > -0.8 ? 0.5 : 0.23, z);
  for (const y of [0.72, 0.92]) b.box(M.plank, 0.46, 0.11, 0.035, 1.7, y, -0.61);
  b.box(M.linen, 0.34, 0.015, 0.26, 1.75, 0.825, -1.58, 0, 0.3, 0);
  b.cyl(M.metal, 0.05, 0.045, 0.1, 2.3, 0.87, -1.45);
  b.cyl(M.metal, 0.07, 0.08, 0.03, 2.3, 0.83, -1.8);
  b.cyl(M.lamp, 0.035, 0.04, 0.11, 2.3, 0.9, -1.8);
  /* stove */
  b.box(M.metal, 0.8, 0.72, 0.66, -2.62, 0.5, 0.55);
  for (const x of [-2.95, -2.3]) for (const z of [0.27, 0.83]) b.cyl(M.metal, 0.04, 0.05, 0.16, x, 0.08, z);
  b.box(M.steel, 0.88, 0.05, 0.74, -2.62, 0.88, 0.55);
  b.box(M.metal, 0.05, 0.4, 0.42, -2.21, 0.48, 0.55);
  for (let i = 0; i < 4; i++) b.box(M.ember, 0.02, 0.2, 0.045, -2.18, 0.46, 0.4 + i * 0.1);
  b.cyl(M.metal, 0.09, 0.09, 2.3, -2.85, 2.05, 0.55);
  b.cyl(M.steel, 0.16, 0.13, 0.2, -2.45, 1.01, 0.55, 0, 0, 0, 18);
  b.add(new THREE.TorusGeometry(0.13, 0.012, 6, 20, 3.14), M.metal, -2.45, 1.11, 0.55);
  /* shelves with jars, chest, rug, hanging tools */
  for (const y of [1.25, 1.75]) {
    b.box(M.plank, 1.7, 0.05, 0.3, -0.55, y, -2.22);
    for (let i = 0; i < 6; i++) {
      const x = -1.25 + i * 0.28;
      if (r() < 0.75) {
        b.cyl(M.jar, 0.075, 0.075, 0.2, x, y + 0.125, -2.22);
        b.cyl(M.trim, 0.08, 0.08, 0.035, x, y + 0.243, -2.22);
      } else b.box(M.cloth, 0.16, 0.22, 0.2, x, y + 0.135, -2.22);
    }
  }
  b.box(M.plank, 0.9, 0.46, 0.52, 2.5, 0.23, 0.95);
  b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.9, 18, 1, false, 0, Math.PI), M.trim, 2.5, 0.46, 0.95, 0, 0, Math.PI / 2, 0.6, 1, 1);
  for (const x of [2.16, 2.84]) b.box(M.metal, 0.07, 0.5, 0.54, x, 0.26, 0.95);
  b.box(M.steel, 0.1, 0.12, 0.03, 2.5, 0.42, 0.68);
  b.cyl(M.cloth, 1.05, 1.05, 0.012, 0, 0.008, 0, 0, 0, 0, 32);
  b.box(M.trim, 1.4, 0.1, 0.05, -0.2, 2.0, -2.28);
  for (let i = 0; i < 3; i++) {
    const x = -0.7 + i * 0.5;
    b.cyl(M.log, 0.022, 0.022, 0.65, x, 1.68, -2.23);
    b.box(M.steel, i === 1 ? 0.34 : 0.2, 0.08, 0.03, x + (i === 1 ? 0 : 0.07), 1.98, -2.22, 0, 0, i === 1 ? -0.12 : 0);
  }
  /* workbench */
  b.box(M.plank, 1.5, 0.12, 0.62, 2.25, 0.86, 1.95);
  for (const x of [1.6, 2.9]) for (const z of [1.72, 2.18]) b.box(M.trim, 0.1, 0.82, 0.1, x, 0.41, z);
  b.box(M.trim, 1.3, 0.08, 0.5, 2.25, 0.28, 1.95);
  b.box(M.steel, 0.6, 0.01, 0.14, 2.05, 0.93, 1.9, 0, 0.2, 0);
  b.box(M.trim, 0.16, 0.04, 0.16, 2.45, 0.945, 1.98, 0, 0.2, 0);
  b.box(M.metal, 0.2, 0.12, 0.14, 2.8, 0.98, 1.9);
  cabin.add(b.build());
  const underChest = contactPlane(1.45, 1.05, 0.55);
  underChest.position.set(2.5, 0.018, 0.95);
  cabin.add(underChest);
  /* swinging door */
  door = new THREE.Group();
  door.position.set(-0.6, 0, HD);
  const d = new Builder();
  for (let i = 0; i < 5; i++) d.box(M.plank, 0.232, 2.18, 0.09, 0.12 + i * 0.238, 1.11, 0, 0, 0, 0, 0.8);
  for (const y of [0.4, 1.75]) {
    d.box(M.trim, 1.14, 0.14, 0.04, 0.6, y, 0.065);
    d.box(M.metal, 0.55, 0.06, 0.02, 0.28, y, 0.095);
  }
  d.box(M.trim, 0.12, 1.6, 0.03, 0.6, 1.08, 0.062, 0, 0, -0.62);
  d.add(new THREE.TorusGeometry(0.07, 0.014, 8, 18), M.steel, 1, 1.05, 0.1);
  door.add(d.build());
  cabin.add(door);
  for (const [lx, ly, lz, color, power, range, flicker] of [
    [0.6, 1.95, 0.2, 0xffae5c, 12, 10, 0.03],
    [-1.9, 0.7, 0.7, 0xff6a1c, 5.5, 6, 0.14],
  ]) {
    const [wx, wz] = cabinWorld(lx, lz);
    addEmitter(wx, CABIN.floor + ly, wz, color, power, range, flicker);
  }
  {
    const [wx, wz] = cabinWorld(0.4, 3.6);
    porchLight = addEmitter(wx, CABIN.floor + 1.5, wz, 0xff9a40, 7, 9, 0.04);
  }
  addContactRect(cabinWorld, -3.5, 3.5, -2.7, 4.4, 1.6, 0.6);
  /* collision boxes, cabin space: x0,x1,z0,z1 */
  walls.push(
    [-HW - 0.2, HW + 0.2, -HD - 0.2, -HD + 0.15],
    [-HW - 0.2, -HW + 0.15, -HD, HD],
    [HW - 0.15, HW + 0.2, -HD, HD],
    [-HW - 0.2, -0.62, HD - 0.15, HD + 0.2],
    [0.62, HW + 0.2, HD - 0.15, HD + 0.2],
    [-3.2, -0.9, -2.4, -1.15],
    [1.3, 2.6, -2.05, -1.2],
    [-3.1, -2.2, 0.15, 0.95],
    [2.05, 2.95, 0.65, 1.25],
    [1.5, 3.05, 1.65, 2.35],
    [-3.3, -1.15, 4.15, 4.45],
    [1.15, 3.3, 4.15, 4.45],
    [HW + 0.2, HW + 0.85, -1.85, 0.2],
  );
  /* chimney smoke */
  const puff = canvasTex(
    64,
    64,
    (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,255,255,.55)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    },
    false,
  );
  const [cx, cz] = cabinWorld(-HW - 0.12, -0.95);
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, fog: false, color: 0x9a93a0 }));
    s.userData = { ph: i / 16, x: cx, y: CABIN.floor + 5.1, z: cz };
    scene.add(s);
    smoke.push(s);
  }
}
const lampPos = [];
let porchLight;
/* only lit after dark; an emitter, so it borrows one of the pooled lights and adds none */
export function setPorch(night) {
  if (porchLight) porchLight.on = night;
}
function lantern(b, x, y, z) {
  b.box(M.metal, 0.26, 0.04, 0.26, x, y, z);
  b.box(M.lamp, 0.14, 0.22, 0.14, x, y + 0.14, z);
  for (const dx of [-0.1, 0.1]) for (const dz of [-0.1, 0.1]) b.box(M.metal, 0.022, 0.28, 0.022, x + dx, y + 0.15, z + dz);
  b.add(new THREE.ConeGeometry(0.21, 0.14, 4), M.metal, x, y + 0.36, z, 0, Math.PI / 4, 0);
  b.add(new THREE.TorusGeometry(0.05, 0.01, 6, 14), M.metal, x, y + 0.47, z);
}
function buildDock() {
  const b = new Builder(),
    r = rng(97),
    L = DOCK.x1 - DOCK.x0,
    y = DOCK.y,
    z = DOCK.z;
  for (let x = DOCK.x0 + 0.12; x < DOCK.x1; x += 0.27)
    b.box(
      M.plank,
      0.245,
      0.085,
      DOCK.w + (r() - 0.5) * 0.14,
      x,
      y - 0.045 + (r() - 0.5) * 0.012,
      z + (r() - 0.5) * 0.05,
      0,
      (r() - 0.5) * 0.025,
      0,
      0.8,
    );
  for (const s of [-1, 1]) b.box(M.trim, L, 0.14, 0.12, DOCK.x0 + L / 2, y - 0.15, z + s * (DOCK.w / 2 - 0.18));
  for (let i = 0; i < 5; i++) {
    const x = DOCK.x0 + 0.6 + (i * (L - 0.75)) / 4;
    for (const s of [-1, 1]) {
      const tall = i === 4 || i === 2 ? 1.35 : 0.35;
      b.cyl(M.bark, 0.105, 0.12, 3.6 + tall, x, y + tall / 2 - 1.8 + 0.1, z + s * (DOCK.w / 2 + 0.02), 0, 0, 0, 11);
      b.add(new THREE.CircleGeometry(0.105, 11), M.end, x, y + tall + 0.105, z + s * (DOCK.w / 2 + 0.02), -Math.PI / 2);
      for (let k = 0; k < 3; k++)
        b.add(new THREE.TorusGeometry(0.125, 0.018, 6, 18), M.rope, x, y + 0.16 + k * 0.036, z + s * (DOCK.w / 2 + 0.02), Math.PI / 2);
    }
  }
  for (const [i, s] of [
    [4, -1],
    [4, 1],
    [2, -1],
  ]) {
    const x = DOCK.x0 + 0.6 + (i * (L - 0.75)) / 4,
      zz = z + s * (DOCK.w / 2 + 0.02);
    lantern(b, x, y + 1.47, zz);
    lampPos.push([x, y + 1.65, zz]);
  }
  scene.add(b.build());
  for (const [x, yy, zz] of lampPos) addEmitter(x, yy, zz, 0xff842a, 8, 12, 0.05);
  /* rowboat */
  const boat = new Builder(),
    NS = 18;
  const P = [],
    I = [];
  for (let i = 0; i <= NS; i++) {
    const t = i / NS,
      w = Math.sin(Math.PI * (t * 0.88 + 0.02)) * 0.72 + (t < 0.1 ? 0.08 : 0),
      sh = Math.pow(Math.abs(t - 0.45) * 1.7, 3) * 0.18;
    for (let j = 0; j <= 10; j++) {
      const a = (j / 10) * Math.PI;
      P.push((t - 0.5) * 3.2, 0.42 + sh - Math.sin(a) * (0.42 + sh * 0.4), Math.cos(a) * w);
    }
  }
  for (let i = 0; i < NS; i++)
    for (let j = 0; j < 10; j++) {
      const a = i * 11 + j;
      I.push(a, a + 11, a + 1, a + 1, a + 11, a + 12);
    }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  hg.setIndex(I);
  hg.computeVertexNormals();
  const uv = [];
  for (let i = 0; i < P.length; i += 3) uv.push(P[i] * 0.6, P[i + 2] * 0.8 + P[i + 1]);
  hg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const hullMat = new THREE.MeshStandardMaterial({ map: TX.plank, color: 0xb09070, side: THREE.DoubleSide, roughness: 0.7 });
  boat.add(hg, hullMat);
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= NS; i++)
      pts.push(
        new THREE.Vector3(
          P[(i * 11 + (s > 0 ? 0 : 10)) * 3],
          P[(i * 11 + (s > 0 ? 0 : 10)) * 3 + 1],
          P[(i * 11 + (s > 0 ? 0 : 10)) * 3 + 2],
        ),
      );
    boat.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.04, 6), M.trim);
  }
  for (const x of [-0.75, 0.05, 0.85]) boat.box(M.plank, 0.24, 0.05, 1.2, x, 0.32, 0);
  for (const s of [-1, 1]) {
    boat.cyl(M.trim, 0.025, 0.025, 2.1, 0.1, 0.46, s * 0.25, 0, s * 0.18, Math.PI / 2);
    boat.box(M.plank, 0.42, 0.02, 0.14, -1.05, 0.46, s * 0.04, 0, s * 0.18, 0);
  }
  const bg = boat.build();
  bg.position.set(-4.6, -0.14, DOCK.z - 2.05);
  bg.rotation.y = 0.08;
  scene.add(bg);
  dynGlow.boat = bg;
}

export { walls, dynGlow, door, smoke, cabinWorld, cabinLocal, buildCabin, lantern, buildDock };
