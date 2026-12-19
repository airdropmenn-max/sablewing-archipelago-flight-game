// hud.js — one job: everything the pilot reads. Compass tape, altitude /
// speed / heading instruments, fuel and damage, the mission card, target
// marker, warnings, clickable mission chips, pause / help / debrief panels.

import { PALETTE, KEYS_HELP, clamp, headingDeg, compassPoint } from './config.js';
import { currentTarget } from './missions.js';
import { altitudeAboveGround } from './flight-model.js';
import { drawGauge } from './aircraft.js';

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PALETTE.panel; ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.6; ctx.stroke();
}
function text(ctx, str, x, y, size, colour = '#ffffff', align = 'left', weight = 800) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}
function bar(ctx, x, y, w, h, fraction, colour, label, value) {
  text(ctx, label, x, y - 5, 14, 'rgba(205,232,240,0.95)');
  text(ctx, value, x + w, y - 5, 14, '#ffffff', 'right', 900);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * clamp(fraction, 0, 1)), h, h / 2); ctx.fill();
}

// Clickable chips, shared by the drawing code and the click handler in main.
export function hudButtons(width) {
  const buttons = [];
  for (let i = 0; i < 3; i++)
    buttons.push({ action: `mission${i}`, x: 18 + i * 118, y: 64, w: 110, h: 34 });
  buttons.push({ action: 'camera', x: width - 252, y: 64, w: 112, h: 34 });
  buttons.push({ action: 'pause', x: width - 132, y: 64, w: 52, h: 34 });
  buttons.push({ action: 'help', x: width - 72, y: 64, w: 54, h: 34 });
  return buttons;
}

