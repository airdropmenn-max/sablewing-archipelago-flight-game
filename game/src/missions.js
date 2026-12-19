// missions.js — one job: the three sorties and what counts as doing them well.
// Each mission is a chain of objectives; the flight model only reports facts
// (a ring crossed, cargo away, wheels down) and this file turns them into score.

export const MISSIONS = [
  {
    id: 'rings', name: '1 · Dawn Ring Run', short: 'RING RUN',
    brief: 'Thread all 8 rings around the archipelago, then land back on Sable Cay.',
    start: { x: 0, y: 150, z: 980, headingDeg: 0, speed: 56, throttle: 0.62 },
    fuel: 100, parSeconds: 150,
    rings: [
      { x: 0, y: 150, z: 260, r: 34 }, { x: 330, y: 175, z: -330, r: 32 },
      { x: 820, y: 150, z: -760, r: 32 }, { x: 1250, y: 185, z: -1180, r: 30 },
      { x: 560, y: 230, z: -1650, r: 30 }, { x: -420, y: 205, z: -1350, r: 30 },
      { x: -880, y: 160, z: -620, r: 32 }, { x: -430, y: 140, z: 240, r: 34 },
    ],
  },
  {
    id: 'delivery', name: '2 · Cargo for Palm Atoll', short: 'DELIVERY',
    brief: 'Carry the crate east, drop it (X) low over the orange zone, then come home and land.',
    start: { x: 0, y: 165, z: 900, headingDeg: 8, speed: 56, throttle: 0.66 },
    fuel: 88, parSeconds: 170,
    rings: [{ x: 620, y: 170, z: -420, r: 36 }],
    dropZone: { x: 1250, z: -950, r: 95 },
  },
  {
    id: 'landing', name: '3 · Dusk Landing Check', short: 'LANDING',
    brief: 'You are on a long final for runway 36. Gear down (G), flaps (F), touch down gently on the numbers.',
    start: { x: 26, y: 108, z: 1260, headingDeg: 357, speed: 44, throttle: 0.34 },
    fuel: 46, parSeconds: 95,
    rings: [{ x: 8, y: 74, z: 700, r: 30 }],
  },
];

export function newSortie(mission) {
  return {
    mission, objectiveIndex: 0, score: 0, elapsed: 0,
    ringsHit: 0, cargoDropped: false, cargoScore: 0,
    landed: false, landingGrade: '', finished: false, failed: '',
    message: mission.brief, messageUntil: 9,
  };
}

// The current thing to fly at, for the HUD marker and the beacon beam.
export function currentTarget(sortie) {
  const m = sortie.mission;
  if (sortie.finished) return null;
  if (sortie.objectiveIndex < m.rings.length) {
    const r = m.rings[sortie.objectiveIndex];
    return { ...r, kind: 'ring', label: `RING ${sortie.objectiveIndex + 1}/${m.rings.length}` };
  }
  if (m.dropZone && !sortie.cargoDropped) {
    return { x: m.dropZone.x, y: 70, z: m.dropZone.z, r: m.dropZone.r, kind: 'drop', label: 'DROP ZONE · X' };
  }
  return { x: 0, y: 30, z: 190, r: 60, kind: 'runway', label: 'LAND RUNWAY 36' };
}

export function onRingCrossed(sortie, centred) {
  sortie.ringsHit += 1;
  sortie.objectiveIndex += 1;
  const points = centred ? 300 : 180;
  sortie.score += points;
  sortie.message = centred ? `Dead centre! +${points}` : `Ring clipped through +${points}`;
  sortie.messageUntil = sortie.elapsed + 3.2;
  return points;
}

export function onCargoDropped(sortie, distanceToZone, altitude) {
  sortie.cargoDropped = true;
  const accuracy = Math.max(0, 1 - distanceToZone / 260);
  const lowBonus = altitude < 130 ? 150 : 0;
  sortie.cargoScore = Math.round(500 * accuracy) + lowBonus;
  sortie.score += sortie.cargoScore;
  sortie.message = distanceToZone < 95
    ? `Crate on the beach! +${sortie.cargoScore} — now fly home`
    : `Crate away, ${Math.round(distanceToZone)} m off the zone +${sortie.cargoScore}`;
  sortie.messageUntil = sortie.elapsed + 4;
}

// Grades a touchdown from descent rate, speed, alignment and where it touched.
export function gradeLanding({ descentRate, speed, headingErrorDeg, centreOffset }) {
  let points = 600;
  points -= Math.max(0, descentRate - 1.2) * 130;
  points -= Math.max(0, speed - 34) * 16;
  points -= headingErrorDeg * 14;
  points -= Math.abs(centreOffset) * 7;
  points = Math.max(60, Math.round(points));
  const grade = points >= 520 ? 'S — greased it' : points >= 420 ? 'A — smooth'
    : points >= 300 ? 'B — firm but fair' : points >= 180 ? 'C — a arrival, technically'
    : 'D — the runway survived';
  return { points, grade };
}

export function finishSortie(sortie, plane) {
  const timeBonus = Math.max(0, Math.round((sortie.mission.parSeconds - sortie.elapsed) * 4));
  const fuelBonus = Math.round(plane.fuel * 3);
  const damagePenalty = Math.round(plane.damage * 4);
  sortie.score += timeBonus + fuelBonus - damagePenalty;
  sortie.finished = true;
  sortie.breakdown = { timeBonus, fuelBonus, damagePenalty };
  return sortie.breakdown;
}
