// main.js — one job: run the game. Owns the sortie state, the frame loop,
// particles, the falling cargo crate, screenshot staging states that are all
// reachable in normal play, and wiring input/audio/world/HUD together.

import { clamp, rad } from './config.js';
import { MISSIONS, newSortie, currentTarget, onRingCrossed, onCargoDropped, gradeLanding, finishSortie } from './missions.js';
import { newPlane, stepFlight, ringCrossing } from './flight-model.js';
import { terrainHeight } from './terrain.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld } from './render-world.js';
import { drawAircraftChase, drawCockpit } from './aircraft.js';
import { drawHud, drawOverlays, hudButtons } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const audio = createAudio();
const ui = { mode: 'chase', paused: false, help: false, muted: false };

let plane, sortie, particles = [], crate = null, pendingFinish = false;
let time = 0, lastStallBeep = 0, smokeAccumulator = 0;

function startMission(index) {
  const mission = MISSIONS[index];
  plane = newPlane(mission.start, mission.fuel);
  plane.gear = mission.id === 'landing' ? false : false;
  plane.cargo = mission.id === 'delivery';
  sortie = newSortie(mission);
  particles = []; crate = null; pendingFinish = false;
  ui.paused = false; ui.help = false;
  status.textContent = `${mission.name}. ${mission.brief}`;
}

function burst(x, y, z, colours, count, speed, size, life = 1.4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, up = Math.random() * 0.9;
    particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(), vy: up * speed, vz: Math.sin(a) * speed * Math.random(),
      life: life * (0.5 + Math.random() * 0.8), maxLife: life,
      colour: colours[i % colours.length], size: size * (0.6 + Math.random()),
    });
  }
}

function objectivesDone() {
  return sortie.objectiveIndex >= sortie.mission.rings.length &&
    (!sortie.mission.dropZone || sortie.cargoDropped);
}

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'touchdown') {
      audio.thud(event.descentRate > 3.4);
      burst(plane.x, plane.y - 1, plane.z, ['#e6cf9a', '#ffffff', '#b8c4c4'], 26, 9, 2.6, 1.1);
      if (event.onRunway && objectivesDone()) {
        const { points, grade } = gradeLanding(event);
        sortie.landed = true; sortie.landingGrade = grade; sortie.score += points;
        sortie.message = `Touchdown — ${grade} (+${points}). Roll out and stop.`;
        sortie.messageUntil = sortie.elapsed + 5;
        pendingFinish = true;
      } else if (event.onRunway) {
        sortie.message = 'Down on the runway — but the sortie is not done. Throttle up to take off again.';
        sortie.messageUntil = sortie.elapsed + 4;
      } else {
        sortie.message = 'Down in a field. Full throttle and climb away when ready.';
        sortie.messageUntil = sortie.elapsed + 4;
      }
    } else if (event.type === 'scrape') {
      audio.thud(true);
      sortie.message = event.reason; sortie.messageUntil = sortie.elapsed + 4;
      burst(plane.x, plane.y, plane.z, ['#ffb648', '#ff5d5d', '#888888'], 30, 12, 2.2, 1);
    } else if (event.type === 'crash') {
      audio.crash();
      sortie.failed = event.reason;
      burst(plane.x, plane.y + 2, plane.z,
        plane.splash ? ['#bfe8f2', '#ffffff', '#2e93b8'] : ['#ff7a2f', '#ffb648', '#444444', '#ff5d5d'],
        90, 22, 4.2, 2.4);
      status.textContent = `Sortie lost. ${event.reason}`;
    }
  }
}

function dropCargo() {
  if (!plane.cargo || sortie.mission.id !== 'delivery' || plane.crashed) return;
  plane.cargo = false;
  crate = { x: plane.x, y: plane.y - 3, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed * 0.55, vy: -2,
    vz: -Math.cos(plane.heading) * plane.speed * 0.55, landed: false };
  const zone = sortie.mission.dropZone;
  const dist = Math.hypot(plane.x - zone.x, plane.z - zone.z);
  onCargoDropped(sortie, dist, plane.y - Math.max(0, terrainHeight(zone.x, zone.z)));
  audio.drop();
}

