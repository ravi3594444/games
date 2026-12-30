import * as THREE from 'three';
import { vnoise } from '../core/helpers.js';
import { TX, HIRES } from './textures.js';
import { markEdges, edgeWear } from './wear.js';

/* ===================== 7. geometry builder ===================== */
class Builder {
  constructor() {
    this.parts = new Map();
  }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz),
      ),
    );
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  box(mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, uvs = 0.5) {
    const g = new THREE.BoxGeometry(w, h, d),
      uv = g.attributes.uv,
      dim = [
        [d, h],
        [d, h],
        [w, d],
        [w, d],
        [w, h],
        [w, h],
      ];
    for (let f = 0; f < 6; f++)
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * dim[f][0] * uvs, uv.getY(i) * dim[f][1] * uvs);
      }
    markEdges(g, w / 2, h / 2, d / 2);
    return this.add(g, mat, x, y, z, rx, ry, rz);
  }
  cyl(mat, r1, r2, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, rx, ry, rz);
  }
  /* log: bark or wood sides plus ringed end caps, lying along local X before rotation */
  log(side, r, len, x, y, z, ry = 0, rx = 0, rz = 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    const body = new THREE.CylinderGeometry(r * 0.97, r, len, 14, 4, true);
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (vnoise(p.getX(i) * 9 + x * 7, p.getY(i) * 3 + y * 11) - 0.5) * 0.14;
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    body.computeVertexNormals();
    body.rotateZ(Math.PI / 2);
    body.applyQuaternion(q);
    this.add(body, side, x, y, z);
    for (const s of [-1, 1]) {
      const c = new THREE.CircleGeometry(r * (s > 0 ? 1 : 0.97), 14);
      c.rotateY((s * Math.PI) / 2);
      c.translate((s * len) / 2, 0, 0);
      c.applyQuaternion(q);
      this.add(c, M.end, x, y, z);
    }
    return this;
  }
  build(cast = true, receive = true) {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      let n = 0;
      for (const g of list) n += g.attributes.position.count;
      const P = new Float32Array(n * 3),
        N = new Float32Array(n * 3),
        U = new Float32Array(n * 2),
        EP = new Float32Array(n * 3),
        EH = new Float32Array(n * 3);
      const worn = list.some((g) => g.attributes.aEdgeH);
      let o = 0;
      for (const g of list) {
        P.set(g.attributes.position.array, o * 3);
        N.set(g.attributes.normal.array, o * 3);
        if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2);
        if (g.attributes.aEdgeH) {
          EP.set(g.attributes.aEdgeP.array, o * 3);
          EH.set(g.attributes.aEdgeH.array, o * 3);
        }
        o += g.attributes.position.count;
        g.dispose();
      }
      const m = new THREE.BufferGeometry();
      m.setAttribute('position', new THREE.BufferAttribute(P, 3));
      m.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      m.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      if (worn) {
        m.setAttribute('aEdgeP', new THREE.BufferAttribute(EP, 3));
        m.setAttribute('aEdgeH', new THREE.BufferAttribute(EH, 3));
      }
      const mesh = new THREE.Mesh(m, mat);
      mesh.castShadow = cast && !(mat.emissiveIntensity > 1 && mat.emissive.r > 0);
      mesh.receiveShadow = receive;
      grp.add(mesh);
    }
    return grp;
  }
}
const M = {};
function makeMats() {
  const s = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o));
  M.log = s({ map: TX.log });
  M.bark = s({ map: TX.bark });
  M.end = s({ map: TX.end });
  M.plank = s({ map: TX.plank });
  M.trim = s({ map: TX.log, color: 0x9a7a62 });
  M.stone = s({ map: TX.stone, roughness: 0.95 });
  M.stoneD = s({ map: TX.stone, color: 0x77726c });
  M.shingle = s({ map: TX.shingle });
  M.metal = s({ map: TX.metal, color: 0x55585c, metalness: 0.7, roughness: 0.42 });
  M.steel = s({ map: TX.metal, metalness: 0.85, roughness: 0.28 });
  M.paint = s({ map: TX.paint, roughness: 0.45, metalness: 0.25 });
  M.rubber = s({ color: 0x121214, roughness: 0.95 });
  M.glass = s({ color: 0x1b2b38, metalness: 0.6, roughness: 0.08 });
  M.cloth = s({ map: TX.cloth, roughness: 1 });
  M.linen = s({ color: 0xcfc3a8, roughness: 1 });
  M.rope = s({ color: 0x9b8256, roughness: 1 });
  M.jar = s({ color: 0x6f9a7a, roughness: 0.15, metalness: 0.2 });
  M.glow = s({ map: TX.window, emissive: 0xff8a2a, emissiveMap: TX.window, emissiveIntensity: 3, color: 0x221108 });
  M.pane = s({ map: TX.windowIn, emissive: 0xffffff, emissiveMap: TX.windowIn, emissiveIntensity: 0.9, color: 0x000000, roughness: 0.2 });
  M.lamp = s({ color: 0x2a1204, emissive: 0xff962e, emissiveIntensity: 7 });
  M.ember = s({ color: 0x220800, emissive: 0xff4d0a, emissiveIntensity: 5 });
  M.head = s({ color: 0x333022, emissive: 0xffe2a0, emissiveIntensity: 3 });
  M.berry = s({ color: 0xa3142a, roughness: 0.25 });
  M.mush = s({ color: 0xb54a1e, roughness: 0.55 });
  M.stem = s({ color: 0xd8ccae });
  for (const mat of [M.log, M.plank, M.trim, M.stone, M.stoneD, M.metal, M.steel]) edgeWear(mat);
  edgeWear(M.paint, { paint: true });
  // relief from the same pictures, so bark, grain and stone catch the low sun and the lantern
  if (HIRES) {
    for (const [mat, depth] of [[M.bark, 4], [M.log, 2.2], [M.trim, 2.2], [M.plank, 2], [M.stone, 3.2], [M.stoneD, 3.2], [M.shingle, 2.5]]) {
      mat.bumpMap = mat.map;
      mat.bumpScale = depth;
    }
  }
}

export { Builder, M, makeMats };
