// kerf map: the forms, and how the brushes and dials become the engine's numbers
const FORMS = [
  { name: 'Chalk', strike: 0.45, note: 'plain', mode1: 0, m1: 31, mode2: 0, m2: 30, semi2: 0, mix2: 0.3, cut: 2400, res: 0.15, envAmt: 0.5, atk: 0.004, dec: 0.5, sus: 0.6, rel: 0.5, noise: 0, mEnv: 0, det: 0.3 },
  { name: 'Plaster', strike: 0.38, note: 'saw', mode1: 1, m1: 50, mode2: 0, m2: 23, semi2: -12, mix2: 0.35, cut: 900, res: 0.25, envAmt: 0.75, atk: 0.003, dec: 0.4, sus: 0.45, rel: 0.4, noise: 0, mEnv: 0, det: 0.5 },
  { name: 'Bakelite', strike: 0.48, note: 'hollow', mode1: 0, m1: 72, mode2: 2, m2: 40, semi2: 0, mix2: 0.4, cut: 1500, res: 0.4, envAmt: 0.5, atk: 0.006, dec: 0.7, sus: 0.5, rel: 0.6, noise: 0, mEnv: 24, det: 0.2 },
  { name: 'Shellac', strike: 0.6, note: 'reed', mode1: 1, m1: 360, mode2: 1, m2: 100, semi2: 7, mix2: 0.25, cut: 1800, res: 0.3, envAmt: 0.4, atk: 0.03, dec: 0.9, sus: 0.7, rel: 0.5, noise: 0.03, mEnv: -30, det: 0.15 },
  { name: 'Enamel', strike: 0.42, note: 'bell', mode1: 0, m1: 29, mode2: 0, m2: 158, semi2: 19, mix2: 0.3, cut: 5200, res: 0.1, envAmt: 0.3, atk: 0.001, dec: 1.6, sus: 0.0, rel: 1.6, noise: 0, mEnv: 40, det: 0.1 },
  { name: 'Pumice', strike: 0.3, note: 'eight-bit', mode1: 2, m1: 70, mode2: 2, m2: 305, semi2: -12, mix2: 0.45, cut: 3200, res: 0.2, envAmt: 0.4, atk: 0.002, dec: 0.35, sus: 0.5, rel: 0.25, noise: 0.02, mEnv: 0, det: 0.25 },
  { name: 'Vellum', strike: 0.86, note: 'pad', mode1: 0, m1: 127, mode2: 1, m2: 20, semi2: 12, mix2: 0.4, cut: 700, res: 0.2, envAmt: 0.35, atk: 0.5, dec: 2.2, sus: 0.8, rel: 1.8, noise: 0.02, mEnv: 60, det: 0.6 },
  { name: 'Tin', strike: 0.12, note: 'struck', mode1: 2, m1: 428, mode2: 0, m2: 201, semi2: 24, mix2: 0.3, cut: 2600, res: 0.55, envAmt: 0.9, atk: 0.001, dec: 0.18, sus: 0.0, rel: 0.2, noise: 0.08, mEnv: -60, det: 0.05 }
];
const MODES = ['mask', 'bend', '8-bit'];
// a form at rest: the tools centred, and the form's own envelope and filter on the Strike ring and in the filter box
function kerfNeutral(fi) { const z = () => ({ u: 0, v: 0 }), F = FORMS[fi | 0]; return { carve: z(), pull: z(), pinch: z(), smear: z(), twist: z(), strike: { x: 0, y: 0, r: F.strike }, bore: { x: 0, y: 0, r: 0 }, drift: { x: 0, y: 0, r: 0.35 }, mode1: null, mode2: null, shape: 0, pole: 0, steep: 1,
  fcut: F.cut, fres: F.res, fdrive: 0, fdepth: Math.min(1, F.envAmt / 1.6), fpost: 0 }; }
// The Strike ring is the whole envelope. Fully left: a click-fast attack and a short tail. Turning right the attack stays fast while decay
// and release grow long; past the middle the attack lengthens too, the sustain rises and decay and release keep growing.
function kerfEnv(r, x, y) { const c = (v, a, b) => v < a ? a : v > b ? b : v, a = c(r / 0.55, 0, 1), b = c((r - 0.55) / 0.45, 0, 1), len = Math.pow(2, -y * 2.5);
  return { atk: c((0.0005 + 0.0015 * a) * Math.pow(1200, b * b) * Math.pow(2, x * 4), 0.0004, 6), dec: c(0.05 * Math.pow(70, a) * Math.pow(2.6, b) * len, 0.012, 14), rel: c(0.05 * Math.pow(60, a) * Math.pow(2.8, b) * len, 0.012, 14), sus: c(0.25 * a * a + 0.7 * b, 0, 0.95) }; }
