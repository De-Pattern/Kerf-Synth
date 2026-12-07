// kerf engine (AudioWorklet). KERF (core.js) is placed in front of this file when the page builds the worklet.
const SR = sampleRate, TAU = Math.PI * 2, MAXV = 8, CTRL = 16, GX = 28, GY = 16;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
function ft(x) { if (x > 3) return 1; if (x < -3) return -1; const x2 = x * x; return x * (27 + x2) / (27 + 9 * x2); }
const TAB = KERF.tables();
class SVF { constructor() { this.a = 0; this.b = 0; this.k = 1; this.a1 = 1; this.a2 = 0; this.a3 = 0; this.lp = 0; this.bp = 0; this.hp = 0; }
  set(f, q) { f = clamp(f, 16, SR * 0.45); const g = Math.tan(Math.PI * f / SR); this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  tick(x) { const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.bp = v1; this.hp = x - this.k * v1 - v2; return v2; }
  out(md) { return md === 0 ? this.lp : md === 1 ? this.bp * this.k * 0.7 : md === 2 ? this.hp : this.lp + this.hp; } }

// The drive: a pentode pushed past its grid. The top half rounds over early, the bottom half holds on and then flattens,
// so it makes even and odd harmonics together and thickens before it breaks up. d is 0 to 1; the level is held about even.
function pent(x, d) { const g = 1 + d * d * 28, u = x * g * 2.2; const y = u > 0 ? u / (1 + 0.85 * u) : ft(u * 0.75) * 1.25; return y * 0.42 / Math.sqrt(g); }
// A four-stage ladder in the diode style: the feedback is solved without a delay, the drive into the first stage clips harder
// one way than the other, and resonance stops short of a scream. Low, band and high outputs, two or four stages deep.
class Diode { constructor() { this.s1 = 0; this.s2 = 0; this.s3 = 0; this.s4 = 0; this.G = 0.1; this.k = 0; this.dc = 0; }
  set(f, res) { const g = Math.tan(Math.PI * clamp(f, 16, SR * 0.45) / SR); this.G = g / (1 + g); this.k = res * res * 3.85; }
  tick(x, md, deep) { const G = this.G, h = 1 - G, k = this.k, S = h * (G * G * G * this.s1 + G * G * this.s2 + G * this.s3 + this.s4); let u = (x * (1 + k * 0.45) - k * S) / (1 + k * G * G * G * G); u = u >= 0 ? ft(u) : ft(u * 1.35) / 1.35;
    let v = (u - this.s1) * G; const y1 = v + this.s1; this.s1 = y1 + v; v = (y1 - this.s2) * G; const y2 = v + this.s2; this.s2 = y2 + v; v = (y2 - this.s3) * G; const y3 = v + this.s3; this.s3 = y3 + v; v = (y3 - this.s4) * G; const y4 = v + this.s4; this.s4 = y4 + v;
    // the band and high outputs ring harder than the low one, so they are eased back as resonance rises
    return md === 0 ? (deep ? y4 : y2) : md === 1 ? (deep ? (y2 - 2 * y3 + y4) * 8 : (y1 - y2) * 4) / (1 + k * 0.55) : (deep ? u - 4 * y1 + 6 * y2 - 4 * y3 + y4 : u - 2 * y1 + y2) / (1 + k * 0.25); } }

class Voice {
  constructor() { this.on = false; this.gate = false; this.n = 60; this.f = 261; this.fT = 261; this.v = 1; this.p1 = 0; this.p2 = 0; this.p3 = 0; this.env = 0; this.st = 0; this.fe = 0; this.me = 0; this.age = 0; this.id = -1;
    this.flt = new Diode(); this.nz = 0; this.nph = 0; this.gT = 0; this.gE = 0; this.gK = 0.999; this.flp = Math.random(); this.lph = 0; this.oh = 0; this.pan = 0; this.cut = 1000; this.m1 = 31; this.m2 = 31; this.acc = 0; }
  start(n, v, id, P, legato) { this.fT = 440 * Math.pow(2, (n - 69) / 12); this.f = this.fT;
    this.n = n; this.v = v; this.id = id; this.gate = true; this.st = 0; this.fe = 0; this.me = 1; this.age = 0; if (!this.on) { this.env = 0; this.p1 = 0; this.p2 = 0.25; this.p3 = 0; this.lph = 0; this.gT = 0; } this.on = true; }
  // control rate: envelopes, filter, masks
  ctrl(P, mod, dt) { const g = this.gate;
    if (this.st === 0) { this.env += dt / Math.max(0.0004, P.atk); if (this.env >= 1) { this.env = 1; this.st = 1; } }
    else if (this.st === 1) { const tgt = g ? P.sus : 0, tc = g ? P.dec : P.rel; this.env += (tgt - this.env) * (1 - Math.exp(-dt / Math.max(0.004, tc * 0.35))); }
    if (!g) { if (this.st === 0) this.st = 1; if (this.env < 0.0004) { this.on = false; this.env = 0; } }
    this.fe = this.st === 0 ? this.env : this.fe + ((g ? P.sus * 0.6 : 0) - this.fe) * (1 - Math.exp(-dt / Math.max(0.004, P.dec * 0.3)));
    this.me *= Math.exp(-dt * P.mSpd); this.age += dt;
    this.m1 = clamp(P.m1 + P.mEnv * this.me + mod * P.orbDepth * 128 + this.acc, 0, 510.99); this.m2 = clamp(P.m2 - P.mEnv * 0.5 * this.me - mod * P.orbDepth * 96 + this.acc * 0.5, 0, 510.99);
    const oct = Math.log2(this.f / 261.6) * P.track + P.envAmt * 6 * this.fe * (0.4 + 0.6 * this.v) + mod * P.orbDepth * 0.5;
    this.cut = clamp(P.cut * Math.pow(2, oct), 30, 18000); this.flt.set(this.cut, P.res); }
  tick(P, E) { const f = this.f, d = P.det * 0.006, inc1 = f * (1 - d) / SR, inc2 = f * P.r2 * (1 + d) / SR; let s = 0, m1 = this.m1, m2 = this.m2, pm = 0;
    if (P.orbLock > 0) { // the orbit turns in step with the note, so the terrain itself is read as sound
      this.lph += inc1 * P.orbLock; if (this.lph >= 4096) this.lph -= 4096; const a = TAU * this.lph, rr = P.orbRad * 0.46, k = P.orbShape === 1 ? 2 : P.orbShape === 2 ? 3 : 1, sp = P.orbShape === 3 ? 0.5 + 0.5 * Math.cos(a * 0.21) : 1;
      const ox = 0.5 + rr * Math.cos(a) * sp, oy = 0.5 + rr * Math.sin(a * k + (k > 1 ? 0.6 : 0)) * sp; this.oh += (E.height(ox, oy) - this.oh) * 0.6; const md = this.oh * P.orbDepth;
      m1 = clamp(m1 + md * 128, 0, 510.99); m2 = clamp(m2 - md * 96, 0, 510.99); pm = md * 0.12; E.ox = ox; E.oy = oy; E.oh = this.oh; }
    const pdd = clamp(P.pdd + (P.pde >= 0 ? P.pde * this.fe : -P.pde * (1 - this.fe)), 0, 1), fmI = P.fm * 0.3 * Math.min(1, 520 / f); let fs = 1, fl = 0;
    if (P.form > 0.001) { // formants stretched upward under a fixed pitch; at the deepest settings a slow flutter leans on it
      const deep = clamp((P.form - 0.7) / 0.3, 0, 1); this.flp += (6.5 + 2.5 * Math.sin(this.age * 1.9)) / SR; if (this.flp >= 1) this.flp -= 1; fl = deep * (0.5 - 0.5 * Math.cos(TAU * this.flp)); fs = Math.pow(2, P.form * 2 + fl * 0.12); }
    // two passes at twice the rate, averaged: the cut edges of these waves fold over less
    for (let k = 0; k < 2; k++) { this.p1 += inc1 * 0.5; if (this.p1 >= 1) this.p1 -= 1; this.p2 += inc2 * 0.5; if (this.p2 >= 1) this.p2 -= 1;
      let ph = this.p1 + pm + fmI * Math.sin(TAU * 2 * this.p1); ph -= Math.floor(ph); let q2 = this.p2, w1 = 1, w2 = 1;
      if (fs > 1.001) { let t = ph * ph; w1 = 1 - t * t; ph *= fs; ph -= Math.floor(ph); t = q2 * q2; w2 = 1 - t * t; q2 *= fs; q2 -= Math.floor(q2); }
      if (pdd > 0.001) { ph = KERF.cz(P.pdx, pdd, ph); q2 = KERF.cz(P.pdx, pdd * 0.6, q2); }
      const base = KERF.osc(P.mode1, m1, ph) * w1 * (1 - P.mix2) + KERF.osc(P.mode2, m2, q2) * w2 * P.mix2;
      if (P.ring > 0.001) { this.p3 += inc1 * 1.25; if (this.p3 >= 1) this.p3 -= 1; s += base * (1 - P.ring + P.ring * 1.5 * Math.sin(TAU * this.p3)); } else s += base; }
    s *= 0.5 * (1 - fl * 0.55);
    if (P.noise > 0.001) { this.nph += P.nFreq * (1 + (this.n - 60) * P.nTrack * 0.02) / SR; if (this.nph >= 1) { this.nph -= 1; this.nz = Math.random() * 2 - 1; } s += this.nz * P.noise; }
    if (P.grain > 0.005) { // grains: loose and far apart at first, closer and faster further on; each one a hard start and an exponential tail
      const g = P.grain; if (--this.gT <= 0) { const rate = 1.5 * Math.pow(45, g), jit = 1.5 - 1.1 * g; this.gT = SR / rate * (1 - jit * 0.5 + jit * Math.random()); this.gE = 1; this.gK = Math.exp(-1 / (SR / rate * (0.28 - 0.12 * g))); this.p1 = Math.random() * 0.5; this.p2 = Math.random(); }
      const dp = Math.min(1, Math.sqrt(g) * 1.6); s *= 1 - dp + dp * this.gE * 1.9; this.gE *= this.gK; }
    if (P.fdrive > 0.001 && !P.fpost) s = pent(s, P.fdrive);
    let y = this.flt.tick(s, P.fmode, P.f24 > 0.5); if (P.fdrive > 0.001 && P.fpost) y = pent(y, P.fdrive);
    return ft(y * 1.2) * this.env * this.env * (0.35 + 0.65 * this.v); }
}

// ---------- putty: the sum of the voices as a spectrum that can be warped, smeared and punched with holes ----------
const FN = 1024, HOP = 256;
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -TAU / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const x = i + k, y = x + len / 2, tr = re[y] * cr - im[y] * ci, ti = re[y] * ci + im[y] * cr; re[y] = re[x] - tr; im[y] = im[x] - ti; re[x] += tr; im[x] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
class Putty {
  constructor() { this.inb = new Float32Array(FN); this.out = new Float32Array(FN * 2); this.w = 0; this.r = 0; this.c = 0; this.win = new Float32Array(FN); for (let i = 0; i < FN; i++) this.win[i] = 0.5 - 0.5 * Math.cos(TAU * i / FN);
    this.re = new Float64Array(FN); this.im = new Float64Array(FN); const H = FN / 2 + 1; this.mag = new Float32Array(H); this.frq = new Float32Array(H); this.lastPh = new Float32Array(H); this.sum = new Float32Array(H); this.om = new Float32Array(H); this.of = new Float32Array(H); this.hold = new Float32Array(H); this.pk = new Float32Array(H); this.amt = 0; this.dry = new Float32Array(FN); this.dw = 0; }
  frame(P) { const H = FN / 2 + 1, re = this.re, im = this.im, exp = TAU * HOP / FN;
    for (let i = 0; i < FN; i++) { re[i] = this.inb[(this.w + i) % FN] * this.win[i]; im[i] = 0; } fft(re, im);
    for (let k = 0; k < H; k++) { const m = Math.hypot(re[k], im[k]), ph = Math.atan2(im[k], re[k]); let d = ph - this.lastPh[k] - k * exp; this.lastPh[k] = ph; d -= TAU * Math.round(d / TAU); this.mag[k] = m; this.frq[k] = k + d / exp; }
    if (P.opac > 0.001) { // opacity: the partials are picked out, rounded and pressed toward one level; everything between them fades
      const o = P.opac, mg = this.mag, fade = (1 - o) * (1 - o); let top = 1e-9; for (let k = 2; k < H - 2; k++) if (mg[k] > top) top = mg[k]; const ref = top * 0.5, e = 1 - 0.65 * o, pk = this.pk;
      for (let k = 0; k < H; k++) pk[k] = fade; for (let k = 2; k < H - 2; k++) if (mg[k] > mg[k - 1] && mg[k] >= mg[k + 1] && mg[k] > mg[k - 2] && mg[k] >= mg[k + 2] && mg[k] > top * 0.003) { const c = Math.pow(mg[k] / ref, e) * ref / mg[k]; pk[k] = c; if (pk[k - 1] < c * 0.7) pk[k - 1] = c * 0.7; if (pk[k + 1] < c * 0.7) pk[k + 1] = c * 0.7; }
      for (let k = 0; k < H; k++) mg[k] *= pk[k]; }
    const s = Math.pow(2, P.warp * 0.75), dec = P.blur > 0.001 ? Math.pow(P.blur, 0.35) * 0.985 + (P.blur > 0.97 ? 0.015 : 0) : 0, pm = ((P.m1 | 0) >> 2 & 31) | 1;
    this.om.fill(0); this.of.fill(0);
    for (let k = 1; k < H; k++) { const j = Math.round(k * s + P.warp * P.warp * 12 * Math.sin(k * 0.05)); if (j > 0 && j < H && this.mag[k] > this.om[j]) { this.om[j] = this.mag[k]; this.of[j] = this.frq[k] * s; } }
    for (let k = 0; k < H; k++) { let m = this.om[k]; const h = this.hold[k] * dec; if (h > m) m = h; else this.hold[k] = m; if (h > this.om[k]) this.hold[k] = h; if (!this.of[k]) this.of[k] = k;
      if (P.holes > 0.001 && ((k >> 1) & pm) === 0) m *= 1 - P.holes;
      this.sum[k] += this.of[k] * exp; if (this.sum[k] > 1e4) this.sum[k] -= TAU * 1591; re[k] = m * Math.cos(this.sum[k]); im[k] = -m * Math.sin(this.sum[k]); }
    for (let k = 1; k < FN / 2; k++) { re[FN - k] = re[k]; im[FN - k] = -im[k]; } // conjugate then forward transform = inverse
    fft(re, im); const g = 1 / (FN * 1.5);
    for (let i = 0; i < FN; i++) this.out[(this.r + i) % (FN * 2)] += re[i] * this.win[i] * g; }
  tick(x, P) { const want = Math.abs(P.warp) > 0.01 || P.blur > 0.01 || P.holes > 0.01 || P.opac > 0.01 ? 1 : 0; this.amt += (want - this.amt) * 0.0004; if (this.amt < 0.0005 && !want) return x;
    this.inb[this.w] = x; this.w = (this.w + 1) % FN; const y = this.out[this.r]; this.out[this.r] = 0; this.r = (this.r + 1) % (FN * 2);
    if (++this.c >= HOP) { this.c = 0; this.frame(P); } return x * (1 - this.amt) + y * this.amt; }
}

// ---------- resonator: a bank of twelve tuned band-passes whose levels follow what is fed in, with a tube in its feedback ----------
// The bank is in the manner of a spectral / multiband resonator; the tube keeps the earlier delay-through-a-filter feedback path.
const NB = 12, HARM = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16];
class Reson {
  constructor() { this.f = []; this.env = new Float32Array(NB); this.g = new Float32Array(NB); this.lf = new Float32Array(NB); this.cur = new Float32Array(NB).fill(200); for (let i = 0; i < NB; i++) { this.f.push(new SVF()); this.lf[i] = Math.random(); }
    this.N = 4096; this.buf = new Float32Array(this.N); this.w = 0; this.s = new Float64Array(4); this.fb = 0; this.td = 200; this.cc = 0; this.eIn = 0; this.eOut = 0; this.mk = 1; this.l = 0; this.r = 0; this.mx = 1e-4; }
  ctrl(q, f0, S) { const tau = 0.03 * Math.pow(40, q.decay); let mx = 1e-5; for (let i = 0; i < NB; i++) if (this.env[i] > mx) mx = this.env[i]; this.mx = mx;
    const sc = S ? (SCALES[S.mode | 0] || SCALES[0]) : SCALES[0], st = Math.ceil(sc.length / 4), root = 36 + (S ? S.root : 0);
    for (let i = 0; i < NB; i++) { let f; if (q.lock === 2) f = 110 * Math.pow(2, i * 0.42); else if (q.lock === 1 && sc.length < 12) { const d = i * st; f = 440 * Math.pow(2, (root + Math.floor(d / sc.length) * 12 + sc[d % sc.length] - 69) / 12); } else f = f0 * HARM[i];
      while (f > 9000) f *= 0.5; while (f < 40) f *= 2; this.cur[i] += (f - this.cur[i]) * 0.35; this.f[i].set(this.cur[i], clamp(Math.PI * this.cur[i] * tau, 2, 500));
      this.lf[i] += (0.07 + i * 0.023) * 32 / SR * (0.5 + q.waves * 3); if (this.lf[i] > 1) this.lf[i] -= 1;
      const tilt = Math.pow(2, (q.tilt - 0.5) * 4 * (i - 5.5) / 5.5), wav = 1 - q.waves * (0.5 + 0.5 * Math.sin(TAU * this.lf[i])), dyn = 0.35 + 0.65 * Math.pow(this.env[i] / mx, 0.7);
      this.g[i] = tilt * wav * dyn; }
    this.td += (clamp(SR / (q.lock === 2 ? 110 : f0), 8, this.N - 4) - this.td) * 0.3; }
  tick(l, r, q, f0, S) { if (this.cc-- <= 0) { this.cc = 31; this.ctrl(q, f0, S); }
    const dry = (l + r) * 0.5, x = dry + this.fb; let sl = 0, sr = 0;
    for (let i = 0; i < NB; i++) { const f = this.f[i]; f.tick(x); const y = f.bp * f.k * this.g[i], a = y < 0 ? -y : y; this.env[i] += (a - this.env[i]) * (a > this.env[i] ? 0.01 : 0.0004); if (i & 1) { sl += y * 0.45; sr += y * 0.85; } else { sl += y * 0.85; sr += y * 0.45; } }
    // the tube: the bank's output down a pipe tuned to the note, through a four-pole low-pass, back into the bank
    this.buf[this.w] = (sl + sr) * 0.5; let p = this.w - this.td; if (p < 0) p += this.N; const i0 = p | 0, fr = p - i0; let d = this.buf[i0] + fr * (this.buf[(i0 + 1) % this.N] - this.buf[i0]); this.w = (this.w + 1) % this.N;
    for (let k = 0; k < 4; k++) { this.s[k] += 0.35 * (d - this.s[k]); d = this.s[k]; } this.fb = ft(d * q.tube * 1.5) * 0.85;
    // level: the wet is held at the loudness of what goes in, while something is going in
    const wm = (sl + sr) * 0.5; this.eIn += (dry * dry - this.eIn) * 0.0002; this.eOut += (wm * wm - this.eOut) * 0.0002;
    if (this.eIn > 2e-6 && this.eOut > 1e-9) this.mk += (clamp(Math.sqrt(this.eIn / this.eOut), 0.3, 40) - this.mk) * 0.0006;
    const m = q.amt, dg = Math.cos(m * 1.5708), wg = Math.sin(m * 1.5708) * this.mk; this.l = l * dg + ft(sl * wg * 0.7) / 0.7; this.r = r * dg + ft(sr * wg * 0.7) / 0.7; }
}

