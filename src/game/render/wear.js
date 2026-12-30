/*
 * Edge wear: the corners of boards, stones and paintwork are rubbed paler. It is done in the shader
 * from data stored on the vertices, so it adds no triangles. Off on the Fast preset.
 *
 * Boxes (cabin, chest, truck) carry their local position and half size, from which the fragment
 * knows how close it is to an edge. Rocks carry a ready-made 0..1 value (see rockGeo).
 */
import * as THREE from 'three';
import { uDetail } from '../core/renderer.js';

/* tag a centred box-like geometry, before it is moved into place */
export function markEdges(g, hw, hh, hd) {
  const p = g.attributes.position,
    half = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) half.set([hw, hh, hd], i * 3);
  g.setAttribute('aEdgeP', new THREE.BufferAttribute(new Float32Array(p.array), 3));
  g.setAttribute('aEdgeH', new THREE.BufferAttribute(half, 3));
  return g;
}

/* paint: true shows dull bare metal where the colour has worn through, otherwise a paler shade */
export function edgeWear(m, { paint = false } = {}) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uDetail = uDetail;
    s.vertexShader =
      'attribute vec3 aEdgeP; attribute vec3 aEdgeH; varying vec3 vEdgeP; varying vec3 vEdgeH;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEdgeP=aEdgeP; vEdgeH=aEdgeH;');
    s.fragmentShader =
      'uniform float uDetail; varying vec3 vEdgeP; varying vec3 vEdgeH; float wearK=0.0;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
    if(uDetail>0.5 && vEdgeH.x>0.0){
      vec3 d=vEdgeH-abs(vEdgeP);
      /* on a face one distance is zero; the next smallest is the distance to the nearest edge */
      float lo=min(d.x,min(d.y,d.z)), hi=max(d.x,max(d.y,d.z)), edge=d.x+d.y+d.z-lo-hi;
      float band=min(0.034, 0.3*min(vEdgeH.x,min(vEdgeH.y,vEdgeH.z))+0.006);
      vec3 q=vEdgeP*23.0;
      float n=sin(q.x+sin(q.y*1.7))*sin(q.y+sin(q.z*1.3))*sin(q.z+sin(q.x*1.9));
      wearK=(1.0-smoothstep(band*0.25, band*(1.0+n*0.9), edge))*clamp(0.75+n*0.8,0.0,1.0);
      diffuseColor.rgb=mix(diffuseColor.rgb, ${paint ? 'vec3(0.3,0.27,0.25)' : 'diffuseColor.rgb*2.1+vec3(0.035,0.028,0.02)'}, wearK);
    }`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor*=1.0-wearK*0.28;');
  };
  m.customProgramCacheKey = () => 'wear' + paint;
  return m;
}
