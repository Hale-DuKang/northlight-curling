// End scoring, the way the sport counts it: only the team with the stone
// closest to the button scores, one point for each of its stones that lies
// closer than the opponent's best. Stones must be touching the house to count.

import { SHEET, STONE_RADIUS } from './config.js';

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.houseX, stone.y - SHEET.centerY);
}

export function inHouse(stone) {
  return !stone.out
    && distanceToButton(stone) <= SHEET.houseRadii[0] + STONE_RADIUS;
}

// Ranked counting stones, closest first, each tagged with its distance.
export function countingStones(stones) {
  return stones
    .filter(inHouse)
    .map((stone) => ({ stone, dist: distanceToButton(stone) }))
    .sort((a, b) => a.dist - b.dist);
}

// { team: 0|1|null, points, counting: [stones that score] }
export function scoreEnd(stones) {
  const ranked = countingStones(stones);
  if (ranked.length === 0) return { team: null, points: 0, counting: [] };
  const winner = ranked[0].stone.team;
  const counting = [];
  for (const entry of ranked) {
    if (entry.stone.team !== winner) break;
    counting.push(entry.stone);
  }
  return { team: winner, points: counting.length, counting };
}

// Who is lying shot right now, for the HUD and the AI's decisions.
export function shotStone(stones) {
  const ranked = countingStones(stones);
  return ranked.length ? ranked[0].stone : null;
}
