/* Rosa's weekly run: the truck drives up, she climbs down, you trade, she leaves. */
import { G } from '../core/G.js';
import { truck, wheels, roadLen, placeTruck, setCargo } from '../world/truck.js';
import { rosa, placeRosa } from '../world/rosa.js';
import { player, save } from './state.js';
import { sfx } from './audio.js';
import { toast } from './ui.js';
import { near } from '../physics/collision.js';

let engineTimer = 0;

/* she waits on whichever side of the cab faces the lake and the cabin path */
function stepDown() {
  truck.updateMatrixWorld();
  const c = Math.cos(truck.rotation.y),
    s = Math.sin(truck.rotation.y);
  const side = c > 0 ? 1 : -1;
  const x = truck.position.x + 1.7 * c + side * 1.85 * s,
    z = truck.position.z - 1.7 * s + side * 1.85 * c;
  placeRosa(x, z, truck.rotation.y + (side > 0 ? 0 : Math.PI));
}

export function leaveTruck() {
  if (G.truckState !== 'wait') return;
  G.truckState = 'leave';
  rosa.visible = false;
  G.S.week++;
  G.S.flags.loaded = false;
  G.S.flags.truckDay = (G.S.flags.truckDay || 1) + 7;
  toast('The truck pulls away. Next pickup on day ' + G.S.flags.truckDay + '.');
  sfx('horn');
  save();
}

export function updateDelivery(dt) {
  const S = G.S;
  if (G.truckState !== 'away' || G.mode !== 'play') return drive(dt);
  if (S.flags.truckDay === undefined) S.flags.truckDay = 1;
  if (S.day > S.flags.truckDay && S.hour > 18) {
    S.flags.truckDay += 7;
    S.flags.loaded = false;
    S.week++;
    toast('You missed the pickup.');
  }
  if (S.day >= S.flags.truckDay && S.hour >= (S.day === 1 ? 17.9 : 8)) {
    G.truckState = 'arrive';
    G.truckS = 0;
    truck.visible = true;
    setCargo(S.flags.loaded ? 18 : 0);
    placeTruck(0);
    toast("A horn down the road: Rosa's truck is coming.", 5);
    sfx('horn');
  }
}

function drive(dt) {
  if (G.truckState === 'away') return;
  const stop = roadLen - 0.5;
  if (G.truckState === 'arrive') {
    const v = Math.min(11, 1 + (stop - G.truckS) * 0.45);
    G.truckS += v * dt;
    placeTruck(G.truckS);
    for (const w of wheels) w.rotation.z -= (v * dt) / 0.54;
    if (G.truckS >= stop - 0.3) {
      G.truckState = 'wait';
      G.truckTimer = 0;
      stepDown();
      toast('Rosa is waiting by the timber pile.', 5);
    }
  } else if (G.truckState === 'wait') {
    G.truckTimer += dt;
    if (G.truckTimer > 420 && !G.modalOpen && !near(truck.position.x, truck.position.z, 12)) leaveTruck();
  } else {
    G.truckTimer += dt;
    G.truckS -= Math.min(8, 1 + (stop - G.truckS) * 0.8) * dt;
    placeTruck(G.truckS);
    for (const w of wheels) w.rotation.z += (8 * dt) / 0.54;
    if (G.truckS <= 2) {
      G.truckState = 'away';
      truck.visible = false;
    }
  }
  if (G.truckState === 'arrive' || G.truckState === 'leave') {
    engineTimer -= dt;
    if (engineTimer < 0 && Math.hypot(player.x - truck.position.x, player.z - truck.position.z) < 60) {
      engineTimer = 0.09;
      sfx('engine');
    }
  }
}
