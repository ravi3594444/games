import { wind } from './wind.js';
import * as THREE from 'three';
import { clamp, lerp, R, fbm } from '../core/helpers.js';
import { FALL, cliffTop } from './land.js';
import { scene, uTime } from '../core/renderer.js';
import { NOISE, canvasTex } from '../render/textures.js';
import { faceZ } from './terrain.js';

/* ===================== 6. waterfall ===================== */
const dayU = { value: 1 };
function fallPoint(t) {
  const top = cliffTop(FALL.x);
  if (t < 0.14) {
    const k = t / 0.14;
    return [top + 0.35 - k * k * 0.7, lerp(-87, faceZ(FALL.x, top) - 0.2, k)];
  }
  const k = (t - 0.14) / 0.86,
    y = lerp(top - 0.35, -0.1, k * k * 0.45 + k * 0.55);
  let z = -99;
  for (let o = -1.5; o <= 1.5; o += 0.5) for (let q = -1; q <= 1; q += 1) z = Math.max(z, faceZ(FALL.x + o, clamp(y + q, 0, top)));
  return [y, z + 0.45 + Math.sin(k * 3) * 0.6 + k * 1.2];
}
let spray;
function buildWaterfall() {
  const mat = (seed, op) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), {
        tN: { value: NOISE },
        uTime,
        uDay: dayU,
        uSeed: { value: seed },
        uOp: { value: op },
      }),
      vertexShader: `#include <fog_pars_vertex>
    varying vec2 vU; void main(){vU=uv; vec3 transformed=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.0);
    #include <fog_vertex>
    }`,
      fragmentShader: `#include <fog_pars_fragment>
    uniform sampler2D tN; uniform float uTime,uDay,uSeed,uOp; varying vec2 vU;
    void main(){
      float a=texture2D(tN,vec2(vU.x*0.9+uSeed,vU.y*1.6-uTime*0.6)).r;
      float b=texture2D(tN,vec2(vU.x*2.6-uSeed,vU.y*2.8-uTime*1.1)).a;
      float c=texture2D(tN,vec2(vU.x*1.4,vU.y*8.0-uTime*3.0+uSeed)).r;
      float s=a*0.45+b*0.4+c*0.25;
      float edge=smoothstep(0.0,0.24,vU.x)*smoothstep(1.0,0.76,vU.x);
      float al=clamp(smoothstep(0.32,0.72,s)*edge*uOp+edge*0.14+smoothstep(0.88,1.0,vU.y)*edge*0.4,0.0,0.95);
      vec3 col=mix(vec3(0.24,0.36,0.48),vec3(1.15,1.0,0.86),smoothstep(0.42,0.78,s))*mix(0.12,1.0,uDay);
      gl_FragColor=vec4(col,al);
      #include <fog_fragment>
    }`,
    });
  for (const [seed, off, w, op] of [
    [0, 0, 3.1, 1],
    [0.37, 0.4, 4.4, 0.65],
  ]) {
    const N = 80,
      MW = 8,
      p = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= N; j++) {
      const t = j / N,
        [y, z] = fallPoint(t),
        wd = w * (0.65 + t * 0.75);
      for (let i = 0; i <= MW; i++) {
        const u = i / MW;
        p.push(FALL.x + (u - 0.5) * wd + (fbm(t * 9, i + seed, 2) - 0.5) * 0.5, y, z + off + Math.sin(u * 3.14) * 0.55);
        uv.push(u, t);
      }
    }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < MW; i++) {
        const a = j * (MW + 1) + i,
          b = a + MW + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat(seed, op));
    m.renderOrder = 2;
    scene.add(m);
  }
  /* soft spray puffs */
  const puff = canvasTex(
    128,
    128,
    (g) => {
      for (let i = 0; i < 70; i++) {
        const x = 64 + (R() - 0.5) * 60,
          y = 64 + (R() - 0.5) * 60,
          r = 8 + R() * 20,
          gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,.11)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
      }
    },
    false,
  );
  const base = fallPoint(1);
  spray = [];
  for (let i = 0; i < 34; i++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, fog: false, color: new THREE.Color(0.85, 0.82, 0.8) }),
    );
    s.userData = { ph: R(), x: FALL.x + (R() - 0.5) * 5, z: base[1] + R() * 2.5, sp: 0.25 + R() * 0.3, sz: 1.6 + R() * 2.8 };
    s.renderOrder = 3;
    scene.add(s);
    spray.push(s);
  }
}
function updateSpray(t) {
  for (const s of spray) {
    const u = s.userData,
      k = (t * u.sp + u.ph) % 1;
    s.position.set(
      u.x + (u.x - FALL.x) * k * 0.8 + wind.x * wind.strength * k * k * 1.4,
      0.2 + Math.sin(k * 2.6) * u.sz * 0.7,
      u.z + k * 2.2 + wind.z * wind.strength * k * k * 1.4,
    );
    const sz = u.sz * (0.5 + k);
    s.scale.set(sz, sz * 0.8, 1);
    s.material.opacity = Math.sin(k * 3.14) * 0.55 * (0.15 + 0.85 * dayU.value);
  }
}

export { dayU, fallPoint, buildWaterfall, updateSpray };
