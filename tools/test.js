// offline check of the engine: every form, with and without everything switched on
const fs = require('fs'); global.sampleRate = 48000; global.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {}, onmessage: null }; } }; let Proc; global.registerProcessor = (n, c) => { Proc = c; };
new Function(fs.readFileSync(__dirname + '/../ui/core.js', 'utf8') + ';' + fs.readFileSync(__dirname + '/../ui/engine.js', 'utf8'))();
const M = require('../ui/map.js');
function run(fi, full, seq, tweak) { const e = new Proc(), G = M.kerfNeutral(fi); if (tweak) tweak(G); const P = M.kerfBuild(fi, G); P.rz = M.RES0(); P.fx = M.FX0(); const S = M.SEQ0();
  if (full) { P.rz.on = 1; P.rz.amt = 1; P.fx.dly.on = P.fx.cut.on = P.fx.plate.on = 1; P.warp = 0.4; P.blur = 0.5; P.crush = 0.2; P.grain = 0.4; P.fm = 0.3; }
  if (seq) { S.run = 1; S.jOn = 1; S.xor = 0x40; S.and = 0xFC; S.rosN = 5; S.rosScr = 0.3; S.mx[0] = 1; S.mx[2 * 8 + 3] = 1; S.mx[8 * 3 + 7] = 1; S.mx[5 * 8 + 6] = 1; S.mx[4 * 8 + 4] = 1; }
  e.port.onmessage({ data: { type: 'P', P } }); e.port.onmessage({ data: { type: 'S', S } });
  const L = new Float32Array(128), R = new Float32Array(128); let pk = 0, sum = 0, bad = 0, tail = 0; const secs = 4, blocks = secs * 48000 / 128, t0 = process.hrtime.bigint();
  for (let b = 0; b < blocks; b++) { if (!seq && b === 2) for (const n of [48, 55, 60, 64]) e.port.onmessage({ data: { type: 'on', n, v: 0.9 } }); if (!seq && b === (blocks * 0.6 | 0)) for (const n of [48, 55, 60, 64]) e.port.onmessage({ data: { type: 'off', n } });
    e.process([], [[L, R]]); for (let i = 0; i < 128; i++) { const v = L[i]; if (!isFinite(v) || !isFinite(R[i])) bad++; pk = Math.max(pk, Math.abs(v), Math.abs(R[i])); sum += v * v; if (b > blocks - 40) tail = Math.max(tail, Math.abs(v)); } }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6; return { pk, rms: Math.sqrt(sum / (blocks * 128)), bad, tail, cpu: ms / (secs * 10) }; }
let fail = 0; const row = (n, r) => { if (r.bad || r.pk > 1.25 || r.rms < 0.0008) fail++; console.log(n.padEnd(22), 'peak', r.pk.toFixed(2), 'rms', r.rms.toFixed(3), 'tail', r.tail.toFixed(3), 'cpu', r.cpu.toFixed(1) + '%', r.bad ? 'NAN ' + r.bad : ''); };
M.FORMS.forEach((f, i) => { row(f.name, run(i, 0, 0)); row(f.name + ' +all', run(i, 1, 0)); });
row('sequencer', run(1, 0, 1)); row('sequencer +all', run(5, 1, 1));
row('resonance full', run(0, 1, 0, G => { G.fres = 1; G.fcut = 700; }));
for (const u of [-1, 1]) for (const b of ['carve', 'pull', 'pinch', 'smear', 'twist']) row(b + ' ' + u, run(2, 0, 0, G => { G[b] = { u, v: u }; }));
for (const x of [-1, -0.5, 0, 0.5, 1]) row('bore line ' + x, run(0, 0, 0, G => { G.bore = { x, y: -0.6, r: 0.7 }; }));
for (const x of [-1, 0, 0.6, 0.8, 1]) for (const sh of [0, 2]) row('drift ' + x + ' orbit ' + sh, run(2, 0, 0, G => { G.drift = { x, y: -0.5, r: 1 }; G.shape = sh; }));
for (const r of [0, 0.25, 0.55, 0.8, 1]) row('strike ring ' + r, run(0, 0, 0, G => { G.strike.r = r; }));
for (const pole of [0, 1, 2]) for (const steep of [0, 1]) for (const res of [0.2, 1]) row('filter ' + ['lp', 'bp', 'hp'][pole] + (steep ? ' 24' : ' 12') + ' res ' + res, run(1, 0, 0, G => { G.pole = pole; G.steep = steep; G.fres = res; G.fcut = 1200; G.fdrive = 0.6; G.fpost = steep; }));
console.log(fail ? 'FAIL ' + fail : 'all rows inside limits');
for (const o of [0.3, 0.75, 1]) row('opacity ' + o + ' on Enamel', run(4, 0, 0, G => { G.pinch = { u: 0, v: -o }; }));
for (const f of [0.3, 0.7, 1]) row('formant ' + f + ' on Chalk', run(0, 0, 0, G => { G.pinch = { u: -f, v: 0 }; }));
for (const g of [0.1, 0.4, 1]) row('grain ' + g + ' on Vellum', run(6, 0, 0, G => { G.pinch = { u: g, v: 0 }; }));
for (const t of [-1, -0.5, 0.5, 1]) row('twist ' + t + ' on Chalk', run(0, 0, 0, G => { G.twist = { u: t, v: 0 }; }));