// ---------- effects: dispersion delay, cuts, plate ----------
class Fx {
  constructor() { this.l = 0; this.r = 0; this.f0 = 220;
    const M = 12000; this.M = M; this.st = [0, 1, 2].map(() => ({ buf: new Float32Array(M), w: 0, ph: 0, held: 0, li: 0, lo: 0, bp: new SVF(), t: 0.3, mul: 1, tm: 0 })); this.bK = -9; this.dIn = 0; this.dOut = 0; this.dMk = 1.6;
    this.tc = new Float32Array(4096); this.tw = 0; this.tLp = 0; this.fb = 0;
    // cuts
    this.cap = (SR * 2.6) | 0; this.mL = new Float32Array(this.cap); this.mR = new Float32Array(this.cap); this.cw = 0; this.cs = 0; this.fl = 0; this.cp = 0; this.left = 0; this.fade = 32; this.rev = false; this.duck = 0;
    // plate after Dattorro (1997), figure-of-eight tank, full rate, size scales every delay
    const p2 = n => { let m = 64; while (m < n) m <<= 1; return m; }, k = SR / 29761 * 1.6, D = n => { const m = p2(Math.ceil(n * k) + 64); return { b: new Float32Array(m), i: 0, m: m - 1 }; };
    this.pre = { b: new Float32Array(p2(SR * 0.26)), i: 0, m: p2(SR * 0.26) - 1 }; this.iap = [142, 107, 379, 277].map(D);
    this.mA = D(672); this.dA1 = D(4453); this.aA = D(1800); this.dA2 = D(3720); this.mB = D(908); this.dB1 = D(4217); this.aB = D(2656); this.dB2 = D(3163);
    this.gE = 0; this.gH = 0; this.gG = 1; this.bw = 0; this.dmA = 0; this.dmB = 0; this.oA = 0; this.oB = 0; this.mph = 0; this.k = SR / 29761; }
  rd(d, off) { return d.b[(d.i - (off | 0)) & d.m]; }
  ap(d, x, g, len) { const z = d.b[(d.i - (len | 0)) & d.m], v = x - g * z; d.b[d.i] = v; d.i = (d.i + 1) & d.m; return z + g * v; }
  dl(d, x, len) { const z = d.b[(d.i - (len | 0)) & d.m]; d.b[d.i] = x; d.i = (d.i + 1) & d.m; return z; }
  dly(q) { const bk = q.band * 10 + q.width; if (bk !== this.bK) { this.bK = bk; const Q = 0.6 * Math.pow(10, q.width); this.bG = Math.pow(Q / 1.2, 0.45); for (let i = 0; i < 3; i++) this.st[i].bp.set([250, 1000, 4000][i] * Math.pow(2, q.band * 2), Q); }
    const M = this.M, x = (this.l + this.r) * 0.5 * Math.pow(10, (q.inp || 0) / 20) + this.fb; let sum = 0, wl = 0, wr = 0;
    for (let i = 0; i < 3; i++) { const s = this.st[i]; s.bp.tick(x); const band = s.bp.bp * s.bp.k * this.bG;
      if (q.scatter > 0.01) { if ((s.tm -= 1 / SR) <= 0) { s.tm = 0.08 + Math.random() * 0.5; s.mul = Math.random() < q.scatter ? [0.5, 0.75, 1.5, 2, 1][(Math.random() * 5) | 0] : 1; } } else s.mul = 1;
      const tgt = clamp(q.time * (1 + q.spread * (i === 1 ? 0.33 : i === 2 ? 0.77 : 0)) * s.mul, 0.02, 1.6); s.t += (tgt - s.t) * 0.0006;
      const fs = M / s.t, a = 1 - Math.exp(-TAU * Math.min(0.42 * fs, 15000) / SR), bits = Math.pow(2, clamp(13 - s.t * 5, 7, 12));
      s.li += (band - s.li) * a; s.ph += fs / SR; let guard = 0;
      while (s.ph >= 1 && guard++ < 16) { s.ph -= 1; s.held = s.buf[s.w]; s.buf[s.w] = Math.round(s.li * bits) / bits; s.w = (s.w + 1) % M; } if (s.ph > 1) s.ph = 0;
      s.lo += (s.held - s.lo) * a; sum += s.lo; wl += s.lo * (i === 0 ? 1 : i === 1 ? 0.6 : 0.15); wr += s.lo * (i === 2 ? 1 : i === 1 ? 0.6 : 0.15); }
    this.fb = ft(sum * q.fb * 0.62);
    // level: the echoes are held near the loudness of what is fed in, so more wet does not mean quieter
    const dm = (this.l + this.r) * 0.5, wm = (wl + wr) * 0.5; this.dIn += (dm * dm - this.dIn) * 0.00004; this.dOut += (wm * wm - this.dOut) * 0.00004; if (this.dIn > 2e-6 && this.dOut > 1e-9) this.dMk += (clamp(Math.sqrt(this.dIn / this.dOut), 0.6, 8) - this.dMk) * 0.0002;
    const m = q.mix, dg = Math.cos(m * 1.5708), wg = Math.sin(m * 1.5708) * this.dMk; this.l = this.l * dg + ft(wl * wg * 0.7) / 0.7; this.r = this.r * dg + ft(wr * wg * 0.7) / 0.7; }
  cutNow(q) { const ch = q.chaos, size = 0.008 * Math.pow(40, q.size) * (1 + (Math.random() - 0.5) * ch); this.fl = Math.max(32, (size * SR) | 0);
    const reach = Math.min(this.cap - this.fl - 8, ((0.1 + ch * 1.8) * SR) | 0), back = this.fl + ((Math.random() * Math.max(0, reach - this.fl)) | 0);
    this.cs = this.cw - back; while (this.cs < 0) this.cs += this.cap; this.rev = Math.random() < ch * 0.6; this.cp = 0; this.left = this.fl * (1 + ((Math.random() * (1 + ch * 9)) | 0)); this.fade = Math.min(this.fl >> 1, 24 + ((1 - ch) * 0.3 * this.fl | 0)); }
  cut(q) { this.mL[this.cw] = this.l; this.mR[this.cw] = this.r; this.cw = (this.cw + 1) % this.cap;
    if (this.left <= 0 && Math.random() < q.amount * q.amount * 14 / SR) this.cutNow(q);
    const tgt = this.left > 0 ? q.mix : 0; this.duck += (tgt - this.duck) * 0.02;
    if (this.left > 0) { const p = this.rev ? this.fl - 1 - this.cp : this.cp, idx = (this.cs + p) % this.cap, e = Math.min(1, (this.cp + 1) / this.fade, (this.fl - this.cp) / this.fade);
      this.l = this.l * (1 - this.duck) + this.mL[idx] * e * (0.5 + 0.5 * q.mix); this.r = this.r * (1 - this.duck) + this.mR[idx] * e * (0.5 + 0.5 * q.mix); if (++this.cp >= this.fl) this.cp = 0; this.left--; }
    else if (this.duck > 1e-4) { this.l *= 1 - this.duck; this.r *= 1 - this.duck; } }
  plate(q) { const sz = (0.35 + q.size * 1.25) * this.k, L = n => Math.max(1, (n * sz) | 0), dec = 0.15 + q.decay * 0.84, dmp = q.damp * 0.85, id1 = 0.75 * q.diff / 0.7, id2 = 0.625 * q.diff / 0.7, dd1 = Math.min(0.72, q.diff), dd2 = clamp(dec + 0.15, 0.25, 0.5);
    const din = (this.l + this.r) * 0.5, ad = din < 0 ? -din : din; this.gE += (ad - this.gE) * (ad > this.gE ? 0.05 : 0.002);
    if (q.gate > 0.01) { if (this.gE > 0.004 + q.gate * 0.05) this.gH = (0.03 + (1 - q.gate) * 0.5) * SR; const open = this.gH > 0 ? 1 : 0; if (this.gH > 0) this.gH--; this.gG += (open - this.gG) * (open ? 0.02 : 0.0012 + q.gate * 0.004); } else this.gG = 1;
    let x = this.dl(this.pre, din, Math.max(1, (q.pre * SR) | 0)); this.bw += (x - this.bw) * 0.9; x = this.bw;
    x = this.ap(this.iap[0], x, id1, L(142)); x = this.ap(this.iap[1], x, id1, L(107)); x = this.ap(this.iap[2], x, id2, L(379)); x = this.ap(this.iap[3], x, id2, L(277));
    this.mph += (0.3 + q.mod * 1.5) / SR; if (this.mph > 1) this.mph -= 1; const ex = q.mod * 16 * sz * Math.sin(TAU * this.mph), ex2 = q.mod * 16 * sz * Math.cos(TAU * this.mph);
    let a = this.ap(this.mA, x + dec * this.oB, -dd1, L(672) + ex); a = this.dl(this.dA1, a, L(4453)); this.dmA += (a - this.dmA) * (1 - dmp); a = this.ap(this.aA, this.dmA * dec, dd2, L(1800)); const oA = this.dl(this.dA2, a, L(3720));
    let b = this.ap(this.mB, x + dec * this.oA, -dd1, L(908) + ex2); b = this.dl(this.dB1, b, L(4217)); this.dmB += (b - this.dmB) * (1 - dmp); b = this.ap(this.aB, this.dmB * dec, dd2, L(2656)); const oB = this.dl(this.dB2, b, L(3163));
    this.oA = ft(oA); this.oB = ft(oB);
    const yl = 0.6 * (this.rd(this.dB1, L(266)) + this.rd(this.dB1, L(2974)) - this.rd(this.aB, L(1913)) + this.rd(this.dB2, L(1996)) - this.rd(this.dA1, L(1990)) - this.rd(this.aA, L(187)) - this.rd(this.dA2, L(1066)));
    const yr = 0.6 * (this.rd(this.dA1, L(353)) + this.rd(this.dA1, L(3627)) - this.rd(this.aA, L(1228)) + this.rd(this.dA2, L(2673)) - this.rd(this.dB1, L(2111)) - this.rd(this.aB, L(335)) - this.rd(this.dB2, L(121)));
    const m = q.mix, dg = Math.cos(m * 1.5708), wg = Math.sin(m * 1.5708) * 0.8 * this.gG; this.l = this.l * dg + yl * wg; this.r = this.r * dg + yr * wg; }
  tick(l, r, p) { this.l = l; this.r = r; if (p.dly.on) this.dly(p.dly); if (p.cut.on) this.cut(p.cut); if (p.plate.on) this.plate(p.plate); }
}

