// Tous les sons sont fabriqués ici, sans fichier audio.
let ctx = null, sortie = null, bruit = null, musique = null;
export function ouvrirSon() {
  if (ctx) { ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ancien iOS */ }
  ctx = new C(); ctx.resume();
  sortie = ctx.createGain(); sortie.gain.value = .9;
  const c = ctx.createDynamicsCompressor(); sortie.connect(c); c.connect(ctx.destination);
  bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = bruit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function souffleDe(type, f0, f1, q, v, d, retard = 0) { // bruit filtré, enveloppe courte
  if (!ctx) return; const t = ctx.currentTime + retard, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = bruit; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .25); g.gain.exponentialRampToValueAtTime(.0005, t + d);
  s.connect(f); f.connect(g); g.connect(sortie); s.start(t, Math.random() * .8, d + .05);
}
export function satin(v = 1) { souffleDe('bandpass', 2600 + Math.random() * 900, 1700, .8, .05 * v, .16); }
export function dechire(v = 1) { for (let i = 0; i < 5; i++) souffleDe('bandpass', 1500 + Math.random() * 4200, 900 + Math.random() * 1500, 1.4, (.10 + Math.random() * .14) * v, .035 + Math.random() * .05, i * .016 + Math.random() * .012); }
export function couvercle() { souffleDe('lowpass', 300, 90, .7, .55, .16); souffleDe('bandpass', 420, 2600, .7, .13, .75, .1); souffleDe('highpass', 3000, 5200, .5, .035, 1.1, .5); }
export function imprime() { for (let i = 0; i < 4; i++) souffleDe('bandpass', 1900, 2300, 6, .10, .016, i * .023); }
export function arrache() { souffleDe('bandpass', 1800, 6200, .9, .30, .16); }
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function lame(m, t, v = .12, dur = 1.8) { // lame de boîte à musique
  [[1, 1], [2.01, .28], [5.4, .09]].forEach(([k, a]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz(m) * k;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur / Math.sqrt(k));
    o.connect(g); g.connect(musique); o.start(t); o.stop(t + dur + .05);
  });
}
// « Douce nuit », air de 1818
const AIR = [[79,3],[81,1],[79,2],[76,6],[79,3],[81,1],[79,2],[76,6],[86,4],[86,2],[83,6],[84,4],[84,2],[79,6],[81,4],[81,2],[84,3],[83,1],[81,2],[79,3],[81,1],[79,2],[76,6],
  [81,4],[81,2],[84,3],[83,1],[81,2],[79,3],[81,1],[79,2],[76,6],[86,4],[86,2],[89,3],[86,1],[83,2],[84,6],[88,6],[84,3],[79,1],[76,2],[79,3],[77,1],[74,2],[72,12]];
const ACCORDS = 'CCCCGGCCFFCCFFCCGGCCCGCC', NOTES = { C: [48, 55, 60, 64], G: [43, 55, 59, 65], F: [41, 53, 57, 60] };
export function musiqueDouce() {
  if (!ctx || musique) return;
  musique = ctx.createGain(); musique.gain.value = 0; musique.gain.linearRampToValueAtTime(.62, ctx.currentTime + 3);
  const echo = ctx.createDelay(1), r = ctx.createGain(); echo.delayTime.value = .34; r.gain.value = .26;
  musique.connect(sortie); musique.connect(echo); echo.connect(r); r.connect(echo); r.connect(sortie);
  const u = .29; let debut = ctx.currentTime + .4;
  const tour = () => {
    let t = debut; for (const [m, d] of AIR) { lame(m, t); t += d * u; }
    [...ACCORDS].forEach((a, i) => { const n = NOTES[a], b = debut + i * 6 * u; [0, 1, 2, 3, 2, 1].forEach((k, j) => lame(n[k] + 12, b + j * u, .035, 1.1)); });
    debut = t + 2 * u; setTimeout(tour, Math.max(0, (debut - ctx.currentTime - 1) * 1000));
  };
  tour();
}
export function carillon() { if (!ctx) return; const t = ctx.currentTime; const m0 = musique; if (!musique) { musique = ctx.createGain(); musique.connect(sortie); } [72, 76, 79, 84, 88, 91].forEach((n, i) => lame(n, t + i * .07, .16, 2.2)); if (!m0) musique = m0; }
export function plume() { // frottement d'un stylo
  if (!ctx) return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = bruit; f.type = 'highpass'; f.frequency.value = 4200; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.018, t + .03); g.gain.linearRampToValueAtTime(0, t + .16);
  s.connect(f); f.connect(g); g.connect(sortie); s.start(t, Math.random() * .7, .18);
}
