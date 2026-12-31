// Northlight Curling — match flow and input.
// A full championship match: eight ends, eight stones a side, the five-rock
// free-guard-zone rule, hammer to the team scored against, and an extra end
// if the scores finish level. You throw Ember red; the AI skip throws Frost
// blue and calls its shots out loud. Pick a skip's call (draw, guard, freeze
// or takeout) or aim by hand — the dotted line is the true physics
// prediction — set weight with the wheel, choose curl with Q/E, click to
// release, then hold Space to sweep: sweeping cuts friction and straightens
// the curl. A live house-cam inset keeps the button in close-up throughout.

import {
  DIFFICULTIES, MATCH, MATCH_LENGTHS, PHYSICS, SHEET, SHOT_CALLS, TEAMS, VIEW,
  releaseSpeed,
} from './config.js';
import { makeStone, markOutOfPlay, predictPath, stepWorld, stoneSpeed } from './physics.js';
import { inHouse, scoreEnd, shotStone } from './scoring.js';
import { chooseAiShot, planPlayerCall } from './ai.js';
import {
  enforceFreeGuardRule, needsExtraEnd, nextHammer, snapshotProtectedGuards,
} from './rules.js';
import { RinkAudio } from './audio.js';
import { CALL_CHIPS, drawScene } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const audio = new RinkAudio();
const params = new URLSearchParams(location.search);

const state = {
  phase: 'title', // title | aim | aiAim | moving | end | matchEnd
  stones: [],
  scores: [0, 0],
  endScores: [],
  end: 1,
  hammer: 0,
  turnTeam: 1,
  thrown: [0, 0],
  aim: { angle: 0, weight: 0.42, spin: 0.35 },
  predicted: null,
  sweeping: false,
  particles: [],
  message: '',
  messageUntil: 0,
  callText: '',
  difficultyIndex: 1,
  difficultyLabel: DIFFICULTIES[1].label,
  lengthIndex: 0,
  lengthLabel: MATCH_LENGTHS[0].label,
  ends: MATCH.ends,
  selectedCall: null,
  stats: { shots: [0, 0], made: [0, 0], takeouts: [0, 0] },
  protectedGuards: [],
  opponentInPlayBefore: 0,
  paused: false,
  help: false,
  muted: false,
  history: [],
  lastPath: [],
  showReplay: false,
  endResult: null,
  aiTimer: 0,
  aiPlan: null,
  demoFreeze: false,
};

let viewScale = 1;
let viewOffsetX = 0;
let viewOffsetY = 0;
let mouseDown = false;
let spaceDown = false;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  viewScale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  viewOffsetX = (canvas.width - VIEW.width * viewScale) / 2;
  viewOffsetY = (canvas.height - VIEW.height * viewScale) / 2;
}
addEventListener('resize', resize);
resize();

function toSheet(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  return {
    x: (px - viewOffsetX) / viewScale,
    y: (py - viewOffsetY) / viewScale,
  };
}

function say(message, seconds = 2.6) {
  state.message = message;
  state.messageUntil = performance.now() + seconds * 1000;
  statusLine.textContent = message;
}

function firstThrower() {
  return 1 - state.hammer;
}

function resetEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.endResult = null;
  state.lastPath = [];
  state.turnTeam = firstThrower();
  beginTurn();
}

function resetMatch() {
  state.scores = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.ends = MATCH_LENGTHS[state.lengthIndex].ends;
  state.hammer = 0;
  state.history = [];
  state.stats = { shots: [0, 0], made: [0, 0], takeouts: [0, 0] };
  resetEnd();
}

