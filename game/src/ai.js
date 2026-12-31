// The AI skip. It reads the house the way a curler does — who is lying shot,
// where the guards sit, how many stones are left — then picks a call (draw,
// guard, freeze or takeout) and solves aim, weight and handle for it by
// running the real physics on ghost stones. Difficulty is honest error added
// to a sensible plan, never a different plan.

import { PHYSICS, SHEET, releaseSpeed } from './config.js';
import { predictPath } from './physics.js';
import { countingStones, distanceToButton } from './scoring.js';

// Search aim/weight/handle combinations for the shot whose predicted resting
// place is closest to (targetX, targetY). Coarse-to-fine so it stays fast.
export function solveDraw(targetX, targetY) {
  let best = null;
  const search = (angles, weights, spins) => {
    for (const angle of angles) {
      for (const weight of weights) {
        for (const spin of spins) {
          const rest = predictPath(angle, releaseSpeed(weight), spin);
          const error = Math.hypot(rest.restX - targetX, rest.restY - targetY);
          if (!best || error < best.error) best = { angle, weight, spin, error };
        }
      }
    }
  };
  const range = (from, to, step) => {
    const values = [];
    for (let v = from; v <= to + 1e-9; v += step) values.push(v);
    return values;
  };
  search(range(-0.09, 0.09, 0.03), range(0.18, 0.72, 0.09), [-0.7, 0, 0.7]);
  search(
    range(best.angle - 0.02, best.angle + 0.02, 0.008),
    range(Math.max(0.05, best.weight - 0.07), Math.min(0.95, best.weight + 0.07), 0.025),
    [best.spin - 0.35, best.spin, best.spin + 0.35].map((s) => Math.max(-1, Math.min(1, s))),
  );
  return best;
}

// A takeout is aimed through the target stone with firm weight; the handle
// bends the line around any guard in the way.
export function solveTakeout(target) {
  const dx = target.x - SHEET.hackX;
  const dy = target.y - SHEET.centerY;
  const direct = Math.atan2(dy, dx);
  let best = null;
  for (const spin of [-0.85, -0.45, 0, 0.45, 0.85]) {
    for (const weight of [0.72, 0.82, 0.92]) {
      for (let offset = -0.05; offset <= 0.05; offset += 0.01) {
        const angle = direct + offset;
        // Score the ghost by how close its path passes to the target centre.
        const path = predictPath(angle, releaseSpeed(weight), spin);
        let closest = Infinity;
        for (const point of path.points) {
          closest = Math.min(closest, Math.hypot(point.x - target.x, point.y - target.y));
        }
        if (!best || closest < best.error) best = { angle, weight, spin, error: closest };
      }
    }
  }
  return best;
}

// The player's skip calls: pick DRAW, GUARD, FREEZE or TAKEOUT and the same
// solver the AI uses dials in aim, weight and handle for that plan against
// the stones actually lying. No execution error — the player still has to
// release it, sweep it, and live with any fine-tuning they do afterwards.
export function planPlayerCall(callId, stones, playerTeam = 0) {
  const ranked = countingStones(stones);
  const opponentBest = ranked.find((entry) => entry.stone.team !== playerTeam);
  const ownBest = ranked.find((entry) => entry.stone.team === playerTeam);
  switch (callId) {
    case 'guard': {
      // Cover your shot stone; with nothing counting, a centre guard.
      const coverY = ownBest ? ownBest.stone.y : SHEET.centerY;
      const guardX = ownBest ? Math.max(SHEET.hogLineX + 40, ownBest.stone.x - 150)
        : SHEET.houseX - 196;
      return { ...solveDraw(guardX, coverY), call: 'GUARD' };
    }
    case 'freeze':
      if (opponentBest) {
        return {
          ...solveDraw(opponentBest.stone.x - 30, opponentBest.stone.y),
          call: 'FREEZE',
        };
      }
      return { ...solveDraw(SHEET.houseX + 6, SHEET.centerY), call: 'DRAW' };
    case 'takeout':
      if (opponentBest) {
        return { ...solveTakeout(opponentBest.stone), call: 'TAKEOUT' };
      }
      // Nothing to remove: firm weight through the house to clear it out.
      return { angle: 0, weight: 0.9, spin: 0, error: 0, call: 'PEEL' };
    case 'draw':
    default: {
      // Draw to shot, favouring the open side of the button.
      const side = opponentBest && opponentBest.stone.y < SHEET.centerY ? 24 : -24;
      return { ...solveDraw(SHEET.houseX + 4, SHEET.centerY + side), call: 'DRAW' };
    }
  }
}

function gaussian(random) {
  // Box-Muller, so AI error clusters near the plan like a human's does.
  const u = Math.max(1e-9, random());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

// Choose the AI's shot. Returns { angle, weight, spin, call } where call is
// the skip's shouted plan, shown on screen so the player can read the end.
export function chooseAiShot(state, difficulty, random = Math.random) {
  const { stones, aiTeam, stonesLeft, hasHammer } = state;
  const ranked = countingStones(stones);
  const opponentBest = ranked.find((entry) => entry.stone.team !== aiTeam);
  const aiBest = ranked.find((entry) => entry.stone.team === aiTeam);
  const lyingShot = ranked.length > 0 && ranked[0].stone.team === aiTeam;
  const lastStone = stonesLeft === 1;

  let plan;
  if (opponentBest && !lyingShot && (lastStone || ranked.length >= 2 || random() < 0.72)) {
    // Behind in the house: remove their shot stone.
    plan = { ...solveTakeout(opponentBest.stone), call: 'TAKEOUT' };
  } else if (lyingShot && aiBest && distanceToButton(aiBest.stone) < 46 && !lastStone && random() < 0.62) {
    // Sitting pretty: hide behind a centre guard and make them come to us.
    const guardY = SHEET.centerY + (aiBest.stone.y >= SHEET.centerY ? 34 : -34);
    plan = { ...solveDraw(SHEET.houseX - 196, guardY), call: 'GUARD' };
  } else if (opponentBest && lyingShot && random() < 0.4) {
    // Freeze onto their stone to lock the point in.
    plan = { ...solveDraw(opponentBest.stone.x - 30, opponentBest.stone.y), call: 'FREEZE' };
  } else {
    // Draw for shot, favouring the side the hammer can defend; with hammer
    // and the last stone, simply out-draw whatever is lying.
    const side = hasHammer ? 26 : -30;
    const targetY = SHEET.centerY + (random() < 0.5 ? side : -side) * random();
    plan = { ...solveDraw(SHEET.houseX + 6, targetY), call: hasHammer && lastStone ? 'DRAW FOR THE WIN' : 'DRAW' };
  }

  // Honest execution error, scaled by difficulty.
  plan.angle += gaussian(random) * difficulty.aimError;
  plan.weight += gaussian(random) * difficulty.weightError
    / (PHYSICS.maxWeight - PHYSICS.minWeight);
  plan.weight = Math.max(0.06, Math.min(0.98, plan.weight));
  plan.angle = Math.max(-PHYSICS.maxAimAngle, Math.min(PHYSICS.maxAimAngle, plan.angle));
  return plan;
}
