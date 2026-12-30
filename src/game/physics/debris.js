/* Wood chips, stone splinters and sparks: a fixed pool of little boxes thrown from a hit. */
import * as THREE from 'three';
import { scene } from '../core/renderer.js';
import { M } from '../render/builder.js';
import { wind } from '../world/wind.js';

const chips = [];
let next = 0;

export function initDebris() {
  const geo = new THREE.BoxGeometry(0.07, 0.025, 0.04);
  for (let i = 0; i < 80; i++) {
    const m = new THREE.Mesh(geo, M.end);
    m.visible = false;
    m.userData = { p: new THREE.Vector3(), prev: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 };
    scene.add(m);
    chips.push(m);
  }
}

export function burst(x, y, z, mat, count = 14, force = 1) {
  for (let i = 0; i < count; i++) {
    const m = chips[next++ % chips.length],
      u = m.userData;
    m.material = mat;
    m.position.set(x, y, z);
    u.p.set(x, y, z);
    u.prev.set(x, y, z);
    u.v.set((Math.random() - 0.5) * 3 * force, (1 + Math.random() * 2.5) * force, (Math.random() - 0.5) * 3 * force);
    u.life = 1.1;
    m.visible = true;
  }
}

export function stepDebris(h) {
  for (const c of chips) {
    if (!c.visible) continue;
    const u = c.userData;
    u.prev.copy(u.p);
    u.v.y -= 9 * h;
    u.v.x += wind.x * wind.strength * h * 0.8;
    u.v.z += wind.z * wind.strength * h * 0.8;
    u.p.addScaledVector(u.v, h);
    c.rotation.x += h * 8;
    c.rotation.z += h * 5;
    u.life -= h;
    if (u.life < 0) c.visible = false;
  }
}

export function syncDebris(alpha) {
  for (const c of chips) if (c.visible) c.position.lerpVectors(c.userData.prev, c.userData.p, alpha);
}
