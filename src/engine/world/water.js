import * as THREE from 'three';
import { clamp } from '../core/helpers.js';
import { FALL, H } from './land.js';
import { renderer, scene, camera, uTime, uSunDir } from '../core/renderer.js';
import { NOISE } from '../render/textures.js';
import { dayU, fallPoint } from './waterfall.js';

/* ===================== 11. water with planar reflection ===================== */
let water, reflRT, waterU;
const reflCam = new THREE.PerspectiveCamera();
reflCam.layers.enable(2);
function buildWater() {
  const S = 384,
    d = new Uint8Array(S * S * 4),
    B = [-60, -95, 200, 170];
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = B[0] + (i / (S - 1)) * B[2],
        z = B[1] + (j / (S - 1)) * B[3];
      d[(j * S + i) * 4] = clamp(-H(x, z) / 3.6, 0, 1) * 255;
      d[(j * S + i) * 4 + 3] = 255;
    }
  const dt = new THREE.DataTexture(d, S, S);
  dt.magFilter = dt.minFilter = THREE.LinearFilter;
  dt.needsUpdate = true;
  reflRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 2 });
  const fp = fallPoint(1);
  const mat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), {
      tR: { value: reflRT.texture },
      tN: { value: NOISE },
      tD: { value: dt },
      uMat: { value: new THREE.Matrix4() },
      uTime,
      uSunDir,
      uDay: dayU,
      uFall: { value: new THREE.Vector2(FALL.x, fp[1] + 0.8) },
      uBounds: { value: new THREE.Vector4(...B) },
    }),
    vertexShader: `#include <fog_pars_vertex>
    uniform mat4 uMat; varying vec4 vP; varying vec3 vW;
    void main(){ vec3 transformed=position; vec4 w=modelMatrix*vec4(transformed,1.0); vW=w.xyz; vP=uMat*w; gl_Position=projectionMatrix*viewMatrix*w;
    #include <fog_vertex>
    }`,
    fragmentShader: `#include <fog_pars_fragment>
    uniform sampler2D tR,tN,tD; uniform float uTime,uDay; uniform vec3 uSunDir; uniform vec2 uFall; uniform vec4 uBounds; varying vec4 vP; varying vec3 vW;
    void main(){
      vec2 p=vW.xz;
      vec2 g1=texture2D(tN,p*0.031+uTime*vec2(0.006,0.011)).gb-0.5;
      vec2 g2=texture2D(tN,p*0.093+uTime*vec2(-0.017,0.009)).gb-0.5;
      vec2 g3=texture2D(tN,p*0.27+uTime*vec2(0.022,-0.031)).gb-0.5;
      vec2 fv=p-uFall; float fr=length(fv); float fa=exp(-fr/15.0);
      vec2 g4=texture2D(tN,p*0.16-normalize(fv+0.001)*uTime*0.09).gb-0.5;
      vec2 g=g1*0.5+g2*0.42+g3*0.3;
      g*=0.2+fa*0.9;
      g+=normalize(fv+0.001)*cos(fr*1.9-uTime*6.5)*fa*0.2+g4*fa*0.9;
      vec3 n=normalize(vec3(-g.x,1.0,-g.y));
      vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
      vec2 uv=vP.xy/vP.w+vec2(n.x*0.045,n.z*0.11)/(1.0+dist*0.012);
      vec3 refl=texture2D(tR,clamp(uv,0.001,0.999)).rgb;
      float c=clamp(dot(V,n),0.0,1.0); float F=0.05+0.95*pow(1.0-c,3.6);
      vec2 duv=(p-uBounds.xy)/uBounds.zw; float depth=texture2D(tD,duv).r*3.6;
      vec2 bp=p+n.xz*0.8-V.xz/max(V.y,0.25)*depth*0.35;
      // two rotated scales hide the tiling; contrast fades out with distance so no grid shows
      float peb=texture2D(tN,bp*0.42).r*0.6+texture2D(tN,mat2(0.8,-0.6,0.6,0.8)*bp*0.173).a*0.4;
      peb=mix(peb,0.5,smoothstep(18.0,60.0,dist));
      float sand=texture2D(tN,mat2(0.6,0.8,-0.8,0.6)*bp*0.037).a;
      vec3 bed=vec3(0.075,0.058,0.032)*(0.25+1.9*smoothstep(0.3,0.75,peb))*(0.6+sand);
      vec3 deep=vec3(0.004,0.016,0.018);
      vec3 body=mix(bed,deep,smoothstep(0.05,2.1,depth))*mix(0.12,1.0,uDay);
      vec3 col=mix(body,refl*0.93,clamp(F,0.0,0.96));
      float sp=pow(max(dot(reflect(-V,n),uSunDir),0.0),260.0);
      col+=vec3(1.0,0.62,0.28)*min(sp*2.0,0.9)*uDay;
      float foamN=texture2D(tN,p*0.23-normalize(fv+0.001)*uTime*0.12).r*0.6+texture2D(tN,p*0.71+uTime*0.05).a*0.4;
      float foam=smoothstep(0.75-fa*0.5,0.85,foamN+exp(-fr/4.0)*0.6)*exp(-fr/6.5);
      foam+=smoothstep(0.09,0.01,depth)*smoothstep(0.55,0.75,texture2D(tN,p*0.6+uTime*0.02).r)*0.25;
      col=mix(col,vec3(0.95,0.86,0.78)*mix(0.12,1.0,uDay),clamp(foam,0.0,0.92));
      gl_FragColor=vec4(col,1.0);
      #include <fog_fragment>
    }`,
  });
  waterU = mat.uniforms;
  const g = new THREE.PlaneGeometry(380, 240);
  g.rotateX(-Math.PI / 2);
  g.translate(10, 0, -20);
  water = new THREE.Mesh(g, mat);
  scene.add(water);
}
const _d = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _pl = new THREE.Plane(),
  _cp = new THREE.Vector4(),
  _q = new THREE.Vector4();
function renderReflection() {
  camera.updateMatrixWorld();
  camera.getWorldDirection(_d);
  _u.set(0, 1, 0).applyQuaternion(camera.quaternion);
  reflCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
  reflCam.up.set(_u.x, -_u.y, _u.z);
  reflCam.lookAt(reflCam.position.x + _d.x, reflCam.position.y - _d.y, reflCam.position.z + _d.z);
  reflCam.updateMatrixWorld();
  reflCam.projectionMatrix.copy(camera.projectionMatrix);
  waterU.uMat.value
    .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    .multiply(reflCam.projectionMatrix)
    .multiply(reflCam.matrixWorldInverse);
  _pl.set(new THREE.Vector3(0, 1, 0), 0.03).applyMatrix4(reflCam.matrixWorldInverse);
  _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
  const e = reflCam.projectionMatrix.elements;
  _q.set((Math.sign(_cp.x) + e[8]) / e[0], (Math.sign(_cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  _cp.multiplyScalar(2 / _cp.dot(_q));
  e[2] = _cp.x;
  e[6] = _cp.y;
  e[10] = _cp.z + 1;
  e[14] = _cp.w;
  water.visible = false;
  renderer.setRenderTarget(reflRT);
  renderer.render(scene, reflCam);
  water.visible = true;
}

export { reflRT, buildWater, renderReflection };
