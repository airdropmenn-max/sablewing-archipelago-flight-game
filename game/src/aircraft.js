// aircraft.js — one job: the Sablewing itself, drawn big in chase view with
// wing, tail, canopy, prop blur, gear, flaps and nav lights, plus the lit
// cockpit dashboard for the inside camera. Instruments you can read.

import { PALETTE, clamp, headingDeg } from './config.js';

// One round, back-lit instrument. Used by the cockpit and the HUD cluster.
export function drawGauge(ctx, x, y, r, label, valueText, fraction, colour = PALETTE.amber) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,18,26,0.92)';
  ctx.strokeStyle = 'rgba(190,225,235,0.75)'; ctx.lineWidth = Math.max(1.5, r * 0.045);
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  const glow = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  glow.addColorStop(0, 'rgba(255,190,90,0.20)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.72 : r * 0.82;
    ctx.strokeStyle = i >= 9 ? PALETTE.red : 'rgba(230,245,248,0.9)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = Math.max(2.4, r * 0.07); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(needle) * r * 0.8, y + Math.sin(needle) * r * 0.8); ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#dfe9ec'; ctx.beginPath(); ctx.arc(x, y, r * 0.11, 0, 7); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(200,228,236,0.95)';
  ctx.font = `700 ${Math.max(9, r * 0.27)}px system-ui, sans-serif`;
  ctx.fillText(label, x, y + r * 0.46);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(11, r * 0.37)}px system-ui, sans-serif`;
  ctx.fillText(valueText, x, y + r * 0.84);
  ctx.restore();
}

function wingPanel(ctx, side, u, plane, flex) {
  // One tapered wing half with aileron, flap, red tip and registration letters.
  const tipX = side * 342 * u, tipY = (-6 + flex) * u;
  const rootLead = side * 34 * u, rootTrail = side * 40 * u;
  ctx.beginPath();
  ctx.moveTo(rootLead, -34 * u);
  ctx.lineTo(tipX, tipY - 17 * u);
  ctx.quadraticCurveTo(side * 356 * u, tipY, tipX, tipY + 15 * u);
  ctx.lineTo(rootTrail, 34 * u);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, -40 * u, 0, 40 * u);
  grad.addColorStop(0, '#faf5e6'); grad.addColorStop(1, PALETTE.wingShade);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = 'rgba(70,60,40,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Red tip band and a sun stripe.
  ctx.save(); ctx.clip();
  ctx.fillStyle = PALETTE.stripe;
  ctx.fillRect(side > 0 ? 292 * u : -356 * u, -46 * u, 64 * u, 92 * u);
  ctx.fillStyle = 'rgba(255,182,72,0.85)';
  ctx.fillRect(side > 0 ? 278 * u : -292 * u, -46 * u, 14 * u, 92 * u);
  ctx.restore();
  // Aileron hinge and flap, deflected when the pilot asks for them.
  const flapDrop = plane.flaps && Math.abs(side) ? 9 * u : 0;
  ctx.strokeStyle = 'rgba(70,60,40,0.65)'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(side * 96 * u, 22 * u + flapDrop * 0.4);
  ctx.lineTo(side * 196 * u, 14 * u + flapDrop * 0.4);
  ctx.lineTo(side * 196 * u, 27 * u + flapDrop);
  ctx.lineTo(side * 96 * u, 34 * u + flapDrop);
  ctx.closePath();
  ctx.fillStyle = plane.flaps ? '#cbbd97' : 'rgba(190,175,140,0.35)'; ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(side * 208 * u, 12 * u); ctx.lineTo(side * 326 * u, tipY + 8 * u); ctx.stroke();
  // Rivet rows and panel seams.
  ctx.fillStyle = 'rgba(90,80,60,0.5)';
  for (let i = 0; i < 9; i++) {
    const x = side * (70 + i * 30) * u;
    ctx.beginPath(); ctx.arc(x, (-18 + i * 1.1) * u, 1.5 * u, 0, 7); ctx.fill();
  }
  if (side > 0) {
    ctx.save();
    ctx.translate(150 * u, 2 * u); ctx.rotate(0.035);
    ctx.fillStyle = 'rgba(40,60,80,0.8)';
    ctx.font = `900 ${25 * u}px system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('SW-09', 0, 0);
    ctx.restore();
  }
  // Navigation light: red port, green starboard, both glowing.
  const light = side < 0 ? '#ff4040' : '#38e06c';
  const glow = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, 26 * u);
  glow.addColorStop(0, light); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(tipX, tipY, 26 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(tipX, tipY, 4.5 * u, 0, 7); ctx.fill();
}

