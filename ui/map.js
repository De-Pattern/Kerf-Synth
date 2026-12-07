// kerf map: the forms, and how the brushes and dials become the engine's numbers
const FORMS = [
  { name: 'Chalk', note: 'plain', mode1: 0, m1: 31, mode2: 0, m2: 30, semi2: 0, mix2: 0.3, cut: 2400, res: 0.15, envAmt: 0.5, atk: 0.004, dec: 0.5, sus: 0.6, rel: 0.5, noise: 0, mEnv: 0, det: 0.3 },
  { name: 'Plaster', note: 'saw', mode1: 1, m1: 50, mode2: 0, m2: 23, semi2: -12, mix2: 0.35, cut: 900, res: 0.25, envAmt: 0.75, atk: 0.003, dec: 0.4, sus: 0.45, rel: 0.4, noise: 0, mEnv: 0, det: 0.5 },
  { name: 'Bakelite', note: 'hollow', mode1: 0, m1: 72, mode2: 2, m2: 40, semi2: 0, mix2: 0.4, cut: 1500, res: 0.4, envAmt: 0.5, atk: 0.006, dec: 0.7, sus: 0.5, rel: 0.6, noise: 0, mEnv: 24, det: 0.2 },
  { name: 'Shellac', note: 'reed', mode1: 1, m1: 360, mode2: 1, m2: 100, semi2: 7, mix2: 0.25, cut: 1800, res: 0.3, envAmt: 0.4, atk: 0.03, dec: 0.9, sus: 0.7, rel: 0.5, noise: 0.03, mEnv: -30, det: 0.15 },
  { name: 'Enamel', note: 'bell', mode1: 0, m1: 29, mode2: 0, m2: 158, semi2: 19, mix2: 0.3, cut: 5200, res: 0.1, envAmt: 0.3, atk: 0.001, dec: 1.6, sus: 0.0, rel: 1.6, noise: 0, mEnv: 40, det: 0.1 },
  { name: 'Pumice', note: 'eight-bit', mode1: 2, m1: 70, mode2: 2, m2: 305, semi2: -12, mix2: 0.45, cut: 3200, res: 0.2, envAmt: 0.4, atk: 0.002, dec: 0.35, sus: 0.5, rel: 0.25, noise: 0.02, mEnv: 0, det: 0.25 },
  { name: 'Vellum', note: 'pad', mode1: 0, m1: 127, mode2: 1, m2: 20, semi2: 12, mix2: 0.4, cut: 700, res: 0.2, envAmt: 0.35, atk: 0.5, dec: 2.2, sus: 0.8, rel: 1.8, noise: 0.02, mEnv: 60, det: 0.6 },
  { name: 'Tin', note: 'struck', mode1: 2, m1: 428, mode2: 0, m2: 201, semi2: 24, mix2: 0.3, cut: 2600, res: 0.55, envAmt: 0.9, atk: 0.001, dec: 0.18, sus: 0.0, rel: 0.2, noise: 0.08, mEnv: -60, det: 0.05 }
];
const MODES = ['mask', 'bend', '8-bit'];
function kerfNeutral() { const z = () => ({ u: 0, v: 0 }); return { carve: z(), pull: z(), pinch: z(), smear: z(), twist: z(), strike: { x: 0, y: 0, r: 0.5 }, bore: { x: 0, y: 0, r: 0 }, drift: { x: 0, y: 0, r: 0.35 }, mode1: null, mode2: null, shape: 0, pole: 0, steep: 0 }; }
const RES0 = () => ({ on: 0, amt: 0.5, decay: 0.55, tilt: 0.5, waves: 0.25, tube: 0.3, lock: 0 });
const FX0 = () => ({ dly: { on: 0, mix: 0.35, inp: 0, time: 0.32, spread: 0.4, fb: 0.45, scatter: 0, band: 0, width: 0.3 }, cut: { on: 0, amount: 0.4, size: 0.5, chaos: 0.3, mix: 0.9 }, plate: { on: 0, mix: 0.3, pre: 0.01, decay: 0.6, damp: 0.35, size: 0.5, diff: 0.7, mod: 0.3, gate: 0 } });
const SEQ0 = () => ({ run: 0, bpm: 110, div: 4, len: 16, inc: 1, dir: 1, steps: Array.from({ length: 64 }, (_, i) => [0, 96, 160, 96, 0, 200, 128, 64, 0, 96, 255, 160, 32, 128, 96, 220][i % 16]), gates: Array.from({ length: 64 }, (_, i) => i % 16 !== 4 && i % 16 !== 11 ? 1 : 0),
  jOn: 0, jShape: 0, xor: 0, and: 255, rosN: 0, rosLoop: 0, rosScr: 0, range: 24, base: 36, root: 0, mode: 2, gate: 0.5, mx: new Array(64).fill(0) });
