// kerf core: the three oscillator families and the transfer shapes. Shared by the page (to draw) and the engine (to sound).
const KERF = (() => {
  const N = 512, TAU = Math.PI * 2;
  // transfer shapes, byte in, byte out (after the idea of a transfunction module on an 8-bit bus)
  const J = [
    p => 128 + 127 * Math.sin(TAU * p / 256), p => p < 128 ? p * 2 : 511 - p * 2, p => p, p => p < 128 ? 255 : 0,
    p => 255 * (Math.pow(2, p / 32) - 1) / 255, p => 255 * (1 - Math.pow(p / 127.5 - 1, 2)), p => 128 + 127 * Math.sin(TAU * p / 128), p => 128 + 127 * Math.sin(TAU * p * 3 / 256),
    p => 255 * Math.sin(Math.PI * p / 256), p => p ^ (p >> 1), p => { let r = 0; for (let b = 0; b < 8; b++) if (p & (1 << b)) r |= 128 >> b; return r; }, p => (p * 3) & 255,
    p => (p * 5) & 255, p => p & 0xE0, p => 128 + 127 * Math.sin(TAU * p / 256 + 2.2 * Math.sin(TAU * p / 256)), p => ((p & (p >> 3)) << 2) & 255
  ];
  const JENA = J.map(f => { const t = new Uint8Array(256); for (let p = 0; p < 256; p++) t[p] = Math.max(0, Math.min(255, Math.round(f(p)))); return t; });
  const JNAME = ['sine', 'triangle', 'ramp', 'square', 'exp', 'dome', 'sine ×2', 'sine ×3', 'half sine', 'gray', 'mirror', '×3', '×5', 'stairs', 'bent', 'and'];
  function tidy(o) { let dc = 0, pk = 0; for (let i = 0; i < N; i++) dc += o[i]; dc /= N; for (let i = 0; i < N; i++) { o[i] -= dc; pk = Math.max(pk, Math.abs(o[i])); } const g = pk > 1e-4 ? 1 / pk : 0; for (let i = 0; i < N; i++) o[i] *= g; return o; }
  // MASK: a sine cut into 16 parts. The upper five bits flip, reverse, repeat, silence and scale parts; the lower four clear amplitude bits.
  // This is a bitmask family of its own in the spirit of bitmask synthesis, not a copy of any instrument's table. Mask 31 is the plain sine.
  function maskWave(m, o) { const h = (m >> 4) ^ 1, q = 15 - (m & 15);
    for (let i = 0; i < N; i++) { const seg = i >> 5; let s = seg, t = i & 31, amp = 1;
      if (h & 4) s &= ~1; if ((h & 2) && (seg & 2)) t = 31 - t;
      let x = (s * 32 + t) / N; if (h & 16) { x = (x * 2) % 1; if (seg >= 8) amp = 0.5; }
      let v = Math.sin(TAU * x) * amp; if ((h & 1) && (seg & 1)) v = -v; if ((h & 8) && (seg & 3) === 3) v = 0;
      if (q) { const mag = Math.round(Math.abs(v) * 127) & ~(q << 3) & 127; v = (v < 0 ? -mag : mag) / 127; }
      o[i] = v; } return tidy(o); }
  // 8-BIT: a 256-step phase ramp through a transfer shape, then bits inverted and bits masked, then to a converter
  function lbzWave(m, o) { const T = JENA[m >> 5], x = m & 31, xr = (x & 7) << 5, an = (0xFF << (((x >> 3) & 3) * 2)) & 0xFF;
    for (let i = 0; i < N; i++) o[i] = (((T[i >> 1] ^ xr) & an) - 128) / 128; return tidy(o); }
  // PD: phase distortion, eight shapes, each swept from a sine to its full form
  function pd(s, a, p) { let f = p, w = 1, r;
    switch (s) {
      case 0: { const d = 0.5 - a * 0.49; f = p < d ? p * 0.5 / d : 0.5 + (p - d) * 0.5 / (1 - d); break; }
      case 1: { const k = 1 - a * 0.97, h = p < 0.5 ? 0 : 0.5, p2 = (p - h) * 2; f = h + Math.min(p2 / k, 1) * 0.5; break; }
      case 2: f = Math.min(p / (1 - a * 0.95), 1); break;
      case 3: { const d = 1 - a * 0.5; f = p < d ? p / d : 1 + (p - d) / (1 - d); break; }
      case 4: { const d = 0.5 - a * 0.45, q = Math.min(p / (1 - a * 0.5), 1); f = q < d ? q * 0.5 / d : 0.5 + (q - d) * 0.5 / (1 - d); break; }
      case 5: r = 1 + a * 15; w = 1 - p; return 1 - w * (1 + Math.cos(TAU * p * r));
      case 6: r = 1 + a * 15; w = 1 - Math.abs(2 * p - 1); return w * Math.sin(TAU * p * r);
      default: r = 1 + a * 15; w = Math.min(1, 2 * (1 - p)); return w * Math.sin(TAU * p * r);
    } return -Math.cos(TAU * f); }
  // the phase warp alone, for the five lines that keep the phase running forward: saw, square, pulse, double, saw pulse
  function pdp(s, a, p) { let f;
    switch (s) {
      case 0: { const d = 0.5 - a * 0.49; f = p < d ? p * 0.5 / d : 0.5 + (p - d) * 0.5 / (1 - d); break; }
      case 1: { const k = 1 - a * 0.97, h = p < 0.5 ? 0 : 0.5, p2 = (p - h) * 2; f = h + Math.min(p2 / k, 1) * 0.5; break; }
      case 2: f = Math.min(p / (1 - a * 0.95), 1); break;
      case 3: { const d = 1 - a * 0.5; f = p < d ? p / d : 1 + (p - d) / (1 - d); break; }
      default: { const d = 0.5 - a * 0.45, q = Math.min(p / (1 - a * 0.5), 1); f = q < d ? q * 0.5 / d : 0.5 + (q - d) * 0.5 / (1 - d); }
    } return f; }
  // the Bore dial: x picks a place along the five lines (neighbours cross-fade), d is how far the phase is bent
  function cz(x, d, p) { const z = x * 4, i = z >= 4 ? 3 : z | 0, fr = z - i, a = pdp(i, d, p); let f = fr > 0.001 ? a + (pdp(i + 1, d, p) - a) * fr : a; return f - Math.floor(f); }
  const PDNAME = ['saw', 'square', 'pulse', 'double', 'saw pulse', 'reso saw', 'reso tri', 'reso trap'];
  const TAB = [null, null, null];
  function tables() { if (TAB[0]) return TAB; for (const md of [0, 2]) { const t = TAB[md] = new Float32Array(512 * N); for (let m = 0; m < 512; m++) (md ? lbzWave : maskWave)(m, t.subarray(m * N, m * N + N)); } return TAB; }
  // one sample of an oscillator: mode 0 mask, 1 phase distortion, 2 eight-bit; m 0..511 (fractions cross-fade), p 0..1
  function osc(md, m, p) { m = m < 0 ? 0 : m > 510.999 ? 510.999 : m; const mi = m | 0, fr = m - mi;
    if (md === 1) return pd(mi >> 6, ((mi & 63) + fr) / 64, p);
    const t = TAB[md], x = p * N, i = x | 0, a = mi * N, b = a + N;
    if (md === 2) { const v = t[a + (i & 511)]; return fr > 0.001 ? v + fr * (t[b + (i & 511)] - v) : v; }
    const f = x - i, i0 = i & 511, i1 = (i + 1) & 511, v0 = t[a + i0] + f * (t[a + i1] - t[a + i0]); if (fr < 0.001) return v0;
    return v0 + fr * (t[b + i0] + f * (t[b + i1] - t[b + i0]) - v0); }
  function name(md, m) { m = Math.round(m); return md === 1 ? PDNAME[Math.min(7, m >> 6)] + ' ' + (m & 63) : md === 2 ? JNAME[Math.min(15, m >> 5)] + ' ' + (m & 31) : 'mask ' + m; }
  return { N, JENA, JNAME, PDNAME, tables, osc, pd, cz, name };
})();
