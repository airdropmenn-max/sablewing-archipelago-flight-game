// input.js — one job: keyboard and mouse, turned into flight controls.
// Mouse position steers (offset from screen centre), the wheel is the
// throttle, clicks hit HUD buttons, and every key the help lists works.

import { clamp } from './config.js';

export function createInput(canvas, onAction) {
  const keys = new Set();
  const input = {
    mouseX: 0.5, mouseY: 0.5, mouseSeen: false, wheelDelta: 0,
    controls() {
      let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
      if (keys.has('arrowup')) pitch += 1;
      if (keys.has('arrowdown')) pitch -= 1;
      if (keys.has('arrowleft') || keys.has('a')) roll -= 1;
      if (keys.has('arrowright') || keys.has('d')) roll += 1;
      if (keys.has('q')) rudder -= 1;
      if (keys.has('e')) rudder += 1;
      if (keys.has('w') || keys.has('shift')) throttleDelta += 1;
      if (keys.has('s') || keys.has('control')) throttleDelta -= 1;
      if (input.mouseSeen && pitch === 0 && roll === 0) {
        roll = clamp((input.mouseX - 0.5) * 2.6, -1, 1);
        pitch = clamp((0.46 - input.mouseY) * 2.4, -1, 1);
        if (Math.abs(roll) < 0.08) roll = 0;
        if (Math.abs(pitch) < 0.08) pitch = 0;
      }
      throttleDelta += input.wheelDelta;
      input.wheelDelta = 0;
      return { pitch, roll, rudder, throttleDelta,
        brake: keys.has('b') || keys.has(' ') };
    },
  };

  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
    if (!e.repeat) {
      const actions = { f: 'flaps', g: 'gear', x: 'drop', c: 'camera', p: 'pause',
        escape: 'pause', h: 'help', r: 'restart', m: 'mute',
        1: 'mission0', 2: 'mission1', 3: 'mission2', enter: 'confirm' };
      if (actions[key]) onAction(actions[key]);
    }
    keys.add(key);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('mousemove', (e) => {
    input.mouseX = e.clientX / window.innerWidth;
    input.mouseY = e.clientY / window.innerHeight;
    input.mouseSeen = true;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.wheelDelta = clamp(-e.deltaY * 0.004, -1.4, 1.4);
    onAction('wake-audio');
  }, { passive: false });
  canvas.addEventListener('click', (e) => {
    onAction('wake-audio');
    onAction('click', { x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    input.mouseX = t.clientX / window.innerWidth;
    input.mouseY = t.clientY / window.innerHeight;
    input.mouseSeen = true;
  }, { passive: true });
  return input;
}