function kerfBuild(fi, G) { const F = FORMS[fi], c = (x, a, b) => x < a ? a : x > b ? b : x, P = {};
  P.mode1 = G.mode1 === null ? F.mode1 : G.mode1; P.mode2 = G.mode2 === null ? F.mode2 : G.mode2;
  P.m1 = c(F.m1 + G.carve.u * 96, 0, 510); P.m2 = c(F.m2 + G.carve.v * 96, 0, 510);
  const w = G.pull.u; P.r2 = Math.pow(2, (F.semi2 - (w > 0.5 ? 12 : 0)) / 12); P.mix2 = c(F.mix2 + w * 0.3, 0, 1); P.det = c(F.det + Math.abs(w) * 0.5, 0, 1.5);
  P.cut = c(F.cut * Math.pow(2, G.pull.v * 3.5 - w * 0.8), 40, 16000);
  const g = G.pinch.u, k = G.pinch.v; P.grain = c(g, 0, 1); P.grainRate = 14 * Math.pow(9, c(g, 0, 1)); P.glide = g < 0 ? -g * 0.5 : 0;
  P.crush = c(k, 0, 1); P.noise = c(F.noise + (k < 0 ? -k * 0.5 : 0), 0, 1); P.nFreq = k < 0 ? 12000 * Math.pow(0.02, -k) : 9000; P.nTrack = 0.5;
  P.warp = G.smear.u; P.blur = c(G.smear.v, 0, 1); P.holes = c(-G.smear.v, 0, 1);
  P.fm = c(G.twist.u, 0, 1); P.ring = c(-G.twist.u, 0, 1); P.mEnv = F.mEnv + G.twist.v * 160; P.mSpd = 3;
  P.atk = c(F.atk * Math.pow(2, G.strike.x * 5), 0.0006, 4); const len = Math.pow(2, -G.strike.y * 3); P.dec = c(F.dec * len, 0.01, 12); P.rel = c(F.rel * len, 0.01, 12); P.sus = F.sus;
  if (G.strike.y > 0) { const k = G.strike.y; P.dec = c(P.dec * Math.pow(2, -k * 1.5), 0.008, 12); P.rel = c(P.rel * Math.pow(2, -k), 0.008, 12); P.sus *= Math.pow(1 - k, 1.5); } P.envAmt = c(F.envAmt * G.strike.r * 2, 0, 1.6);
  P.res = c(F.res + G.bore.x * 0.6, 0, 0.98); P.cut = c(P.cut * Math.pow(2, -G.bore.y * 5), 30, 16000); P.fmode = G.pole | 0; P.f24 = G.steep ? 1 : 0; P.fdrive = G.bore.r; P.track = 0.5;
  P.orbRate = 0.05 * Math.pow(400, (G.drift.x + 1) / 2); P.orbRad = c((1 - G.drift.y) / 2, 0.02, 1); P.orbDepth = G.drift.r * G.drift.r; P.orbShape = G.shape | 0;
  P.poly = 8; P.master = 1; return P; }
if (typeof module !== 'undefined') module.exports = { FORMS, kerfNeutral, kerfBuild, RES0, FX0, SEQ0 };
