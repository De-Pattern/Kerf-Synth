// Writes random cases for tools/map_check.cpp: every host parameter's value, then what ui/map.js makes of them.
const M = require('../ui/map.js'), fs = require('fs'); let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const R = [[0, 7, 1], [0, 3, 1], [0, 3, 1], ...Array(10).fill([-1, 1]), [-1, 1], [-1, 1], [0, 1], [-1, 1], [-1, 1], [0, 1], [-1, 1], [-1, 1], [0, 1], [0, 3, 1], [0, 2, 1], [0, 1, 1], [0, 1],
  [0, 1, 1], ...Array(5).fill([0, 1]), [0, 2, 1], [0, 1, 1], [0, 1], [-24, 24], [0.02, 1.6], [0, 1], [0, 1], [0, 1], [-1, 1], [0, 1], [0, 1, 1], ...Array(4).fill([0, 1]), [0, 1, 1], [0, 1], [0.001, 0.25], ...Array(3).fill([0, 1]), [0.2, 0.72], [0, 1], [0, 1], [30, 18000], [0, 1], [0, 1], [-1, 1], [0, 1, 1]];
let out = '';
for (let n = 0; n < 400; n++) { const v = R.map(r => { const x = n === 0 ? (r[0] <= 0 && r[1] >= 0 ? 0 : r[0]) : r[0] + (r[1] - r[0]) * rnd(); return r[2] ? Math.round(x) : Math.fround(x); });
  const G = M.kerfNeutral(v[0]); let i = 3; for (const t of ['carve', 'pull', 'pinch', 'smear', 'twist']) G[t] = { u: v[i++], v: v[i++] }; for (const o of ['strike', 'bore', 'drift']) G[o] = { x: v[i++], y: v[i++], r: v[i++] };
  G.mode1 = v[1] ? v[1] - 1 : null; G.mode2 = v[2] ? v[2] - 1 : null; G.shape = v[22]; G.pole = v[23]; G.steep = v[24]; G.fcut = v[56]; G.fres = v[57]; G.fdrive = v[58]; G.fdepth = v[59]; G.fpost = v[60];
  const P = M.kerfBuild(v[0], G), g = v[25] / 0.8; P.master = g * g;
  const e = [P.mode1, P.mode2, P.m1, P.m2, P.r2, P.mix2, P.det, P.cut, P.grain, P.form, P.opac, P.crush, P.noise, P.nFreq, P.nTrack, P.warp, P.blur, P.holes, P.fm, P.ring, P.mEnv, P.mSpd, P.atk, P.dec, P.rel, P.sus, P.envAmt, P.res, P.fmode, P.f24, P.fdrive, P.track, P.orbRate, P.orbRad, P.orbDepth, P.orbShape, P.poly, P.master,
    v[26], v[27], v[28], v[29], v[30], v[31], v[32], v[34], v[35], v[36], v[40], v[41], v[43], v[44], v[45], v[46], v[48], v[49], v[50], v[52], v[53], v[55], P.pdx, P.pde, P.pdd, P.fpost, P.orbLock];
  out += v.join(' ') + '\n' + e.join(' ') + '\n'; }
fs.writeFileSync(process.argv[2] || '/tmp/kerf_map_cases.txt', out); console.log('400 cases,', R.length, 'parameters');
