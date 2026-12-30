/* Things that move on their own: deer, birds, fireflies and jumping fish. */
import * as THREE from 'three';
import { rng, clamp } from '../core/helpers.js';
import { scene, uTime } from '../core/renderer.js';
import { Builder } from '../render/builder.js';
import { H, CABIN, shoreDist, slopeAt, onCliff } from './land.js';

const r = rng(2024);
const deer = [],
  birds = [],
  fish = { t: 4, jump: null };
let fireflies, fishMesh, ripple;
const fireflyGlow = { value: 0 };

/* ---------- deer ---------- */
/*
 * A smooth tube through [x, y, radius] points in the upright plane, `flat` times as wide as it is
 * deep. Legs, body, neck and head are each one of these, so there are no visible joints.
 */
function loft(points, flat, paint, radial = 14) {
  const spine = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const rows = (points.length - 1) * 5,
    pos = [],
    idx = [];
  for (let i = 0; i <= rows; i++) {
    const k = i / rows,
      p = spine.getPoint(k),
      t = spine.getTangent(k),
      f = k * (points.length - 1),
      j = Math.min(points.length - 2, f | 0),
      rad = THREE.MathUtils.lerp(points[j][2], points[j + 1][2], f - j);
    for (let n = 0; n <= radial; n++) {
      const a = (n / radial) * Math.PI * 2,
        up = Math.cos(a) * rad;
      pos.push(p.x - t.y * up, p.y + t.x * up, Math.sin(a) * rad * flat);
    }
  }
  for (let i = 0; i < rows; i++)
    for (let n = 0; n < radial; n++) {
      const c = i * (radial + 1) + n,
        d = c + radial + 1;
      idx.push(c, c + 1, d, d, c + 1, d + 1);
    }
  // close both ends
  for (const [row, at, flip] of [
    [0, spine.getPoint(0), false],
    [rows, spine.getPoint(1), true],
  ]) {
    const centre = pos.length / 3;
    pos.push(at.x, at.y, 0);
    for (let n = 0; n < radial; n++) {
      const c = row * (radial + 1) + n;
      if (flip) idx.push(centre, c, c + 1);
      else idx.push(centre, c + 1, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nor = g.attributes.normal,
    col = [];
  for (let i = 0; i < nor.count; i++) {
    const c = paint(pos[i * 3], pos[i * 3 + 1], nor.getY(i));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function deerModel(antlers) {
  const hide = new THREE.Color(0xa8713f),
    back = new THREE.Color(0x7d5230),
    pale = new THREE.Color(0xdcc7a0),
    nose = new THREE.Color(0x241710),
    mix = new THREE.Color();
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const dark = mat(0x1c120c),
    fur = mat(0x9a6638),
    inner = mat(0xd8bc98),
    white = mat(0xe8dcc4),
    horn = mat(0xc2ac84);
  const shade = (down) => mix.copy(hide).lerp(back, THREE.MathUtils.clamp(down, 0, 1));
  const belly = (x, y, ny) => (ny < 0 ? shade(0).lerp(pale, Math.min(1, -ny * 1.5)) : shade(ny));
  const ball = (rad) => new THREE.SphereGeometry(rad, 14, 10);
  const add = (parent, geo, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /* faces local +x */
  const root = new THREE.Group();
  add(
    root,
    loft(
      [
        [-0.58, 1.02, 0.02],
        [-0.5, 1.0, 0.17],
        [-0.32, 0.98, 0.245],
        [-0.06, 0.94, 0.215],
        [0.2, 0.95, 0.255],
        [0.4, 0.98, 0.21],
        [0.54, 1.05, 0.08],
      ],
      0.78,
      (x, y, ny) => (x < -0.45 && ny < 0.5 ? pale : belly(x, y, ny)),
    ),
    coat,
  );
  const tail = add(root, ball(0.06), white, -0.57, 1.05, 0);
  tail.scale.set(0.7, 1.5, 0.9);
  tail.rotation.z = -0.5;

  const legs = [];
  for (const [x, z] of [
    [0.34, 0.12],
    [0.34, -0.12],
    [-0.34, 0.13],
    [-0.34, -0.13],
  ]) {
    const points =
      x > 0
        ? [
            [0, 0.09, 0.09],
            [0.01, -0.12, 0.068],
            [0.02, -0.3, 0.038],
            [0, -0.43, 0.032],
            [0, -0.62, 0.022],
            [0.012, -0.82, 0.023],
          ]
        : [
            [0.02, 0.1, 0.12],
            [-0.01, -0.1, 0.095],
            [-0.09, -0.28, 0.05],
            [-0.11, -0.43, 0.034],
            [-0.055, -0.62, 0.022],
            [-0.03, -0.82, 0.023],
          ];
    const leg = new THREE.Group();
    leg.position.set(x, 0.87, z);
    add(
      leg,
      loft(points, 0.85, (px, py) => mix.copy(hide).lerp(back, py < -0.45 ? 0.8 : 0), 10),
      coat,
    );
    add(leg, new THREE.CylinderGeometry(0.025, 0.04, 0.07, 10), dark, points[5][0] + 0.008, -0.835, 0);
    root.add(leg);
    legs.push(leg);
  }

  const neck = new THREE.Group();
  neck.position.set(0.38, 1.02, 0);
  add(
    neck,
    loft(
      [
        [-0.06, -0.05, 0.15],
        [0.08, 0.12, 0.105],
        [0.18, 0.3, 0.072],
        [0.23, 0.44, 0.082],
        [0.32, 0.475, 0.098],
        [0.42, 0.43, 0.062],
        [0.52, 0.39, 0.045],
        [0.555, 0.38, 0.022],
      ],
      0.82,
      (x, y, ny) => (x > 0.5 ? nose : x > 0.4 || ny < -0.6 ? pale : shade(ny * 0.6)),
    ),
    coat,
  );
  for (const s of [-1, 1]) {
    add(neck, ball(0.019), dark, 0.355, 0.495, s * 0.072);
    const ear = add(neck, ball(0.085), fur, 0.21, 0.575, s * 0.115);
    ear.scale.set(0.35, 1.15, 0.5);
    ear.rotation.set(s * 0.75, 0, 0.25);
    const lining = add(neck, ball(0.06), inner, 0.232, 0.578, s * 0.12);
    lining.scale.set(0.2, 1.15, 0.42);
    lining.rotation.copy(ear.rotation);
    if (!antlers) continue;
    const beam = [
      [0.27, 0.54, s * 0.045],
      [0.22, 0.72, s * 0.14],
      [0.25, 0.88, s * 0.2],
      [0.37, 0.98, s * 0.18],
    ];
    const tines = [
      [beam[1], [0.35, 0.8, s * 0.15]],
      [beam[2], [0.17, 1.05, s * 0.23]],
    ];
    for (const [p, q] of [...beam.slice(1).map((q, i) => [beam[i], q]), ...tines]) {
      const a = new THREE.Vector3(...p),
        c = new THREE.Vector3(...q),
        d = c.clone().sub(a);
      const g = new THREE.CylinderGeometry(0.011, 0.019, d.length() + 0.012, 7);
      const tine = add(neck, g, horn, (a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2);
      tine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
  }
  root.add(neck);
  return { root, legs, neck };
}

const deerGround = (x, z) =>
  Math.abs(x) < 95 &&
  z > -95 &&
  z < 90 &&
  !onCliff(x, z) &&
  shoreDist(x, z) > 1.6 &&
  H(x, z) > 0.4 &&
  slopeAt(x, z) < 0.6 &&
  Math.hypot(x - CABIN.x, z - CABIN.z) > 9;

function buildDeer() {
  [
    [-38, 33, true],
    [-44, 29, false],
    [38, 38, false],
    [52, 24, true],
    [-52, -30, false],
  ].forEach(([x, z, antlers]) => {
    const d = deerModel(antlers);
    Object.assign(d, { x, z, yaw: r() * 6, speed: 0, mode: 'graze', t: r() * 6, tx: x, tz: z, home: [x, z], step: 0, down: 1 });
    d.root.scale.setScalar(antlers ? 1.05 : 0.93);
    scene.add(d.root);
    deer.push(d);
  });
}

function updateDeer(dt, px, pz) {
  for (const d of deer) {
    const away = Math.hypot(d.x - px, d.z - pz);
    d.root.visible = away < 120;
    if (d.dead) {
      // roll onto its side and stay there until looted
      d.root.rotation.x += (1.45 - d.root.rotation.x) * Math.min(1, dt * 6);
      d.root.visible = away < 120 && !!d.loot;
      continue;
    }
    d.t -= dt;
    if (away < 11 && d.mode !== 'flee') {
      d.mode = 'flee';
      d.t = 3 + r() * 2;
    } else if (d.t < 0) {
      d.mode = d.mode === 'graze' ? 'walk' : 'graze';
      d.t = 4 + r() * 8;
      for (let k = 0; k < 8; k++) {
        const x = d.home[0] + (r() - 0.5) * 30,
          z = d.home[1] + (r() - 0.5) * 30;
        if (deerGround(x, z)) {
          d.tx = x;
          d.tz = z;
          break;
        }
      }
    }
    let want = d.yaw,
      speed = 0;
    if (d.mode === 'flee') {
      want = Math.atan2(-(d.z - pz), d.x - px);
      speed = 6.5;
    } else if (d.mode === 'walk' && Math.hypot(d.tx - d.x, d.tz - d.z) > 1) {
      want = Math.atan2(-(d.tz - d.z), d.tx - d.x);
      speed = 1.1;
    }
    d.speed += (speed - d.speed) * Math.min(1, dt * 3);
    if (d.speed > 0.05) {
      // try the wanted heading first, then veer to either side of it
      for (const bend of [0, 0.7, -0.7, 1.5, -1.5, 2.6]) {
        const a = want + bend;
        if (!deerGround(d.x + Math.cos(a) * 2, d.z - Math.sin(a) * 2)) continue;
        const turn = Math.atan2(Math.sin(a - d.yaw), Math.cos(a - d.yaw));
        d.yaw += clamp(turn, -dt * 3.5, dt * 3.5);
        break;
      }
      const nx = d.x + Math.cos(d.yaw) * d.speed * dt,
        nz = d.z - Math.sin(d.yaw) * d.speed * dt;
      if (deerGround(nx, nz)) {
        d.x = nx;
        d.z = nz;
      } else d.yaw += dt * 3;
      if (away > 30 && d.mode === 'flee') d.home = [d.x, d.z];
    }
    d.step += d.speed * dt * 3.2;
    const gallop = d.speed > 3;
    d.legs.forEach((leg, i) => {
      const phase = gallop ? (i < 2 ? 0 : Math.PI * 0.8) + (i % 2) * 0.35 : [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5][i];
      leg.rotation.z = Math.sin(d.step * (gallop ? 0.75 : 1) + phase) * Math.min(gallop ? 0.75 : 0.42, d.speed * 0.4);
    });
    d.down += ((d.mode === 'graze' && d.speed < 0.2 ? 1 : 0) - d.down) * Math.min(1, dt * 2);
    d.neck.rotation.z = -d.down * 1.85 + Math.sin(d.step * 2) * 0.03 + (d.down > 0.9 ? Math.sin(d.t * 5) * 0.04 : 0);
    const c = Math.cos(d.yaw),
      s = -Math.sin(d.yaw);
    const front = H(d.x + c * 0.45, d.z + s * 0.45),
      back = H(d.x - c * 0.45, d.z - s * 0.45);
    d.root.position.set(d.x, (front + back) / 2 + (gallop ? Math.abs(Math.sin(d.step * 0.75)) * 0.18 : 0), d.z);
    d.root.rotation.set(0, d.yaw, Math.atan2(front - back, 0.9), 'YXZ');
  }
}

/* ---------- birds ---------- */
function buildBirds() {
  const mat = new THREE.MeshBasicMaterial({ color: 0x14161c, side: THREE.DoubleSide, fog: false });
  const wing = (s) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0.22, 0, 0, -0.18, 0, 0, -0.14, 0, s * 0.85], 3));
    return new THREE.Mesh(g, mat);
  };
  for (const [cx, cy, cz, radius, count, speed] of [
    [6, 34, -45, 34, 7, 0.16],
    [-60, 62, -150, 55, 5, -0.09],
  ])
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group(),
        l = wing(1),
        rr = wing(-1);
      g.add(l, rr);
      scene.add(g);
      birds.push({ g, l, r: rr, cx, cy, cz, radius: radius + r() * 9, a: i * 0.17 + r() * 0.2, speed, phase: r() * 6, h: r() * 4 });
    }
}

function updateBirds(t, day) {
  for (const b of birds) {
    b.g.visible = day > 0.25;
    const a = b.a + t * b.speed,
      dir = Math.sign(b.speed);
    b.g.position.set(b.cx + Math.cos(a) * b.radius, b.cy + b.h + Math.sin(t * 0.5 + b.phase) * 1.5, b.cz + Math.sin(a) * b.radius * 0.7);
    b.g.rotation.y = Math.atan2(-Math.cos(a) * 0.7 * dir, -Math.sin(a) * dir);
    const glide = Math.sin(t * 0.7 + b.phase) > 0.5 ? 0.25 : 1;
    const flap = Math.sin(t * 9 + b.phase) * 0.6 * glide;
    b.l.rotation.x = -flap;
    b.r.rotation.x = flap;
  }
}

/* ---------- fireflies ---------- */
function buildFireflies() {
  const pos = [],
    seed = [];
  for (let k = 0; k < 4000 && seed.length < 220; k++) {
    const x = -60 + r() * 120,
      z = -55 + r() * 110,
      d = shoreDist(x, z);
    if (d < 0 || d > 14 || onCliff(x, z)) continue;
    pos.push(x, H(x, z) + 0.3 + r() * 1.3, z);
    seed.push(r() * 6.28);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  fireflies = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime, uOn: fireflyGlow },
      vertexShader: `attribute float seed; uniform float uTime; varying float vA;
        void main(){ vec3 p=position+vec3(sin(uTime*0.5+seed*3.0)*0.7, sin(uTime*0.9+seed)*0.3, cos(uTime*0.4+seed*2.0)*0.7);
        vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(70.0/-mv.z,1.0,7.0);
        vA=pow(max(sin(uTime*1.7+seed*5.0),0.0),3.0); }`,
      fragmentShader: `uniform float uOn; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0;
        gl_FragColor=vec4(vec3(2.6,3.0,0.7), max(1.0-d,0.0)*vA*uOn); }`,
    }),
  );
  fireflies.frustumCulled = false;
  scene.add(fireflies);
}

