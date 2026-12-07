// config.js — Lantern Derby: every shared constant in one place.
// Pitch geometry is in world pixels on a 1280x800 canvas; the pitch itself
// is a 1080x620 rectangle centred under the HUD bar.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 800;
export const HUD_HEIGHT = 64;

export const PITCH = {
  left: 100,
  top: 118,
  width: 1080,
  height: 620,
};
PITCH.right = PITCH.left + PITCH.width;
PITCH.bottom = PITCH.top + PITCH.height;
PITCH.centreX = PITCH.left + PITCH.width / 2;
PITCH.centreY = PITCH.top + PITCH.height / 2;

export const GOAL = {
  mouth: 156, // height of the goal mouth along the goal line
  depth: 26, // how far the net box sticks out behind the line
  postRadius: 5,
};

export const BOX = {
  penaltyDepth: 132,
  penaltyHeight: 348,
  sixYardDepth: 56,
  sixYardHeight: 204,
  penaltySpot: 96,
  centreCircle: 86,
  cornerArc: 14,
};

export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;

export const SPEED = {
  walk: 118,
  run: 218,
  sprint: 302,
  goalkeeper: 252,
  dribble: 196,
  backpedal: 150,
};

export const STAMINA = {
  drainPerSecond: 26, // while sprinting
  regenPerSecond: 13, // while not sprinting
  tiredBelow: 32, // under this, sprint is weak and shots skew
};

export const BALL_PHYSICS = {
  friction: 0.42, // fraction of velocity kept after one second on the ground
  airDrag: 0.86,
  bounceKeep: 0.55, // vertical velocity kept on a bounce
  gravity: 980,
  maxShotSpeed: 880,
  passSpeed: 460,
};

export const MATCH_LENGTHS = [
  { id: 'quick', label: 'Quick match — 2 minutes', seconds: 120 },
  { id: 'classic', label: 'Classic match — 4 minutes', seconds: 240 },
  { id: 'marathon', label: 'Full shift — 6 minutes', seconds: 360 },
];

export const DIFFICULTIES = [
  { id: 'amateur', label: 'Amateur', aiSpeed: 0.82, aiShotError: 0.16, aiReaction: 0.55 },
  { id: 'pro', label: 'Pro', aiSpeed: 0.97, aiShotError: 0.09, aiReaction: 0.8 },
  { id: 'legend', label: 'Legend', aiSpeed: 1.1, aiShotError: 0.045, aiReaction: 1.0 },
];

export const COLOURS = {
  night: '#0b1020',
  standDark: '#141a2e',
  standLight: '#1d2745',
  pitchA: '#2e8b57',
  pitchB: '#2a8150',
  pitchLine: 'rgba(255,255,255,0.92)',
  hudBar: '#10182e',
  hudText: '#f4f7ff',
  hudMuted: '#93a4c8',
  gold: '#ffd257',
  banner: 'rgba(8,12,24,0.82)',
};