function beginTurn() {
  state.sweeping = false;
  state.aim = { angle: 0, weight: 0.42, spin: state.turnTeam === 0 ? 0.35 : -0.35 };
  if (state.turnTeam === 1) {
    state.phase = 'aiAim';
    state.aiTimer = 1.15;
    state.aiPlan = chooseAiShot({
      stones: state.stones,
      aiTeam: 1,
      stonesLeft: MATCH.stonesPerEnd - state.thrown[1],
      hasHammer: state.hammer === 1,
    }, DIFFICULTIES[state.difficultyIndex]);
    state.aim = {
      angle: state.aiPlan.angle,
      weight: state.aiPlan.weight,
      spin: state.aiPlan.spin,
    };
    state.callText = `FROST CALLS: ${state.aiPlan.call}`;
  } else {
    state.phase = 'aim';
    state.selectedCall = null;
    const stonesLeft = MATCH.stonesPerEnd - state.thrown[0];
    state.callText = state.hammer === 0 && stonesLeft === 1
      ? 'YOUR HAMMER — LAST STONE'
      : 'YOUR STONE';
  }
  updatePrediction();
}

function updatePrediction() {
  state.predicted = predictPath(
    state.aim.angle, releaseSpeed(state.aim.weight), state.aim.spin);
}

// Pick a skip's call: the solver dials in aim, weight and handle for the
// plan, and the player can still fine-tune before releasing.
function applyCall(callId) {
  if (state.phase !== 'aim') return;
  const plan = planPlayerCall(callId, state.stones, 0);
  state.aim = { angle: plan.angle, weight: plan.weight, spin: plan.spin };
  state.selectedCall = callId;
  state.callText = `CALL: ${plan.call}`;
  updatePrediction();
  say(`${plan.call} — CLICK TO RELEASE, OR FINE-TUNE FIRST`, 2.2);
}

function releaseStone() {
  // Snapshot what the rules and the stats need to judge this shot by:
  // protected free guards, and how many opponent stones are in play.
  state.protectedGuards = snapshotProtectedGuards(
    state.stones, state.turnTeam, state.thrown[0] + state.thrown[1]);
  state.opponentInPlayBefore = state.stones
    .filter((stone) => stone.team !== state.turnTeam && !stone.out).length;
  for (const stone of state.stones) {
    stone.isLive = false;
    stone.trail = [];
  }
  const stone = makeStone(state.turnTeam);
  const speed = releaseSpeed(state.aim.weight);
  stone.vx = Math.cos(state.aim.angle) * speed;
  stone.vy = Math.sin(state.aim.angle) * speed;
  stone.spin = state.aim.spin;
  stone.moving = true;
  stone.thrown = true;
  stone.isLive = true;
  stone.trail = [{ x: stone.x, y: stone.y }];
  state.stones.push(stone);
  state.thrown[state.turnTeam]++;
  state.phase = 'moving';
  state.history.push(`${TEAMS[state.turnTeam].name} ${state.callText.replace(/^.*?CALLS: /, '')}`);
  audio.ensure();
  audio.release();
}

function spawnParticles(x, y, count, color, spread = 90) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 20 + Math.random() * spread;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 1.4 + Math.random() * 2.6,
      life: 0.55 + Math.random() * 0.45,
      color,
    });
  }
}

function finishShot() {
  const live = state.stones.find((stone) => stone.isLive);
  if (live) {
    state.lastPath = [...live.trail];
    live.isLive = false;
  }
  state.sweeping = false;
  audio.setSlide(0);
  audio.setSweep(0);
  markOutOfPlay(state.stones);

  // Five-rock rule: a protected guard knocked out comes back, and the
  // delivered stone is removed instead.
  const ruleEnforced = enforceFreeGuardRule(state.protectedGuards, live);
  state.protectedGuards = [];
  if (ruleEnforced) say('FREE GUARD — STONE REPLACED, DELIVERED STONE REMOVED', 3);

  // Shot-making stats: a stone counts as made if it finishes in the house
  // or removes an opponent stone; removals are the takeout tally.
  const team = live ? live.team : state.turnTeam;
  const opponentInPlayAfter = state.stones
    .filter((stone) => stone.team !== team && !stone.out).length;
  const removed = Math.max(0, state.opponentInPlayBefore - opponentInPlayAfter);
  state.stats.shots[team]++;
  state.stats.takeouts[team] += removed;
  if ((live && inHouse(live)) || removed > 0) state.stats.made[team]++;

  const totalThrown = state.thrown[0] + state.thrown[1];
  if (totalThrown >= MATCH.stonesPerEnd * 2) {
    finishEnd();
    return;
  }
  if (!ruleEnforced) {
    const shot = shotStone(state.stones);
    if (shot) {
      const result = scoreEnd(state.stones);
      say(`${TEAMS[result.team].name} LYING ${result.points}`, 1.8);
    } else {
      say('HOUSE IS EMPTY', 1.6);
    }
  }
  state.turnTeam = 1 - state.turnTeam;
  beginTurn();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.endResult = result;
  const endScore = [0, 0];
  if (result.team !== null) {
    endScore[result.team] = result.points;
    state.scores[result.team] += result.points;
  }
  state.hammer = nextHammer(state.hammer, result);
  state.endScores[state.end - 1] = endScore;
  state.phase = 'end';
  state.callText = '';
  audio.chime(result.team === 0);
  say(result.team === null
    ? 'BLANK END — HAMMER STAYS'
    : `${TEAMS[result.team].name} SCORES ${result.points}`, 3);
}

