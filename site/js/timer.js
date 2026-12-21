// Rest timer. It stores the moment rest ends rather than counting ticks, so it
// is still right after the phone locks or the app goes to the background.
import { settings } from './store.js';

const KEY = 'split:timer';
let t = null; // { end, total, label, rang }
let tick = null;
let paint = () => {};
let audio = null;
let lock = null;

const store = () => { try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch { /* timer still runs */ } };

export const left = () => (t ? (t.end - Date.now()) / 1000 : 0);
export const current = () => t;

async function keepAwake(on) {
  try {
    if (on && !lock && document.visibilityState === 'visible') {
      lock = await navigator.wakeLock?.request('screen') ?? null;
      lock?.addEventListener('release', () => { lock = null; });
      if (!t || t.rang) { lock?.release(); }
    } else if (!on) await lock?.release();
  } catch { /* not supported or battery saver: the timer works without it */ }
}

// iPhones only allow sound after a tap, so this runs inside the tap that
// starts the timer.
export function unlockSound() {
  if (!settings.sound) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
  } catch { /* no sound */ }
}
function ring() {
  navigator.vibrate?.([200, 100, 200]);
  if (!settings.sound || !audio) return;
  try {
    [0, 0.22, 0.44].forEach((at, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      const s = audio.currentTime + at;
      o.frequency.value = i === 2 ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.4, s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.18);
      o.connect(g).connect(audio.destination);
      o.start(s); o.stop(s + 0.2);
    });
  } catch { /* no sound */ }
}

function run() {
  clearInterval(tick);
  tick = setInterval(step, 200);
  step();
}
function step() {
  if (!t) return;
  const l = left();
  if (l <= 0 && !t.rang) {
    t.rang = true; store(); keepAwake(false);
    if (l > -3) ring(); // came back long after it ended: no point ringing now
  }
  if (l < -30) return stop();
  paint();
}

export function start(seconds, label = '') {
  if (!(seconds > 0)) return;
  unlockSound();
  t = { end: Date.now() + seconds * 1000, total: seconds, label, rang: false };
  store(); keepAwake(true); run();
}
export function adjust(by) {
  if (!t) return;
  unlockSound();
  const l = Math.max(0, left()) + by;
  if (l <= 0) return stop();
  t = { ...t, end: Date.now() + l * 1000, total: Math.max(t.total, l), rang: false };
  store(); keepAwake(true); run();
}
export function stop() {
  t = null; clearInterval(tick); store(); keepAwake(false); paint();
}
export function init(onPaint) {
  paint = onPaint;
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Number.isFinite(s.end) && Number.isFinite(s.total) && s.end > Date.now() - 30000) { t = s; run(); }
  } catch { /* no saved timer */ }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !t) return;
    step();
    if (t && !t.rang) keepAwake(true);
  });
}
