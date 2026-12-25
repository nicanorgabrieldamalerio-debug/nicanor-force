import { useSettingsStore } from '../../stores/settingsStore.js';

// Every sound is made from noise and simple waves, so there are no audio files to download.
let context;
let master;
let echo;
let noise;

// Browsers only allow sound after a click, so this runs when a match starts.
export function startAudio() {
  if (context) {
    context.resume();
    return;
  }
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return;
  context = new Audio();
  master = context.createDynamicsCompressor();
  master.threshold.value = -14;
  const volume = context.createGain();
  const apply = ({ volume: level }) => { volume.gain.value = (level / 100) ** 1.6; };
  apply(useSettingsStore.getState());
  useSettingsStore.subscribe(apply);
  master.connect(volume).connect(context.destination);

  noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

  // Echo off the buildings
  const length = context.sampleRate * 1.4;
  const tail = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = tail.getChannelData(channel);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.4;
  }
  echo = context.createConvolver();
  echo.buffer = tail;
  const wet = context.createGain();
  wet.gain.value = 0.32;
  echo.connect(wet).connect(master);
}

function burst({ to, start = 0, seconds, gain, filter = 'lowpass', from = 4000, end = 400, q = 0.7 }) {
  const now = context.currentTime + start;
  const source = context.createBufferSource();
  source.buffer = noise;
  const shape = context.createBiquadFilter();
  shape.type = filter;
  shape.Q.value = q;
  shape.frequency.setValueAtTime(from, now);
  shape.frequency.exponentialRampToValueAtTime(end, now + seconds);
  const level = context.createGain();
  level.gain.setValueAtTime(gain, now);
  level.gain.exponentialRampToValueAtTime(0.0008, now + seconds);
  source.connect(shape).connect(level).connect(to);
  source.start(now, Math.random() * 1.5, seconds + 0.05);
}

function tone({ to, start = 0, seconds, gain, from, end, type = 'sine' }) {
  const now = context.currentTime + start;
  const source = context.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(from, now);
  source.frequency.exponentialRampToValueAtTime(end, now + seconds);
  const level = context.createGain();
  level.gain.setValueAtTime(gain, now);
  level.gain.exponentialRampToValueAtTime(0.0008, now + seconds);
  source.connect(level).connect(to);
  source.start(now);
  source.stop(now + seconds + 0.02);
}

// Volume, muffling and left-right position for something in the world
function placed(position, camera, reach) {
  const dx = position.x - camera.position.x;
  const dz = position.z - camera.position.z;
  const distance = Math.hypot(dx, dz);
  if (distance > reach) return null;
  const { elements } = camera.matrixWorld;
  const pan = context.createStereoPanner();
  pan.pan.value = distance < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * elements[0] + dz * elements[2]) / distance));
  const muffle = context.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = 14000 * Math.exp(-distance / 22) + 500;
  const level = context.createGain();
  level.gain.value = 1 / (1 + (distance / 7) ** 1.35);
  level.connect(muffle).connect(pan).connect(master);
  return level;
}

const VOICES = {
  carbine: { body: 0.17, thump: 130, gain: 0.95, top: 5200 },
  compact: { body: 0.09, thump: 100, gain: 0.42, top: 1900 },
  marksman: { body: 0.3, thump: 95, gain: 1.25, top: 6200 },
  breacher: { body: 0.34, thump: 72, gain: 1.35, top: 3600 },
  sidearm: { body: 0.13, thump: 165, gain: 0.75, top: 5600 },
};

const ready = () => context?.state === 'running';

export function playShot(config, own, position, camera) {
  if (!ready()) return;
  const out = own ? master : placed(position, camera, 75);
  if (!out) return;
  const voice = VOICES[config.id];
  const gain = voice.gain * (own ? 0.62 : 0.8);
  burst({ to: out, seconds: voice.body, gain, from: voice.top, end: 260 });
  burst({ to: out, seconds: 0.025, gain: gain * 0.8, filter: 'highpass', from: 2500, end: 1800 });
  tone({ to: out, seconds: voice.body * 0.8, gain: gain * 0.9, from: voice.thump * 1.7, end: 42 });
  if (!config.quiet) burst({ to: echo, seconds: voice.body * 0.8, gain: gain * (own ? 0.5 : 0.3), from: 2400, end: 300 });
  if (own && config.pump) for (const start of [0.26, 0.42]) click(start, 0.3, 1500);
}

function click(start, gain, pitch) {
  burst({ to: master, start, seconds: 0.045, gain, filter: 'bandpass', from: pitch, end: pitch * 0.7, q: 2.5 });
  tone({ to: master, start, seconds: 0.03, gain: gain * 0.35, from: pitch * 0.55, end: pitch * 0.3, type: 'square' });
}

export function playReload(config) {
  if (!ready()) return;
  const total = config.reloadSeconds;
  if (config.reloadBy === 'shells') {
    for (let i = 0; i < 5; i += 1) click(total * (0.2 + i * 0.13), 0.24, 1300);
    click(total * 0.9, 0.35, 1700);
    return;
  }
  click(total * 0.17, 0.26, 1500);
  click(total * 0.55, 0.4, 1000);
  click(total * 0.78, 0.3, 2100);
  click(total * 0.85, 0.38, 1600);
}

export function playEmpty() {
  if (ready()) click(0, 0.25, 2400);
}

export function playHit(zone, takedown) {
  if (!ready()) return;
  tone({ to: master, seconds: 0.05, gain: 0.2, from: zone === 'head' ? 2300 : 1500, end: zone === 'head' ? 1900 : 1200, type: 'triangle' });
  if (takedown) tone({ to: master, start: 0.07, seconds: 0.13, gain: 0.24, from: 900, end: 620, type: 'triangle' });
}

export function playHurt() {
  if (!ready()) return;
  burst({ to: master, seconds: 0.13, gain: 0.5, from: 900, end: 120 });
  tone({ to: master, seconds: 0.14, gain: 0.45, from: 120, end: 50 });
}

export function playStep(position, sprinting, camera, own = false) {
  if (!ready()) return;
  const out = own ? master : placed(position, camera, 16);
  if (!out) return;
  burst({ to: out, seconds: 0.07, gain: (own ? 0.07 : 0.3) * (sprinting ? 1.5 : 1), from: 1100, end: 220 });
}

export function playSignal(won) {
  if (!ready()) return;
  const notes = won ? [392, 523, 659] : [392, 330, 262];
  notes.forEach((note, i) => tone({ to: master, start: i * 0.16, seconds: 0.42, gain: 0.2, from: note, end: note * 0.995, type: 'triangle' }));
}