function onAction(action, data) {
  if (action === 'wake-audio') { audio.wake(); return; }
  if (action === 'click') {
    for (const b of hudButtons(canvas.clientWidth)) {
      if (data.x >= b.x && data.x <= b.x + b.w && data.y >= b.y && data.y <= b.y + b.h) {
        audio.click(); onAction(b.action); return;
      }
    }
    return;
  }
  audio.wake();
  if (action.startsWith('mission')) startMission(Number(action.slice(7)));
  else if (action === 'flaps') { plane.flaps = !plane.flaps; audio.click(); }
  else if (action === 'gear') { plane.gear = !plane.gear; audio.click(); }
  else if (action === 'drop') dropCargo();
  else if (action === 'camera') ui.mode = ui.mode === 'chase' ? 'cockpit' : 'chase';
  else if (action === 'pause') ui.paused = !ui.paused;
  else if (action === 'help') ui.help = !ui.help;
  else if (action === 'restart' || action === 'confirm') {
    if (action === 'restart' || sortie.finished || sortie.failed)
      startMission(MISSIONS.indexOf(sortie.mission));
  }
  else if (action === 'mute') ui.muted = audio.toggleMute();
}
const input = createInput(canvas, onAction);

function step(dt) {
  time += dt;
  if (ui.paused || ui.help) { audio.update(plane, false); return; }
  const running = !sortie.finished && !sortie.failed;
  if (running) sortie.elapsed += dt;
  const controls = running ? input.controls()
    : { pitch: 0, roll: 0, rudder: 0, throttleDelta: -2, brake: true };
  plane.brake = controls.brake;
  const prev = { x: plane.x, y: plane.y, z: plane.z };
  const events = [];
  stepFlight(plane, controls, dt, events);
  handleEvents(events);

  // Ring crossing against the current objective only: order is the course.
  const target = currentTarget(sortie);
  if (running && target && target.kind === 'ring') {
    const quality = ringCrossing(prev, plane, target);
    if (quality >= 0) {
      const centred = quality > 0.55;
      onRingCrossed(sortie, centred);
      audio.ring(centred);
      burst(target.x, target.y, target.z, ['#ffb648', '#ffffff', '#57e389'], 44, 16, 2.8, 1.5);
      if (objectivesDone()) {
        sortie.message = 'All objectives done — bring her home to runway 36.';
        sortie.messageUntil = sortie.elapsed + 4;
      }
    }
  }
  if (pendingFinish && plane.speed < 9 && !sortie.finished) {
    finishSortie(sortie, plane);
    audio.success();
    burst(plane.x, plane.y + 6, plane.z, ['#ffb648', '#57e389', '#6fe3f2', '#ffffff'], 80, 18, 3, 2);
    status.textContent = `Sortie complete. Final score ${sortie.score}.`;
  }
  // Falling crate under its little parachute.
  if (crate && !crate.landed) {
    crate.vy = Math.max(crate.vy - 9 * dt, -11);
    crate.x += crate.vx * dt; crate.y += crate.vy * dt; crate.z += crate.vz * dt;
    crate.vx *= (1 - dt * 0.7); crate.vz *= (1 - dt * 0.7);
    const ground = Math.max(0, terrainHeight(crate.x, crate.z));
    if (crate.y <= ground + 2) {
      crate.y = ground + 2; crate.landed = true;
      burst(crate.x, crate.y + 2, crate.z, ['#e6cf9a', '#ffffff'], 22, 8, 2.4, 1);
    }
  }
  // Exhaust puffs, damage smoke, crash fire.
  smokeAccumulator += dt * (plane.crashed && !plane.splash ? 26 : plane.damage > 30 ? 13 : 5);
  while (smokeAccumulator > 1) {
    smokeAccumulator -= 1;
    const back = 16;
    particles.push({
      x: plane.x - Math.sin(plane.heading) * back, y: plane.y - 1,
      z: plane.z + Math.cos(plane.heading) * back,
      vx: (Math.random() - 0.5) * 3, vy: 2.4, vz: (Math.random() - 0.5) * 3,
      life: plane.damage > 30 || plane.crashed ? 1.8 : 0.55, maxLife: 1.8,
      colour: plane.crashed && !plane.splash ? (Math.random() > 0.5 ? '#ff7a2f' : '#3a3a3a')
        : plane.damage > 30 ? '#555f66' : 'rgba(255,255,255,0.75)',
      size: plane.damage > 30 || plane.crashed ? 3.4 : 1.5,
    });
  }
  for (const pt of particles) {
    pt.life -= dt / pt.maxLife;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= 3.5 * dt;
  }
  particles = particles.filter((pt) => pt.life > 0);
  if (plane.stalled && running && time - lastStallBeep > 0.85) {
    lastStallBeep = time; audio.stallBeep();
  }
  audio.update(plane, running);
}

