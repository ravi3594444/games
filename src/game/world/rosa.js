/* Rosa, the truck driver. She climbs down when the truck stops and watches you as you walk about. */
import * as THREE from 'three';
import { scene } from '../core/renderer.js';
import { Builder, M } from '../render/builder.js';
import { H } from './land.js';

export const rosa = new THREE.Group();
let head, chest, armL, armR;
let waveT = 0;

export function buildRosa() {
  const mat = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
  const skin = mat(0xb9805c, 0.65),
    hair = mat(0x2a150c, 0.7),
    jeans = mat(0x2e3f5c),
    boot = mat(0x3b2413, 0.7),
    vest = mat(0x8a5a26),
    hat = mat(0x4a3320, 0.9),
    eye = mat(0x140c08, 0.3),
    lip = mat(0x7d3b34, 0.5);
  const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);
  const ball = (r) => new THREE.SphereGeometry(r, 18, 14);
  const part = (fill, x = 0, y = 0, z = 0) => {
    const b = new Builder();
    fill(b);
    const g = b.build();
    g.position.set(x, y, z);
    return g;
  };

  /* she faces local +z */
  const legs = part((b) => {
    for (const s of [-1, 1]) {
      b.add(capsule(0.085, 0.62), jeans, s * 0.11, 0.53, 0);
      b.add(capsule(0.085, 0.1), boot, s * 0.11, 0.1, 0.04, Math.PI / 2);
      b.cyl(boot, 0.095, 0.095, 0.24, s * 0.11, 0.2, 0);
    }
    b.add(capsule(0.15, 0.08), jeans, 0, 0.92, 0, 0, 0, Math.PI / 2);
    b.cyl(boot, 0.175, 0.175, 0.06, 0, 0.98, 0, 0, 0, 0, 18);
    b.box(M.steel, 0.07, 0.05, 0.02, 0, 0.98, 0.176);
  });
  chest = part(
    (b) => {
      b.add(capsule(0.17, 0.3), M.cloth, 0, 0.26, 0, 0, 0, 0, 1.1, 1, 0.8);
      for (const s of [-1, 1]) {
        b.add(capsule(0.075, 0.36), vest, s * 0.125, 0.27, 0.075, 0, 0, s * 0.04, 1, 1, 0.7);
        b.add(ball(0.082), M.cloth, s * 0.19, 0.45, 0);
        b.box(vest, 0.09, 0.07, 0.03, s * 0.12, 0.16, 0.135);
      }
      b.add(capsule(0.15, 0.3), vest, 0, 0.27, -0.05, 0, 0, 0, 1.2, 1, 0.65);
      for (let i = 0; i < 4; i++) b.add(ball(0.012), M.linen, 0, 0.14 + i * 0.09, 0.14);
      b.cyl(skin, 0.055, 0.065, 0.11, 0, 0.57, 0);
    },
    0,
    0.98,
    0,
  );
  const arm = (s) => {
    const g = part(
      (b) => {
        b.add(capsule(0.06, 0.22), M.cloth, 0, -0.14, 0);
        b.add(capsule(0.048, 0.22), M.cloth, 0, -0.4, 0.02, -0.12);
        b.cyl(M.linen, 0.052, 0.052, 0.04, 0, -0.52, 0.035);
        b.add(ball(0.052), skin, 0, -0.59, 0.045, 0, 0, 0, 0.8, 1.15, 0.65);
      },
      s * 0.25,
      0.45,
      0,
    );
    g.rotation.z = s * 0.1;
    chest.add(g);
    return g;
  };
  armL = arm(-1);
  armR = arm(1);
  head = part(
    (b) => {
      b.add(ball(0.125), skin, 0, 0.1, 0, 0, 0, 0, 0.94, 1.08, 0.98);
      for (const s of [-1, 1]) {
        b.add(ball(0.017), M.linen, s * 0.043, 0.12, 0.105, 0, 0, 0, 1.2, 0.8, 0.6);
        b.add(ball(0.0095), eye, s * 0.043, 0.12, 0.117);
        b.box(hair, 0.048, 0.01, 0.012, s * 0.045, 0.153, 0.114, 0, 0, -s * 0.08);
        b.add(ball(0.026), skin, s * 0.118, 0.095, 0, 0, 0, 0, 0.5, 1, 0.8);
      }
      b.add(ball(0.022), skin, 0, 0.082, 0.122, 0, 0, 0, 0.8, 1.1, 1);
      b.add(capsule(0.008, 0.038), lip, 0, 0.037, 0.11, 0, 0, Math.PI / 2);
      b.add(new THREE.SphereGeometry(0.136, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), hair, 0, 0.112, -0.012, -0.28);
      b.add(ball(0.11), hair, 0, 0.09, -0.055, 0, 0, 0, 1.12, 1.15, 0.85);
      for (let i = 0; i < 6; i++) b.add(ball(0.052 - i * 0.004), hair, 0.02 * Math.sin(i), 0.02 - i * 0.065, -0.14 - i * 0.008);
      for (const s of [-1, 1]) {
        b.add(capsule(0.036, 0.17), hair, s * 0.112, 0.035, -0.012, 0, 0, s * 0.12);
        b.add(ball(0.012), M.steel, s * 0.124, 0.055, 0.02);
      }
      b.add(new THREE.TorusGeometry(0.03, 0.01, 8, 14), M.cloth, 0, -0.33, -0.19, Math.PI / 2);
      b.cyl(hat, 0.205, 0.215, 0.018, 0, 0.2, -0.005, -0.1, 0, 0, 24);
      b.cyl(hat, 0.11, 0.135, 0.115, 0, 0.262, -0.012, -0.1, 0, 0, 24);
      b.cyl(M.cloth, 0.138, 0.14, 0.028, 0, 0.222, -0.008, -0.1, 0, 0, 24);
    },
    0,
    0.6,
    0,
  );
  chest.add(head);
  rosa.add(legs, chest);
  rosa.visible = false;
  scene.add(rosa);
}

export function placeRosa(x, z, ry) {
  rosa.position.set(x, H(x, z), z);
  rosa.rotation.y = ry;
  rosa.visible = true;
  waveT = 2.6;
}

export function updateRosa(dt, t, px, pz) {
  if (!rosa.visible) return;
  chest.scale.z = 1 + Math.sin(t * 1.9) * 0.012;
  chest.rotation.y = Math.sin(t * 0.37) * 0.05;
  // head follows you, within what a neck can do
  let a = Math.atan2(px - rosa.position.x, pz - rosa.position.z) - rosa.rotation.y;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  const want = Math.abs(a) < 2 ? Math.max(-1.1, Math.min(1.1, a)) : 0;
  head.rotation.y += (want - head.rotation.y) * Math.min(1, dt * 4);
  head.rotation.x = Math.sin(t * 0.8) * 0.025;
  armL.rotation.x = Math.sin(t * 1.3) * 0.03;
  waveT = Math.max(0, waveT - dt);
  const w = Math.min(1, waveT * 2, (2.6 - waveT) * 2.5);
  armR.rotation.z = 0.1 + Math.max(0, w) * (2.35 + Math.sin(t * 9) * 0.28);
  armR.rotation.x = -Math.sin(t * 1.3) * 0.03;
}
