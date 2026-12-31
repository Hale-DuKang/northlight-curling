// The laws of the game that sit on top of the physics: the five-rock
// free-guard-zone rule, hammer succession and the extra end. Kept apart
// from scoring so each file keeps one clear job.

import { MATCH, SHEET, STONE_RADIUS } from './config.js';
import { distanceToButton } from './scoring.js';

// The free guard zone: between the hog line and the tee line, outside the
// house. Guards live here; stones in the house itself are never protected.
export function inFreeGuardZone(stone) {
  return !stone.out
    && stone.x > SHEET.hogLineX
    && stone.x < SHEET.houseX
    && distanceToButton(stone) > SHEET.houseRadii[0] + STONE_RADIUS;
}

// Snapshot the opponent guards the five-rock rule protects right now: until
// four stones have been delivered in the end, an opponent stone in the free
// guard zone may not be removed from play.
export function snapshotProtectedGuards(stones, throwingTeam, stonesDelivered) {
  if (stonesDelivered >= MATCH.freeGuardStones) return [];
  return stones
    .filter((stone) => stone.team !== throwingTeam && inFreeGuardZone(stone))
    .map((stone) => ({ stone, x: stone.x, y: stone.y, angle: stone.angle }));
}

// After the shot settles: if a protected guard was knocked out of play, the
// rule replaces it where it lay and removes the delivered stone instead.
// Returns true when the rule had to step in, so the HUD can say so.
export function enforceFreeGuardRule(protectedGuards, deliveredStone) {
  let enforced = false;
  for (const guard of protectedGuards) {
    const removed = guard.stone.out
      || guard.stone.x - STONE_RADIUS > SHEET.backLineX
      || guard.stone.y < SHEET.top + 6
      || guard.stone.y > SHEET.bottom - 6;
    if (removed) {
      guard.stone.x = guard.x;
      guard.stone.y = guard.y;
      guard.stone.angle = guard.angle;
      guard.stone.vx = 0;
      guard.stone.vy = 0;
      guard.stone.moving = false;
      guard.stone.out = false;
      enforced = true;
    }
  }
  if (enforced && deliveredStone) {
    deliveredStone.out = true;
    deliveredStone.moving = false;
    deliveredStone.vx = 0;
    deliveredStone.vy = 0;
  }
  return enforced;
}

// Hammer passes to the team scored against; a blank end keeps it where it is.
export function nextHammer(currentHammer, endResult) {
  return endResult.team === null ? currentHammer : 1 - endResult.team;
}

// Level scores after the last scheduled end go to an extra end, hammer and
// all, exactly as a championship final would.
export function needsExtraEnd(end, scheduledEnds, scores) {
  return end >= scheduledEnds && scores[0] === scores[1];
}
