// Stone physics: sliding, curling, sweeping and stone-on-stone collisions.
// A stone is a plain object { x, y, vx, vy, spin, team, moving, out, angle }.
// spin is -1..1: negative turns the stone toward the top boards as it slows,
// positive toward the bottom boards, exactly the choice a curler makes with
// the handle at release.

import { PHYSICS, SHEET, STONE_RADIUS } from './config.js';

export function makeStone(team, x = SHEET.hackX, y = SHEET.centerY) {
  return {
    team, x, y, vx: 0, vy: 0, spin: 0, angle: 0,
    moving: false, out: false, thrown: false, touched: false,
    trail: [],
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One fixed physics step. `sweeping` is true while the brush is down in front
// of the moving stone: it melts a film of water, so friction drops and the
// curl straightens — the two things sweeping really does.
export function stepStone(stone, dt, sweeping) {
  if (!stone.moving) return;
  const speed = stoneSpeed(stone);
  if (speed <= PHYSICS.stopSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
    return;
  }
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;

  // Curl grows as the stone slows: early on it runs true, late it bends.
  const lateFactor = Math.max(0, Math.min(1, 1.15 - speed / 420));
  const curl = stone.spin * PHYSICS.curlAccel * lateFactor
    * (sweeping ? PHYSICS.sweptCurl : 1);
  // Lateral direction, perpendicular to travel.
  stone.vx += -uy * curl * dt;
  stone.vy += ux * curl * dt;

  // Friction opposes travel and never reverses the stone.
  const friction = PHYSICS.friction * (sweeping ? PHYSICS.sweptFriction : 1);
  const newSpeed = Math.max(0, speed - friction * dt);
  const scale = speed > 0 ? newSpeed / speed : 0;
  stone.vx *= scale;
  stone.vy *= scale;

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 1.6 + dt * 0.25;

  if (newSpeed <= PHYSICS.stopSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
  }
}

// Elastic collision between equal-mass granite stones: exchange the velocity
// component along the line of centres, keep the tangential part, and separate
// any overlap so stones never interpenetrate. Returns impact strength 0..1
// for sound and ice-chip particles, or 0 when nothing hit.
export function collideStones(a, b) {
  if (a.out || b.out) return 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = STONE_RADIUS * 2;
  if (dist === 0 || dist >= minDist) return 0;
  const nx = dx / dist;
  const ny = dy / dist;

  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;

  const aNormal = a.vx * nx + a.vy * ny;
  const bNormal = b.vx * nx + b.vy * ny;
  const closing = aNormal - bNormal;
  if (closing <= 0) return 0;

  const impulse = ((1 + PHYSICS.restitution) / 2) * closing;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.touched = true; b.touched = true;
  if (stoneSpeed(a) > PHYSICS.stopSpeed) a.moving = true;
  if (stoneSpeed(b) > PHYSICS.stopSpeed) b.moving = true;
  // A struck stone picks up a whisper of the thrower's turn.
  b.spin += a.spin * 0.18;
  return Math.min(1, closing / 320);
}

// Advance every stone, resolving collisions in substeps so a firm takeout
// cannot tunnel through a guard. `onImpact(strength, x, y)` is optional.
export function stepWorld(stones, dt, sweeping, onImpact) {
  const substeps = 4;
  const step = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    for (const stone of stones) {
      if (stone.moving) stepStone(stone, step, sweeping && stone.isLive);
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const hit = collideStones(stones[i], stones[j]);
        if (hit > 0 && onImpact) {
          onImpact(hit, (stones[i].x + stones[j].x) / 2, (stones[i].y + stones[j].y) / 2);
        }
      }
    }
  }
}

// A stone is out when it leaves the sheet sideways, finishes fully past the
// back line, or stops short of the hog line without touching another stone.
export function markOutOfPlay(stones) {
  for (const stone of stones) {
    if (stone.out || stone.moving) continue;
    const pastBack = stone.x - STONE_RADIUS > SHEET.backLineX;
    const offSide = stone.y < SHEET.top + 6 || stone.y > SHEET.bottom - 6;
    const shortOfHog = stone.thrown && !stone.touched && stone.x + STONE_RADIUS < SHEET.hogLineX;
    if (pastBack || offSide || shortOfHog) stone.out = true;
  }
}

// Predict where a shot with this aim, weight and handle comes to rest, by
// running the same physics on a ghost stone. Drives the dotted aim line and
// the AI's shot choice, so what the player sees is what the ice does.
export function predictPath(angle, speed, spin, swept = false) {
  const ghost = makeStone(0);
  ghost.vx = Math.cos(angle) * speed;
  ghost.vy = Math.sin(angle) * speed;
  ghost.spin = spin;
  ghost.moving = true;
  ghost.isLive = true;
  const points = [{ x: ghost.x, y: ghost.y }];
  for (let i = 0; i < 900 && ghost.moving; i++) {
    stepStone(ghost, 1 / 60, swept);
    if (i % 6 === 0) points.push({ x: ghost.x, y: ghost.y });
    if (ghost.x > SHEET.right + 40) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, restX: ghost.x, restY: ghost.y };
}
