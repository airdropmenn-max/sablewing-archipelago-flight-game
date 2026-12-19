// render-world.js — one job: draw the archipelago in chase/cockpit view.
// A hand-rolled perspective projection over a heightfield mesh: sea, islands
// with snow-capped volcano, runway with lights, rings, lighthouse, turbines,
// boats, village, trees, clouds and birds — all from the terrain height data.

import { WORLD, PALETTE, clamp, hash2 } from './config.js';
import { terrainHeight, groundColour, TREES, HOUSES, BOATS, LIGHTHOUSE, TURBINES, TOWER, HANGARS } from './terrain.js';

export function makeCamera(plane, width, height, mode) {
  const cockpit = mode === 'cockpit';
  const back = cockpit ? -1.5 : 37, up = cockpit ? 2.4 : 12.5;
  const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
  const cam = { x: plane.x - fx * back, y: plane.y + up, z: plane.z - fz * back };
  const pitch = cockpit ? plane.pitch : plane.pitch * 0.52 - 0.05;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = { x: fx * cp, y: sp, z: fz * cp };
  const right = { x: Math.cos(plane.heading), y: 0, z: Math.sin(plane.heading) };
  const upv = { x: right.y * fwd.z - right.z * fwd.y,
                y: right.z * fwd.x - right.x * fwd.z,
                z: right.x * fwd.y - right.y * fwd.x };
  const focal = height * 1.04;
  const camRoll = plane.roll * (cockpit ? 0.85 : 0.42);
  const cr = Math.cos(camRoll), sr = Math.sin(camRoll);
  return {
    pos: cam, pitch, focal, width, height,
    project(x, y, z) {
      const rx = x - cam.x, ry = y - cam.y, rz = z - cam.z;
      const cx = rx * right.x + ry * right.y + rz * right.z;
      const cy = rx * upv.x + ry * upv.y + rz * upv.z;
      const cz = rx * fwd.x + ry * fwd.y + rz * fwd.z;
      if (cz < 3) return null;
      let sx = cx / cz * focal, sy = -cy / cz * focal;
      const ox = sx * cr - sy * sr, oy = sx * sr + sy * cr;
      return { x: width / 2 + ox, y: height / 2 + oy, depth: cz, scale: focal / cz };
    },
    distanceTo(x, y, z) { return Math.hypot(x - plane.x, y - plane.y, z - plane.z); },
  };
}

function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function drawSkyAndSea(ctx, cam, time) {
  const { width: W, height: H } = cam;
  const horizonY = H / 2 + Math.tan(cam.pitch) * cam.focal;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizonY));
  sky.addColorStop(0, PALETTE.skyTop); sky.addColorStop(0.65, PALETTE.skyMid);
  sky.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const sea = ctx.createLinearGradient(0, horizonY, 0, H);
  sea.addColorStop(0, '#7fc3cf'); sea.addColorStop(0.25, PALETTE.seaShallow);
  sea.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = sea; ctx.fillRect(0, Math.max(0, horizonY), W, H);
  // Low morning sun in the north-west, the light the whole scene is lit by.
  const sun = cam.project(cam.pos.x - 2600, cam.pos.y + 1150, cam.pos.z - 3400);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.18, 'rgba(255,224,150,0.55)');
    glow.addColorStop(1, 'rgba(255,224,150,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sun.x, sun.y, 190, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(sun.x, sun.y, 26, 0, 7); ctx.fill();
  }
  void time;
}

function drawTerrainMesh(ctx, cam, plane) {
  const step = WORLD.terrainStep, radius = WORLD.terrainRadius;
  const cx = Math.round(plane.x / step) * step, cz = Math.round(plane.z / step) * step;
  const n = Math.ceil(radius / step);
  const heights = [], points = [];
  for (let j = -n; j <= n; j++) {
    heights.push([]); points.push([]);
    for (let i = -n; i <= n; i++) {
      const x = cx + i * step, z = cz + j * step;
      const h = terrainHeight(x, z);
      heights[j + n].push(h);
      points[j + n].push(cam.project(x, Math.max(h, -4), z));
    }
  }
  const cells = [];
  for (let j = 0; j < 2 * n; j++) for (let i = 0; i < 2 * n; i++) {
    const corners = [points[j][i], points[j][i + 1], points[j + 1][i + 1], points[j + 1][i]];
    if (corners.some((p) => !p)) continue;
    const hs = [heights[j][i], heights[j][i + 1], heights[j + 1][i + 1], heights[j + 1][i]];
    const avgH = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
    const slope = (Math.max(...hs) - Math.min(...hs)) / step;
    const depth = (corners[0].depth + corners[2].depth) / 2;
    if (depth > radius + 700) continue;
    cells.push({ corners, depth, colour: groundColour(avgH, slope, i - n + cx / step, j - n + cz / step) });
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const cell of cells) {
    poly(ctx, cell.corners, cell.colour);
    ctx.strokeStyle = cell.colour; ctx.lineWidth = 1.2; ctx.stroke();
  }
}