const ORBRAT = [0.5, 1, 2, 3, 4, 5, 6, 8];
const RES0 = () => ({ on: 0, amt: 0.5, decay: 0.55, tilt: 0.5, waves: 0.25, tube: 0.3, lock: 0 });
const FX0 = () => ({ dly: { on: 0, mix: 0.35, inp: 0, time: 0.32, spread: 0.4, fb: 0.45, scatter: 0, band: 0, width: 0.3 }, cut: { on: 0, amount: 0.4, size: 0.5, chaos: 0.3, mix: 0.9 }, plate: { on: 0, mix: 0.3, pre: 0.01, decay: 0.6, damp: 0.35, size: 0.5, diff: 0.7, mod: 0.3, gate: 0 } });
const SEQ0 = () => ({ run: 0, bpm: 110, div: 4, len: 16, inc: 1, dir: 1, steps: Array.from({ length: 64 }, (_, i) => [0, 96, 160, 96, 0, 200, 128, 64, 0, 96, 255, 160, 32, 128, 96, 220][i % 16]), gates: Array.from({ length: 64 }, (_, i) => i % 16 !== 4 && i % 16 !== 11 ? 1 : 0),
  jOn: 0, jShape: 0, xor: 0, and: 255, rosN: 0, rosLoop: 0, rosScr: 0, range: 24, base: 36, root: 0, mode: 2, gate: 0.5, mx: new Array(64).fill(0) });
function kerfBuild(fi, G) { const F = FORMS[fi], c = (x, a, b) => x < a ? a : x > b ? b : x, P = {};
  P.mode1 = G.mode1 === null ? F.mode1 : G.mode1; P.mode2 = G.mode2 === null ? F.mode2 : G.mode2;
  P.m1 = c(F.m1 + G.carve.u * 96, 0, 510); P.m2 = c(F.m2 + G.carve.v * 96, 0, 510);
  const w = G.pull.u; P.r2 = Math.pow(2, (F.semi2 - (w > 0.5 ? 12 : 0)) / 12); P.mix2 = c(F.mix2 + w * 0.3, 0, 1); P.det = c(F.det + Math.abs(w) * 0.5, 0, 1.5);
  const g = G.pinch.u, k = G.pinch.v; P.grain = c(g, 0, 1); P.form = c(-g, 0, 1); P.glide = 0;
  P.crush = c(k, 0, 1); P.opac = c(-k, 0, 1); P.noise = F.noise; P.nFreq = 9000; P.nTrack = 0.5;
  P.warp = G.smear.u; P.blur = c(G.smear.v, 0, 1); P.holes = c(-G.smear.v, 0, 1);
  P.fm = c(G.twist.u, 0, 1); P.ring = c(-G.twist.u, 0, 1); P.mEnv = F.mEnv + G.twist.v * 160; P.mSpd = 3;
  const e = kerfEnv(G.strike.r, G.strike.x, G.strike.y); P.atk = e.atk; P.dec = e.dec; P.rel = e.rel; P.sus = e.sus;
  P.pdx = (G.bore.x + 1) / 2; P.pde = -G.bore.y; P.pdd = G.bore.r;
  P.cut = c(G.fcut * Math.pow(2, G.pull.v * 3.5 - w * 0.8), 30, 18000); P.res = c(G.fres, 0, 1); P.fdrive = c(G.fdrive, 0, 1); P.envAmt = c(G.fdepth, -1, 1) * 1.6; P.fpost = G.fpost ? 1 : 0; P.fmode = G.pole | 0; P.f24 = G.steep ? 1 : 0; P.track = 0.5;
  // drift: slow at the left, and from about 25 turns a second the orbit locks to the note and is heard as part of the tone
  const du = (G.drift.x + 1) / 2; P.orbRate = 0.01 * Math.pow(40000, Math.pow(du, 1.6)); P.orbLock = P.orbRate >= 25 ? ORBRAT[Math.min(7, Math.floor(Math.log(P.orbRate / 25) / Math.log(16) * 8))] : 0;
  P.orbRad = c((1 - G.drift.y) / 2, 0.02, 1); P.orbDepth = G.drift.r * G.drift.r; P.orbShape = G.shape | 0;
  P.poly = 8; P.master = 1; return P; }
if (typeof module !== 'undefined') module.exports = { FORMS, kerfNeutral, kerfBuild, kerfEnv, RES0, FX0, SEQ0 };
