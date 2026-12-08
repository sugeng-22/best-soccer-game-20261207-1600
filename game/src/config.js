// Harbor Cup Soccer: every number that shapes the match lives here, so tuning the
// game never means hunting through the physics or the renderer.
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// The pitch, in canvas pixels. The HUD sits above it, the crowd around it.
export const PITCH = {
  left: 60,
  top: 110,
  right: 1220,
  bottom: 660,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get centreX() { return (this.left + this.right) / 2; },
  get centreY() { return (this.top + this.bottom) / 2; },
};

// The goal mouth, centred on each end line. The net is drawn past the line.
export const GOAL = { mouthTop: 295, mouthBottom: 475, depth: 34, crossbarZ: 46 };
export const GOAL_LINE_LEFT = PITCH.left;
export const GOAL_LINE_RIGHT = PITCH.right;

// A match is two halves of 90 seconds. The clock counts up to 03:00.
export const MATCH_SECONDS = 180;
export const HALF_SECONDS = 90;

// Fixed simulation step, seconds.
export const STEP = 1 / 60;

// How fast players run, in pixels per second, and how sprinting spends stamina.
export const PLAYER = {
  radius: 15,
  walkSpeed: 205,
  sprintSpeed: 305,
  dribblePenalty: 0.75,
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 18,
  tackleCooldown: 0.6,
};

// The ball: friction, the speed of each kind of kick, and how high a shot rises.
export const BALL = {
  radius: 9,
  friction: 0.62,
  stopSpeed: 12,
  passSpeed: 520,
  shootSpeed: 700,
  shootRise: 200,
  maxSpeed: 980,
  controlRadius: 26,
};

export const TEAM_HOME = {
  key: 'home',
  name: 'Sunset Strikers',
  short: 'SUN',
  jersey: '#f59e0b',
  trim: '#7c2d12',
  shorts: '#1e293b',
  attackSign: 1,
};
export const TEAM_AWAY = {
  key: 'away',
  name: 'Harbor Rovers',
  short: 'HAR',
  jersey: '#14b8a6',
  trim: '#134e4a',
  shorts: '#f8fafc',
  attackSign: -1,
};

// Five a side: a keeper, two defenders, a midfielder and a forward. Spots are
// fractions of the pitch, measured from the team's own goal line.
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5, number: 1 },
  { role: 'DF', x: 0.24, y: 0.26, number: 2 },
  { role: 'DF', x: 0.24, y: 0.74, number: 3 },
  { role: 'MF', x: 0.47, y: 0.5, number: 8 },
  { role: 'FW', x: 0.66, y: 0.5, number: 9 },
];

export const BEST_KEY = 'harbor-cup-soccer-best';
export const CROWD_DOTS = 640;
