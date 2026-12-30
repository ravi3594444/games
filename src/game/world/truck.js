import * as THREE from 'three';
import { clamp, rng } from '../core/helpers.js';
import { ROAD, H } from './land.js';
import { scene } from '../core/renderer.js';
import { TX } from '../render/textures.js';
import { Builder, M } from '../render/builder.js';
import { addCollider } from './forest.js';
import { markEdges } from '../render/wear.js';
import { contactPlane } from './contact.js';

/* ===================== 13. the truck and the road side ===================== */
const truck = new THREE.Group(),
  wheels = [];
let cargo, roadCurve, roadLen;
function buildTruck() {
  const b = new Builder();
  /* local +x is forward */
  b.box(M.metal, 5.6, 0.18, 0.18, -0.3, 0.72, 0.55);
  b.box(M.metal, 5.6, 0.18, 0.18, -0.3, 0.72, -0.55);
  const rbox = (mat, w, h, d, x, y, z, rad) => {
    const s = new THREE.Shape(),
      hw = w / 2,
      hh = h / 2;
    s.moveTo(-hw + rad, -hh);
    s.lineTo(hw - rad, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
    s.lineTo(hw, hh - rad);
    s.quadraticCurveTo(hw, hh, hw - rad, hh);
    s.lineTo(-hw + rad, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
    s.lineTo(-hw, -hh + rad);
    s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: d - 0.1,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 3,
      curveSegments: 8,
    });
    g.translate(0, 0, -(d - 0.1) / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4);
    markEdges(g, w / 2, h / 2, d / 2);
    b.add(g, mat, x, y, z);
  };
  rbox(M.paint, 1.55, 0.85, 1.9, 1.55, 1.3, 0, 0.22); /* cab lower */
  rbox(M.paint, 1.35, 0.16, 1.92, 1.45, 2.55, 0, 0.07); /* roof */
  for (const z of [-0.9, 0.9]) {
    b.box(M.paint, 0.1, 0.85, 0.08, 2.12, 2.08, z, 0, 0, 0.2);
    b.box(M.paint, 0.12, 0.85, 0.08, 0.84, 2.08, z);
    b.box(M.paint, 0.07, 0.82, 0.07, 1.45, 2.08, z);
    b.box(M.glass, 1.2, 0.72, 0.03, 1.45, 2.1, z * 0.97);
    b.box(M.steel, 0.22, 0.045, 0.05, 1.05, 1.5, z * 1.075);
    b.box(M.metal, 0.9, 0.06, 0.3, 1.5, 0.72, z * 1.1);
    b.box(M.metal, 0.05, 0.05, 0.32, 2.18, 1.85, z * 1.18);
    b.box(M.metal, 0.09, 0.34, 0.18, 2.18, 1.85, z * 1.36);
    b.box(M.steel, 0.02, 0.28, 0.14, 2.12, 1.85, z * 1.36);
  }
  b.box(M.glass, 0.04, 0.78, 1.76, 2.14, 2.09, 0, 0, 0, 0.2);
  b.box(M.glass, 0.04, 0.6, 1.5, 0.8, 2.12, 0);
  rbox(M.paint, 1.05, 0.62, 1.55, 2.8, 1.22, 0, 0.2); /* hood */
  b.box(M.metal, 0.08, 0.5, 1.1, 3.34, 1.17, 0);
  for (let i = 0; i < 7; i++) b.box(M.steel, 0.05, 0.045, 1.04, 3.39, 0.98 + i * 0.065, 0);
  b.box(M.steel, 0.2, 0.2, 2.05, 3.45, 0.72, 0);
  b.box(M.steel, 0.16, 0.18, 2, -3.12, 0.72, 0);
  for (const z of [-0.66, 0.66]) {
    b.cyl(M.steel, 0.16, 0.16, 0.09, 3.34, 1.27, z, 0, 0, Math.PI / 2, 20);
    b.cyl(M.head, 0.125, 0.125, 0.03, 3.4, 1.27, z, 0, 0, Math.PI / 2, 20);
    b.box(M.ember, 0.04, 0.1, 0.16, -3.2, 0.9, z * 1.25);
  }
  for (const [x, z] of [
    [2.55, 0.93],
    [2.55, -0.93],
    [-1.55, 0.93],
    [-1.55, -0.93],
  ])
    b.add(new THREE.TorusGeometry(0.62, 0.09, 8, 20, Math.PI), x > 0 ? M.paint : M.metal, x, 0.56, z, 0, 0, 0, 1, 1, 3);
  /* flatbed */
  b.box(M.plank, 3.7, 0.14, 2.2, -1.25, 0.98, 0);
  for (const x of [-3, -2.15, -1.3, -0.45, 0.45]) {
    for (const z of [-1.08, 1.08]) {
      b.box(M.metal, 0.09, 1.15, 0.09, x, 1.55, z);
    }
  }
  for (const z of [-1.08, 1.08]) b.box(M.plank, 3.6, 0.14, 0.05, -1.25, 1.28, z);
  b.box(M.metal, 0.1, 1.3, 2.25, 0.62, 1.65, 0);
  for (let i = 0; i < 5; i++) b.box(M.steel, 0.04, 1.1, 0.035, 0.69, 1.68, -0.8 + i * 0.4);
  b.cyl(M.metal, 0.07, 0.07, 1.6, 0.72, 1.9, -0.92);
  b.cyl(M.metal, 0.28, 0.28, 0.95, 0.15, 0.66, -0.75, 0, 0, Math.PI / 2, 18);
  truck.add(b.build());
  for (const [x, z] of [
    [2.55, 0.98],
    [2.55, -0.98],
    [-1.05, 0.98],
    [-1.05, -0.98],
    [-2.05, 0.98],
    [-2.05, -0.98],
  ]) {
    const w = new Builder();
    w.add(new THREE.TorusGeometry(0.38, 0.16, 12, 28), M.rubber, 0, 0, 0);
    w.cyl(M.rubber, 0.4, 0.4, 0.3, 0, 0, 0, Math.PI / 2, 0, 0, 28);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283;
      w.box(M.rubber, 0.06, 0.05, 0.33, Math.cos(a) * 0.545, Math.sin(a) * 0.545, 0, 0, 0, a + Math.PI / 2);
    }
    const s = Math.sign(z);
    w.cyl(M.steel, 0.26, 0.26, 0.05, 0, 0, s * 0.16, Math.PI / 2, 0, 0, 20);
    w.cyl(M.metal, 0.09, 0.11, 0.12, 0, 0, s * 0.2, Math.PI / 2, 0, 0, 14);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283;
      w.cyl(M.metal, 0.025, 0.025, 0.06, Math.cos(a) * 0.17, Math.sin(a) * 0.17, s * 0.2, Math.PI / 2, 0, 0, 8);
    }
    const g = w.build();
    g.position.set(x, 0.54, z);
    truck.add(g);
    wheels.push(g);
  }
  cargo = new THREE.Group();
  truck.add(cargo);
  const under = contactPlane(8.4, 3.8, 0.62);
  under.position.y = 0.06;
  truck.add(under);
  scene.add(truck);
  truck.visible = false;
  roadCurve = new THREE.CatmullRomCurve3(ROAD.map((p) => new THREE.Vector3(p[0], 0, p[1])));
  roadLen = roadCurve.getLength();
  /* log landing by the road */
  const d = new Builder(),
    r = rng(5);
  const lx = -25,
    lz = -4.3,
    ly = H(lx, lz);
  for (const s of [-1.2, 1.2]) d.box(M.trim, 0.18, 0.16, 2, lx + s, ly + 0.08, lz, 0, 0, 0);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5 - row; i++)
      d.log(M.bark, 0.19 + r() * 0.03, 3.2, lx + (r() - 0.5) * 0.2, ly + 0.34 + row * 0.33, lz - 0.8 + i * 0.41 + row * 0.2, 0);
  d.cyl(M.log, 0.07, 0.08, 1.7, -22.6, H(-22.6, -6.6) + 0.85, -6.6);
  d.add(new THREE.BoxGeometry(1.2, 0.6, 0.07), M.trim, -22.6, H(-22.6, -6.6) + 1.5, -6.6);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.52), new THREE.MeshStandardMaterial({ map: TX.sign('TIMBER\nPICKUP') }));
  sg.position.set(-22.6, H(-22.6, -6.6) + 1.5, -6.55);
  scene.add(sg);
  scene.add(d.build());
  addCollider(lx - 1, lz, 1.1);
  addCollider(lx + 1, lz, 1.1);
}
function placeTruck(s) {
  const t = clamp(s / roadLen, 0, 1),
    p = roadCurve.getPointAt(t),
    d = roadCurve.getTangentAt(t);
  truck.position.set(p.x, H(p.x, p.z), p.z);
  truck.rotation.set(0, Math.atan2(-d.z, d.x), Math.atan2(H(p.x + d.x * 2, p.z + d.z * 2) - H(p.x - d.x * 2, p.z - d.z * 2), 4));
}
function setCargo(n) {
  cargo.clear();
  if (!n) return;
  const b = new Builder(),
    r = rng(8);
  let k = 0;
  for (let row = 0; row < 4 && k < n; row++)
    for (let i = 0; i < 6 - row && k < n; i++, k++)
      b.log(M.bark, 0.16 + r() * 0.02, 3.3, -1.35 + (r() - 0.5) * 0.15, 1.22 + row * 0.29, -0.82 + i * 0.33 + row * 0.165, 0);
  cargo.add(b.build());
}

export { truck, wheels, roadLen, buildTruck, placeTruck, setCargo };
