// Accelerations are per second. The old build applied pull once per rendered frame, so the
// feel people liked was the 165 Hz one: 2.75x the documented numbers. These are those values.
export const FLIGHT = Object.freeze({
  STEP: 1 / 120,
  MAX_STEPS: 12,
  RADIUS: 1.0,
  GRAVITY: 24.0,
  DRAG: 0.08,
  WATER_DRAG: 0.32,
  PULL_SINGLE: 159.5,
  PULL_DUAL: 103.7,
  SLACK: 23.4,
  SOFTEN_DIST: 2.5,
  STRAFE: 38.5,
  STRAFE_MAX: 20.0,
  CAP: 75.0,
  HARD_CAP: 98.0,
  OVERDRIVE_DECAY: 7.0,
  BOUNCE: 0.1,
  GROUND_DRAG: 7.0,
  LEAP_UP: 19.0,
  LEAP_FORWARD: 16.0,
  SURFACE_RANGE: 85.0,
  LANTERN_RANGE: 104.0,
  LANTERN_PASS: 5.5,
});

export const BURST = Object.freeze({
  SPEED: 30.0,
  MIN_SPEED: 52.0,
  OVERDRIVE: 20.0,
  MAX_CHARGES: 3,
  START_CHARGES: 1,
  COOLDOWN: 0.35,
});

export const FLOW = Object.freeze({
  SYNC: 0.13,
  HOOK: 0.045,
  GATE: 0.16,
  MOTE: 0.018,
  NEAR: 0.07,
  DECAY: 0.022,
  CHARGE_COST: 1.0,
});

export const CAMERA = Object.freeze({
  DISTANCE: 4.9,
  HEIGHT: 1.35,
  SHOULDER: 0.7,
  SENSITIVITY: 0.0022,
  PITCH_LIMIT: Math.PI * 0.46,
  FOV_KICK: 16,
  NEAR: 0.25,
  FAR: 6000,
});

export const SEA_Y = -46;
export const DEATH_Y = -40;

export const COLORS = Object.freeze({
  LEFT: 0xff3b4e,
  RIGHT: 0x2f9bff,
  GOLD: 0xffc66b,
  WHITE: 0xfff4e2,
});
