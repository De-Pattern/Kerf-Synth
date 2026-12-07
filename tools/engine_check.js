// The same scenes as tools/engine_check.cpp, from the JavaScript engine. The two should print the same levels (random parts aside).
const fs = require('fs'), U = __dirname + '/../ui/'; global.sampleRate = 48000; global.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {}, onmessage: null }; } }; let Proc; global.registerProcessor = (n, c) => { Proc = c; };
new Function(fs.readFileSync(U + 'core.js', 'utf8') + ';' + fs.readFileSync(U + 'engine.js', 'utf8'))(); const M = require(U + 'map.js');
for (let sc = 0; sc < 11; sc++) { const e = new Proc(), P = M.kerfBuild(0, M.kerfNeutral(0)); P.rz = M.RES0(); P.fx = M.FX0(); const S = M.SEQ0();
  if (sc === 1) Object.assign(P, { mode1: 1, m1: 50, mode2: 0, m2: 23, r2: 0.5, cut: 900, res: 0.25 }); if (sc === 2) Object.assign(P, { mode1: 2, m1: 70, mode2: 2, m2: 305 });
  if (sc === 3) { P.rz.on = 1; P.rz.amt = 1; P.fx.plate.on = 1; P.fx.dly.on = 1; } if (sc === 4) { Object.assign(P, { warp: 0.4, blur: 0.5, crush: 0.2, fm: 0.6 }); P.fx.cut.on = 1; }
  if (sc === 6) Object.assign(P, { pdx: 0.3, pdd: 0.5, pde: 0.6, fdrive: 0.6, fpost: 1, fmode: 1, f24: 0, cut: 1200, res: 0.7 });
  if (sc === 7) Object.assign(P, { orbLock: 2, orbRad: 0.8, orbDepth: 1, orbShape: 2, ring: 0.7 });
  if (sc === 8) Object.assign(P, { form: 1, opac: 0.8 });
  if (sc === 9) Object.assign(P, { fmode: 2, f24: 1, cut: 300, res: 0.9, envAmt: -0.8, pdx: 1, pdd: 1 });
  if (sc === 10) Object.assign(P, { atk: 0.0005, dec: 0.05, sus: 0, rel: 0.05, cut: 6000, res: 1, fdrive: 1 });
  if (sc === 5) { S.run = 1; S.jOn = 1; S.xor = 0x40; S.and = 0xFC; S.rosN = 5; S.mx[0] = 1; S.mx[2 * 8 + 3] = 1; }
  e.port.onmessage({ data: { type: 'P', P } }); e.port.onmessage({ data: { type: 'S', S } }); const L = new Float32Array(128), R = new Float32Array(128); let sum = 0, pk = 0; const blocks = 4 * 48000 / 128;
  for (let b = 0; b < blocks; b++) { if (sc !== 5 && b === 2) for (const n of [48, 55, 60, 64]) e.port.onmessage({ data: { type: 'on', n, v: 0.9 } }); if (sc !== 5 && b === (blocks * 6 / 10 | 0)) for (const n of [48, 55, 60, 64]) e.port.onmessage({ data: { type: 'off', n } });
    e.process([], [[L, R]]); for (let i = 0; i < 128; i++) { pk = Math.max(pk, Math.abs(L[i])); sum += L[i] * L[i]; } }
  console.log('scene ' + sc + '  peak ' + pk.toFixed(3) + '  rms ' + Math.sqrt(sum / (blocks * 128)).toFixed(4)); }
