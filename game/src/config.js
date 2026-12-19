// config.js — one job: every shared constant for Sablewing Archipelago.
// World units are metres. Heading 0 faces north (-z), x is east, y is up.

export const WORLD = {
  seaLevel: 0,
  terrainRadius: 2450,     // how far the ground mesh reaches from the plane
  terrainStep: 92,         // mesh cell size; smaller is prettier and slower
  ceiling: 620,            // soft ceiling where the little engine gives up
  runway: { x: 0, z: 0, length: 560, width: 48, elevation: 14, headingDeg: 360 },
};

export const PLANE = {
  cruiseSpeed: 58,         // m/s, about 113 knots on the HUD
  stallSpeed: 21,          // clean wing, about 41 knots
  maxSpeed: 96,
  maxThrottle: 1,
  fuelCapacity: 100,
  fuelBurnPerSecond: 0.42, // at full throttle; a sortie is a fuel decision
  gearDragSpeed: 46,
  flapLiftSpeed: 23,       // with flaps she will fly the approach at 60 knots
};

export const PALETTE = {
  skyTop: '#3d7dc4', skyMid: '#79b5d9', skyHorizon: '#dcefe8',
  seaDeep: '#14608c', seaShallow: '#2e93b8', foam: '#e8f6f2',
  sand: '#e6cf9a', grass: '#5da653', grassDark: '#3f7d43', forest: '#2c5f3a',
  rock: '#7d7a72', snow: '#f4f8fa',
  ink: '#10222e', panel: 'rgba(10,26,36,0.82)', panelEdge: 'rgba(150,220,235,0.55)',
  amber: '#ffb648', green: '#57e389', red: '#ff5d5d', cyan: '#6fe3f2', paper: '#f2f7f5',
  fuselage: '#f3ede0', stripe: '#d94f30', wingShade: '#d9d0ba', glass: '#9fd8e8',
};

export const KEYS_HELP = [
  ['W / S or wheel', 'throttle up / down'],
  ['Mouse move', 'steer pitch and roll (hold to keep turning)'],
  ['Arrows / A D', 'pitch and roll from the keyboard'],
  ['Q / E', 'rudder left / right'],
  ['F', 'flaps'], ['G', 'landing gear'], ['B or Space', 'air brake'],
  ['X', 'drop cargo (delivery mission)'],
  ['C', 'chase / cockpit camera'], ['1 2 3', 'choose mission'],
  ['P or Esc', 'pause'], ['H', 'help'], ['R', 'restart sortie'], ['M', 'mute'],
];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const deg = (rad) => rad * 180 / Math.PI;
export const rad = (d) => d * Math.PI / 180;
// Deterministic hash so the archipelago is the same island chain every visit.
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
export function headingDeg(headingRad) {
  return ((Math.round(deg(headingRad)) % 360) + 360) % 360;
}
export function compassPoint(headingRad) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(headingDeg(headingRad) / 45) % 8];
}
