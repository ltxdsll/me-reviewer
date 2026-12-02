// Small feel-good helpers: sound, vibration and confetti. All optional, all local.
const get = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : v === '1';
  } catch {
    return d;
  }
};
export const prefs = {
  sound: () => get('pref:sound', true),
  haptics: () => get('pref:haptics', true),
  set: (k, v) => localStorage.setItem(`pref:${k}`, v ? '1' : '0'),
};

let ctx;
function tone(freq, start, dur, type = 'sine', gain = 0.06) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    const t = ctx.currentTime + start;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  } catch {
    /* audio not available */
  }
}

export function vibrate(pattern) {
  if (prefs.haptics() && navigator.vibrate) navigator.vibrate(pattern);
}

export function sfx(kind) {
  if (kind === 'correct') {
    vibrate(15);
    if (prefs.sound()) { tone(659, 0, 0.12); tone(880, 0.09, 0.16); }
  } else if (kind === 'wrong') {
    vibrate([30, 40, 30]);
    if (prefs.sound()) { tone(220, 0, 0.18, 'triangle', 0.07); tone(165, 0.12, 0.22, 'triangle', 0.07); }
  } else if (kind === 'combo') {
    vibrate([10, 30, 10]);
    if (prefs.sound()) { tone(784, 0, 0.1); tone(988, 0.08, 0.1); tone(1319, 0.16, 0.2); }
  } else if (kind === 'win') {
    vibrate([20, 40, 20, 40, 60]);
    if (prefs.sound()) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25));
  } else if (kind === 'tap') {
    vibrate(6);
  }
}

export function confetti(count = 90) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 100 });
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  document.body.appendChild(canvas);
  const c = canvas.getContext('2d');
  c.scale(dpr, dpr);
  const colors = ['#5b5bf0', '#ff7a1a', '#1fa855', '#f5a800', '#e5484d', '#38bdf8'];
  const w = window.innerWidth;
  const parts = Array.from({ length: count }, () => ({
    x: w / 2 + (Math.random() - 0.5) * 80,
    y: window.innerHeight * 0.38,
    vx: (Math.random() - 0.5) * 13,
    vy: -Math.random() * 13 - 4,
    s: Math.random() * 7 + 4,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4,
    col: colors[(Math.random() * colors.length) | 0],
  }));
  let frames = 0;
  (function tick() {
    c.clearRect(0, 0, window.innerWidth, window.innerHeight);
    parts.forEach((p) => {
      p.vy += 0.4;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.r);
      c.fillStyle = p.col;
      c.globalAlpha = Math.max(0, 1 - frames / 110);
      c.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6);
      c.restore();
    });
    if (++frames < 110) requestAnimationFrame(tick);
    else canvas.remove();
  })();
}