export function drawAircraftChase(ctx, width, height, plane, time, showCargo) {
  const u = Math.min(width, height) / 860;
  const cx = width / 2, cy = height * 0.645 + plane.pitch * height * 0.05;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.58);
  const flex = Math.sin(time * 7) * 1.6 + Math.abs(plane.roll) * 7;

  // Propeller blur at the far nose, with two ghost blades.
  ctx.save(); ctx.translate(0, -158 * u);
  ctx.fillStyle = 'rgba(30,36,42,0.10)';
  ctx.beginPath(); ctx.ellipse(0, 0, 92 * u, 15 * u, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,36,42,0.32)'; ctx.lineWidth = 4 * u; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const a = plane.propAngle + i * Math.PI;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 100 * u, Math.sin(a) * 19 * u); ctx.stroke();
  }
  ctx.restore();

  wingPanel(ctx, -1, u, plane, flex);
  wingPanel(ctx, 1, u, plane, flex);

  // Landing gear legs and wheels, down only when the pilot put them down.
  if (plane.gear) for (const side of [-1, 1]) {
    ctx.strokeStyle = '#4a545e'; ctx.lineWidth = 7 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(side * 62 * u, 26 * u); ctx.lineTo(side * 84 * u, 82 * u); ctx.stroke();
    ctx.fillStyle = '#1c2228';
    ctx.beginPath(); ctx.ellipse(side * 88 * u, 94 * u, 13 * u, 19 * u, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8d2d8';
    ctx.beginPath(); ctx.arc(side * 88 * u, 94 * u, 6 * u, 0, 7); ctx.fill();
  }

  // Fuselage: cream spine tapering to the cowling, red cheatline each side.
  const body = ctx.createLinearGradient(-46 * u, 0, 46 * u, 0);
  body.addColorStop(0, '#cbbfa2'); body.addColorStop(0.5, '#fbf6e8'); body.addColorStop(1, '#c4b596');
  ctx.beginPath();
  ctx.moveTo(-17 * u, -162 * u);
  ctx.quadraticCurveTo(-42 * u, -90 * u, -44 * u, -10 * u);
  ctx.quadraticCurveTo(-40 * u, 78 * u, -24 * u, 148 * u);
  ctx.lineTo(24 * u, 148 * u);
  ctx.quadraticCurveTo(40 * u, 78 * u, 44 * u, -10 * u);
  ctx.quadraticCurveTo(42 * u, -90 * u, 17 * u, -162 * u);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(70,60,40,0.6)'; ctx.lineWidth = 1.8; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = PALETTE.stripe; ctx.lineWidth = 7 * u;
    ctx.beginPath();
    ctx.moveTo(side * 20 * u, -140 * u);
    ctx.quadraticCurveTo(side * 40 * u, -40 * u, side * 27 * u, 128 * u);
    ctx.stroke();
    // Exhaust stubs with a heat shimmer dot.
    ctx.fillStyle = '#5a4632';
    ctx.beginPath(); ctx.ellipse(side * 30 * u, -118 * u, 6 * u, 11 * u, side * 0.4, 0, 7); ctx.fill();
  }
  // Cowling top and spinner.
  ctx.fillStyle = PALETTE.stripe;
  ctx.beginPath(); ctx.ellipse(0, -152 * u, 19 * u, 24 * u, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#f7e8c8';
  ctx.beginPath(); ctx.ellipse(0, -160 * u, 8 * u, 12 * u, 0, 0, 7); ctx.fill();

  // Canopy glass with the pilot's helmet and a fluttering orange scarf.
  const glass = ctx.createLinearGradient(0, -104 * u, 0, -8 * u);
  glass.addColorStop(0, '#cdeef7'); glass.addColorStop(0.55, PALETTE.glass); glass.addColorStop(1, '#5d93a8');
  ctx.beginPath(); ctx.ellipse(0, -56 * u, 27 * u, 52 * u, 0, 0, 7);
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(40,70,90,0.8)'; ctx.lineWidth = 3 * u; ctx.stroke();
  ctx.fillStyle = '#7a4a2b';
  ctx.beginPath(); ctx.arc(0, -52 * u, 15 * u, 0, 7); ctx.fill();           // helmet
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(0, -44 * u, 10 * u, 0, 7); ctx.fill();           // face
  ctx.fillStyle = 'rgba(20,30,40,0.9)';
  ctx.fillRect(-11 * u, -52 * u, 22 * u, 6 * u);                            // goggles
  ctx.strokeStyle = '#ff7a2f'; ctx.lineWidth = 7 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(10 * u, -38 * u);
  ctx.quadraticCurveTo(34 * u, -18 * u + Math.sin(time * 11) * 7 * u,
    26 * u, 14 * u + Math.sin(time * 13 + 1) * 9 * u); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-11 * u, -78 * u, 6 * u, 20 * u, 0.35, 0, 7); ctx.fill();
  // Canopy frame bars.
  ctx.strokeStyle = 'rgba(40,70,90,0.75)'; ctx.lineWidth = 2.4 * u;
  ctx.beginPath(); ctx.moveTo(-26 * u, -58 * u); ctx.lineTo(26 * u, -58 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -108 * u); ctx.lineTo(0, -6 * u); ctx.stroke();

  // Cargo crate slung under the belly on the delivery sortie.
  if (showCargo) {
    ctx.fillStyle = '#a9743f';
    ctx.fillRect(-30 * u, 34 * u, 60 * u, 42 * u);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3 * u;
    ctx.strokeRect(-30 * u, 34 * u, 60 * u, 42 * u);
    ctx.beginPath();
    ctx.moveTo(-30 * u, 34 * u); ctx.lineTo(30 * u, 76 * u);
    ctx.moveTo(30 * u, 34 * u); ctx.lineTo(-30 * u, 76 * u); ctx.stroke();
    ctx.fillStyle = '#fff3d8'; ctx.font = `900 ${15 * u}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText('MAIL', 0, 60 * u);
  }

  // Tail: stabiliser, red fin with a white gull, rudder hinge, tail light.
  ctx.beginPath();
  ctx.moveTo(-158 * u, 128 * u); ctx.lineTo(-30 * u, 112 * u); ctx.lineTo(30 * u, 112 * u);
  ctx.lineTo(158 * u, 128 * u); ctx.lineTo(150 * u, 148 * u); ctx.lineTo(-150 * u, 148 * u);
  ctx.closePath();
  ctx.fillStyle = '#efe6d0'; ctx.fill();
  ctx.strokeStyle = 'rgba(70,60,40,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = PALETTE.stripe;
  ctx.fillRect(-158 * u, 124 * u, 30 * u, 26 * u); ctx.fillRect(128 * u, 124 * u, 30 * u, 26 * u);
  ctx.beginPath();
  ctx.moveTo(-7 * u, 62 * u); ctx.quadraticCurveTo(0, 118 * u, -9 * u, 154 * u);
  ctx.lineTo(13 * u, 154 * u); ctx.quadraticCurveTo(16 * u, 104 * u, 9 * u, 66 * u);
  ctx.closePath();
  ctx.fillStyle = PALETTE.stripe; ctx.fill();
  ctx.strokeStyle = 'rgba(90,30,18,0.7)'; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.4 * u; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6 * u, 104 * u); ctx.quadraticCurveTo(1 * u, 94 * u, 8 * u, 104 * u); ctx.stroke();
  const tailGlow = ctx.createRadialGradient(2 * u, 152 * u, 1, 2 * u, 152 * u, 20 * u);
  tailGlow.addColorStop(0, 'rgba(255,255,255,0.95)'); tailGlow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = tailGlow;
  ctx.beginPath(); ctx.arc(2 * u, 152 * u, 20 * u, 0, 7); ctx.fill();
  // Antenna mast and wire to the fin.
  ctx.strokeStyle = 'rgba(40,50,60,0.8)'; ctx.lineWidth = 2 * u;
  ctx.beginPath(); ctx.moveTo(0, -2 * u); ctx.lineTo(0, -20 * u); ctx.stroke();
  ctx.lineWidth = 1.1 * u;
  ctx.beginPath(); ctx.moveTo(0, -20 * u); ctx.lineTo(2 * u, 70 * u); ctx.stroke();
  ctx.restore();
}

export function drawCockpit(ctx, width, height, plane, time) {
  const u = Math.min(width, height) / 800;
  // Nose and prop arc below the windscreen centre.
  ctx.save();
  ctx.translate(width / 2, height * 0.78);
  ctx.rotate(-plane.roll * 0.25);
  ctx.fillStyle = 'rgba(30,36,42,0.09)';
  ctx.beginPath(); ctx.ellipse(0, -118 * u, 205 * u, 36 * u, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,36,42,0.28)'; ctx.lineWidth = 6 * u; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const a = plane.propAngle + i * Math.PI;
    ctx.beginPath(); ctx.moveTo(0, -118 * u);
    ctx.lineTo(Math.cos(a) * 225 * u, -118 * u + Math.sin(a) * 42 * u); ctx.stroke();
  }
  const nose = ctx.createLinearGradient(-70 * u, 0, 70 * u, 0);
  nose.addColorStop(0, '#b8a888'); nose.addColorStop(0.5, '#f3ede0'); nose.addColorStop(1, '#b0a07e');
  ctx.beginPath();
  ctx.moveTo(-34 * u, -128 * u); ctx.lineTo(34 * u, -128 * u);
  ctx.lineTo(86 * u, 60 * u); ctx.lineTo(-86 * u, 60 * u); ctx.closePath();
  ctx.fillStyle = nose; ctx.fill();
  ctx.fillStyle = PALETTE.stripe; ctx.fillRect(-7 * u, -128 * u, 14 * u, 188 * u);
  ctx.restore();

  // Dashboard: a wide lit panel with five real instruments and warning lamps.
  const panelY = height * 0.735, panelH = height * 0.265;
  const panel = ctx.createLinearGradient(0, panelY, 0, height);
  panel.addColorStop(0, '#2b3d47'); panel.addColorStop(0.12, '#16262e'); panel.addColorStop(1, '#0a161d');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(0, height); ctx.lineTo(0, panelY + 46 * u);
  ctx.quadraticCurveTo(width / 2, panelY - 34 * u, width, panelY + 46 * u);
  ctx.lineTo(width, height); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(150,220,235,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  const knots = Math.round(plane.speed * 1.944);
  const feet = Math.round(plane.y * 3.281 / 10) * 10;
  const gy = panelY + panelH * 0.46, gr = Math.min(74 * u, panelH * 0.36);
  const spread = Math.min(width * 0.165, 215 * u);
  drawGauge(ctx, width / 2 - spread * 2, gy, gr, 'SPEED kt', String(knots), plane.speed / 110);
  drawGauge(ctx, width / 2 - spread, gy, gr, 'ALT ft', String(feet), plane.y / 620, PALETTE.cyan);
  drawGauge(ctx, width / 2, gy, gr * 1.08, 'HEADING', `${String(headingDeg(plane.heading)).padStart(3, '0')}°`,
    headingDeg(plane.heading) / 360, PALETTE.green);
  drawGauge(ctx, width / 2 + spread, gy, gr, 'FUEL', `${Math.round(plane.fuel)}%`, plane.fuel / 100,
    plane.fuel < 22 ? PALETTE.red : PALETTE.amber);
  drawGauge(ctx, width / 2 + spread * 2, gy, gr, 'CLIMB m/s',
    `${plane.verticalSpeed >= 0 ? '+' : ''}${plane.verticalSpeed.toFixed(1)}`,
    0.5 + plane.verticalSpeed / 36, PALETTE.cyan);
  // Warning lamps row.
  const lamps = [
    ['STALL', plane.stalled, PALETTE.red], ['GEAR', plane.gear, PALETTE.green],
    ['FLAPS', plane.flaps, PALETTE.amber], ['FUEL LOW', plane.fuel < 22, PALETTE.red],
    ['DAMAGE', plane.damage > 25, PALETTE.red],
  ];
  lamps.forEach(([label, lit, colour], i) => {
    const x = width / 2 + (i - 2) * 128 * u, y = panelY + panelH * 0.855;
    ctx.fillStyle = lit ? colour : 'rgba(70,90,100,0.55)';
    if (lit && label === 'STALL' && Math.sin(time * 10) > 0) ctx.fillStyle = '#5c1a1a';
    ctx.beginPath(); ctx.arc(x - 34 * u, y - 6 * u, 8 * u, 0, 7); ctx.fill();
    ctx.fillStyle = lit ? '#ffffff' : 'rgba(170,195,205,0.7)';
    ctx.font = `800 ${16 * u}px system-ui, sans-serif`; ctx.textAlign = 'left';
    ctx.fillText(label, x - 20 * u, y);
  });
  // Yoke, turning with the pilot's roll input, and the throttle lever.
  ctx.save();
  ctx.translate(width / 2, height * 1.045); ctx.rotate(plane.roll * 0.8);
  ctx.strokeStyle = '#0d1419'; ctx.lineWidth = 14 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 80 * u, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -34 * u); ctx.lineTo(0, 30 * u); ctx.stroke();
  ctx.restore();
  const leverX = width * 0.905, leverTop = panelY + panelH * 0.24, leverBot = panelY + panelH * 0.78;
  ctx.strokeStyle = 'rgba(200,225,235,0.6)'; ctx.lineWidth = 4 * u;
  ctx.beginPath(); ctx.moveTo(leverX, leverTop); ctx.lineTo(leverX, leverBot); ctx.stroke();
  const knobY = leverBot - plane.throttle * (leverBot - leverTop);
  ctx.fillStyle = PALETTE.stripe;
  ctx.beginPath(); ctx.arc(leverX, knobY, 15 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = `800 ${15 * u}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('THR', leverX, leverBot + 26 * u);
  // Windscreen pillars.
  ctx.strokeStyle = 'rgba(16,34,44,0.92)'; ctx.lineWidth = 26 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-8, height * 0.80); ctx.lineTo(width * 0.16, -10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(width + 8, height * 0.80); ctx.lineTo(width * 0.84, -10); ctx.stroke();
  ctx.lineWidth = 18 * u;
  ctx.beginPath(); ctx.moveTo(width * 0.16, 4); ctx.lineTo(width * 0.84, 4); ctx.stroke();
}
