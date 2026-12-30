/* A felled tree tipping over about its foot. What happens on landing is up to the caller. */
export const falling = [];
let impact = () => {},
  gone = () => {};

export function onTreeFall(handlers) {
  impact = handlers.impact;
  gone = handlers.gone;
}

export function startFall(f) {
  falling.push(Object.assign(f, { a: 0, prev: 0, v: 0.12, rest: 0, hit: false, settled: false }));
}

export function stepFalls(h) {
  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i];
    f.prev = f.a;
    if (!f.settled) {
      f.v += h * (0.25 + Math.sin(f.a) * 1.8);
      f.a += f.v * h;
      // `end` is where the crown meets the ground, which depends on the slope
      if (f.a >= f.end && f.v > 0) {
        f.a = f.end;
        if (!f.hit) impact(f);
        f.hit = true;
        // springy boughs throw it back up a little, less each time
        if (f.v > 0.35) f.v *= -0.24;
        else f.settled = true;
      }
    } else {
      f.rest += h;
      if (f.rest > 0.9) {
        gone(f);
        falling.splice(i, 1);
      }
    }
  }
}

export function syncFalls(alpha) {
  for (const f of falling) f.g.quaternion.setFromAxisAngle(f.axis, -(f.prev + (f.a - f.prev) * alpha));
}
