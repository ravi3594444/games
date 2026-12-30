/*
 * A fixed pool of point lights. Adding or hiding a light in three.js recompiles every lit shader
 * (a visible freeze), and each extra light costs on every pixel. So lamps, stoves and fires only
 * register an "emitter", and the few nearest ones borrow a real light.
 */
import * as THREE from 'three';
import { scene } from '../core/renderer.js';

const POOL = 4;
const emitters = [];
const slots = [];
for (let i = 0; i < POOL; i++) {
  const light = new THREE.PointLight(0xff9035, 0, 10, 2);
  scene.add(light);
  slots.push({ light, e: null, k: 0 });
}

export function addEmitter(x, y, z, color, intensity, distance, flicker = 0) {
  const e = { x, y, z, color, intensity, distance, flicker, on: true, rank: 0, phase: Math.random() * 9 };
  emitters.push(e);
  return e;
}

export function removeEmitter(e) {
  const i = emitters.indexOf(e);
  if (i >= 0) emitters.splice(i, 1);
  for (const s of slots) if (s.e === e) s.e = null;
}

const wanted = [];
export function updateLights(cam, t, dt) {
  wanted.length = 0;
  for (const e of emitters) {
    if (!e.on) continue;
    e.rank = Math.hypot(e.x - cam.x, e.y - cam.y, e.z - cam.z) - e.distance;
    if (e.rank < 60) wanted.push(e);
  }
  wanted.sort((a, b) => a.rank - b.rank);
  if (wanted.length > POOL) wanted.length = POOL;
  for (const s of slots) if (s.e && !wanted.includes(s.e)) s.e = null;
  for (const e of wanted) {
    if (slots.some((s) => s.e === e)) continue;
    const s = slots.find((q) => !q.e);
    s.e = e;
    s.k = 0;
    s.light.position.set(e.x, e.y, e.z);
    s.light.color.set(e.color);
    s.light.distance = e.distance;
  }
  for (const s of slots) {
    const e = s.e;
    if (!e) {
      s.light.intensity = 0;
      continue;
    }
    s.k = Math.min(1, s.k + dt * 3);
    const f = 1 + e.flicker * (Math.sin(t * 11 + e.phase) * 0.6 + Math.sin(t * 23.7 + e.phase) * 0.4);
    s.light.intensity = e.intensity * s.k * f;
  }
}
