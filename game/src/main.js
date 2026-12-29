// Northlight Curling — match flow and input.
// Four ends, six stones a side, hammer to the team scored against. You throw
// Ember red; the AI skip throws Frost blue and calls its shots out loud.
// Aim with the mouse (the dotted line is the true physics prediction), set
// weight with the wheel, choose curl with Q/E, click to release, then hold
// Space to sweep: sweeping cuts friction and straightens the curl.

import { DIFFICULTIES, MATCH, PHYSICS, SHEET, TEAMS, VIEW, releaseSpeed } from './config.js';
import { makeStone, markOutOfPlay, predictPath, stepWorld, stoneSpeed } from './physics.js';
import { scoreEnd, shotStone } from './scoring.js';
import { chooseAiShot } from './ai.js';
import { RinkAudio } from './audio.js';
import { drawScene } from './render.js';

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
  state.hammer = 0;
  state.history = [];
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

function releaseStone() {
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

  const totalThrown = state.thrown[0] + state.thrown[1];
  if (totalThrown >= MATCH.stonesPerEnd * 2) {
    finishEnd();
    return;
  }
  const shot = shotStone(state.stones);
  if (shot) {
    const result = scoreEnd(state.stones);
    say(`${TEAMS[result.team].name} LYING ${result.points}`, 1.8);
  } else {
    say('HOUSE IS EMPTY', 1.6);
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
    // Hammer passes to the team that was scored against; a blank keeps it.
    state.hammer = 1 - result.team;
  }
  state.endScores[state.end - 1] = endScore;
  state.phase = 'end';
  state.callText = '';
  audio.chime(result.team === 0);
  say(result.team === null
    ? 'BLANK END — HAMMER STAYS'
    : `${TEAMS[result.team].name} SCORES ${result.points}`, 3);
}

function advanceAfterEnd() {
  if (state.end >= MATCH.ends) {
    state.phase = 'matchEnd';
    state.callText = '';
    return;
  }
  state.end++;
  resetEnd();
  say(`END ${state.end} — ${TEAMS[state.hammer].name} HAS HAMMER`, 2.4);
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
    releaseStone();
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

function showcaseStones() {
  return [
    placedStone(0, SHEET.houseX - 8, SHEET.centerY - 18, 0.7),   // Ember shot stone
    placedStone(1, SHEET.houseX + 72, SHEET.centerY + 48, -0.5), // Frost counting
    placedStone(0, SHEET.houseX - 58, SHEET.centerY + 52, 1.2),  // Ember second
    placedStone(1, SHEET.houseX - 128, SHEET.centerY - 66, 0.2), // Frost guard
    placedStone(0, SHEET.houseX - 214, SHEET.centerY + 8, -0.9), // Ember centre guard
    placedStone(1, SHEET.houseX + 96, SHEET.centerY - 74, 0.9),  // Frost wide
  ];
}

function setupShowcase(kind) {
  state.demoFreeze = true;
  state.scores = [2, 1];
  state.endScores = [[2, 0], [0, 1]];
  state.end = 3;
  state.hammer = 0;
  state.thrown = [3, 3];
  state.turnTeam = 0;
  state.stones = showcaseStones();
  state.callText = 'YOUR HAMMER — LAST STONE';

  if (kind === 'title') {
    state.phase = 'title';
    state.scores = [0, 0];
    state.endScores = [];
    state.end = 1;
    state.thrown = [0, 0];
  } else if (kind === 'aim') {
    state.phase = 'aim';
    state.aim = { angle: -0.05, weight: 0.45, spin: 0.9 };
    updatePrediction();
    say('DRAW AROUND THE GUARD', 60);
  } else if (kind === 'end') {
    state.phase = 'end';
    state.thrown = [6, 6];
    state.endResult = scoreEnd(state.stones);
    state.scores = [4, 1];
    state.endScores = [[2, 0], [0, 1], [2, 0]];
    state.hammer = 1;
    state.callText = '';
  } else { // cover: live stone curling in, brush down, trail behind it
    state.phase = 'moving';
    state.sweeping = true;
    const live = placedStone(0, SHEET.houseX - 178, SHEET.centerY + 86, 1.9);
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
        y: SHEET.centerY + 96 * Math.sin(t * Math.PI * 0.62) * t,
      });
    }
    state.stones.push(live);
    state.thrown = [4, 3];
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        x: live.x + 18 + Math.random() * 46,
        y: live.y - 16 + Math.random() * 32,
        vx: 30, vy: 0, size: 1.6 + Math.random() * 2.4,
        life: 0.5 + Math.random() * 0.5, color: '#ffffff',
      });
    }
    say('EMBER LYING 2 — SWEEP IT HOME!', 60);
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
