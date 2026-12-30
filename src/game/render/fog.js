import * as THREE from 'three';
import { scene, SUN } from '../core/renderer.js';
import { mistDrift } from '../world/wind.js';

/* a typed array is shared by reference when three.js copies uniforms, so one write reaches every material */
for (const name of ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'points', 'sprite'])
  THREE.ShaderLib[name].uniforms.uDrift = { value: mistDrift };

/* ===================== 2b. fog ===================== */
/* volumetric fog: patched into every material */
scene.fog = new THREE.Fog(new THREE.Color(0.22, 0.31, 0.47), 0, 1); /* near carries time, far carries daylight */
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vFogW;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
{vec4 fw=vec4(transformed,1.0);
#ifdef USE_INSTANCING
fw=instanceMatrix*fw;
#endif
vFogW=(modelMatrix*fw).xyz;}
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec2 uDrift; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec3 vFogW;
float fgH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float fgN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(fgH(i),fgH(i+vec2(1,0)),f.x),mix(fgH(i+vec2(0,1)),fgH(i+vec2(1,1)),f.x),f.y);}
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{
 vec3 ro=cameraPosition; ro.y=abs(ro.y); vec3 dv=vFogW-ro; float dist=length(dv); vec3 rd=dv/max(dist,0.001);
 vec3 sd=vec3(${SUN.x.toFixed(3)},${SUN.y.toFixed(3)},${SUN.z.toFixed(3)});
 float sa=pow(max(dot(rd,sd),0.0),3.0);
 float haze=(1.0-exp(-max(dist-85.0,0.0)*0.0031))*mix(1.0,0.62,clamp((vFogW.y-15.0)/110.0,0.0,1.0));
 /* haze pooling between the ridges: far feet fade, crests stay crisp, so each range separates from the next */
 float pool=exp(-max(vFogW.y-4.0,0.0)/17.0)*smoothstep(75.0,230.0,dist);
 vec3 hc=mix(fogColor*mix(1.0,1.22,pool),vec3(0.85,0.48,0.25),sa*0.8)*fogFar;
 gl_FragColor.rgb=mix(gl_FragColor.rgb,hc,min(haze*0.93+pool*0.27,0.78));
 /* mist lying on the lake, marched */
 float t0=0.0,t1=dist;
 if(abs(rd.z)>0.0001){float a=(16.0-ro.z)/rd.z,b=(-90.0-ro.z)/rd.z;t0=max(t0,min(a,b));t1=min(t1,max(a,b));}
 if(t1>t0&&min(ro.y,vFogW.y)<3.4){
  float stp=(t1-t0)/7.0,dens=0.0;
  for(int i=0;i<7;i++){
   vec3 p=ro+rd*(t0+stp*(float(i)+0.5));
   float hh=exp(-max(p.y,0.0)*1.15);
   if(hh<0.02)continue;
   float reg=1.0-smoothstep(0.75,1.25,length((p.xz-vec2(9.0,-42.0))/vec2(40.0,46.0)));
   if(reg<=0.0)continue;
   float n=fgN((p.xz-uDrift)*0.085)*0.65+fgN((p.xz-uDrift*1.7)*0.23)*0.35;
   dens+=hh*reg*smoothstep(0.38,0.8,n)*min(stp,14.0);
  }
  float m=min(1.0-exp(-dens*0.028),0.62);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(vec3(0.36,0.42,0.55),vec3(0.95,0.62,0.38),sa*0.9+0.15)*fogFar,m);
 }
}
#endif`;
