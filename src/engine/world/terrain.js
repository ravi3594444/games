import * as THREE from 'three';
import { clamp, lerp, smooth, fbm, ridged } from '../core/helpers.js';
import { CABIN, FALL, ROAD, segDist, cliffTop, landHeight, GN, XS, ZS, HG, H } from './land.js';
import { scene, SUN } from '../core/renderer.js';
import { terrainMat } from '../render/materials.js';

/* ===================== 5. terrain and cliff ===================== */
let TMAT;
async function buildTerrain(progress) {
  for (let j = 0; j < GN; j++) {
    for (let i = 0; i < GN; i++) HG[j * GN + i] = landHeight(XS[i], ZS[j]);
    if (j % 70 === 0) await progress(0.12 + (0.3 * j) / GN, 'Raising the mountains…');
  }
  const pos = new Float32Array(GN * GN * 3),
    shade = new Float32Array(GN * GN),
    path = new Float32Array(GN * GN);
  const tn = SUN.y / Math.hypot(SUN.x, SUN.z),
    sx = SUN.x / Math.hypot(SUN.x, SUN.z),
    sz = SUN.z / Math.hypot(SUN.x, SUN.z);
  for (let j = 0; j < GN; j++) {
    for (let i = 0; i < GN; i++) {
      const k = j * GN + i,
        x = XS[i],
        z = ZS[j],
        h = HG[k];
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      let sh = 1;
      if ((z < -100 || Math.abs(x) > 90) && h > 2) {
        for (let n = 1; n <= 20; n++) {
          const d = n * n * 0.55 + 3;
          const over = h + tn * d * 1.25 + 1.5 - H(x + sx * d, z + sz * d);
          if (over < 4) {
            sh = Math.min(sh, clamp(over / 4, 0, 1));
            if (sh <= 0) break;
          }
        }
      }
      shade[k] = 0.12 + 0.88 * sh;
      if (x > -160 && x < 0 && z > -30 && z < 45) {
        const d = segDist(x, z, ROAD);
        const rut = Math.exp(-Math.pow((d - 0.85) / 0.4, 2));
        path[k] = clamp((1 - smooth(1.4, 2.6, d)) * (0.65 + 0.35 * rut), 0, 1);
      }
      const cd = Math.hypot(x - CABIN.x, z - CABIN.z);
      if (cd < 7) path[k] = Math.max(path[k], (1 - smooth(3.5, 7, cd)) * 0.55);
    }
    if (j % 80 === 0) await progress(0.43 + (0.08 * j) / GN, 'Carving gullies…');
  }
  TMAT = terrainMat();
  buildTiles(pos, shade, path);
}

const gridIds = (from, to, step) => {
  const ids = [];
  for (let v = from; v < to; v += step) ids.push(v);
  ids.push(to);
  return ids;
};

