// audio.js — one job: every sound is synthesised with WebAudio. A puttering
// engine that follows the throttle, wind that follows airspeed, a chime for
// rings, a thud for arrivals, and a small arpeggio when a sortie is done.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    audio.master = master;
    // Engine: two detuned saws through a lowpass, pitch set per frame.
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    const sub = ctx.createOscillator(); sub.type = 'square';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 620;
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    engineOsc.connect(filter); sub.connect(filter); filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start(); audio.sub = sub;
    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(band); band.connect(windGain); windGain.connect(master); noise.start();
    return true;
  }

  function tone(freq, seconds, type = 'sine', volume = 0.22, delay = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain); gain.connect(audio.master); osc.start(t); osc.stop(t + seconds + 0.05);
  }

  const audio = {
    master: null, sub: null,
    wake() { ensure(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    update(plane, running) {
      if (!ctx) return;
      const rpm = running && plane.fuel > 0 ? 52 + plane.throttle * 88 : 0;
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      audio.sub.frequency.setTargetAtTime(rpm * 0.5 + 1, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(muted || !running ? 0 : 0.05 + plane.throttle * 0.075, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(muted || !running ? 0 : Math.min(0.16, plane.speed / 620), ctx.currentTime, 0.15);
    },
    ring(centred) { tone(centred ? 1046 : 784, 0.35, 'sine', 0.25); tone(centred ? 1568 : 1175, 0.45, 'sine', 0.18, 0.09); },
    drop() { tone(420, 0.5, 'triangle', 0.2, 0, 160); },
    thud(hard) { tone(hard ? 62 : 88, 0.32, 'sine', 0.4, 0, 40); },
    crash() { tone(140, 0.9, 'sawtooth', 0.3, 0, 34); tone(70, 1.1, 'square', 0.25, 0.05, 28); },
    stallBeep() { tone(1320, 0.12, 'square', 0.07); },
    success() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.22, i * 0.13)); },
    click() { tone(660, 0.07, 'triangle', 0.12); },
  };
  return audio;
}