function drawCompass(ctx, width, plane) {
  const cx = width / 2, y = 16, w = Math.min(430, width * 0.4);
  panel(ctx, cx - w / 2, y, w, 52, 12);
  const hdg = headingDeg(plane.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2 + 4, y + 3, w - 8, 46, 10); ctx.clip();
  for (let mark = Math.floor((hdg - 65) / 5) * 5; mark <= hdg + 65; mark += 5) {
    const degMark = ((mark % 360) + 360) % 360;
    const d = mark - hdg;
    const x = cx + d * (w / 130);
    const major = degMark % 45 === 0, mid = degMark % 15 === 0;
    ctx.strokeStyle = major ? PALETTE.amber : 'rgba(220,240,246,0.75)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, y + 34); ctx.lineTo(x, y + (major ? 16 : mid ? 22 : 27)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[degMark];
      text(ctx, label, x, y + 15, 15, degMark === 0 ? PALETTE.red : '#ffffff', 'center', 900);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.moveTo(cx - 8, y + 52); ctx.lineTo(cx + 8, y + 52); ctx.lineTo(cx, y + 40);
  ctx.closePath(); ctx.fill();
  panel(ctx, cx - 58, y + 54, 116, 34, 9);
  text(ctx, `${String(hdg).padStart(3, '0')}° ${compassPoint(plane.heading)}`,
    cx, y + 78, 21, '#ffffff', 'center', 900);
}

export function drawHud(ctx, width, height, plane, sortie, cam, time, ui) {
  const knots = Math.round(plane.speed * 1.944);
  const feet = Math.round(plane.y * 3.281 / 10) * 10;
  const agl = Math.max(0, Math.round(altitudeAboveGround(plane) * 3.281));

  // Title + mission chips (clickable) top-left; score + clock top-right.
  panel(ctx, 14, 12, 356, 44, 12);
  text(ctx, '✈ SABLEWING ARCHIPELAGO', 28, 41, 21, '#ffffff', 'left', 900);
  const labels = ['1 RINGS', '2 CARGO', '3 LANDING'];
  hudButtons(width).forEach((b, i) => {
    const active = i < 3 && sortie.mission === undefined ? false
      : i < 3 && ['rings', 'delivery', 'landing'][i] === sortie.mission.id;
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = active ? PALETTE.stripe : 'rgba(10,26,36,0.78)'; ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1.4; ctx.stroke();
    const label = i < 3 ? labels[i] : b.action === 'camera' ? (ui.mode === 'chase' ? 'COCKPIT' : 'CHASE')
      : b.action === 'pause' ? '❚❚' : 'HELP';
    text(ctx, label, b.x + b.w / 2, b.y + 23, 15, '#ffffff', 'center', 900);
  });
  panel(ctx, width - 252, 12, 238, 44, 12);
  const mins = Math.floor(sortie.elapsed / 60), secs = Math.floor(sortie.elapsed % 60);
  text(ctx, `SCORE ${sortie.score}`, width - 238, 41, 20, PALETTE.amber, 'left', 900);
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, width - 28, 41, 20, '#ffffff', 'right', 900);
  drawCompass(ctx, width, plane);

  // Mission card: objective, distance, progress.
  const target = currentTarget(sortie);
  panel(ctx, 14, 108, 318, 128, 14);
  text(ctx, sortie.mission.name.toUpperCase(), 28, 134, 16, PALETTE.cyan, 'left', 900);
  if (target) {
    const dist = Math.round(cam.distanceTo(target.x, target.y, target.z));
    text(ctx, target.label, 28, 162, 21, '#ffffff', 'left', 900);
    text(ctx, `${dist} m`, 318, 162, 21, PALETTE.amber, 'right', 900);
  } else {
    text(ctx, sortie.failed ? 'SORTIE LOST' : 'SORTIE COMPLETE', 28, 162, 21,
      sortie.failed ? PALETTE.red : PALETTE.green, 'left', 900);
  }
  // Objective pips: rings, then cargo, then the landing.
  const total = sortie.mission.rings.length + (sortie.mission.dropZone ? 1 : 0) + 1;
  const doneCount = sortie.ringsHit + (sortie.cargoDropped ? 1 : 0) + (sortie.landed ? 1 : 0);
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < doneCount ? PALETTE.green : i === doneCount ? PALETTE.amber : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(34 + i * 26, 188, 8, 0, 7); ctx.fill();
  }
  text(ctx, `Rings ${sortie.ringsHit}/${sortie.mission.rings.length}` +
    (sortie.mission.dropZone ? ` · Cargo ${sortie.cargoDropped ? 'away' : 'aboard'}` : '') +
    ` · ${sortie.landed ? 'Landed' : 'Airborne'}`, 28, 220, 15, 'rgba(220,240,246,0.95)');

  // Aircraft state card: the decisions — fuel, damage, throttle, configuration.
  const cardX = width - 258;
  panel(ctx, cardX, 108, 244, 168, 14);
  bar(ctx, cardX + 16, 140, 212, 13, plane.fuel / 100,
    plane.fuel < 22 ? PALETTE.red : PALETTE.amber, 'FUEL', `${Math.round(plane.fuel)}%`);
  bar(ctx, cardX + 16, 182, 212, 13, plane.damage / 100,
    plane.damage > 50 ? PALETTE.red : '#e88a4a', 'DAMAGE', `${Math.round(plane.damage)}%`);
  bar(ctx, cardX + 16, 224, 212, 13, plane.throttle, PALETTE.cyan,
    'THROTTLE', `${Math.round(plane.throttle * 100)}%`);
  const lamps = [['GEAR', plane.gear], ['FLAPS', plane.flaps], ['BRAKE', plane.brake]];
  lamps.forEach(([label, lit], i) => {
    const x = cardX + 16 + i * 74;
    ctx.beginPath(); ctx.roundRect(x, 244, 66, 24, 7);
    ctx.fillStyle = lit ? 'rgba(87,227,137,0.9)' : 'rgba(255,255,255,0.13)'; ctx.fill();
    text(ctx, label, x + 33, 261, 13, lit ? '#0c2a18' : 'rgba(220,240,246,0.8)', 'center', 900);
  });

  // Big digital readouts under the compass: altitude, speed, climb.
  panel(ctx, width / 2 - 238, 108, 476, 46, 12);
  text(ctx, `ALT ${feet} ft`, width / 2 - 218, 139, 22, '#ffffff', 'left', 900);
  text(ctx, `SPD ${knots} kt`, width / 2 - 52, 139, 22, PALETTE.amber, 'left', 900);
  text(ctx, `AGL ${agl} ft`, width / 2 + 104, 139, 22, PALETTE.cyan, 'left', 900);

  // Centre reticle and flight-path marker.
  const cx = width / 2, cy = height / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 22, cy);
  ctx.moveTo(cx + 22, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy - 22);
  ctx.stroke();
  const fpmX = cx - Math.sin(plane.roll) * 60, fpmY = cy - plane.verticalSpeed * 4.2;
  ctx.strokeStyle = PALETTE.green; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(fpmX, fpmY, 9, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(fpmX - 22, fpmY); ctx.lineTo(fpmX - 10, fpmY);
  ctx.moveTo(fpmX + 10, fpmY); ctx.lineTo(fpmX + 22, fpmY); ctx.stroke();

  // Target marker, clamped to the screen edge with its distance.
  if (target) {
    const p = cam.project(target.x, target.y, target.z);
    const dist = Math.round(cam.distanceTo(target.x, target.y, target.z));
    let mx = cx, my = cy - 130, behind = !p;
    if (p) { mx = clamp(p.x, 56, width - 56); my = clamp(p.y, 176, height - 150); }
    const pulse = 1 + Math.sin(time * 5) * 0.14;
    ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.PI / 4); ctx.scale(pulse, pulse);
    ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 3.4;
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath(); ctx.arc(mx, my, 3.6, 0, 7); ctx.fill();
    text(ctx, behind ? `${dist} m ↩` : `${dist} m`, mx, my + 36, 16, '#ffffff', 'center', 900);
  }

  // Warnings and the sortie message banner.
  const warnings = [];
  if (plane.stalled) warnings.push(['⚠ STALL — nose down, add power', PALETTE.red]);
  else if (plane.fuel <= 0) warnings.push(['⚠ ENGINE OUT — glide to the runway', PALETTE.red]);
  else if (plane.fuel < 22) warnings.push(['FUEL LOW — head home', PALETTE.amber]);
  else if (!plane.gear && agl < 260 && target && target.kind === 'runway')
    warnings.push(['GEAR UP — press G before landing', PALETTE.amber]);
  warnings.forEach(([msg, colour], i) => {
    if (msg.includes('STALL') && Math.sin(time * 9) < -0.25) return;
    const w = ctx.measureText(msg).width;
    panel(ctx, cx - 230, 166 + i * 44, 460, 38, 10);
    text(ctx, msg, cx, 191 + i * 44, 19, colour, 'center', 900);
    void w;
  });
  if (sortie.elapsed < sortie.messageUntil && !sortie.finished) {
    const bannerY = ui.mode === 'cockpit' ? height * 0.60 : height - 118;
    panel(ctx, cx - 330, bannerY, 660, 42, 11);
    text(ctx, sortie.message, cx, bannerY + 28, 18, '#ffffff', 'center', 800);
  }

  // Chase view gets its own lit gauge cluster in the bottom corners.
  if (ui.mode === 'chase') {
    const gy = height - 78;
    panel(ctx, 12, height - 146, 292, 134, 16);
    drawGauge(ctx, 72, gy, 54, 'SPEED kt', String(knots), plane.speed / 110);
    drawGauge(ctx, 186, gy, 54, 'ALT ft', String(feet), plane.y / 620, PALETTE.cyan);
    panel(ctx, width - 304, height - 146, 292, 134, 16);
    drawGauge(ctx, width - 244, gy, 54, 'HEADING',
      `${String(headingDeg(plane.heading)).padStart(3, '0')}°`,
      headingDeg(plane.heading) / 360, PALETTE.green);
    drawGauge(ctx, width - 130, gy, 54, 'CLIMB m/s',
      `${plane.verticalSpeed >= 0 ? '+' : ''}${plane.verticalSpeed.toFixed(1)}`,
      0.5 + plane.verticalSpeed / 36, PALETTE.cyan);
  }

  // One-line control reminder along the very bottom (the cockpit dash owns
  // that strip in inside view, so it only shows in chase view).
  if (ui.mode === 'chase') {
    panel(ctx, cx - 352, height - 36, 704, 28, 9);
    text(ctx, 'Mouse steer · W/S throttle · F flaps · G gear · B brake · C cockpit · H help · P pause' +
      (ui.muted ? ' · MUTED (M)' : ''),
      cx, height - 16, 15, 'rgba(240,250,252,0.95)', 'center', 700);
  }
}

