/* Game feel: smooth camera trauma, a touch of hit-stop, damage numbers, hurt flash and blob shadows. */
import * as THREE from 'three';
import { camera } from '../core/renderer.js';
import { $ } from '../core/helpers.js';

export const feel = { trauma: 0, stop: 0 };
export const addTrauma = (v) => (feel.trauma = Math.min(1, feel.trauma + v));
export const hitStop = (s) => (feel.stop = Math.max(feel.stop, s));

/*
 * Shake is a sum of slow sines, not Math.random(): per-frame white noise reads as the picture
 * shuddering, especially when frame times vary.
 */
export function shake(t) {
  const k = feel.trauma * feel.trauma * 0.028;
  return {
    pitch: (Math.sin(t * 37) + Math.sin(t * 23 + 1.3)) * 0.5 * k,
    yaw: (Math.sin(t * 31 + 2.1) + Math.sin(t * 19)) * 0.5 * k,
    roll: Math.sin(t * 29 + 0.7) * k * 0.6,
  };
}

/* returns the time step the world should use this frame */
export function updateFeel(dt) {
  feel.trauma = Math.max(0, feel.trauma - dt * 1.9);
  if (feel.stop > 0) {
    feel.stop -= dt;
    return dt * 0.2;
  }
  return dt;
}

const floats = [];
const v = new THREE.Vector3();
export function damageNumber(x, y, z, text, cls = '') {
  const el = document.createElement('span');
  el.textContent = text;
  el.className = 'dmg ' + cls;
  $('fx')?.appendChild(el);
  floats.push({ el, x: x + (Math.random() - 0.5) * 0.4, y, z, t: 0 });
  if (floats.length > 14) floats.shift().el.remove();
}

export function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.t += dt;
    if (f.t > 0.9) {
      f.el.remove();
      floats.splice(i, 1);
      continue;
    }
    v.set(f.x, f.y + f.t * 0.8, f.z).project(camera);
    if (v.z > 1) {
      f.el.style.opacity = 0;
      continue;
    }
    f.el.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px)`;
    f.el.style.opacity = Math.min(1, (0.9 - f.t) * 3);
  }
}

export function hurtFlash() {
  const el = $('hurt');
  if (!el) return;
  el.style.transition = 'none';
  el.style.opacity = 1;
  void el.offsetWidth;
  el.style.transition = 'opacity .5s';
  el.style.opacity = 0;
}

/* soft round shadow under moving creatures: stable, and far cheaper than redrawing the shadow map */
let blobGeo, blobMat;
export function blobShadow(radius) {
  if (!blobGeo) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'),
      grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,.6)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  }
  const m = new THREE.Mesh(blobGeo, blobMat);
  m.scale.setScalar(radius);
  m.layers.set(1);
  return m;
}
