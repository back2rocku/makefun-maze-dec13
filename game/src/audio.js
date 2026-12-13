// Tiny WebAudio sound kit: no audio files, every blip is synthesized.
// Sounds start on the first user gesture, as browsers require.

let context = null;
let muted = false;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) context = new AudioCtor();
  }
  if (context && context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, seconds, type = 'sine', gain = 0.08, when = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const start = ctx.currentTime + when;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds);
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

export function playPickup() { tone(880, 0.12, 'sine', 0.07); tone(1320, 0.16, 'sine', 0.05, 0.06); }
export function playKey() { tone(660, 0.1, 'triangle', 0.08); tone(990, 0.14, 'triangle', 0.08, 0.08); }
export function playHurt() { tone(160, 0.25, 'sawtooth', 0.09); tone(110, 0.3, 'sawtooth', 0.06, 0.05); }
export function playLocked() { tone(220, 0.12, 'square', 0.05); tone(220, 0.12, 'square', 0.05, 0.16); }
export function playWin() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.11));
}
export function playStep() { tone(90 + Math.random() * 30, 0.05, 'sine', 0.015); }