function advanceAfterEnd() {
  if (state.end >= state.ends && !needsExtraEnd(state.end, state.ends, state.scores)) {
    state.phase = 'matchEnd';
    state.callText = '';
    return;
  }
  state.end++;
  resetEnd();
  say(state.end > state.ends
    ? `EXTRA END — ${TEAMS[state.hammer].name} HAS HAMMER`
    : `END ${state.end} — ${TEAMS[state.hammer].name} HAS HAMMER`, 2.6);
}

function updateMoving(dt) {
  const live = state.stones.find((stone) => stone.isLive);
  if (!live) return;
  if (live.team === 0) {
    state.sweeping = spaceDown || mouseDown;
  } else {
    // The AI sweeps when its stone is dying short of the house.
    const skill = DIFFICULTIES[state.difficultyIndex].sweepSkill;
    state.sweeping = live.x < SHEET.houseX - 40
      && stoneSpeed(live) < 300
      && Math.random() < skill;
  }
  stepWorld(state.stones, dt, state.sweeping, (strength, x, y) => {
    audio.clack(strength);
    spawnParticles(x, y, Math.round(6 + strength * 16), '#eaf6ff', 130);
    if (strength > 0.45) say('TAKEOUT!', 1.2);
  });

  const last = live.trail[live.trail.length - 1];
  if (!last || Math.hypot(live.x - last.x, live.y - last.y) > 5) {
    live.trail.push({ x: live.x, y: live.y });
  }
  if (state.sweeping && live.moving) {
    spawnParticles(live.x + 26, live.y, 2, '#ffffff', 55);
  }
  audio.setSlide(stoneSpeed(live) / 2600);
  audio.setSweep(state.sweeping ? 0.09 : 0);

  // Stones that leave the sheet are done, even mid-slide.
  for (const stone of state.stones) {
    if (stone.moving && (stone.x > SHEET.right + 26
      || stone.y < SHEET.top - 18 || stone.y > SHEET.bottom + 18)) {
      stone.moving = false;
      stone.out = true;
      stone.vx = 0; stone.vy = 0;
    }
  }
  if (!state.stones.some((stone) => stone.moving)) finishShot();
}

function update(dt) {
  if (state.message && performance.now() > state.messageUntil) state.message = '';
  state.particles = state.particles.filter((particle) => {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.92;
    particle.vy *= 0.92;
    particle.life -= dt * 1.5;
    return particle.life > 0;
  });
  if (state.paused || state.help || state.demoFreeze) return;

  if (state.phase === 'aiAim') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) releaseStone();
  } else if (state.phase === 'moving') {
    updateMoving(dt);
  } else if (state.phase === 'aim') {
    updatePrediction();
  }
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#081423';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(viewScale, 0, 0, viewScale, viewOffsetX, viewOffsetY);
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}

// ---- Input: mouse aims and releases, keyboard sets weight and curl ----

canvas.addEventListener('pointermove', (event) => {
  if (state.phase !== 'aim' || state.paused || state.help) return;
  const point = toSheet(event);
  const angle = Math.atan2(point.y - SHEET.centerY, Math.max(60, point.x - SHEET.hackX));
  state.aim.angle = Math.max(-PHYSICS.maxAimAngle, Math.min(PHYSICS.maxAimAngle, angle));
});

canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  mouseDown = true;
  if (state.help) { state.help = false; return; }
  if (state.paused) return;
  if (state.phase === 'title') {
    resetMatch();
    say('END 1 — YOU HAVE THE HAMMER', 2.6);
  } else if (state.phase === 'aim') {
    // Clicking a skip's-call chip picks the plan instead of releasing.
    const point = toSheet(event);
    const chip = CALL_CHIPS.find((c) => point.x >= c.x && point.x <= c.x + c.w
      && point.y >= c.y && point.y <= c.y + c.h);
    if (chip) applyCall(chip.id);
    else releaseStone();
  } else if (state.phase === 'end') {
    advanceAfterEnd();
  } else if (state.phase === 'matchEnd') {
    resetMatch();
    say('REMATCH — END 1', 2.2);
  }
  event.preventDefault();
});
addEventListener('pointerup', () => { mouseDown = false; });

canvas.addEventListener('wheel', (event) => {
  if (state.phase !== 'aim') return;
  event.preventDefault();
  state.aim.weight = Math.max(0.03, Math.min(0.99,
    state.aim.weight + (event.deltaY < 0 ? 0.022 : -0.022)));
}, { passive: false });

addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') { spaceDown = true; event.preventDefault(); }
  if (key === 'h') state.help = !state.help;
  if (key === 'p') state.paused = !state.paused;
  if (key === 'm') { audio.ensure(); state.muted = audio.toggleMute(); say(state.muted ? 'SOUND OFF' : 'SOUND ON', 1.2); }
  if (key === 't') state.showReplay = !state.showReplay;
  if (key === 'r') { resetMatch(); say('NEW MATCH — END 1', 2); }
  if (['1', '2', '3'].includes(key) && state.phase === 'title') {
    state.difficultyIndex = Number(key) - 1;
    state.difficultyLabel = DIFFICULTIES[state.difficultyIndex].label;
  }
  if (key === 'l' && state.phase === 'title') {
    state.lengthIndex = (state.lengthIndex + 1) % MATCH_LENGTHS.length;
    state.lengthLabel = MATCH_LENGTHS[state.lengthIndex].label;
    state.ends = MATCH_LENGTHS[state.lengthIndex].ends;
  }
  if (['1', '2', '3', '4'].includes(key) && state.phase === 'aim'
    && !state.paused && !state.help) {
    applyCall(SHOT_CALLS[Number(key) - 1].id);
  }
  if (key === 'enter') {
    audio.ensure();
    if (state.phase === 'title') { resetMatch(); say('END 1 — YOU HAVE THE HAMMER', 2.6); }
    else if (state.phase === 'aim' && !state.paused && !state.help) releaseStone();
    else if (state.phase === 'end') advanceAfterEnd();
    else if (state.phase === 'matchEnd') resetMatch();
  }
  if (state.phase !== 'aim' || state.paused || state.help) return;
  if (key === 'q') state.aim.spin = Math.max(-1, state.aim.spin - 0.18);
  if (key === 'e') state.aim.spin = Math.min(1, state.aim.spin + 0.18);
  if (key === 'w' || key === 'arrowup') state.aim.weight = Math.min(0.99, state.aim.weight + 0.025);
  if (key === 's' || key === 'arrowdown') state.aim.weight = Math.max(0.03, state.aim.weight - 0.025);
  if (key === 'arrowleft') state.aim.angle = Math.max(-PHYSICS.maxAimAngle, state.aim.angle - 0.004);
  if (key === 'arrowright') state.aim.angle = Math.min(PHYSICS.maxAimAngle, state.aim.angle + 0.004);
});
addEventListener('keyup', (event) => {
  if (event.key === ' ') spaceDown = false;
});

// ---- Deterministic showcase states for screenshots (?shot=cover|title|aim|end)
// Real game states rendered by the real code, frozen at the good moment.

function placedStone(team, x, y, angle = 0.4) {
  const stone = makeStone(team, x, y);
  stone.thrown = true;
  stone.touched = true;
  stone.angle = angle;
  return stone;
}

