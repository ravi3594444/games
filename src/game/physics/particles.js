/*
 * Water droplets, ripples and footstep dust, from fixed pools made once. Nothing is created while
 * playing. Not emitted on the Fast preset.
 */
import * as THREE from 'three';
import { scene, uDetail } from '../core/renderer.js';
import { wind } from '../world/wind.js';

const N = 192,
  RINGS = 8;
const pos = new Float32Array(N * 3),
  look = new Float32Array(N * 3), // size in metres, opacity, kind (0 water, 1 dust)
  vel = new Float32Array(N * 3),
  age = new Float32Array(N),
  life = new Float32Array(N),
  size = new Float32Array(N),
  floor = new Float32Array(N);
let next = 0,
  nextRing = 0,
  points = null,
  live = 0;
const rings = [];
const light = { value: 1 },
  viewport = { value: 400 };
const bufferSize = new THREE.Vector2();

export function initParticles() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aLook', new THREE.BufferAttribute(look, 3).setUsage(THREE.DynamicDrawUsage));
  points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uLight: light, uHalfH: viewport },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec3 aLook; uniform float uHalfH; varying vec2 vA;
void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp(aLook.x*projectionMatrix[1][1]*uHalfH/max(-mv.z,0.1),0.0,90.0); vA=aLook.yz; }`,
      fragmentShader: `uniform float uLight; varying vec2 vA;
void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=vA.x*(1.0-smoothstep(vA.y>0.5?0.1:0.55,1.0,d)); if(a<0.01) discard;
  gl_FragColor=vec4((vA.y>0.5?vec3(0.2,0.15,0.095):vec3(0.55,0.66,0.78))*uLight,a); }`,
    }),
  );
  points.frustumCulled = false;
  points.layers.set(1);
  points.visible = false;
  points.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    viewport.value = (target ? target.height : renderer.getDrawingBufferSize(bufferSize).y) / 2;
  };
  scene.add(points);
  const ring = new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2);
  for (let i = 0; i < RINGS; i++) {
    const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0x8fa6bd, transparent: true, depthWrite: false, opacity: 0 }));
    m.visible = false;
    m.layers.set(1);
    m.userData = { age: 0, size: 1 };
    scene.add(m);
    rings.push(m);
  }
}

/* shown for one frame during loading so their shaders are compiled before they are needed */
export function warmParticles(on) {
  points.visible = on;
  rings[0].visible = on;
}

function emit(x, y, z, vx, vy, vz, s, t, kind) {
  const i = next++ % N;
  pos.set([x, y, z], i * 3);
  vel.set([vx, vy, vz], i * 3);
  look.set([s, 0, kind], i * 3);
  age[i] = 0;
  life[i] = t;
  size[i] = s;
  floor[i] = y - 0.02;
  live = Math.max(live, t);
}

export function splash(x, z, power = 1) {
  if (uDetail.value < 0.5) return;
  for (let k = 0; k < 16 * power; k++) {
    const a = Math.random() * 6.283,
      r = Math.random() * 0.9 * power;
    emit(x + Math.cos(a) * 0.12, 0.02, z + Math.sin(a) * 0.12, Math.cos(a) * r, (1.1 + Math.random() * 1.8) * power, Math.sin(a) * r, 0.025 + Math.random() * 0.045, 0.75, 0);
  }
  const m = rings[nextRing++ % RINGS];
  m.position.set(x, 0.025, z);
  m.userData.age = 0;
  m.userData.size = power;
  m.scale.setScalar(0.1);
  m.visible = true;
}

export function dust(x, y, z, power = 1) {
  if (uDetail.value < 0.5) return;
  for (let k = 0; k < 6 * power; k++)
    emit(x + (Math.random() - 0.5) * 0.3, y + 0.05, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.7, 0.15 + Math.random() * 0.45, (Math.random() - 0.5) * 0.7, 0.14 + Math.random() * 0.16, 0.9 + Math.random() * 0.5, 1);
}

export function stepParticles(h, day) {
  light.value = 0.15 + 0.85 * day;
  for (const m of rings) {
    if (!m.visible) continue;
    const u = m.userData,
      k = (u.age += h) / 1.2;
    m.scale.setScalar((0.12 + k * 1.3) * u.size);
    m.material.opacity = Math.max(0, 1 - k) * 0.5 * light.value;
    if (k >= 1) m.visible = false;
  }
  if (live <= 0) return;
  live -= h;
  for (let i = 0; i < N; i++) {
    if (age[i] >= life[i]) continue;
    age[i] += h;
    const j = i * 3,
      water = look[j + 2] < 0.5,
      k = Math.min(1, age[i] / life[i]);
    if (water) vel[j + 1] -= 9 * h;
    else {
      // dust slows, hangs and drifts off with the wind
      const drag = Math.exp(-h * 3);
      vel[j] = vel[j] * drag + wind.x * wind.strength * h * 1.2;
      vel[j + 1] *= drag;
      vel[j + 2] = vel[j + 2] * drag + wind.z * wind.strength * h * 1.2;
      look[j] = size[i] * (1 + k * 2.2);
    }
    pos[j] += vel[j] * h;
    pos[j + 1] += vel[j + 1] * h;
    pos[j + 2] += vel[j + 2] * h;
    const sunk = water && vel[j + 1] < 0 && pos[j + 1] < floor[i];
    if (sunk) age[i] = life[i];
    look[j + 1] = sunk || k >= 1 ? 0 : water ? 0.75 * (1 - k * k) : 0.4 * Math.min(1, k * 6) * (1 - k);
  }
}

export function syncParticles() {
  if (!points) return;
  points.visible = live > 0;
  if (!points.visible) return;
  points.geometry.attributes.position.needsUpdate = true;
  points.geometry.attributes.aLook.needsUpdate = true;
}
