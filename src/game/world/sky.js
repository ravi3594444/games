import * as THREE from 'three';
import { renderer, scene, uTime, uSunDir } from '../core/renderer.js';
import { mistDrift } from './wind.js';

/* ===================== 4. sky and lights ===================== */
const skyU = { uSunDir, uDay: { value: 1 }, uTime, tN: { value: null }, uDrift: { value: mistDrift } };
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyU,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `varying vec3 vD; void main(){vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.0); gl_Position=p.xyww;}`,
  fragmentShader: `uniform vec3 uSunDir; uniform float uDay,uTime; uniform vec2 uDrift; uniform sampler2D tN; varying vec3 vD;
void main(){
 vec3 d=normalize(vD); float y=max(d.y,0.0);
 float sa=max(dot(d,uSunDir),0.0); float side=max(dot(normalize(d.xz+1e-5),normalize(uSunDir.xz)),0.0);
 vec3 hor=mix(vec3(0.62,0.42,0.45),vec3(1.25,0.62,0.24),pow(side,1.6));
 vec3 col=mix(hor,vec3(0.22,0.36,0.62),smoothstep(0.02,0.34,y));
 col=mix(col,vec3(0.05,0.11,0.29),smoothstep(0.3,0.95,y));
 vec2 uv=d.xz/(y+0.16);
 float n=texture2D(tN,uv*0.11-uDrift*0.0024).r*0.62+texture2D(tN,uv*vec2(0.27,0.41)+vec2(0.0,0.3)-uDrift*0.0044).a*0.3+texture2D(tN,uv*1.1).r*0.08;
 float cl=smoothstep(0.5,0.73,n)*smoothstep(0.015,0.12,y);
 float n2=texture2D(tN,(uv+normalize(uSunDir.xz)*0.12)*0.11-uDrift*0.0024).r;
 float lit=clamp((n-n2*0.62-0.17)*2.6+pow(sa,3.0)*0.5,0.0,1.0);
 vec3 cc=mix(vec3(0.2,0.2,0.34),mix(vec3(0.95,0.55,0.45),vec3(1.45,0.86,0.42),side),lit);
 col=mix(col,cc,cl*0.92);
 float wisp=smoothstep(0.55,0.8,texture2D(tN,vec2(uv.x*0.05,uv.y*0.45)+0.2).a)*smoothstep(0.1,0.3,y);
 col=mix(col,vec3(1.0,0.72,0.55),wisp*0.3);
 col+=vec3(1.0,0.55,0.2)*(pow(sa,9.0)*0.35+pow(sa,90.0)*0.6)+vec3(1.0,0.8,0.5)*smoothstep(0.9993,0.9996,sa)*1.0*(1.0-cl);
 vec3 night=mix(vec3(0.025,0.04,0.075),vec3(0.004,0.008,0.025),y)+cl*0.012;
 if(uDay<0.98){
    vec3 cell=floor(d*260.0);
    float h=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
    float tw=0.7+0.3*sin(uTime*2.0+h*90.0);
    night+=vec3(0.75,0.82,1.0)*step(0.9972,h)*tw*smoothstep(0.02,0.2,d.y)*(1.0-cl)*(0.3+fract(h*91.0));
    float m=max(dot(d,normalize(vec3(0.3,0.5,-0.8))),0.0);
    night+=vec3(0.85,0.9,1.0)*smoothstep(0.99965,0.99975,m)*(0.75+0.35*texture2D(tN,d.xy*9.0).r)*(1.0-cl*0.8)+vec3(0.12,0.17,0.3)*pow(m,300.0);
  }
  col=mix(night,col,uDay);
 if(d.y<0.0) col=mix(col,vec3(0.07,0.06,0.05)*uDay,smoothstep(0.0,0.12,-d.y));
 gl_FragColor=vec4(min(col,vec3(1.9)),1.0);
}`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), skyMat);
sky.frustumCulled = false;
sky.renderOrder = -1;
scene.add(sky);
const sun = new THREE.DirectionalLight(0xffb167, 4.2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -68, right: 68, top: 68, bottom: -68, near: 1, far: 420 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.06;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0x6f97e0, 0x2b2618, 0.55);
scene.add(hemi);
function makeEnv() {
  const pm = new THREE.PMREMGenerator(renderer),
    s = new THREE.Scene();
  s.add(new THREE.Mesh(sky.geometry, skyMat));
  scene.environment = pm.fromScene(s, 0, 0.1, 2000).texture;
  pm.dispose();
}

export { skyU, sun, hemi, makeEnv };