const SCALES = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10], [0, 1, 3, 5, 7, 8, 10], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 4, 6, 8, 10]];
class Kerf extends AudioWorkletProcessor {
  constructor() { super(); this.P = null; this.S = null; this.v = []; for (let i = 0; i < MAXV; i++) this.v.push(new Voice()); this.putty = new Putty(); this.res = new Reson(); this.fx = new Fx();
    this.dent = new Float32Array(GX * GY); this.oph = 0; this.ox = 0.5; this.oy = 0.5; this.oh = 0; this.cc = 0; this.crH = 0; this.crC = 0; this.mt = 0; this.ms = 0; this.mn = 0; this.f0 = 220; this.ping = 0;
    this.sT = 0; this.cnt = 0; this.reg = new Uint8Array(64); this.bus = [0, 0, 0, 0, 0]; this.sNote = -1; this.sOff = 0; this.step = -1; this.t = 0; this.w1 = new Float32Array(GX); this.w2 = new Float32Array(GY);
    this.port.onmessage = e => { const d = e.data;
      if (d.type === 'P') { this.P = d.P; this.wv(); } else if (d.type === 'S') { const was = this.S && this.S.run; this.S = d.S; if (d.S.run && !was) { this.sT = 0; this.cnt = d.S.dir < 0 ? 0 : 256 - d.S.inc; } if (!d.S.run && this.sNote >= 0) { this.off(this.sNote, 1000); this.sNote = -1; } if (d.reset) this.cnt = 256 - d.S.inc; }
      else if (d.type === 'on') this.on(d.n, d.v, d.n); else if (d.type === 'off') this.off(d.n, d.n);
      else if (d.type === 'dent') this.dent.set(d.d); else if (d.type === 'panic') for (const v of this.v) { v.on = false; v.gate = false; v.env = 0; } }; }
  wv() { const P = this.P; for (let i = 0; i < GX; i++) this.w1[i] = KERF.osc(P.mode1, P.m1, (i + 0.5) / GX); for (let j = 0; j < GY; j++) this.w2[j] = KERF.osc(P.mode2, P.m2, (j + 0.5) / GY); }
  on(n, vel, id, acc) { const P = this.P; if (!P) return; let v = this.v.find(x => x.on && x.id === id);
    if (!v) { const lim = clamp(P.poly | 0, 1, MAXV); if (lim === 1) v = this.v[0]; else { v = this.v.slice(0, lim).find(x => !x.on) || this.v.slice(0, lim).sort((a, b) => (a.gate - b.gate) || (b.age - a.age))[0]; } }
    v.acc = acc || 0; v.start(n, vel, id, P, P.poly <= 1 && v.gate); this.f0 = 440 * Math.pow(2, (n - 69) / 12); }
  off(n, id) { for (const v of this.v) if (v.on && v.id === id && v.n === n) v.gate = false; }
  // the terrain the orbit rides: the two waves crossed, minus whatever has just been carved out of it
  height(x, y) { const gx = clamp(x * GX, 0, GX - 1.001), gy = clamp(y * GY, 0, GY - 1.001), i = gx | 0, j = gy | 0; return 0.5 * (this.w1[i] + this.w2[j]) - 1.6 * this.dent[j * GX + i]; }
  seqStep() { const S = this.S, P = this.P; if (this.sNote >= 0) { this.off(this.sNote, 1000); this.sNote = -1; }
    this.cnt = (this.cnt + (S.dir < 0 ? 256 - S.inc : S.inc)) & 255; const len = clamp(S.len | 0, 1, 64), a = this.cnt % len; this.step = a;
    const b0 = S.steps[a] & 255, b1 = S.jOn ? KERF.JENA[S.jShape & 15][b0] : b0, b2 = b1 ^ (S.xor & 255), b3 = b2 & S.and & 255; let b4 = b3;
    const n = clamp(S.rosN | 0, 0, 64); if (n > 0) { let inb = b3; if (S.rosLoop) inb = this.reg[n - 1]; if (S.rosScr > 0 && Math.random() < S.rosScr * 0.5) inb ^= 1 << ((Math.random() * 8) | 0); b4 = this.reg[n - 1]; for (let i = 63; i > 0; i--) this.reg[i] = this.reg[i - 1]; this.reg[0] = inb; }
    this.bus = [b0, b1, b2, b3, b4];
    const pat = d => { for (let r = 0; r < 8; r++) if (S.mx[r * 8 + d] && (b4 >> (7 - r) & 1)) return true; return false; };
    let gate = !!S.gates[a] || pat(0); if (pat(1)) gate = false;
    const sc = SCALES[S.mode | 0] || SCALES[0], deg = Math.round(b4 / 255 * S.range * sc.length / 12), note = S.base + S.root + Math.floor(deg / sc.length) * 12 + sc[((deg % sc.length) + sc.length) % sc.length] + (pat(3) ? 12 : 0);
    if (pat(6)) this.ping = 1; if (pat(7) && P.fx.cut.on) this.fx.cutNow(P.fx.cut);
    if (gate) { this.on(note, pat(2) ? 1 : 0.62, 1000, (pat(4) ? 32 : 0) + (pat(5) ? -24 : 0)); this.sNote = note; this.sOff = S.gate >= 0.99 ? 1e9 : this.spb * S.gate; }
    this.note = gate ? note : -1; }
  process(inp, out) { const L = out[0][0], R = out[0][1] || out[0][0], n = L.length, P = this.P; if (!P) return true; const S = this.S;
    this.spb = S ? SR * 60 / clamp(S.bpm, 20, 400) / (S.div || 4) : 1e9;
    for (let i = 0; i < n; i++) {
      if (S && S.run) { if (this.sT <= 0) { this.sT += this.spb; this.seqStep(); } this.sT--; if (this.sNote >= 0 && (this.sOff -= 1) <= 0) { this.off(this.sNote, 1000); this.sNote = -1; } }
      if (this.cc-- <= 0) { this.cc = CTRL - 1; const dt = CTRL / SR;
        if (!P.orbLock) { this.oph += dt * P.orbRate; if (this.oph > 1e6) this.oph -= 1e6; const a = TAU * this.oph, rr = P.orbRad * 0.46, k = P.orbShape === 1 ? 2 : P.orbShape === 2 ? 3 : 1;
          this.ox = 0.5 + rr * Math.cos(a) * (P.orbShape === 3 ? 0.5 + 0.5 * Math.cos(a * 0.21) : 1); this.oy = 0.5 + rr * Math.sin(a * k + (k > 1 ? 0.6 : 0)) * (P.orbShape === 3 ? 0.5 + 0.5 * Math.cos(a * 0.21) : 1); this.oh += (this.height(this.ox, this.oy) - this.oh) * 0.5; }
        for (const v of this.v) if (v.on) v.ctrl(P, P.orbLock ? 0 : this.oh, dt); }
      let s = 0, act = 0; for (let k = 0; k < MAXV; k++) { const v = this.v[k]; if (v.on) { s += v.tick(P, this); act++; } } s *= 0.5;
      if (P.crush > 0.01) { this.crC += 1 / (1 + P.crush * P.crush * 60); if (this.crC >= 1) { this.crC -= 1; const q = Math.pow(2, 12 - P.crush * 9); this.crH = Math.round(s * q) / q; } s = this.crH; }
      s = this.putty.tick(s, P);
      let l = s, r = s; if (this.ping > 0) { const pg = (Math.random() * 2 - 1) * this.ping; l += pg; r += pg; this.ping *= 0.992; if (this.ping < 0.001) this.ping = 0; }
      if (P.rz.on) { this.res.tick(l, r, P.rz, this.f0, S); l = this.res.l; r = this.res.r; }
      this.fx.f0 = this.f0; this.fx.tick(l, r, P.fx); l = ft(this.fx.l * P.master * 1.4) / 1.4 * 1.2; r = ft(this.fx.r * P.master * 1.4) / 1.4 * 1.2;
      L[i] = l; R[i] = r; this.ms += l * l + r * r; this.mn = act; }
    this.mt += n; if (this.mt >= SR / 30) { this.port.postMessage({ type: 'viz', rms: Math.sqrt(this.ms / (2 * this.mt)), active: this.mn, ox: this.ox, oy: this.oy, oh: this.oh, bands: P.rz.on ? Array.from(this.res.env, v => v / this.res.mx) : null, step: S && S.run ? this.step : -1, bus: this.bus, cnt: this.cnt, note: this.note }); this.mt = 0; this.ms = 0; }
    return true; }
}
registerProcessor('kerf', Kerf);
