// terrain.js — one job: the archipelago itself. Island shapes, the height
// function every other system asks, the runway strip, and where the trees,
// boats, lighthouse, turbines and village houses stand.

import { WORLD, hash2, clamp } from './config.js';

// name, centre, radius, peak height. The runway island is first and flattest;
// the volcano in the north-west is the landmark you navigate by.
export const ISLANDS = [
  { name: 'Sable Cay',    x: 0,     z: 0,     r: 620,  peak: 46 },
  { name: 'Volcano Isle', x: -1500, z: -1700, r: 980,  peak: 238 },
  { name: 'Palm Atoll',   x: 1250,  z: -950,  r: 560,  peak: 38 },
  { name: 'Twin Peaks',   x: 1500,  z: 850,   r: 760,  peak: 132 },
  { name: 'Gull Rock',    x: -1150, z: 1050,  r: 520,  peak: 74 },
  { name: 'Far Shoal',    x: 350,   z: -2350, r: 700,  peak: 58 },
  { name: 'South Garden', x: -350,  z: 2250,  r: 840,  peak: 66 },
];

function islandHeight(isle, x, z) {
  const dx = x - isle.x, dz = z - isle.z;
  const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
  if (d2 > 2.6) return -30;
  // A broad cone with a soft shoulder, plus ridges so slopes are not billiard balls.
  let h = isle.peak * Math.exp(-d2 * 1.55) - 16;
  h += Math.sin(x * 0.011 + z * 0.017) * 6 + Math.sin(x * 0.004 - z * 0.006) * 9;
  h *= clamp(1.25 - d2 * 0.55, 0, 1);
  return h;
}

// Ground height anywhere. The runway apron is ironed flat so landings are fair.
export function terrainHeight(x, z) {
  let h = -26;
  for (const isle of ISLANDS) h = Math.max(h, islandHeight(isle, x, z));
  const rw = WORLD.runway;
  const along = Math.abs(z - rw.z), across = Math.abs(x - rw.x);
  const flatAlong = rw.length / 2 + 130, flatAcross = rw.width / 2 + 95;
  if (along < flatAlong && across < flatAcross) {
    const t = clamp(Math.max(along / flatAlong, across / flatAcross), 0, 1);
    const blend = t * t * (3 - 2 * t);
    h = rw.elevation * (1 - blend) + h * blend;
  }
  return h;
}

export function isOverRunway(x, z, margin = 0) {
  const rw = WORLD.runway;
  return Math.abs(x - rw.x) <= rw.width / 2 + margin &&
         Math.abs(z - rw.z) <= rw.length / 2 + margin;
}

// Colour of one ground cell by height, slope and a stable per-cell variation.
export function groundColour(height, slope, cellX, cellZ) {
  const v = hash2(cellX, cellZ);
  if (height < -9) return v > 0.5 ? '#15648f' : '#17688f';        // open sea, near-solid
  if (height < -3.5) return v > 0.5 ? '#1d7ba6' : '#217fa8';
  if (height < -0.8) return v > 0.5 ? '#35a0bf' : '#3da6c2';     // shallows
  if (height < 1.4) return v > 0.62 ? '#eef7ee' : '#e3d3a4';     // foam flecks on sand
  if (height < 5.5) return v > 0.5 ? '#e6cf9a' : '#e0c892';      // sand
  if (height > 168) return v > 0.4 ? '#f4f8fa' : '#e6eff4';      // snow cap
  if (height > 108 || slope > 0.85) return v > 0.5 ? '#7d7a72' : '#747169';
  if (height > 52) return v > 0.5 ? '#2f633c' : '#33683f';       // high forest
  if (v > 0.78) return '#47864a';
  return v > 0.4 ? '#5da653' : '#59a251';                         // meadow, gentle variation
}

// Scenery placement, computed once from the height function so nothing floats.
function scatter(count, accept) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const a = hash2(guard * 3.1, 17.7) * Math.PI * 2;
    const d = 120 + hash2(guard * 7.3, 91.2) * 3000;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = terrainHeight(x, z);
    if (accept(x, z, h)) out.push({ x, z, h, seed: hash2(x, z) });
  }
  return out;
}

export const TREES = scatter(520, (x, z, h) =>
  h > 10 && h < 96 && !isOverRunway(x, z, 70) && hash2(x * 0.5, z * 0.5) > 0.25);
export const HOUSES = scatter(46, (x, z, h) =>
  h > 9 && h < 34 && Math.hypot(x - 190, z - 60) < 330 && !isOverRunway(x, z, 55));
export const BOATS = [
  { x: 520, z: -420, heading: 0.7 }, { x: -640, z: -300, heading: 2.4 },
  { x: 980, z: 260, heading: -0.5 }, { x: -420, z: 720, heading: 1.8 },
  { x: 300, z: -1500, heading: 3.0 },
];
export const LIGHTHOUSE = { x: -390, z: -430 };
LIGHTHOUSE.h = Math.max(6, terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z));
export const TURBINES = [
  { x: 1180, z: 620 }, { x: 1330, z: 760 }, { x: 1060, z: 800 },
].map((t) => ({ ...t, h: Math.max(10, terrainHeight(t.x, t.z)) }));
export const TOWER = { x: 120, z: -90 };
export const HANGARS = [{ x: 130, z: 120 }, { x: 130, z: 215 }];
