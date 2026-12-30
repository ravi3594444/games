import * as THREE from 'three';
import { clamp } from '../core/helpers.js';
import { renderer, scene, camera, uDetail } from '../core/renderer.js';
import { reflRT, renderReflection } from '../world/water.js';
import { sun } from '../world/sky.js';
import { setReflectionLOD } from '../world/forest.js';
import { statsBegin, statsEnd } from './stats.js';

/* ===================== 15. post: HDR, small bloom, ACES, sRGB ===================== */
/*
 * Graphics settings. "Auto" (the default) renders with the Balanced preset and trades resolution
 * for frame rate, dropping to Fast only if that is still not enough.
 */
const PRESETS = [
  { detail: 0, ratio: 1, samples: 2, shadow: 1024, refl: 0.35, reflEvery: 4, shadowEvery: 4, grass: 0.5, treeLod: 34, meadow: 46 },
  { detail: 1, ratio: 1.25, samples: 2, shadow: 2048, refl: 0.5, reflEvery: 2, shadowEvery: 2, grass: 0.7, treeLod: 46, meadow: 58 },
  { detail: 1, ratio: 2, samples: 4, shadow: 4096, refl: 0.6, reflEvery: 1, shadowEvery: 1, grass: 1, treeLod: 64, meadow: 68 },
];
const MODES = ['Auto', 'Fast', 'Balanced', 'Sharp'];
const SETTING = 'tarnhollow.gfx';
const quality = {
  mode: Number(localStorage.getItem(SETTING)) || 0,
  level: 1,
  scale: 1,
  get preset() {
    return PRESETS[this.level];
  },
  density(d) {
    return d > 14 ? this.preset.grass : 1;
  },
};
quality.level = quality.mode ? quality.mode - 1 : 1;

let rtMain, rtA, rtB, rtC, rtD;
const quadScene = new THREE.Scene(),
  quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
