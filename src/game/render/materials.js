import * as THREE from 'three';
import { uTime, uSunDir } from '../core/renderer.js';
import { NOISE } from './textures.js';

/* ===================== 3. material patches ===================== */
const LFB = (() => {
  let s = THREE.ShaderChunk.lights_fragment_begin;
  const i = s.indexOf('getDirectionalLightInfo'),
    j = s.indexOf('RE_Direct(', i);
  return s.slice(0, j) + 'sunVis=directLight.color;\n\t\t' + s.slice(j);
})();
function foliageMat(params, { wind = 0, sss = 1, cut = false, key = 'f' } = {}) {
  const m = new THREE.MeshStandardMaterial(
    Object.assign({ side: THREE.DoubleSide, roughness: 0.78, metalness: 0, vertexColors: true }, params),
  );
  if (cut) {
    m.alphaTest = 0.35;
    m.alphaToCoverage = true;
  }
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.uniforms.uSunDirW = uSunDir;
    s.vertexShader =
      'uniform float uTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    { vec3 ip=modelMatrix[3].xyz;
    #ifdef USE_INSTANCING
    ip=instanceMatrix[3].xyz;
    #endif
    float sw=sin(uTime*1.3+ip.x*0.31+ip.z*0.23)+0.45*sin(uTime*2.9+ip.x*1.7+position.x*2.0)+0.5;
    float hh=max(position.y,0.0);
    transformed.x+=sw*${wind.toFixed(5)}*hh*sqrt(hh); transformed.z+=sw*${(wind * 0.45).toFixed(5)}*hh*sqrt(hh); }`,
      );
    let f = 'uniform vec3 uSunDirW;\n' + s.fragmentShader;
    f = f
      .replace('void main() {', 'void main() {\n vec3 sunVis=vec3(0.0);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal*=faceDirection;')
      .replace('#include <lights_fragment_begin>', LFB)
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
      { vec3 Ls=normalize((viewMatrix*vec4(uSunDirW,0.0)).xyz);
        float fw=pow(clamp(dot(-geometryViewDir,Ls),0.0,1.0),2.0); float th=clamp(dot(-normal,Ls),0.0,1.0);
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.45,1.2,0.42)*sunVis*(0.12+fw*0.85+th*0.4)*${(sss * 0.33).toFixed(4)}; }`,
      );
    if (cut)
      f = f.replace(
        '#include <alphatest_fragment>',
        `{ vec2 ts=vMapUv*vec2(textureSize(map,0)); vec2 ax=dFdx(ts),ay=dFdy(ts);
      float lv=max(0.0,0.5*log2(max(dot(ax,ax),dot(ay,ay))));
      float al=diffuseColor.a*(1.0+lv*0.32);
      diffuseColor.a=clamp((al-0.4)/max(fwidth(al),0.0001)+0.5,0.0,1.0);
      if(diffuseColor.a<0.05) discard; }`,
      );
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key + wind + '_' + sss + cut;
  return m;
}
function terrainMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tN = { value: NOISE };
    s.vertexShader =
      'attribute float aShade; attribute float aPath; varying vec3 vW; varying vec3 vNw; varying float vShade; varying float vPath;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=position; vNw=normal; vShade=aShade; vPath=aPath;');
    s.fragmentShader =
      `uniform sampler2D tN; varying vec3 vW; varying vec3 vNw; varying float vShade; varying float vPath;
    vec4 tri(vec3 p,vec3 w,float sc){return texture2D(tN,p.xz*sc)*w.y+texture2D(tN,p.xy*sc+0.37)*w.z+texture2D(tN,p.zy*sc+0.71)*w.x;}
    ` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    vec3 Ng=normalize(vNw); vec3 tw=pow(abs(Ng),vec3(4.0)); tw/=tw.x+tw.y+tw.z;
    vec4 big=tri(vW,tw,0.0071), mid=tri(vW,tw,0.047), fin=tri(vW,tw,0.41);
    float camD=distance(cameraPosition,vW);
    float slope=1.0-Ng.y;
    vec3 grass=mix(vec3(0.028,0.055,0.012),vec3(0.155,0.135,0.028),smoothstep(0.25,0.8,mid.r*0.6+big.a*0.6-0.1));
    grass*=0.6+0.85*fin.r;
    float forest=smoothstep(95.0,150.0,camD)*smoothstep(62.0,30.0,vW.y+(big.r-0.5)*30.0);
    grass=mix(grass,vec3(0.012,0.028,0.018)*(0.5+mid.a),forest);
    vec3 moss=mix(vec3(0.035,0.062,0.01),vec3(0.11,0.13,0.022),fin.a);
    float strata=0.5+0.5*sin(vW.y*1.25+mid.r*7.0+big.r*9.0);
    vec3 rock=mix(vec3(0.075,0.062,0.056),vec3(0.245,0.2,0.165),smoothstep(0.15,0.85,mid.a*0.55+strata*0.45));
    rock*=0.45+1.1*fin.r; rock=mix(rock,rock*0.45,smoothstep(0.62,0.8,tri(vW,tw,0.16).a));
    float rk=smoothstep(0.17,0.34,slope+(mid.r-0.5)*0.22+(fin.r-0.5)*0.08);
    vec3 col=mix(grass,rock,rk);
    float ms=smoothstep(0.55,0.72,mid.a)*(1.0-smoothstep(0.28,0.6,slope))*smoothstep(0.02,0.2,slope)*step(vW.y,45.0);
    col=mix(col,moss,ms*0.85);
    float scree=smoothstep(30.0,60.0,vW.y);
    col=mix(col,rock*0.9,scree*(1.0-forest));
    float snow=smoothstep(40.0,56.0,vW.y+(big.r-0.5)*34.0+(mid.r-0.5)*14.0)*(1.0-smoothstep(0.33,0.52,slope+(mid.a-0.5)*0.3+(fin.r-0.5)*0.12));
    col=mix(col,vec3(0.8,0.82,0.86)*(0.88+0.24*fin.a),snow);
    col=mix(col,vec3(0.13,0.085,0.045)*(0.5+fin.r)*(0.7+0.6*mid.r),clamp(vPath*(0.8+fin.a*0.5),0.0,1.0));
    float wet=1.0-smoothstep(0.12,0.75,vW.y+(fin.r-0.5)*0.35);
    vec4 peb=tri(vW,tw,1.3);
    col=mix(col,vec3(0.02,0.019,0.017)*(0.3+2.4*smoothstep(0.35,0.75,peb.r)),wet);
    diffuseColor.rgb=col;
    `,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(0.96,0.6,snow),0.28,wet);')
        .replace(
          '#include <normal_fragment_maps>',
          `
    { vec4 a=texture2D(tN,vW.xz*0.047), b=texture2D(tN,vW.xz*0.41), c=texture2D(tN,vW.xz*0.009);
      vec4 sx=texture2D(tN,vW.zy*0.11+0.71), sz=texture2D(tN,vW.xy*0.11+0.37), fx=texture2D(tN,vW.zy*0.55), fz=texture2D(tN,vW.xy*0.55);
      vec2 g1=(a.gb-0.5)*2.0, g2=(b.gb-0.5)*2.0, g3=(c.gb-0.5)*2.0;
      float k=mix(0.55,1.3,rk)*(1.0-snow*0.75);
      vec3 bump=vec3(g1.x*0.5+g2.x*0.55+g3.x*0.6,0.0,g1.y*0.5+g2.y*0.55+g3.y*0.6)*k*tw.y;
      bump+=vec3(0.0,(sx.b-0.5)*2.4+(fx.b-0.5)*1.4,(sx.g-0.5)*2.4+(fx.g-0.5)*1.4)*tw.x*k;
      bump+=vec3((sz.g-0.5)*2.4+(fz.g-0.5)*1.4,(sz.b-0.5)*2.4+(fz.b-0.5)*1.4,0.0)*tw.z*k;
      vec3 nw=normalize(Ng-bump*0.75);
      normal=normalize((viewMatrix*vec4(nw,0.0)).xyz); }`,
        )
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\n reflectedLight.directDiffuse*=vShade; reflectedLight.directSpecular*=vShade;',
        );
  };
  m.customProgramCacheKey = () => 'terrain';
  return m;
}

export { foliageMat, terrainMat };
