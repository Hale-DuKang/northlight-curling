// Rendering: the whole rink is drawn with canvas paths — pebbled ice, the
// house, granite stones with coloured handles, brush trails and a scoreboard
// in the sport's own spirit. No images, no fonts to load, nothing external.

import { MATCH, SHEET, STONE_RADIUS, TEAMS, VIEW, WEIGHT_ZONES, weightZone } from './config.js';
import { countingStones, scoreEnd } from './scoring.js';

// Deterministic pebble texture: the same ice every load, so screenshots and
// the aim prediction always agree with what the player sees.
const PEBBLES = (() => {
  let seed = 20261229;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const dots = [];
  for (let i = 0; i < 2600; i++) {
    dots.push({
      x: SHEET.left + random() * (SHEET.right - SHEET.left),
      y: SHEET.top + random() * (SHEET.bottom - SHEET.top),
      r: 0.6 + random() * 1.5,
      a: 0.04 + random() * 0.10,
    });
  }
  return dots;
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function drawArena(ctx, time) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#0b1d33');
  bg.addColorStop(0.55, '#10283f');
  bg.addColorStop(1, '#081423');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Aurora ribbons over the rink — the club's namesake, kept subtle.
  ctx.save();
  ctx.globalAlpha = 0.16 + Math.sin(time * 0.0004) * 0.04;
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 32) {
      const y = 26 + band * 22 + Math.sin(x * 0.006 + time * 0.0006 + band) * 14;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ['#3ddc97', '#57b6ff', '#b388ff'][band];
    ctx.lineWidth = 16 - band * 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();

  // Wooden boards around the ice.
  ctx.fillStyle = '#5a3d24';
  roundRect(ctx, SHEET.left - 18, SHEET.top - 18,
    SHEET.right - SHEET.left + 36, SHEET.bottom - SHEET.top + 36, 26);
  ctx.fill();
  ctx.fillStyle = '#6f4c2c';
  roundRect(ctx, SHEET.left - 11, SHEET.top - 11,
    SHEET.right - SHEET.left + 22, SHEET.bottom - SHEET.top + 22, 20);
  ctx.fill();
}

function drawIce(ctx) {
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, '#dceef7');
  ice.addColorStop(0.5, '#eef7fc');
  ice.addColorStop(1, '#d7e9f4');
  ctx.fillStyle = ice;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 14);
  ctx.fill();

  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 14);
  ctx.clip();
  for (const dot of PEBBLES) {
    ctx.fillStyle = `rgba(90,140,175,${dot.a})`;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Skate-polished sheen down the middle of the sheet.
  const sheen = ctx.createLinearGradient(0, SHEET.top, 0, SHEET.bottom);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);

  // The far house behind the hack, painted faint under the ice, and the
  // club name frozen into the sheet the way real rinks carry their sponsor.
  ctx.strokeStyle = 'rgba(47,127,196,0.20)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(150, SHEET.centerY, 104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(214,58,53,0.16)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(150, SHEET.centerY, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(492, SHEET.centerY + 128);
  ctx.rotate(-0.035);
  text(ctx, 'N O R T H L I G H T', 0, 0, 34, 'rgba(31,90,140,0.16)', 'center', 900);
  ctx.restore();
  // Distance ticks a skip reads weight against.
  ctx.fillStyle = 'rgba(31,90,140,0.35)';
  for (let x = 300; x < SHEET.hogLineX; x += 126) {
    ctx.fillRect(x, SHEET.top + 10, 3, 16);
    ctx.fillRect(x, SHEET.bottom - 26, 3, 16);
  }
  ctx.restore();
}

