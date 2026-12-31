// Northlight Curling — sheet geometry, teams and physics constants.
// The whole match is simulated in a fixed 1280x720 "sheet space" and then
// scaled to whatever desktop window the game is opened in, so a shot plays
// identically at every resolution and screenshots are comparable.

export const VIEW = { width: 1280, height: 720 };

// The sheet runs left (delivery hack) to right (the house), seen from above.
export const SHEET = {
  left: 56,            // left edge of the ice
  right: 1224,         // right edge of the ice
  top: 118,            // top boards
  bottom: 622,         // bottom boards
  centerY: 370,        // centre line
  hackX: 150,          // where every stone is released
  hogLineX: 806,       // a stone must cross this to stay in play
  houseX: 1032,        // centre of the house (the button / tee)
  backLineX: 1168,     // fully past this and the stone is out
  houseRadii: [118, 80, 42, 15], // 12ft, 8ft, 4ft rings and the button
};

export const STONE_RADIUS = 14;

export const TEAMS = [
  {
    id: 'ember',
    name: 'EMBER',
    skip: 'You',
    color: '#e23b3b',
    dark: '#8f1d22',
    light: '#ff8a7a',
    handle: '#c62828',
  },
  {
    id: 'frost',
    name: 'FROST',
    skip: 'AI Skip',
    color: '#1f7fd1',
    dark: '#0d4a7d',
    light: '#7cc4ff',
    handle: '#1565c0',
  },
];

// Ice physics, tuned so the weight a player dials in is the weight they get:
// a draw to the button is a mid-meter shot, a guard is lighter, and a firm
// takeout lives at the top of the meter.
export const PHYSICS = {
  friction: 95,          // px/s^2 of deceleration on unswept ice
  sweptFriction: 0.58,   // sweeping multiplies friction by this
  curlAccel: 22,         // max lateral px/s^2 from a full turn of handle
  sweptCurl: 0.42,       // sweeping straightens the line by this factor
  restitution: 0.93,     // stone-on-stone bounciness (granite is lively)
  stopSpeed: 7,          // below this a stone is at rest
  minWeight: 260,        // release speed at the bottom of the meter
  maxWeight: 620,        // release speed at the top of the meter
  maxAimAngle: 0.16,     // radians either side of straight down the sheet
};

// A full championship match: eight ends, eight stones a side, the five-rock
// free-guard-zone rule in force, and an extra end if the scores are level.
// A four-end quick match is one keypress away on the title screen.
export const MATCH = {
  ends: 8,
  stonesPerEnd: 8,       // per team; last stone is the hammer
  freeGuardStones: 4,    // opponent guards are protected for this many stones
};

export const MATCH_LENGTHS = [
  { ends: 8, label: 'Championship · 8 ends' },
  { ends: 4, label: 'Quick · 4 ends' },
];

// The skip's calls a player can pick before a shot (keys 1-4 while aiming).
// Each one solves aim, weight and handle against the real physics, then the
// player can still fine-tune with the mouse and wheel before releasing.
export const SHOT_CALLS = [
  { id: 'draw', label: 'DRAW', hint: 'to the button' },
  { id: 'guard', label: 'GUARD', hint: 'cover shot stone' },
  { id: 'freeze', label: 'FREEZE', hint: 'onto their stone' },
  { id: 'takeout', label: 'TAKEOUT', hint: 'remove shot stone' },
];

export const DIFFICULTIES = [
  { id: 'club', label: 'Club', aimError: 0.012, weightError: 26, sweepSkill: 0.35 },
  { id: 'provincial', label: 'Provincial', aimError: 0.007, weightError: 15, sweepSkill: 0.6 },
  { id: 'world', label: 'World', aimError: 0.0035, weightError: 8, sweepSkill: 0.85 },
];

// Weight-meter zones, as fractions of the meter, named the way a skip calls them.
export const WEIGHT_ZONES = [
  { until: 0.30, label: 'GUARD', color: '#57b6ff' },
  { until: 0.58, label: 'DRAW', color: '#3ddc97' },
  { until: 0.78, label: 'HIT & ROLL', color: '#ffd166' },
  { until: 1.01, label: 'TAKEOUT', color: '#ff6b5e' },
];

export function weightZone(fraction) {
  return WEIGHT_ZONES.find((zone) => fraction < zone.until) ?? WEIGHT_ZONES[WEIGHT_ZONES.length - 1];
}

export function releaseSpeed(weightFraction) {
  return PHYSICS.minWeight + (PHYSICS.maxWeight - PHYSICS.minWeight) * weightFraction;
}
