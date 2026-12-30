/* Mutable state shared between modules (ES module bindings cannot be reassigned from outside). */
export const G = {
  S: null, // the saved game
  mode: 'scenic',
  modalOpen: false,
  tool: 'axe',
  doorOpen: false,
  doorA: 0,
  truckState: 'away',
  truckS: 0,
  truckTimer: 0,
  swing: 0,
  swingHit: false,
  toastT: 0,
  idle: 99,
  orbitYaw: 0,
  orbitPitch: 0,
  wantShot: false,
  uiHidden: false,
  placing: null,
  ghost: null,
  ghostRot: 0,
  fishing: null,
};