// A crowded seventh end: thirteen stones lying, Ember counting two, guards
// up, the hammer still to come — the championship game at full stretch.
function showcaseStones() {
  return [
    placedStone(0, 1020, 348, 0.7),   // Ember shot stone, on the button
    placedStone(0, 990, 420, 1.2),    // Ember second counter
    placedStone(1, 1104, 404, -0.5),  // Frost best, third
    placedStone(0, 1064, 286, -0.4),  // Ember top of the house
    placedStone(1, 1128, 322, 0.9),   // Frost wide counter
    placedStone(1, 948, 318, 0.2),    // Frost front of house
    placedStone(0, 820, 384, -0.9),   // Ember centre guard
    placedStone(1, 884, 268, 0.5),    // Frost corner guard
    placedStone(0, 1160, 428, 0.3),   // Ember back of the house
    placedStone(1, 908, 452, -1.1),   // Frost guard, low side
    placedStone(0, 1006, 452, 0.8),   // Ember front counter
    placedStone(1, 1152, 300, -0.7),  // Frost back counter
    placedStone(1, 986, 268, 1.4),    // Frost top guard
  ];
}

function setupShowcase(kind) {
  state.demoFreeze = true;
  state.scores = [5, 4];
  state.endScores = [[2, 0], [0, 1], [1, 0], [0, 2], [2, 0], [0, 1]];
  state.end = 7;
  state.ends = 8;
  state.hammer = 0;
  state.thrown = [6, 7];
  state.turnTeam = 0;
  state.stones = showcaseStones();
  state.stats = { shots: [52, 52], made: [39, 36], takeouts: [9, 7] };
  state.callText = 'YOUR HAMMER — TWO STONES LEFT';

  if (kind === 'title') {
    state.phase = 'title';
    state.scores = [0, 0];
    state.endScores = [];
    state.end = 1;
    state.thrown = [0, 0];
    state.callText = '';
  } else if (kind === 'aim') {
    state.phase = 'aim';
    state.selectedCall = 'draw';
    state.aim = { angle: 0.10, weight: 0.38, spin: -1 };
    updatePrediction();
    state.callText = 'CALL: DRAW';
    say('DRAW AROUND THE GUARD — SWEEP IT HOME', 60);
  } else if (kind === 'end') {
    state.phase = 'end';
    state.thrown = [8, 8];
    state.endResult = scoreEnd(state.stones);
    state.scores = [7, 4];
    state.endScores = [[2, 0], [0, 1], [1, 0], [0, 2], [2, 0], [0, 1], [2, 0]];
    state.hammer = 1;
    state.callText = '';
  } else { // cover: live stone curling in, brush down, trail behind it
    state.phase = 'moving';
    state.sweeping = true;
    const live = placedStone(0, SHEET.houseX - 232, SHEET.centerY + 116, 1.9);
    live.isLive = true;
    live.moving = true;
    live.vx = 150;
    live.vy = -26;
    live.spin = 0.55;
    live.trail = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      live.trail.push({
        x: SHEET.hackX + (live.x - SHEET.hackX) * t,
        y: SHEET.centerY + 125 * Math.sin(t * Math.PI * 0.62) * t,
      });
    }
    state.stones.push(live);
    state.thrown = [7, 7];
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        x: live.x + 18 + Math.random() * 46,
        y: live.y - 16 + Math.random() * 32,
        vx: 30, vy: 0, size: 1.6 + Math.random() * 2.4,
        life: 0.5 + Math.random() * 0.5, color: '#ffffff',
      });
    }
    say('EMBER LYING 2 — SWEEP THE HAMMER HOME!', 60);
  }
}

const shot = params.get('shot');
if (shot) {
  setupShowcase(shot);
} else {
  resetMatch();
  state.phase = 'title';
  state.stones = showcaseStones(); // a dressed house behind the title panel
}

// Exposed for local play-testing and screenshot tooling; no network, no secrets.
window.__northlight = { state, releaseStone, resetMatch };

requestAnimationFrame(frame);
