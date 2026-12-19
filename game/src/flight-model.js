// flight-model.js — one job: how the little plane flies. Throttle and turn
// discipline matter here: bank bleeds lift, flaps and gear add drag, a slow
// wing stalls, fuel burns with throttle, and the ground is unforgiving.

import { PLANE, WORLD, clamp, rad } from './config.js';
import { terrainHeight, isOverRunway } from './terrain.js';

export function newPlane(start, fuel) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: rad(start.headingDeg), pitch: 0.02, roll: 0,
    speed: start.speed, throttle: start.throttle,
    verticalSpeed: 0, fuel, damage: 0,
    flaps: false, gear: false, brake: false, cargo: true,
    stalled: false, onGround: false, crashed: false, splash: false,
    propAngle: 0, gustPhase: 0,
  };
}

export function altitudeAboveGround(plane) {
  return plane.y - Math.max(WORLD.seaLevel, terrainHeight(plane.x, plane.z));
}

// controls: { pitch, roll, rudder } each -1..1, throttleDelta, toggles handled by caller.
export function stepFlight(plane, controls, dt, events) {
  if (plane.crashed) { plane.propAngle += dt * 2; return; }
  const liftSpeed = plane.flaps ? PLANE.flapLiftSpeed : PLANE.stallSpeed + 6;
  plane.stalled = plane.speed < liftSpeed && !plane.onGround;

  // Attitude: controls bite less at low speed, which is the whole lesson.
  const authority = clamp(plane.speed / 46, 0.35, 1.15);
  const targetRoll = controls.roll * 0.95;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.4);
  plane.pitch = clamp(plane.pitch + controls.pitch * dt * 0.55 * authority, -0.62, 0.55);
  if (Math.abs(controls.pitch) < 0.05) plane.pitch += (0.015 - plane.pitch) * dt * 0.5;
  if (plane.stalled) plane.pitch -= dt * 0.85; // nose drops, as it should

  // Turning comes from bank, helped or hindered by rudder.
  const turnRate = Math.tan(plane.roll) * 9.81 / Math.max(26, plane.speed);
  plane.heading += (turnRate + controls.rudder * 0.16 * authority) * dt;

  // Energy: engine pushes, drag and climbing take it away.
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  const engine = plane.fuel > 0 ? plane.throttle * 10.2 : 0;
  let drag = 0.00095 * plane.speed * plane.speed + plane.speed * 0.032;
  if (plane.gear) drag += 1.5;
  if (plane.flaps) drag += 1.1;
  if (plane.brake) drag += 4.2;
  if (plane.onGround) drag += 3.6; // rolling friction: a rollout actually ends
  if (Math.abs(plane.roll) > 0.6) drag += 1.3; // hard turns cost speed
  const gravityAlongPath = Math.sin(plane.pitch) * 9.81 * 0.82;
  plane.speed = clamp(plane.speed + (engine - drag - gravityAlongPath) * dt, 0, PLANE.maxSpeed + 18);
  if (plane.fuel > 0) plane.fuel = Math.max(0, plane.fuel - plane.throttle * PLANE.fuelBurnPerSecond * dt);
  if (plane.damage > 55) plane.speed = Math.max(plane.speed - dt * 1.6, 18); // bent prop

  // Move through the air, with a gentle sea breeze gusting across the runway.
  plane.gustPhase += dt;
  const gust = Math.sin(plane.gustPhase * 0.7) * 1.6 + Math.sin(plane.gustPhase * 2.3) * 0.5;
  const climb = Math.sin(plane.pitch) * plane.speed * (plane.stalled ? 0.35 : 1)
    - (plane.stalled ? 7.5 : 0) - Math.abs(Math.sin(plane.roll)) * 2.2;
  plane.verticalSpeed = climb;
  const forwardX = Math.sin(plane.heading), forwardZ = -Math.cos(plane.heading);
  plane.x += (forwardX * plane.speed * Math.cos(plane.pitch) + gust * 0.35) * dt;
  plane.z += forwardZ * plane.speed * Math.cos(plane.pitch) * dt;
  plane.y += climb * dt;
  if (plane.y > WORLD.ceiling) { plane.y = WORLD.ceiling; plane.pitch = Math.min(plane.pitch, 0); }
  plane.propAngle += dt * (6 + plane.throttle * 55) * (plane.fuel > 0 ? 1 : 0.25);

  // Ground contact: a landing, a belly scrape, a splash, or a crash.
  const ground = terrainHeight(plane.x, plane.z);
  const surface = Math.max(WORLD.seaLevel, ground);
  if (plane.y <= surface + 1.6) {
    const descent = -plane.verticalSpeed;
    const onRunway = isOverRunway(plane.x, plane.z, 4) && ground > 4;
    plane.y = surface + 1.6;
    if (ground <= 1) {
      plane.crashed = true; plane.splash = true; plane.damage = 100;
      events.push({ type: 'crash', reason: 'You ditched in the sea. The boat crews wave, slowly.' });
    } else if (!plane.gear && plane.speed > 16) {
      plane.damage = Math.min(100, plane.damage + 46);
      plane.crashed = plane.damage >= 100 || descent > 6;
      events.push({ type: plane.crashed ? 'crash' : 'scrape',
        reason: plane.crashed ? 'Belly landing at speed — the airframe gives up.' : 'Belly scrape! Gear was up. Damage +46.' });
      plane.speed *= 0.45; plane.onGround = true;
    } else if (descent > 7.5 || Math.abs(plane.roll) > 0.78 || plane.speed > 68) {
      plane.crashed = true; plane.damage = 100;
      events.push({ type: 'crash', reason: descent > 7.5
        ? `Arrived at ${descent.toFixed(1)} m/s down. The gear folds.` : 'Too fast / too banked at touchdown.' });
    } else {
      if (!plane.onGround && plane.speed > 14) {
        const headingError = Math.min(
          Math.abs(((plane.heading * 180 / Math.PI) % 360 + 360) % 360),
          360 - Math.abs(((plane.heading * 180 / Math.PI) % 360 + 360) % 360));
        events.push({ type: 'touchdown', descentRate: Math.max(0, descent), speed: plane.speed,
          headingErrorDeg: Math.min(headingError, 180 - headingError > 90 ? 180 - headingError : headingError),
          centreOffset: plane.x, onRunway });
        if (descent > 3.4) { plane.damage = Math.min(100, plane.damage + 18);
          events.push({ type: 'scrape', reason: 'Heavy arrival — gear legs bent. Damage +18.' }); }
      }
      plane.onGround = true;
      plane.pitch *= 0.8; plane.roll *= 0.7;
      plane.speed = Math.max(0, plane.speed - dt * (plane.brake ? 16 : 6.5));
      if (plane.speed < 13 && plane.throttle > 0.75 && plane.fuel > 0) plane.onGround = false; // take off again
    }
  } else if (plane.y > surface + 4) {
    plane.onGround = false;
  }
  if (plane.damage >= 100 && !plane.crashed) {
    plane.crashed = true;
    events.push({ type: 'crash', reason: 'Damage reached 100%. The Sablewing stops flying.' });
  }
}

// Did the plane pass through a ring disc this step? Returns centre quality
// 0..1 or -1. Uses the closest approach of this step's flight segment to the
// ring centre, and only counts it once the plane is past that closest point,
// so the quality reflects how centrally the pilot actually threaded it.
export function ringCrossing(prev, plane, ring) {
  const sx = plane.x - prev.x, sy = plane.y - prev.y, sz = plane.z - prev.z;
  const segLen2 = sx * sx + sy * sy + sz * sz;
  if (segLen2 < 0.0001) return -1;
  const t = clamp(((ring.x - prev.x) * sx + (ring.y - prev.y) * sy + (ring.z - prev.z) * sz) / segLen2, 0, 1);
  const closest = Math.hypot(prev.x + sx * t - ring.x, prev.y + sy * t - ring.y, prev.z + sz * t - ring.z);
  const dPrev = Math.hypot(prev.x - ring.x, prev.y - ring.y, prev.z - ring.z);
  const dNow = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
  // Distance to the centre has just started growing again: the closest
  // approach is behind us. (The caller advances to the next ring at once.)
  if (closest < ring.r && dNow > dPrev && dPrev < ring.r) {
    return clamp(1 - closest / ring.r, 0, 1);
  }
  return -1;
}