quadScene.add(quad);
const VS = `varying vec2 vU; void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}`;
const sm = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
const brightM = sm(
  `uniform sampler2D t; uniform vec2 px; varying vec2 vU; void main(){vec3 s=vec3(0.0);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.0:1.0,mod(float(i),2.0)<0.5?-1.0:1.0)*px;vec3 c=texture2D(t,vU+o).rgb;float l=max(c.r,max(c.g,c.b));s+=c*max(l-2.1,0.0)/max(l,0.001);}gl_FragColor=vec4(min(s*0.25,vec3(6.0)),1.0);}`,
  { t: { value: null }, px: { value: new THREE.Vector2() } },
);
const blurM = sm(
  `uniform sampler2D t; uniform vec2 d; varying vec2 vU; void main(){vec3 s=texture2D(t,vU).rgb*0.227;s+=(texture2D(t,vU+d*1.385).rgb+texture2D(t,vU-d*1.385).rgb)*0.316;s+=(texture2D(t,vU+d*3.23).rgb+texture2D(t,vU-d*3.23).rgb)*0.07;gl_FragColor=vec4(s,1.0);}`,
  { t: { value: null }, d: { value: new THREE.Vector2() } },
);
const finalM = sm(
  `uniform sampler2D t,b1,b2; uniform vec2 px; uniform float uExp; varying vec2 vU;
vec3 aces(vec3 c){const mat3 I=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777);const mat3 O=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602);
 c=I*c;vec3 a=c*(c+0.0245786)-0.000090537;vec3 b=c*(0.983729*c+0.4329510)+0.238081;return clamp(O*(a/b),0.0,1.0);}
void main(){
 vec3 c=texture2D(t,vU).rgb;
 vec3 nb=(texture2D(t,vU+vec2(px.x,0.0)).rgb+texture2D(t,vU-vec2(px.x,0.0)).rgb+texture2D(t,vU+vec2(0.0,px.y)).rgb+texture2D(t,vU-vec2(0.0,px.y)).rgb)*0.25;
 c=max(c+clamp(c-nb,-0.08,0.08)*0.22,0.0);
 c+=texture2D(b1,vU).rgb*0.32+texture2D(b2,vU).rgb*0.28;
 c=aces(c*uExp*1.2);
 float l=dot(c,vec3(0.2126,0.7152,0.0722));
 c*=mix(vec3(0.9,0.98,1.13),vec3(1.06,1.0,0.92),smoothstep(0.03,0.55,l));
 c=mix(vec3(dot(c,vec3(0.2126,0.7152,0.0722))),c,1.09);
 c=pow(max(c,0.0),vec3(1.06));
 vec2 q=vU-0.5; c*=1.0-dot(q,q)*0.28;
 gl_FragColor=vec4(mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-0.055,step(0.0031308,c)),1.0);
}`,
  { t: { value: null }, b1: { value: null }, b2: { value: null }, px: { value: new THREE.Vector2() }, uExp: { value: 1 } },
);
function resize() {
  const p = quality.preset;
  const w = innerWidth,
    h = innerHeight,
    pr = Math.min(devicePixelRatio || 1, p.ratio) * quality.scale;
  uDetail.value = p.detail;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.userData.baseFov = w / h < 1 ? clamp(78 - (w / h) * 18, 62, 72) : 55;
  camera.fov = camera.userData.baseFov;
  camera.updateProjectionMatrix();
  const W = Math.max(8, Math.floor(w * pr)),
    HH = Math.max(8, Math.floor(h * pr));
  [rtMain, rtA, rtB, rtC, rtD].forEach((t) => t && t.dispose());
  const o = { type: THREE.HalfFloatType, depthBuffer: false };
  rtMain = new THREE.WebGLRenderTarget(W, HH, { type: THREE.HalfFloatType, samples: p.samples });
  rtA = new THREE.WebGLRenderTarget(W >> 2, HH >> 2, o);
  rtB = new THREE.WebGLRenderTarget(W >> 2, HH >> 2, o);
  rtC = new THREE.WebGLRenderTarget(W >> 3, HH >> 3, o);
  rtD = new THREE.WebGLRenderTarget(W >> 3, HH >> 3, o);
  if (reflRT) reflRT.setSize(Math.floor(W * p.refl), Math.floor(HH * p.refl));
  if (sun.shadow.mapSize.x !== p.shadow) {
    sun.shadow.mapSize.set(p.shadow, p.shadow);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  frame = 0; // redraw shadows and reflection at once
}

function cycleQuality() {
  quality.mode = (quality.mode + 1) % MODES.length;
  quality.level = quality.mode ? quality.mode - 1 : 1;
  quality.scale = 1;
  localStorage.setItem(SETTING, quality.mode);
  resize();
  return MODES[quality.mode];
}

/* Auto mode: look at the average frame time every two seconds and nudge the resolution. */
let spent = 0,
  frames = 0,
  calm = 0,
  warmup = 6,
  slow = 0,
  ceiling = 1,
  pending = false;
function adapt(dt) {
  if (quality.mode !== 0 || document.hidden || dt > 0.25) return;
  // the first seconds include shader and texture uploads and say nothing about steady speed
  if (warmup > 0) {
    warmup -= dt;
    return;
  }
  spent += dt;
  frames++;
  if (spent < 2) return;
  const ms = (spent / frames) * 1000;
  spent = frames = 0;
  if (ms > 24) {
    calm = 0;
    // two slow windows in a row: one hitch (a horde spawning, a new shader) is not a reason to resize
    if (++slow < 2) return;
    slow = 0;
    if (quality.scale > 0.62) {
      ceiling = quality.scale - 0.05; // never climb back to a size that was already too slow
      quality.scale = Math.max(0.6, quality.scale - (ms > 34 ? 0.2 : 0.1));
    } else if (quality.level > 0) {
      quality.level = 0;
      quality.scale = 0.9;
      ceiling = 1;
    } else return;
    pending = true;
  } else {
    slow = 0;
    if (ms < 17.5 && ++calm >= 10) {
      calm = 0;
      const next = Math.min(1, quality.scale + 0.1);
      if (next > quality.scale && next <= ceiling) {
        quality.scale = next;
        pending = true;
      }
    }
  }
}

function pass(mat, target) {
  quad.material = mat;
  renderer.setRenderTarget(target);
  renderer.render(quadScene, quadCam);
}

let frame = 0;
const frustum = new THREE.Frustum(),
  viewProj = new THREE.Matrix4(),
  LAKE = [
    new THREE.Box3(new THREE.Vector3(-30, -0.5, -84), new THREE.Vector3(42, 0.2, 18)),
    new THREE.Box3(new THREE.Vector3(34, -0.5, -30), new THREE.Vector3(140, 0.2, 66)),
  ];
function waterVisible() {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return LAKE.some((b) => frustum.intersectsBox(b));
}

function render(full = false) {
  /*
   * A resize clears the canvas. Doing it here, straight before drawing, means the cleared
   * buffer is never shown; doing it after a frame flashed a black frame (the "shutter").
   */
  if (pending) {
    pending = false;
    resize();
    full = true;
  }
  statsBegin();
  const p = quality.preset,
    n = frame++;
  // the reflection and the shadow map take turns, so no single frame pays for both
  if ((full || n % p.reflEvery === p.reflEvery >> 1) && waterVisible()) {
    renderer.shadowMap.needsUpdate = false;
    setReflectionLOD(true);
    renderReflection();
    setReflectionLOD(false);
  }
  renderer.shadowMap.needsUpdate = full || n % p.shadowEvery === 0;
  renderer.setRenderTarget(rtMain);
  renderer.render(scene, camera);
  brightM.uniforms.t.value = rtMain.texture;
  brightM.uniforms.px.value.set(1 / rtMain.width, 1 / rtMain.height);
  pass(brightM, rtA);
  blur(rtA, rtB);
  blurM.uniforms.t.value = rtA.texture;
  blurM.uniforms.d.value.set(1 / rtA.width, 0);
  pass(blurM, rtC);
  blur(rtC, rtD);
  const u = finalM.uniforms;
  u.t.value = rtMain.texture;
  u.b1.value = rtA.texture;
  u.b2.value = rtC.texture;
  u.px.value.set(1 / rtMain.width, 1 / rtMain.height);
  pass(finalM, null);
  statsEnd();
}

function blur(src, tmp) {
  blurM.uniforms.t.value = src.texture;
  blurM.uniforms.d.value.set(1 / src.width, 0);
  pass(blurM, tmp);
  blurM.uniforms.t.value = tmp.texture;
  blurM.uniforms.d.value.set(0, 1 / src.height);
  pass(blurM, src);
}

export { quality, MODES, finalM, resize, render, adapt, cycleQuality };