function drawHouseAndLines(ctx) {
  const { houseX, centerY, houseRadii } = SHEET;
  // House rings, outside in: blue 12ft, white, red 4ft, white button.
  const ringColors = ['#2f7fc4', '#f4fafd', '#d63a35', '#f4fafd'];
  houseRadii.forEach((radius, i) => {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath();
    ctx.arc(houseX, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(20,50,80,0.25)';
  ctx.lineWidth = 1.5;
  houseRadii.forEach((radius) => {
    ctx.beginPath();
    ctx.arc(houseX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();
  });
  // Button centre dot.
  ctx.fillStyle = '#d63a35';
  ctx.beginPath();
  ctx.arc(houseX, centerY, 4, 0, Math.PI * 2);
  ctx.fill();

  const line = (x, color, width, dash = []) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x, SHEET.top + 4);
    ctx.lineTo(x, SHEET.bottom - 4);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  // Centre line, tee line, back line and the red hog line.
  ctx.strokeStyle = 'rgba(31,90,140,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SHEET.left + 6, centerY);
  ctx.lineTo(SHEET.right - 6, centerY);
  ctx.stroke();
  line(houseX, 'rgba(31,90,140,0.55)', 2);
  line(SHEET.backLineX, 'rgba(31,90,140,0.55)', 2);
  line(SHEET.hogLineX, 'rgba(214,58,53,0.85)', 5);
  text(ctx, 'HOG LINE', SHEET.hogLineX, SHEET.bottom - 18, 13, '#b02a26', 'center', 800);
  text(ctx, 'BACK LINE', SHEET.backLineX, SHEET.top + 18, 13, '#33658c', 'center', 800);

  // The hack: two footholds the thrower pushes from.
  ctx.fillStyle = '#33475c';
  roundRect(ctx, SHEET.hackX - 26, centerY - 34, 34, 15, 5); ctx.fill();
  roundRect(ctx, SHEET.hackX - 26, centerY + 19, 34, 15, 5); ctx.fill();
  text(ctx, 'HACK', SHEET.hackX - 9, centerY + 52, 12, '#4a6a86', 'center', 800);
}

function drawTrails(ctx, state) {
  for (const stone of state.stones) {
    if (stone.out || !stone.trail || stone.trail.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = stone.isLive
      ? 'rgba(255,255,255,0.75)'
      : 'rgba(120,165,195,0.35)';
    ctx.lineWidth = stone.isLive ? 17 : 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    stone.trail.forEach((point, i) => {
      if (i === 0) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
    ctx.restore();
  }
  // Ghost of the last shot's path, toggled with T — learn the ice.
  if (state.showReplay && state.lastPath.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,209,102,0.8)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    state.lastPath.forEach((point, i) => {
      if (i === 0) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
    ctx.restore();
  }
}

function drawPrediction(ctx, state) {
  if (state.phase !== 'aim' || !state.predicted) return;
  const { points, restX, restY } = state.predicted;
  ctx.save();
  points.forEach((point, i) => {
    const fade = 1 - i / points.length;
    ctx.fillStyle = `rgba(13,74,125,${0.45 + fade * 0.5})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(point.x, point.y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  });
  // Predicted resting place: a ring the size of the stone.
  ctx.strokeStyle = TEAMS[state.turnTeam].color;
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.arc(restX, restY, STONE_RADIUS + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawStone(ctx, stone, highlight = false) {
  const team = TEAMS[stone.team];
  ctx.save();
  if (stone.out) ctx.globalAlpha = 0.25;
  // Soft shadow on the ice.
  ctx.fillStyle = 'rgba(25,55,85,0.30)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 4, stone.y + 6, STONE_RADIUS + 2, STONE_RADIUS - 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const granite = ctx.createRadialGradient(
    stone.x - 5, stone.y - 6, 3, stone.x, stone.y, STONE_RADIUS + 2);
  granite.addColorStop(0, '#f2f5f7');
  granite.addColorStop(0.55, '#b9c4cc');
  granite.addColorStop(1, '#77858f');
  ctx.fillStyle = granite;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Running band.
  ctx.strokeStyle = 'rgba(70,90,105,0.65)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_RADIUS - 3.4, 0, Math.PI * 2);
  ctx.stroke();
  // Coloured handle, rotated by the stone's turn.
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle || 0);
  ctx.fillStyle = team.handle;
  roundRect(ctx, -9.5, -4.2, 19, 8.4, 4.2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, -9.5, -4.2, 19, 3.4, 2);
  ctx.fill();
  ctx.fillStyle = team.dark;
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (highlight) {
    ctx.save();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBrush(ctx, state, time) {
  const live = state.stones.find((stone) => stone.isLive && stone.moving);
  if (!live || !state.sweeping) return;
  const speed = Math.hypot(live.vx, live.vy) || 1;
  const ux = live.vx / speed;
  const uy = live.vy / speed;
  const brushX = live.x + ux * 34;
  const brushY = live.y + uy * 34;
  const wiggle = Math.sin(time * 0.045) * 9;
  ctx.save();
  ctx.translate(brushX - uy * wiggle, brushY + ux * wiggle);
  ctx.rotate(Math.atan2(uy, ux));
  // Two brush heads scrubbing side by side, handles trailing back.
  for (const side of [-13, 13]) {
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-52, side * 1.7);
    ctx.lineTo(-4, side);
    ctx.stroke();
    ctx.fillStyle = TEAMS[live.team].color;
    roundRect(ctx, -6, side - 8, 22, 16, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let bristle = 0; bristle < 5; bristle++) {
      ctx.fillRect(12, side - 7 + bristle * 3.2, 7, 1.8);
    }
  }
  ctx.restore();
  text(ctx, 'SWEEPING!', live.x, live.y - 44, 19, '#0d5a8a', 'center', 900);
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, particle.life);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawScoreboard(ctx, state) {
  // Top bar: match score, end-by-end table, hammer and whose stone it is.
  ctx.fillStyle = 'rgba(7,20,36,0.88)';
  roundRect(ctx, 36, 14, VIEW.width - 72, 76, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,196,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  text(ctx, 'NORTHLIGHT CURLING', 58, 38, 21, '#eaf6ff', 'left', 900);
  text(ctx, `END ${Math.min(state.end, MATCH.ends)} OF ${MATCH.ends}`, 58, 66, 15, '#9fd0f2', 'left', 800);

  TEAMS.forEach((team, i) => {
    const x = 356 + i * 252;
    const isTurn = state.turnTeam === i && ['aim', 'aiAim', 'moving'].includes(state.phase);
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(x, 42, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, 42, 5.5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, team.name, x + 22, 36, 20, isTurn ? '#ffffff' : '#c7dcee', 'left', 900);
    text(ctx, team.skip, x + 22, 60, 13, '#8fb6d4', 'left', 700);
    text(ctx, String(state.scores[i]), x + 128, 46, 40, '#ffffff', 'center', 900);
    if (state.hammer === i) {
      ctx.fillStyle = '#ffd166';
      roundRect(ctx, x + 152, 28, 84, 24, 12);
      ctx.fill();
      text(ctx, 'HAMMER', x + 194, 41, 13, '#4a3200', 'center', 900);
    }
    // Stones still to throw this end, as pips.
    const left = MATCH.stonesPerEnd - state.thrown[i];
    for (let pip = 0; pip < MATCH.stonesPerEnd; pip++) {
      ctx.fillStyle = pip < left ? team.light : 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(x + 24 + pip * 17, 78, 5.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // End-by-end mini table on the right of the bar.
  const tableX = 922;
  text(ctx, 'END', tableX, 30, 12, '#8fb6d4', 'center', 800);
  for (let end = 0; end < MATCH.ends; end++) {
    const x = tableX + 44 + end * 56;
    text(ctx, String(end + 1), x, 30, 13, '#c7dcee', 'center', 800);
    TEAMS.forEach((team, i) => {
      const value = state.endScores[end]?.[i];
      text(ctx, value === undefined ? '–' : String(value), x, 52 + i * 22,
        16, team.light, 'center', 900);
    });
  }
  text(ctx, state.difficultyLabel.toUpperCase(), VIEW.width - 58, 30, 12, '#8fb6d4', 'right', 800);
}

function drawControls(ctx, state) {
  // Bottom strip: weight meter with named zones, curl dial and key hints.
  ctx.fillStyle = 'rgba(7,20,36,0.88)';
  roundRect(ctx, 36, 638, VIEW.width - 72, 68, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,196,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const meterX = 348;
  const meterW = 452;
  const meterY = 664;
  let zoneStart = 0;
  for (const zone of WEIGHT_ZONES) {
    const zoneEnd = Math.min(1, zone.until);
    ctx.fillStyle = zone.color;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(meterX + zoneStart * meterW, meterY, (zoneEnd - zoneStart) * meterW, 17);
    ctx.globalAlpha = 1;
    text(ctx, zone.label, meterX + ((zoneStart + zoneEnd) / 2) * meterW, meterY + 8.5,
      12, '#0a1c2e', 'center', 900);
    zoneStart = zoneEnd;
  }
  const markerX = meterX + state.aim.weight * meterW;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(markerX, meterY - 9);
  ctx.lineTo(markerX - 8, meterY - 22);
  ctx.lineTo(markerX + 8, meterY - 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(markerX - 2, meterY - 4, 4, 25);
  text(ctx, `WEIGHT: ${weightZone(state.aim.weight).label}`, meterX, 650, 15, '#eaf6ff', 'left', 900);

  // Curl dial: handle left bends up-sheet, right bends down-sheet.
  const dialX = 858;
  text(ctx, 'CURL', dialX, 650, 15, '#eaf6ff', 'center', 900);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(dialX, 682, 17, Math.PI * 0.85, Math.PI * 2.15);
  ctx.stroke();
  const needle = Math.PI * 1.5 + state.aim.spin * Math.PI * 0.62;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(dialX, 682);
  ctx.lineTo(dialX + Math.cos(needle) * 15, 682 + Math.sin(needle) * 15);
  ctx.stroke();
  text(ctx, state.aim.spin < -0.08 ? 'Q ◀ IN-TURN' : state.aim.spin > 0.08 ? 'OUT-TURN ▶ E' : 'STRAIGHT',
    dialX, 700, 12, '#ffd166', 'center', 800);

  const hints = state.phase === 'moving'
    ? 'HOLD SPACE — SWEEP!'
    : 'MOUSE aim · CLICK release';
  text(ctx, hints, 58, 656, 15, '#eaf6ff', 'left', 800);
  text(ctx, 'H help · P pause · T path · M mute', 58, 682, 13, '#8fb6d4', 'left', 700);
  if (state.callText && ['aim', 'aiAim', 'moving'].includes(state.phase)) {
    text(ctx, state.callText, VIEW.width - 58, 664, 17, '#ffd166', 'right', 900);
  }
}

function drawBanner(ctx, state) {
  if (!state.message) return;
  ctx.save();
  ctx.fillStyle = 'rgba(7,20,36,0.86)';
  const width = Math.max(340, state.message.length * 13.5);
  roundRect(ctx, VIEW.width / 2 - width / 2, 100, width, 44, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, state.message, VIEW.width / 2, 123, 21, '#ffffff', 'center', 900);
  ctx.restore();
}

function panel(ctx, w, h) {
  const x = VIEW.width / 2 - w / 2;
  const y = VIEW.height / 2 - h / 2;
  ctx.fillStyle = 'rgba(6,18,32,0.90)';
  roundRect(ctx, x, y, w, h, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,196,255,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y };
}

function drawTitle(ctx, state, time) {
  const { y } = panel(ctx, 680, 430);
  text(ctx, 'NORTHLIGHT', VIEW.width / 2, y + 66, 58, '#ffffff', 'center', 900);
  text(ctx, 'C U R L I N G', VIEW.width / 2, y + 118, 34, '#7cc4ff', 'center', 900);
  text(ctx, 'Four ends. Six stones each. Last stone wins the argument.',
    VIEW.width / 2, y + 158, 18, '#c7dcee', 'center', 700);
  const lines = [
    'MOUSE aim — the dotted line is the true predicted path',
    'WHEEL or W/S set weight · Q/E choose the curl',
    'CLICK to release, then HOLD SPACE to sweep it home',
    'Out-draw them, guard your shot, or take them out.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, VIEW.width / 2, y + 198 + i * 30, 17, '#eaf6ff', 'center', 700);
  });
  const pulse = 0.72 + Math.sin(time * 0.006) * 0.28;
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'CLICK OR PRESS ENTER TO PLAY', VIEW.width / 2, y + 348, 22, '#ffd166', 'center', 900);
  ctx.restore();
  text(ctx, `Difficulty: ${state.difficultyLabel}  (press 1 Club · 2 Provincial · 3 World)`,
    VIEW.width / 2, y + 388, 15, '#8fb6d4', 'center', 800);
}

function drawHelp(ctx) {
  const { x, y } = panel(ctx, 720, 470);
  text(ctx, 'HOW TO CALL THE GAME', VIEW.width / 2, y + 44, 28, '#ffffff', 'center', 900);
  const rows = [
    ['Aim', 'Mouse, or ← → for fine adjustment'],
    ['Weight', 'Mouse wheel or W/S — guard, draw, hit & roll, takeout'],
    ['Curl', 'Q bends up-sheet, E bends down-sheet, late in the slide'],
    ['Release', 'Click or Enter'],
    ['Sweep', 'Hold Space or mouse: less friction, straighter line'],
    ['Scoring', 'Only the closest team scores, per stone inside theirs'],
    ['Hammer', 'Last stone of the end; it passes to the team scored on'],
    ['Keys', 'H help · P pause · T last-shot path · M mute · R restart'],
  ];
  rows.forEach(([key, value], i) => {
    text(ctx, key, x + 56, y + 96 + i * 42, 18, '#ffd166', 'left', 900);
    text(ctx, value, x + 190, y + 96 + i * 42, 17, '#eaf6ff', 'left', 700);
  });
  text(ctx, 'Press H or click to return to the ice', VIEW.width / 2, y + 438, 15, '#8fb6d4', 'center', 800);
}

function drawEndOverlay(ctx, state) {
  const result = state.endResult;
  if (!result) return;
  const { y } = panel(ctx, 620, 330);
  const title = result.team === null
    ? `END ${state.end} — BLANKED`
    : `END ${state.end} — ${TEAMS[result.team].name} +${result.points}`;
  text(ctx, title, VIEW.width / 2, y + 58, 36,
    result.team === null ? '#ffffff' : TEAMS[result.team].light, 'center', 900);
  text(ctx, result.team === null
    ? 'Nobody counts. The hammer stays where it is.'
    : `${result.points} stone${result.points > 1 ? 's' : ''} counting, closest to the button.`,
  VIEW.width / 2, y + 102, 18, '#c7dcee', 'center', 700);
  text(ctx, `${TEAMS[0].name}  ${state.scores[0]}  —  ${state.scores[1]}  ${TEAMS[1].name}`,
    VIEW.width / 2, y + 158, 34, '#ffffff', 'center', 900);
  text(ctx, state.end >= MATCH.ends ? 'Final end complete' : `Hammer: ${TEAMS[state.hammer].name} next end`,
    VIEW.width / 2, y + 204, 17, '#ffd166', 'center', 800);
  text(ctx, state.end >= MATCH.ends ? 'CLICK FOR THE RESULT' : 'CLICK FOR THE NEXT END',
    VIEW.width / 2, y + 268, 20, '#3ddc97', 'center', 900);
}

function drawMatchOverlay(ctx, state) {
  const { y } = panel(ctx, 680, 400);
  const winner = state.scores[0] === state.scores[1] ? null
    : (state.scores[0] > state.scores[1] ? 0 : 1);
  text(ctx, winner === null ? 'A DRAWN MATCH' : `${TEAMS[winner].name} WINS`,
    VIEW.width / 2, y + 72, 46, winner === null ? '#ffffff' : TEAMS[winner].light, 'center', 900);
  text(ctx, `${state.scores[0]} — ${state.scores[1]}`,
    VIEW.width / 2, y + 140, 54, '#ffffff', 'center', 900);
  text(ctx, winner === 0
    ? 'The hammer was yours and you used it like a skip.'
    : winner === 1
      ? 'Frost read the ice better today. Run it back?'
      : 'Honours even on the Northlight sheet.',
  VIEW.width / 2, y + 196, 18, '#c7dcee', 'center', 700);
  state.endScores.forEach((scores, i) => {
    text(ctx, `End ${i + 1}:  ${scores[0]} — ${scores[1]}`,
      VIEW.width / 2, y + 238 + i * 28, 16, '#8fb6d4', 'center', 800);
  });
  text(ctx, 'CLICK OR PRESS R FOR A REMATCH', VIEW.width / 2, y + 364, 20, '#ffd166', 'center', 900);
}

// One frame of the whole game, back to front.
export function drawScene(ctx, state, time) {
  drawArena(ctx, time);
  drawIce(ctx);
  drawHouseAndLines(ctx);
  drawTrails(ctx, state);
  drawPrediction(ctx, state);

  const counting = new Set(scoreEnd(state.stones).counting);
  const shot = countingStones(state.stones)[0]?.stone;
  for (const stone of state.stones) {
    drawStone(ctx, stone, stone === shot && state.phase !== 'title');
    if (counting.has(stone) && ['end', 'matchEnd'].includes(state.phase)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(61,220,151,0.9)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(stone.x, stone.y, STONE_RADIUS + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  drawBrush(ctx, state, time);
  drawParticles(ctx, state);
  drawScoreboard(ctx, state);
  drawControls(ctx, state);
  drawBanner(ctx, state);

  if (state.phase === 'title') drawTitle(ctx, state, time);
  if (state.phase === 'end') drawEndOverlay(ctx, state);
  if (state.phase === 'matchEnd') drawMatchOverlay(ctx, state);
  if (state.help) drawHelp(ctx);
  if (state.paused && !state.help) {
    const { y } = panel(ctx, 420, 190);
    text(ctx, 'PAUSED', VIEW.width / 2, y + 66, 38, '#ffffff', 'center', 900);
    text(ctx, 'Press P to return to the ice', VIEW.width / 2, y + 122, 17, '#c7dcee', 'center', 700);
  }
}