function groundQuad(ctx, cam, x, z, w, l, y, colour) {
  const pts = [[x - w / 2, z - l / 2], [x + w / 2, z - l / 2], [x + w / 2, z + l / 2], [x - w / 2, z + l / 2]]
    .map(([px, pz]) => cam.project(px, y, pz));
  if (pts.some((p) => !p)) return;
  poly(ctx, pts, colour);
}

function drawRunway(ctx, cam, plane, time) {
  const rw = WORLD.runway, y = rw.elevation + 0.35;
  groundQuad(ctx, cam, rw.x, rw.z, rw.width + 26, rw.length + 60, y - 0.2, '#8a9a6b'); // mown shoulder
  groundQuad(ctx, cam, rw.x, rw.z, rw.width, rw.length, y, '#3c4148');                 // asphalt
  groundQuad(ctx, cam, rw.x, rw.z, rw.width - 4, rw.length - 4, y + 0.05, '#454b54');
  for (let d = -rw.length / 2 + 46; d < rw.length / 2 - 30; d += 44)                  // centreline
    groundQuad(ctx, cam, rw.x, rw.z + d, 2.4, 22, y + 0.12, '#f5f2e4');
  for (const end of [-1, 1]) for (let i = -3; i <= 3; i++)                            // threshold bars
    groundQuad(ctx, cam, rw.x + i * 5.6, rw.z + end * (rw.length / 2 - 20), 3.2, 30, y + 0.12, '#f5f2e4');
  // Edge lights and PAPI glide lights: instruments on the ground, lit.
  for (let d = -rw.length / 2; d <= rw.length / 2; d += 56) for (const side of [-1, 1]) {
    const p = cam.project(rw.x + side * (rw.width / 2 + 3), y + 1.2, rw.z + d);
    if (!p) continue;
    const r = clamp(p.scale * 1.5, 1.4, 5);
    ctx.fillStyle = 'rgba(255,214,120,0.35)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
  }
  const glide = plane.y - rw.elevation - Math.max(0, plane.z - rw.length / 2) * 0.052;
  for (let i = 0; i < 4; i++) {
    const p = cam.project(rw.x - rw.width / 2 - 12 - i * 5, y + 1.4, rw.z + rw.length / 2 - 90);
    if (!p) continue;
    ctx.fillStyle = glide > (i - 1.5) * 7 ? '#ffffff' : '#ff4040';
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 1.7, 1.6, 6), 0, 7); ctx.fill();
  }
  // Windsock, flapping in the same gust the flight model feels.
  const base = cam.project(rw.x + 52, y, rw.z + 150), top = cam.project(rw.x + 52, y + 11, rw.z + 150);
  if (base && top) {
    ctx.strokeStyle = '#e8ecec'; ctx.lineWidth = Math.max(1.5, top.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const flap = Math.sin(time * 6) * 0.25;
    const tip = cam.project(rw.x + 52 + 9, y + 10 + flap * 3, rw.z + 150 + flap * 5);
    if (tip) {
      ctx.strokeStyle = '#ff7a2f'; ctx.lineWidth = Math.max(3, top.scale * 1.7); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(tip.x, tip.y); ctx.stroke(); ctx.lineCap = 'butt';
    }
  }
}

