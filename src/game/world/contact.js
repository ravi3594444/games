/*
 * Baked contact shading: a soft dark patch draped on the ground under trees, boulders, bushes and the
 * cabin, so they sit in the soil instead of floating on it. Built once during loading into a single
 * mesh (one draw call). Hidden on the Fast preset.
 */
import * as THREE from 'three';
import { H } from './land.js';
import { scene } from '../core/renderer.js';

const P = [],
  C = [],
  I = [],
  ranges = new Map();
let mesh = null;

function vertex(x, z, a) {
  P.push(x, H(x, z) + 0.035, z);
  C.push(0, 0, 0, a);
  return P.length / 3 - 1;
}

/* a round patch: dark in the middle, fading out through two rings */
export function addContact(x, z, radius, strength, key) {
  const start = P.length / 3,
    SEG = 9,
    mid = vertex(x, z, strength);
  const ring = [0.55, 1].map((f, k) =>
    Array.from({ length: SEG }, (_, i) => {
      const a = (i / SEG) * 6.2832;
      return vertex(x + Math.cos(a) * radius * f, z + Math.sin(a) * radius * f, k ? 0 : strength * 0.6);
    }),
  );
  for (let i = 0; i < SEG; i++) {
    const j = (i + 1) % SEG;
    I.push(mid, ring[0][j], ring[0][i]);
    I.push(ring[0][i], ring[0][j], ring[1][i], ring[1][i], ring[0][j], ring[1][j]);
  }
  if (key) ranges.set(key, [start, P.length / 3, strength]);
}

/* a soft-edged rectangle, in the frame of something turned by `toWorld` */
export function addContactRect(toWorld, x0, x1, z0, z1, fade, strength) {
  const xs = [x0 - fade, x0, (x0 + x1) / 2, x1, x1 + fade],
    zs = [z0 - fade, z0, (z0 + z1) / 2, z1, z1 + fade],
    base = P.length / 3;
  zs.forEach((z, j) =>
    xs.forEach((x, i) => {
      const [wx, wz] = toWorld(x, z);
      vertex(wx, wz, i && i < 4 && j && j < 4 ? strength : 0);
    }),
  );
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const a = base + j * 5 + i;
      I.push(a, a + 5, a + 1, a + 1, a + 5, a + 6);
    }
}

export function buildContact() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(I);
  g.computeBoundingSphere();
  mesh = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
  );
  mesh.matrixAutoUpdate = false;
  mesh.layers.set(1); // not worth drawing into the lake reflection
  scene.add(mesh);
}

/* a mined boulder takes its shadow with it until it grows back */
export function setContact(key, on) {
  const r = ranges.get(key);
  if (!r || !mesh) return;
  const color = mesh.geometry.attributes.color;
  for (let i = r[0]; i < r[1]; i++) {
    const rel = i - r[0];
    // middle vertex, inner ring (9), outer ring (always clear)
    color.setW(i, on ? (rel === 0 ? r[2] : rel <= 9 ? r[2] * 0.6 : 0) : 0);
  }
  color.needsUpdate = true;
}

export function showContact(on) {
  if (mesh) mesh.visible = on;
}

/* for things that move (the truck) or stand on a floor (the chest): a flat patch added to their group */
export function contactPlane(w, d, strength) {
  const g = new THREE.PlaneGeometry(w, d, 4, 4).rotateX(-Math.PI / 2),
    p = g.attributes.position,
    col = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const u = Math.abs(p.getX(i)) / (w / 2),
      v = Math.abs(p.getZ(i)) / (d / 2);
    col[i * 4 + 3] = u > 0.99 || v > 0.99 ? 0 : strength;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  );
  m.layers.set(1);
  return m;
}
