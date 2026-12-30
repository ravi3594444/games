/*
 * One fixed timestep for all physics, so jumps, arrows, knockback and falling trees behave the same
 * at 30 and at 144 frames a second. Drawing interpolates between the last two steps (`alpha`).
 */
export const STEP = 1 / 60;
let acc = 0;

export function fixedSteps(dt, step) {
  acc += dt;
  let n = 0;
  // the small margin stops a steady 60 Hz display from alternating between 0 and 2 steps
  while (acc >= STEP - 0.0005 && n < 5) {
    step(STEP);
    acc -= STEP;
    n++;
  }
  if (n === 5) acc = 0; // after a long hitch, drop the time instead of spiralling
  return Math.min(1, Math.max(0, acc / STEP));
}