export function drawOverlays(ctx, width, height, plane, sortie, ui) {
  const cx = width / 2;
  if (ui.help) {
    panel(ctx, cx - 330, 92, 660, 560, 18);
    text(ctx, 'HOW TO FLY THE SABLEWING', cx, 140, 27, '#ffffff', 'center', 900);
    text(ctx, 'Bank to turn, watch your speed in the turn, land slow and flat.', cx, 172, 17, PALETTE.cyan, 'center', 700);
    KEYS_HELP.forEach(([key, what], i) => {
      const y = 212 + i * 31;
      text(ctx, key, cx - 290, y, 17, PALETTE.amber, 'left', 900);
      text(ctx, what, cx - 30, y, 17, '#ffffff', 'left', 700);
    });
    text(ctx, 'Press H or click HELP to return to the sky.', cx, 628, 16, 'rgba(220,240,246,0.9)', 'center', 700);
    return;
  }
  if (ui.paused && !sortie.finished && !sortie.failed) {
    ctx.fillStyle = 'rgba(6,18,26,0.45)'; ctx.fillRect(0, 0, width, height);
    panel(ctx, cx - 250, height / 2 - 120, 500, 240, 18);
    text(ctx, '❚❚ PAUSED', cx, height / 2 - 52, 40, '#ffffff', 'center', 900);
    text(ctx, sortie.mission.name, cx, height / 2 - 12, 20, PALETTE.cyan, 'center', 800);
    text(ctx, 'P / Esc to fly · R restart · 1 2 3 missions · H help', cx, height / 2 + 34, 17, '#ffffff', 'center', 700);
    return;
  }
  if (sortie.finished || sortie.failed) {
    ctx.fillStyle = 'rgba(6,18,26,0.38)'; ctx.fillRect(0, 0, width, height);
    panel(ctx, cx - 320, height / 2 - 215, 640, 430, 20);
    const won = sortie.finished && !sortie.failed;
    text(ctx, won ? '★ SORTIE COMPLETE' : '✕ SORTIE LOST', cx, height / 2 - 152, 38,
      won ? PALETTE.green : PALETTE.red, 'center', 900);
    text(ctx, sortie.mission.name, cx, height / 2 - 114, 20, PALETTE.cyan, 'center', 800);
    const lines = [];
    if (sortie.failed) lines.push(sortie.failed);
    if (sortie.landingGrade) lines.push(`Landing: ${sortie.landingGrade}`);
    lines.push(`Rings ${sortie.ringsHit}/${sortie.mission.rings.length}` +
      (sortie.mission.dropZone ? ` · Cargo +${sortie.cargoScore}` : ''));
    if (sortie.breakdown) {
      lines.push(`Time bonus +${sortie.breakdown.timeBonus} · Fuel left +${sortie.breakdown.fuelBonus}`);
      lines.push(`Damage penalty −${sortie.breakdown.damagePenalty} · Hull ${Math.round(100 - plane.damage)}%`);
    }
    lines.forEach((line, i) =>
      text(ctx, line, cx, height / 2 - 62 + i * 34, 19, '#ffffff', 'center', 700));
    text(ctx, `FINAL SCORE ${sortie.score}`, cx, height / 2 + 92, 34, PALETTE.amber, 'center', 900);
    text(ctx, 'R fly it again · 1 / 2 / 3 choose another sortie', cx, height / 2 + 142, 18, '#ffffff', 'center', 800);
  }
}
