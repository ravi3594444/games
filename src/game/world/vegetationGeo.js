import * as THREE from 'three';
import { rng, vnoise, fbm } from '../core/helpers.js';

/* ===================== 8. vegetation geometry ===================== */
function geoFrom(P, N, C, U, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
/* a spruce: rings of branch cards. lod 0 near, 1 mid, 2 far */
function spruceGeo(seed, lod) {
  const r = rng(seed),
    P = [],
    N = [],
    C = [],
    U = [],
    I = [],
    H0 = 11.5;
  const RINGS = lod === 2 ? 18 : 25,
    PER = [6, 4, 3][lod],
    SEG = lod ? 1 : 2,
    COL = lod ? 2 : 3;
  const v = (x, y, z, nx, ny, nz, shade, u, w) => {
    const l = Math.hypot(nx, ny, nz) || 1;
    P.push(x, y, z);
    N.push(nx / l, ny / l, nz / l);
    C.push(shade, shade, shade);
    U.push(u, w);
    return P.length / 3 - 1;
  };
  for (let k = 0; k < RINGS; k++) {
    const t = k / (RINGS - 1),
      y = 1.15 + t * (H0 - 1.9) + (r() - 0.5) * 0.18,
      rad = Math.pow(1 - t, 0.82) * 2.75 + 0.42;
    const off = r() * 7;
    for (let b = 0; b < PER; b++) {
      const a = off + (b / PER) * 6.283 + (r() - 0.5) * 0.55,
        len = rad * (0.78 + r() * 0.42),
        wd = len * (lod ? 0.9 : 0.68),
        ca = Math.cos(a),
        sa = Math.sin(a),
        roll = (r() - 0.5) * 0.9,
        droop = (0.22 + r() * 0.3) * (1 - t * 0.8) - t * 0.25;
      const base = P.length / 3;
      for (let i = 0; i <= SEG; i++) {
        const s = i / SEG,
          d = len * s,
          yy = y - droop * len * s * s * 1.15 + (1 - t) * 0.0 + s * s * len * 0.1;
        for (let j = 0; j < COL; j++) {
          const q = j / (COL - 1) - 0.5,
            side = q * wd * (1 - s * 0.15);
          const px = ca * d - sa * side,
            pz = sa * d + ca * side,
            py = yy + side * roll - (COL === 3 && j !== 1 ? wd * 0.17 * (0.3 + s) : 0);
          v(px, py, pz, ca * 0.75 - sa * q * 0.5, 0.72, sa * 0.75 + ca * q * 0.5, 0.42 + 0.62 * s + t * 0.12, s, q + 0.5);
        }
      }
      for (let i = 0; i < SEG; i++)
        for (let j = 0; j < COL - 1; j++) {
          const p = base + i * COL + j;
          I.push(p, p + COL, p + 1, p + 1, p + COL, p + COL + 1);
        }
    }
  }
  for (let b = 0; b < 3; b++) {
    const a = b * 1.05,
      ca = Math.cos(a) * 0.45,
      sa = Math.sin(a) * 0.45,
      base = P.length / 3;
    v(-ca, H0 - 1.7, -sa, -sa, 0.6, ca, 0.9, 0, 0);
    v(ca, H0 - 1.7, sa, -sa, 0.6, ca, 0.9, 0, 1);
    v(-ca * 0.25, H0, -sa * 0.25, -sa, 0.6, ca, 1.05, 1, 0.2);
    v(ca * 0.25, H0, sa * 0.25, -sa, 0.6, ca, 1.05, 1, 0.8);
    I.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  return geoFrom(P, N, C, U, I);
}
function trunkGeo(radial = 8, rings = 5) {
  const g = new THREE.CylinderGeometry(0.04, 0.27, 11, radial, rings, true);
  g.translate(0, 5.3, 0);
  const p = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      f = 1 + Math.max(0, 0.9 - y) * 0.7 + (vnoise(p.getX(i) * 20, y * 4) - 0.5) * 0.2;
    p.setX(i, p.getX(i) * f);
    p.setZ(i, p.getZ(i) * f);
    uv.setY(i, uv.getY(i) * 5);
  }
  g.computeVertexNormals();
  return g;
}
/* blade or petal helper */
function Mesher() {
  const P = [],
    N = [],
    C = [],
    I = [];
  return {
    P,
    N,
    C,
    I,
    vert(x, y, z, nx, ny, nz, c) {
      const l = Math.hypot(nx, ny, nz) || 1;
      P.push(x, y, z);
      N.push(nx / l, ny / l, nz / l);
      C.push(c.r, c.g, c.b);
      return P.length / 3 - 1;
    },
    blade(ox, oy, oz, ang, len, w, lean, c0, c1, seg = 3) {
      const dx = Math.cos(ang),
        dz = Math.sin(ang),
        px = -dz,
        pz = dx,
        base = P.length / 3,
        c = new THREE.Color();
      for (let i = 0; i <= seg; i++) {
        const t = i / seg,
          out = lean * t * t * len,
          y = oy + len * (t - lean * t * t * 0.38),
          ww = w * (1 - t * t) * 0.5;
        c.copy(c0).lerp(c1, t);
        if (i < seg) {
          this.vert(ox + dx * out + px * ww, y, oz + dz * out + pz * ww, dx * 0.35 + px * 0.25, 1, dz * 0.35 + pz * 0.25, c);
          this.vert(ox + dx * out - px * ww, y, oz + dz * out - pz * ww, dx * 0.35 - px * 0.25, 1, dz * 0.35 - pz * 0.25, c);
        } else this.vert(ox + dx * out, y, oz + dz * out, dx * 0.5, 1, dz * 0.5, c);
      }
      for (let i = 0; i < seg - 1; i++) {
        const a = base + i * 2;
        I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const a = base + (seg - 1) * 2;
      I.push(a, a + 1, a + 2);
      return this;
    },
    /* petal: a rounded cup-shaped leaf from a centre point */
    petal(cx, cy, cz, ang, tilt, len, w, c0, c1) {
      const d = [Math.cos(ang) * Math.cos(tilt), Math.sin(tilt), Math.sin(ang) * Math.cos(tilt)],
        s = [-Math.sin(ang), 0, Math.cos(ang)],
        base = P.length / 3,
        c = new THREE.Color();
      const prof = [
        [0, 0.15],
        [0.55, 1],
        [1, 0.45],
      ];
      prof.forEach(([t, wf]) => {
        c.copy(c0).lerp(c1, t);
        for (const q of [-1, 1])
          this.vert(
            cx + d[0] * len * t + s[0] * w * wf * q * 0.5,
            cy + d[1] * len * t + len * t * t * 0.18,
            cz + d[2] * len * t + s[2] * w * wf * q * 0.5,
            -d[0] * d[1] + s[0] * q * 0.3,
            1,
            -d[2] * d[1] + s[2] * q * 0.3,
            c,
          );
      });
      for (let i = 0; i < 2; i++) {
        const a = base + i * 2;
        I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      return this;
    },
    dome(cx, cy, cz, r, c) {
      const base = P.length / 3,
        n = 8;
      this.vert(cx, cy + r * 0.7, cz, 0, 1, 0, c);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283;
        this.vert(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r, Math.cos(a), 0.7, Math.sin(a), c.clone().multiplyScalar(0.7));
      }
      for (let i = 0; i < n; i++) I.push(base, base + 1 + ((i + 1) % n), base + 1 + i);
      return this;
    },
    geo() {
      return geoFrom(P, N, C, null, I);
    },
  };
}
const col = (h) => new THREE.Color(h);
function grassGeo(type) {
  const m = Mesher(),
    r = rng(900 + type);
  const cfg = [
    [13, 0.27, 0.018, 0.55],
    [10, 0.46, 0.014, 0.75],
    [8, 0.4, 0.013, 0.45],
    [7, 0.2, 0.04, 0.95],
  ][type];
  const c0 = col(0x16250a),
    c1 = col([0x86a32c, 0xaab043, 0x9aa538, 0x6f9a2a][type]);
  for (let i = 0; i < cfg[0]; i++) {
    const a = r() * 6.283,
      rr = r() * 0.09;
    m.blade(
      Math.cos(a) * rr,
      -0.02,
      Math.sin(a) * rr,
      a + (r() - 0.5) * 1.4,
      cfg[1] * (0.55 + r() * 0.75),
      cfg[2] * (0.7 + r() * 0.7),
      cfg[3] * (0.2 + r()),
      c0,
      c1,
      type === 0 ? 2 : 3,
    );
  }
  if (type === 2)
    for (let i = 0; i < 4; i++) {
      const a = r() * 6.283,
        len = 0.55 + r() * 0.2,
        lean = 0.18;
      m.blade(0, 0, 0, a, len, 0.006, lean, col(0x41501a), col(0xc9ae62));
      const tx = Math.cos(a) * lean * len,
        tz = Math.sin(a) * lean * len,
        ty = len * (1 - lean * 0.38);
      for (let k = 0; k < 9; k++) m.petal(tx, ty - k * 0.012, tz, k * 2.4, 0.9, 0.035, 0.009, col(0xb59a50), col(0xe5cf8a));
    }
  return m.geo();
}
function flowerGeo(type) {
  const m = Mesher(),
    r = rng(500 + type),
    sc0 = col(0x26400f),
    sc1 = col(0x66862c);
  const stems = type === 1 ? 2 : 3;
  for (let s = 0; s < stems; s++) {
    const a = r() * 6.283,
      h = (type === 1 ? 0.5 : 0.3) + r() * 0.14,
      lean = 0.1 + r() * 0.16,
      ox = (r() - 0.5) * 0.1,
      oz = (r() - 0.5) * 0.1;
    const tx = ox + Math.cos(a) * lean * h,
      tz = oz + Math.sin(a) * lean * h,
      ty = h * (1 - lean * 0.38);
    m.blade(ox, 0, oz, a, h, 0.011, lean, sc0, sc1);
    for (let l = 0; l < 3; l++) m.petal(ox, 0.03 + l * 0.04, oz, a + l * 2.3, 0.35, 0.09, 0.03, sc0, sc1);
    if (type === 0) {
      for (let k = 0; k < 10; k++) m.petal(tx, ty, tz, (k / 10) * 6.283, 0.12 + r() * 0.14, 0.047, 0.014, col(0xe8e2c8), col(0xfffdf2));
      m.dome(tx, ty + 0.004, tz, 0.016, col(0xf0a814));
    } else if (type === 1) {
      for (let k = 0; k < 16; k++) {
        const t = k / 16;
        m.petal(
          tx,
          ty - 0.17 + t * 0.2,
          tz,
          k * 2.4,
          0.25 + t * 0.7,
          0.044 * (1 - t * 0.55),
          0.03 * (1 - t * 0.4),
          col(0x3a237a),
          col(t > 0.7 ? 0xc4a8ff : 0x8a62e0),
        );
      }
    } else if (type === 2) {
      for (let k = 0; k < 5; k++) m.petal(tx, ty, tz, (k / 5) * 6.283, 0.62, 0.038, 0.038, col(0xd79200), col(0xffdc2a));
      m.dome(tx, ty, tz, 0.01, col(0xb26e00));
    } else {
      for (let k = 0; k < 5; k++) m.petal(tx, ty, tz, (k / 5) * 6.283, 0.5, 0.055, 0.062, col(0x6c0d04), col(0xf0481a));
      m.dome(tx, ty + 0.01, tz, 0.014, col(0x140d08));
    }
  }
  return m.geo();
}
function rockGeo(seed, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail),
    p = g.attributes.position,
    r = rng(seed),
    o = r() * 50;
  const planes = [];
  for (let i = 0; i < 7; i++) {
    const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    planes.push([v, 0.72 + r() * 0.25]);
  }
  const v = new THREE.Vector3(),
    wear = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [n, d] of planes) {
      const e = v.dot(n) - d;
      // close to the plane on either side: this vertex sits on or beside the rim of a cut face
      wear[i] = Math.max(wear[i], 1 - Math.min(1, Math.abs(e) / 0.055));
      if (e > 0) v.addScaledVector(n, -e);
    }
    const f = 1 + (fbm(v.x * 2.2 + o, v.z * 2.2 + v.y * 1.7, 4) - 0.5) * 0.55;
    v.multiplyScalar(f);
    v.y *= 0.68;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  /* soften the facets: blend each face normal with the average at that point */
  {
    const nn = g.attributes.normal,
      sum = new Map(),
      key = (i) => p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3),
      a = new THREE.Vector3(),
      b = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const k = key(i);
      if (!sum.has(k)) sum.set(k, new THREE.Vector3());
      sum.get(k).add(a.fromBufferAttribute(nn, i));
    }
    for (let i = 0; i < p.count; i++) {
      b.copy(sum.get(key(i))).normalize();
      a.fromBufferAttribute(nn, i).lerp(b, 0.65).normalize();
      nn.setXYZ(i, a.x, a.y, a.z);
    }
  }
  const uv = g.attributes.uv,
    n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i));
    if (ay > ax && ay > az) uv.setXY(i, p.getX(i) * 0.6, p.getZ(i) * 0.6);
    else if (ax > az) uv.setXY(i, p.getZ(i) * 0.6, p.getY(i) * 0.6);
    else uv.setXY(i, p.getX(i) * 0.6, p.getY(i) * 0.6);
  }
  g.setAttribute('aWear', new THREE.BufferAttribute(wear, 1));
  return g;
}

export { geoFrom, spruceGeo, trunkGeo, Mesher, col, grassGeo, flowerGeo, rockGeo };