/* ---------- fish ---------- */
function buildFish() {
  const b = new Builder(),
    scales = new THREE.MeshStandardMaterial({ color: 0x8c9aa0, metalness: 0.7, roughness: 0.3 });
  b.add(new THREE.SphereGeometry(0.1, 14, 10), scales, 0, 0, 0, 0, 0, 0, 2.2, 0.85, 0.55);
  b.add(new THREE.ConeGeometry(0.085, 0.14, 4), scales, -0.26, 0, 0, 0, 0, -Math.PI / 2, 1, 1, 0.2);
  b.add(new THREE.ConeGeometry(0.04, 0.09, 4), scales, 0, 0.09, 0, 0, 0, 0.4, 1, 1, 0.2);
  fishMesh = b.build(false, false);
  ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1, 40),
    new THREE.MeshBasicMaterial({ color: 0xcfdbe0, transparent: true, depthWrite: false, opacity: 0 }),
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.015;
  fishMesh.visible = ripple.visible = false;
  scene.add(fishMesh, ripple);
}

function updateFish(dt, splash) {
  if (!fish.jump) {
    fish.t -= dt;
    if (fish.t > 0) return;
    fish.t = 3 + r() * 7;
    for (let k = 0; k < 20; k++) {
      const x = -14 + r() * 36,
        z = -55 + r() * 60;
      if (H(x, z) > -0.9) continue;
      fish.jump = { x, z, a: r() * 6.28, t: 0 };
      splash(x, z);
      break;
    }
    return;
  }
  const j = fish.jump;
  j.t += dt;
  const k = j.t / 0.8;
  fishMesh.visible = k < 1;
  if (k < 1) {
    fishMesh.position.set(j.x + Math.cos(j.a) * k * 1.1, Math.sin(k * Math.PI) * 0.7 - 0.08, j.z - Math.sin(j.a) * k * 1.1);
    fishMesh.rotation.set(0, j.a, (0.5 - k) * 2.2, 'YXZ');
  }
  ripple.visible = true;
  ripple.position.x = j.x + (k > 1 ? Math.cos(j.a) * 1.1 : 0);
  ripple.position.z = j.z - (k > 1 ? Math.sin(j.a) * 1.1 : 0);
  const spread = k < 1 ? k : k - 1;
  ripple.scale.setScalar(0.15 + spread * 0.9);
  ripple.material.opacity = Math.max(0, 0.5 * (1 - spread));
  if (j.t > 1.6) {
    fish.jump = null;
    ripple.visible = false;
  }
}

export function buildWildlife() {
  buildDeer();
  buildBirds();
  buildFireflies();
  buildFish();
}

export function updateWildlife(dt, t, px, pz, day, splash) {
  updateDeer(dt, px, pz);
  updateBirds(t, day);
  fireflyGlow.value = 1 - day;
  fireflies.visible = day < 0.9;
  updateFish(dt, splash);
}

export { deer };