function drawBox(ctx, cam, x, z, w, d, h, wall, roof) {
  const gy = terrainHeight(x, z);
  const c = [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
  const base = c.map(([dx, dz]) => cam.project(x + dx, gy, z + dz));
  const top = c.map(([dx, dz]) => cam.project(x + dx, gy + h, z + dz));
  if (base.some((p) => !p) || top.some((p) => !p)) return;
  const order = [0, 1, 2, 3].sort((a, b) =>
    ((base[b].depth + base[(b + 1) % 4].depth) - (base[a].depth + base[(a + 1) % 4].depth)));
  for (const i of order) {
    const j = (i + 1) % 4;
    poly(ctx, [base[i], base[j], top[j], top[i]], i % 2 ? wall : shade(wall, -22));
  }
  poly(ctx, top, roof);
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp((n >> 8 & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawProps(ctx, cam, plane, time) {
  const items = [];
  const add = (x, y, z, fn) => { const d = cam.distanceTo(x, y, z); if (d < 2400) items.push({ d, fn }); };

  for (const t of TREES) add(t.x, t.h, t.z, () => {
    const base = cam.project(t.x, t.h, t.z);
    const top = cam.project(t.x, t.h + 13 + t.seed * 8, t.z);
    if (!base || !top) return;
    const w = clamp(base.scale * (5 + t.seed * 3), 1, 26);
    ctx.fillStyle = t.seed > 0.6 ? '#24512f' : '#2e6b3c';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - w, base.y); ctx.lineTo(base.x + w, base.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(70,150,80,0.8)';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - w * 0.45, base.y - (base.y - top.y) * 0.35);
    ctx.lineTo(base.x + w * 0.2, base.y - (base.y - top.y) * 0.35); ctx.closePath(); ctx.fill();
  });
  for (const house of HOUSES) add(house.x, house.h, house.z, () =>
    drawBox(ctx, cam, house.x, house.z, 15, 12, 7.5,
      house.seed > 0.5 ? '#f0e2c8' : '#e8d8e2', house.seed > 0.4 ? '#b5502f' : '#7a4a35'));
  for (const hangar of HANGARS) add(hangar.x, 20, hangar.z, () =>
    drawBox(ctx, cam, hangar.x, hangar.z, 44, 34, 15, '#9fb4ba', '#5d7078'));
  add(TOWER.x, 30, TOWER.z, () => {
    drawBox(ctx, cam, TOWER.x, TOWER.z, 13, 13, 30, '#e6e0d0', '#3d5a66');
    drawBox(ctx, cam, TOWER.x, TOWER.z, 17, 17, 7, '#274b5c', '#16262e'); // glass cab
  });
  add(LIGHTHOUSE.x, LIGHTHOUSE.h + 20, LIGHTHOUSE.z, () => {
    const base = cam.project(LIGHTHOUSE.x, LIGHTHOUSE.h, LIGHTHOUSE.z);
    const top = cam.project(LIGHTHOUSE.x, LIGHTHOUSE.h + 34, LIGHTHOUSE.z);
    if (!base || !top) return;
    const w = clamp(base.scale * 6, 2, 30);
    for (let i = 0; i < 4; i++) {
      const y0 = base.y + (top.y - base.y) * i / 4, y1 = base.y + (top.y - base.y) * (i + 1) / 4;
      const w0 = w * (1 - i * 0.1), w1 = w * (1 - (i + 1) * 0.1);
      poly(ctx, [{x: base.x - w0, y: y0}, {x: base.x + w0, y: y0},
                 {x: base.x + w1, y: y1}, {x: base.x - w1, y: y1}],
           i % 2 ? '#f2ede0' : '#d94f30');
    }
    const beamAngle = time * 0.55;
    const beamEnd = cam.project(LIGHTHOUSE.x + Math.cos(beamAngle) * 520,
      LIGHTHOUSE.h + 30, LIGHTHOUSE.z + Math.sin(beamAngle) * 520);
    if (beamEnd) {
      ctx.fillStyle = 'rgba(255,240,170,0.16)';
      ctx.beginPath(); ctx.moveTo(top.x, top.y);
      ctx.lineTo(beamEnd.x, beamEnd.y - 26); ctx.lineTo(beamEnd.x, beamEnd.y + 26);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(top.x, top.y, clamp(top.scale * 3, 2, 9), 0, 7); ctx.fill();
  });
  for (const turbine of TURBINES) add(turbine.x, turbine.h + 30, turbine.z, () => {
    const base = cam.project(turbine.x, turbine.h, turbine.z);
    const hub = cam.project(turbine.x, turbine.h + 42, turbine.z);
    if (!base || !hub) return;
    ctx.strokeStyle = '#eef3f3'; ctx.lineWidth = clamp(hub.scale * 1.1, 1, 5);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
    const blade = clamp(hub.scale * 21, 3, 90);
    ctx.lineWidth = clamp(hub.scale * 0.8, 1, 4);
    for (let i = 0; i < 3; i++) {
      const a = time * 1.7 + i * Math.PI * 2 / 3;
      ctx.beginPath(); ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade); ctx.stroke();
    }
  });
  for (const boat of BOATS) add(boat.x, 2, boat.z, () => {
    const p = cam.project(boat.x + Math.sin(time * 0.05 + boat.heading) * 30, 1.5,
      boat.z + Math.cos(time * 0.04) * 18);
    if (!p) return;
    const s = clamp(p.scale, 0.02, 2.2);
    ctx.fillStyle = 'rgba(240,250,250,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 3 * s, 30 * s, 5 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8a4b2d';
    ctx.beginPath();
    ctx.moveTo(p.x - 17 * s, p.y); ctx.lineTo(p.x + 19 * s, p.y);
    ctx.lineTo(p.x + 11 * s, p.y + 6 * s); ctx.lineTo(p.x - 10 * s, p.y + 6 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fbf6ea';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 30 * s); ctx.lineTo(p.x, p.y - 1 * s); ctx.lineTo(p.x + 15 * s, p.y - 2 * s);
    ctx.closePath(); ctx.fill();
  });

  items.sort((a, b) => b.d - a.d);
  for (const item of items) item.fn();
}

function ringFrame(rings, index, start) {
  const ring = rings[index];
  const prev = index === 0 ? start : rings[index - 1];
  const next = rings[index + 1] || { x: 0, y: 60, z: 0 };
  let nx = next.x - prev.x, ny = next.y - prev.y, nz = next.z - prev.z;
  const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
  // u = normal x world-up, v = normal x u
  let ux = nz, uy = 0, uz = -nx;
  const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uz /= ul;
  const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
  return { ring, u: { x: ux, y: uy, z: uz }, v: { x: vx, y: vy, z: vz } };
}

function drawRingsAndZone(ctx, cam, sortie, time) {
  const mission = sortie.mission;
  mission.rings.forEach((ring, i) => {
    const { u, v } = ringFrame(mission.rings, i, mission.start);
    const isNext = i === sortie.objectiveIndex && !sortie.finished;
    const done = i < sortie.objectiveIndex;
    const pts = [];
    for (let k = 0; k <= 36; k++) {
      const a = k / 36 * Math.PI * 2, c = Math.cos(a) * ring.r, s = Math.sin(a) * ring.r;
      const p = cam.project(ring.x + u.x * c + v.x * s, ring.y + u.y * c + v.y * s, ring.z + u.z * c + v.z * s);
      if (!p) return;
      pts.push(p);
    }
    const centre = cam.project(ring.x, ring.y, ring.z);
    if (isNext && centre) { // beacon beam to the sea so the goal reads at a glance
      const foot = cam.project(ring.x, Math.max(0, terrainHeight(ring.x, ring.z)), ring.z);
      if (foot) {
        const grad = ctx.createLinearGradient(centre.x, centre.y, foot.x, foot.y);
        grad.addColorStop(0, 'rgba(255,182,72,0.34)'); grad.addColorStop(1, 'rgba(255,182,72,0)');
        ctx.fillStyle = grad;
        const w = clamp(centre.scale * ring.r * 0.55, 3, 90);
        ctx.beginPath();
        ctx.moveTo(centre.x - w, centre.y); ctx.lineTo(centre.x + w, centre.y);
        ctx.lineTo(foot.x + w * 0.4, foot.y); ctx.lineTo(foot.x - w * 0.4, foot.y);
        ctx.closePath(); ctx.fill();
      }
    }
    const pulse = isNext ? 1 + Math.sin(time * 5) * 0.16 : 1;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = done ? 'rgba(87,227,137,0.4)' : isNext ? 'rgba(255,150,40,0.45)' : 'rgba(80,200,225,0.4)';
    ctx.lineWidth = clamp((centre ? centre.scale : 1) * 7 * pulse, 3, 30);
    ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    ctx.strokeStyle = done ? '#57e389' : isNext ? '#ffb648' : '#6fe3f2';
    ctx.lineWidth = clamp((centre ? centre.scale : 1) * 3.4 * pulse, 2, 15);
    ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = clamp((centre ? centre.scale : 1) * 1.3, 1, 5);
    ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    if (centre && cam.distanceTo(ring.x, ring.y, ring.z) < 1500) {
      ctx.fillStyle = isNext ? '#ffb648' : 'rgba(220,245,250,0.85)';
      ctx.font = `800 ${clamp(centre.scale * 17, 11, 30)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), centre.x, centre.y - ring.r * centre.scale - 8);
    }
  });

  const zone = mission.dropZone;
  if (zone && !sortie.cargoDropped) {
    const gy = Math.max(2, terrainHeight(zone.x, zone.z));
    const pts = [];
    for (let k = 0; k <= 28; k++) {
      const a = k / 28 * Math.PI * 2;
      const p = cam.project(zone.x + Math.cos(a) * zone.r, gy + 1.2, zone.z + Math.sin(a) * zone.r);
      if (!p) return;
      pts.push(p);
    }
    ctx.fillStyle = 'rgba(255,122,47,0.3)';
    ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ff7a2f'; ctx.lineWidth = 4; ctx.stroke();
    const centre = cam.project(zone.x, gy + 4, zone.z);
    if (centre) {
      ctx.fillStyle = '#fff'; ctx.font = `900 ${clamp(centre.scale * 20, 13, 30)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.fillText('DROP', centre.x, centre.y);
      // Orange smoke column so the zone is findable from altitude.
      for (let i = 0; i < 7; i++) {
        const p = cam.project(zone.x + Math.sin(time * 1.3 + i) * 5, gy + 10 + i * 15, zone.z);
        if (p) {
          ctx.fillStyle = `rgba(255,122,47,${0.5 - i * 0.06})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * (7 + i * 2.4), 2, 44), 0, 7); ctx.fill();
        }
      }
    }
  }
}

function drawCloudsAndBirds(ctx, cam, time) {
  for (let i = 0; i < 34; i++) {
    const seedX = hash2(i, 3.3) * 6400 - 3200, seedZ = hash2(i, 8.8) * 6400 - 3200;
    const x = ((seedX + time * 7 + 3200) % 6400) - 3200;
    const y = 285 + hash2(i, 5.1) * 130;
    const p = cam.project(x, y, seedZ);
    if (!p || p.depth > 4200) continue;
    const s = clamp(p.scale * 95, 4, 210);
    ctx.fillStyle = 'rgba(205,228,240,0.75)';
    for (const [dx, dy, r] of [[-0.8, 0.16, 0.52], [0, 0.2, 0.72], [0.8, 0.16, 0.55]]) {
      ctx.beginPath(); ctx.ellipse(p.x + dx * s, p.y + dy * s * 0.5, r * s, r * s * 0.4, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [dx, dy, r] of [[-0.9, 0.1, 0.5], [-0.38, -0.2, 0.78], [0.28, -0.13, 0.92], [0.9, 0.12, 0.56]]) {
      ctx.beginPath(); ctx.ellipse(p.x + dx * s, p.y + dy * s * 0.5, r * s, r * s * 0.44, 0, 0, 7); ctx.fill();
    }
  }
  // Two gull flocks circling the lighthouse and the atoll.
  for (const [cx, cy, cz] of [[-390, 130, -430], [1250, 110, -950]]) {
    for (let i = 0; i < 7; i++) {
      const a = time * 0.35 + i * 0.9;
      const p = cam.project(cx + Math.cos(a) * (70 + i * 14), cy + Math.sin(time + i) * 7,
        cz + Math.sin(a) * (70 + i * 14));
      if (!p) continue;
      const w = clamp(p.scale * 7, 2, 15), flap = Math.sin(time * 9 + i * 2) * w * 0.45;
      ctx.strokeStyle = 'rgba(30,50,60,0.8)'; ctx.lineWidth = Math.max(1.2, w * 0.16);
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y + flap); ctx.quadraticCurveTo(p.x, p.y - w * 0.35, p.x + w, p.y + flap);
      ctx.stroke();
    }
  }
}

export function drawWorld(ctx, width, height, plane, sortie, time, mode, particles) {
  const cam = makeCamera(plane, width, height, mode);
  drawSkyAndSea(ctx, cam, time);
  drawTerrainMesh(ctx, cam, plane);
  drawRunway(ctx, cam, plane, time);
  drawProps(ctx, cam, plane, time);
  drawRingsAndZone(ctx, cam, sortie, time);
  drawCloudsAndBirds(ctx, cam, time);
  // Plane shadow: the cheapest honest altimeter there is.
  const groundY = Math.max(0, terrainHeight(plane.x, plane.z));
  const shadow = cam.project(plane.x + 14, groundY + 0.6, plane.z + 8);
  if (shadow && mode === 'chase') {
    const agl = plane.y - groundY;
    ctx.fillStyle = `rgba(8,30,40,${clamp(0.42 - agl / 700, 0.05, 0.42)})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, clamp(shadow.scale * 17, 3, 90),
      clamp(shadow.scale * 5, 1, 26), 0, 0, 7);
    ctx.fill();
  }
  for (const pt of particles) {
    const p = cam.project(pt.x, pt.y, pt.z);
    if (!p) continue;
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * pt.size, 1, 42), 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  return cam;
}