/* one patch of the grid; a skirt round the edge hides the cracks between levels of detail */
function patch(full, ix, iz, skirt) {
  const nx = ix.length,
    nz = iz.length,
    ring = skirt ? 2 * (nx + nz) : 0,
    total = nx * nz + ring;
  const P = new Float32Array(total * 3),
    N = new Float32Array(total * 3),
    S = new Float32Array(total),
    A = new Float32Array(total),
    idx = [];
  const copy = (from, k, drop = 0) => {
    P.set(full.pos.subarray(from * 3, from * 3 + 3), k * 3);
    P[k * 3 + 1] -= drop;
    N.set(full.normal.subarray(from * 3, from * 3 + 3), k * 3);
    S[k] = full.shade[from];
    A[k] = full.path[from];
  };
  for (let b = 0; b < nz; b++)
    for (let a = 0; a < nx; a++) {
      const k = b * nx + a;
      copy(iz[b] * GN + ix[a], k);
      if (a < nx - 1 && b < nz - 1) idx.push(k, k + nx, k + 1, k + nx, k + nx + 1, k + 1);
    }
  if (skirt) {
    let k = nx * nz;
    const edge = (list) => {
      let prev = null;
      for (const top of list) {
        copy(iz[(top / nx) | 0] * GN + ix[top % nx], k, skirt);
        if (prev) {
          const [t0, b0] = prev;
          // both windings, so a skirt is never culled from the side the crack faces
          idx.push(t0, b0, top, top, b0, k, t0, top, b0, top, k, b0);
        }
        prev = [top, k++];
      }
    };
    edge([...Array(nx).keys()]);
    edge([...Array(nx).keys()].map((a) => (nz - 1) * nx + a));
    edge([...Array(nz).keys()].map((b) => b * nx));
    edge([...Array(nz).keys()].map((b) => b * nx + nx - 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('aShade', new THREE.BufferAttribute(S, 1));
  g.setAttribute('aPath', new THREE.BufferAttribute(A, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/* Tiles let the camera skip everything behind it; only the valley floor keeps full detail. */
function buildTiles(pos, shade, path) {
  const whole = new THREE.BufferGeometry(),
    all = new Uint32Array((GN - 1) * (GN - 1) * 6);
  for (let b = 0, t = 0; b < GN - 1; b++)
    for (let a = 0; a < GN - 1; a++) {
      const k = b * GN + a;
      all[t++] = k;
      all[t++] = k + GN;
      all[t++] = k + 1;
      all[t++] = k + GN;
      all[t++] = k + GN + 1;
      all[t++] = k + 1;
    }
  whole.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  whole.setIndex(new THREE.BufferAttribute(all, 1));
  whole.computeVertexNormals();
  const full = { pos, shade, path, normal: whole.attributes.normal.array };
  const add = (geo, layer) => {
    const m = new THREE.Mesh(geo, TMAT);
    m.receiveShadow = layer === 1;
    m.layers.set(layer);
    m.matrixAutoUpdate = false;
    scene.add(m);
  };
  const T = 70;
  for (let j = 0; j < GN - 1; j += T)
    for (let i = 0; i < GN - 1; i += T) {
      const i1 = Math.min(i + T, GN - 1),
        j1 = Math.min(j + T, GN - 1);
      const nearX = clamp(0, XS[i], XS[i1]),
        nearZ = clamp(0, ZS[j], ZS[j1]);
      const step = Math.hypot(nearX, nearZ) < 60 ? 1 : 2;
      add(patch(full, gridIds(i, i1, step), gridIds(j, j1, step), 1.2), 1);
    }
  /* coarse copy used only by the water reflection */
  add(patch(full, gridIds(0, GN - 1, 4), gridIds(0, GN - 1, 4), 0), 2);
  whole.dispose();
}

function faceZ(x, y) {
  const ch = Math.exp(-Math.pow((x - FALL.x) / 3.6, 2));
  const col = ridged(x * 0.23 + y * 0.018, y * 0.035, 4),
    ledge = fbm(x * 0.09, y * 0.42, 3),
    crack = ridged(x * 0.6, y * 0.22, 3);
  const bulge = (col * 3.4 + (Math.floor(ledge * 5) / 5) * 2.2 + crack * 0.9 - 2.4) * (1 - 0.8 * ch);
  return -79.2 + bulge - clamp(y / 28, 0, 1) * 1.8;
}
function buildCliff() {
  const NU = 320,
    NV = 150,
    CAP = 14,
    x0 = -30,
    x1 = 56,
    rows = NV + CAP;
  const p = [],
    idx = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= NU; i++) {
      const x = lerp(x0, x1, i / NU),
        top = Math.max(cliffTop(x), 0.3);
      let y, z;
      if (j <= NV) {
        y = lerp(-3.5, top, j / NV);
        z = faceZ(x, y) - Math.pow(smooth(0.9, 1, j / NV), 2) * 1.2;
      } else {
        const t = (j - NV) / CAP;
        y = top + Math.sin(t * 3.14) * (0.5 + fbm(x * 0.5, t * 4, 3) * 1.1) - t * 1.6;
        z = lerp(faceZ(x, top) - 1.2, -89, t);
      }
      const e = smooth(x0, x0 + 14, x) * (1 - smooth(x1 - 14, x1, x));
      z = lerp(-86, z, e);
      p.push(x + (fbm(x * 0.8, y * 0.8, 2) - 0.5) * 0.5, y, z);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i,
        b = a + NU + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aShade', new THREE.BufferAttribute(new Float32Array(p.length / 3).fill(1), 1));
  g.setAttribute('aPath', new THREE.BufferAttribute(new Float32Array(p.length / 3), 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, TMAT);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}

export { buildTerrain, faceZ, buildCliff };