function drawCrate(ctx2, cam) {
  if (!crate) return;
  const p = cam.project(crate.x, crate.y, crate.z);
  if (!p) return;
  const s = clamp(p.scale, 0.05, 3);
  if (!crate.landed) {
    ctx2.fillStyle = '#ff7a2f';
    ctx2.beginPath(); ctx2.arc(p.x, p.y - 26 * s, 22 * s, Math.PI, 0); ctx2.closePath(); ctx2.fill();
    ctx2.strokeStyle = 'rgba(60,50,40,0.8)'; ctx2.lineWidth = Math.max(1, s);
    ctx2.beginPath();
    ctx2.moveTo(p.x - 20 * s, p.y - 26 * s); ctx2.lineTo(p.x, p.y);
    ctx2.moveTo(p.x + 20 * s, p.y - 26 * s); ctx2.lineTo(p.x, p.y); ctx2.stroke();
  }
  ctx2.fillStyle = '#a9743f';
  ctx2.fillRect(p.x - 11 * s, p.y, 22 * s, 18 * s);
  ctx2.strokeStyle = '#6e4a26'; ctx2.lineWidth = Math.max(1, 1.6 * s);
  ctx2.strokeRect(p.x - 11 * s, p.y, 22 * s, 18 * s);
}

function render() {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const cam = drawWorld(ctx, width, height, plane, sortie, time, ui.mode, particles);
  drawCrate(ctx, cam);
  if (ui.mode === 'chase') drawAircraftChase(ctx, width, height, plane, time, plane.cargo);
  else drawCockpit(ctx, width, height, plane, time);
  drawHud(ctx, width, height, plane, sortie, cam, time, ui);
  drawOverlays(ctx, width, height, plane, sortie, ui);
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// Screenshot staging: each state is a moment reachable in ordinary play on
// that mission's course, frozen so the render is exact and repeatable.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
function stage(name) {
  if (name === 'cover') {
    startMission(0);
    Object.assign(plane, { x: -58, y: 158, z: 512, heading: rad(353), pitch: 0.03,
      roll: -0.16, speed: 57, throttle: 0.68, fuel: 94 });
    sortie.elapsed = 18; sortie.message = 'Thread the amber ring, then follow the course around the islands.';
    sortie.messageUntil = 99; time = 12.4;
  } else if (name === 'mission') {
    startMission(1);
    Object.assign(plane, { x: 852, y: 142, z: -632, heading: rad(40), pitch: -0.04,
      roll: 0.2, speed: 52, throttle: 0.6, fuel: 63 });
    sortie.objectiveIndex = 1; sortie.ringsHit = 1; sortie.score = 480; sortie.elapsed = 74;
    sortie.message = 'Drop zone ahead — get low and press X to drop the mail crate.';
    sortie.messageUntil = 999; time = 31.7;
  } else if (name === 'landing') {
    startMission(2);
    Object.assign(plane, { x: 7, y: 82, z: 652, heading: rad(359), pitch: -0.055,
      roll: 0.05, speed: 37, throttle: 0.3, fuel: 31, gear: true, flaps: true });
    sortie.objectiveIndex = 1; sortie.ringsHit = 1; sortie.score = 300; sortie.elapsed = 48;
    sortie.message = 'Final for runway 36 — gear down, flaps set, aim for the numbers.';
    sortie.messageUntil = 999; time = 47.2;
  } else if (name === 'cockpit') {
    startMission(0);
    Object.assign(plane, { x: 612, y: 166, z: -612, heading: rad(53), pitch: 0.01,
      roll: 0.1, speed: 59, throttle: 0.72, fuel: 81 });
    sortie.objectiveIndex = 2; sortie.ringsHit = 2; sortie.score = 600; sortie.elapsed = 52;
    sortie.message = 'Cockpit view — instruments lit, next ring over Palm Atoll.';
    sortie.messageUntil = 999; ui.mode = 'cockpit'; time = 58.9;
  } else {
    startMission(0);
  }
}
stage(shot);

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!shot) { step(dt / 2); step(dt / 2); }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated playtests: state in, actions in, nothing else.
window.__sablewing = {
  get plane() { return plane; }, get sortie() { return sortie; }, ui,
  startMission, onAction, step, render,
};
