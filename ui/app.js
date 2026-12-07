// ===================== kerf surface =====================
'use strict';
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
KERF.tables();
let ctx = null, node = null, fi = 0, G = kerfNeutral(0), brush = 0, P = kerfBuild(0, G), RZ = RES0(), FX = FX0(), SEQ = SEQ0();
let dirtyP = false, dirtyS = false, dirtyBody = true, viz = { ox: 0.5, oy: 0.5, step: -1, bus: [0, 0, 0, 0, 0], cnt: 0, note: -1 }, lvl = 0, hold = false, octave = 0, MASTER = 0.8;
const held = new Set(), PAINT = [];
const NOTE = n => ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);

function mkSlider(parent, o) {
  const row = document.createElement('div'); row.className = 'srow';
  row.innerHTML = '<span class="lab">' + o.label + '</span><button class="sl grab" aria-label="' + o.label + '. Drag left and right."><span style="left:0;right:0;top:50%;height:1px;background:#cdc4d2"></span><span class="sf" style="left:0;top:50%;height:1px;background:#74688a"></span><span class="sk" style="top:calc(50% - 7px);width:18px;height:14px;margin-left:-9px;border-radius:4px 5px 4px 6px;border:1.4px solid #3a3540;box-sizing:border-box;background:#f7f5f0"></span></button><span class="num sv" style="font-size:19px;width:46px;text-align:right"></span>';
  parent.appendChild(row);
  const el = row.querySelector('.sl'), to01 = v => o.log ? Math.log(v / o.min) / Math.log(o.max / o.min) : (v - o.min) / (o.max - o.min);
  const from01 = t => { const v = o.log ? o.min * Math.pow(o.max / o.min, t) : o.min + (o.max - o.min) * t; return o.int ? Math.round(v) : v; };
  const paint = () => { const v = o.get(), t = clamp(to01(v), 0, 1), x = 'calc(9px + ' + t + ' * (100% - 18px))'; row.querySelector('.sk').style.left = x; row.querySelector('.sf').style.width = x; row.querySelector('.sv').textContent = o.fmt ? o.fmt(v) : Math.round(t * 100); };
  const set01 = t => { o.set(from01(clamp(t, 0, 1))); paint(); };
  let dn = false; const drag = e => { const r = el.getBoundingClientRect(), pad = 9 / el.offsetWidth; set01(((e.clientX - r.left) / r.width - pad) / (1 - 2 * pad)); };
  el.addEventListener('pointerdown', e => { if (e.button) return; el.setPointerCapture(e.pointerId); dn = true; drag(e); }); el.addEventListener('pointermove', e => { if (dn) drag(e); });
  el.addEventListener('pointerup', () => { dn = false; }); el.addEventListener('pointercancel', () => { dn = false; });
  PAINT.push(paint); paint(); return paint;
}
// a test-set dial: drag up and down, double-click for its resting value
function mkDial(parent, o) {
  const d = document.createElement('div'); d.className = 'dial'; let tk = '';
  for (let i = 0; i <= 10; i++) { const a = (-135 + i * 27) * Math.PI / 180, r1 = 26.5, r0 = i % 5 === 0 ? 21.5 : 23.5; tk += '<line x1="' + (27 + r0 * Math.sin(a)).toFixed(1) + '" y1="' + (27 - r0 * Math.cos(a)).toFixed(1) + '" x2="' + (27 + r1 * Math.sin(a)).toFixed(1) + '" y2="' + (27 - r1 * Math.cos(a)).toFixed(1) + '" stroke="#74688a" stroke-width="' + (i % 5 === 0 ? 1.3 : 0.8) + '"/>'; }
  d.innerHTML = '<button class="dk grab" aria-label="' + o.label + '. Drag up and down."><svg viewBox="0 0 54 54" aria-hidden="true">' + tk + '</svg><i></i></button><span class="lab">' + o.label + '</span><span class="num"></span>';
  parent.appendChild(d); const k = d.querySelector('.dk'), kn = d.querySelector('i');
  const to01 = v => o.log ? Math.log(v / o.min) / Math.log(o.max / o.min) : (v - o.min) / (o.max - o.min), from01 = t => { const v = o.log ? o.min * Math.pow(o.max / o.min, t) : o.min + (o.max - o.min) * t; return o.int ? Math.round(v) : v; };
  const paint = () => { const v = o.get(), t = clamp(to01(v), 0, 1); kn.style.transform = 'rotate(' + (-135 + t * 270) + 'deg)'; d.querySelector('.num').textContent = o.fmt ? o.fmt(v) : Math.round(t * 100); };
  let dn = null; k.addEventListener('pointerdown', e => { if (e.button) return; k.setPointerCapture(e.pointerId); dn = { y: e.clientY, t: clamp(to01(o.get()), 0, 1) }; });
  k.addEventListener('pointermove', e => { if (!dn) return; const t = clamp(dn.t + (dn.y - e.clientY) / 150, 0, 1); o.set(from01(t)); paint(); });
  const end = () => { dn = null; }; k.addEventListener('pointerup', end); k.addEventListener('pointercancel', end);
  if (o.def !== undefined) k.addEventListener('dblclick', () => { o.set(o.def); paint(); });
  PAINT.push(paint); paint(); return paint;
}
function paintAll() { for (const p of PAINT) p(); }

function fit() { const s = Math.min(innerWidth / 1280, innerHeight / 830), st = $('stage'); st.style.transform = 'scale(' + s + ')'; st.style.left = Math.max(0, (innerWidth - 1280 * s) / 2) + 'px'; }
addEventListener('resize', fit); fit();

// ---------- patch plumbing ----------
let W1 = new Float32Array(64), W2 = new Float32Array(64);
function touch() { P = kerfBuild(fi, G); P.rz = RZ; P.fx = FX; const g = MASTER / 0.8; P.master = g * g; dirtyP = true; dirtyBody = true;
  for (let i = 0; i < 64; i++) { W1[i] = KERF.osc(P.mode1, P.m1, (i + 0.5) / 64); W2[i] = KERF.osc(P.mode2, P.m2, (i + 0.5) / 64); } paintSide(); }
function seqTouch(reset) { dirtyS = reset ? 2 : (dirtyS || 1); }
// Inside the plugin every tool, dial and effect setting is a host parameter: the page sends the ones that moved and hears back
// the ones the host, a MIDI control or a loaded project moved. In a browser the whole patch goes to the audio engine instead.
const NATIVE = !!window.kerfNative, TOOLS = ['carve', 'pull', 'pinch', 'smear', 'twist'], HP = {};
HP.form = [() => fi, v => { fi = clamp(Math.round(v), 0, FORMS.length - 1); }];
HP.modeA = [() => G.mode1 === null ? 0 : G.mode1 + 1, v => { v = Math.round(v); G.mode1 = v ? v - 1 : null; }];
HP.modeB = [() => G.mode2 === null ? 0 : G.mode2 + 1, v => { v = Math.round(v); G.mode2 = v ? v - 1 : null; }];
for (const t of TOOLS) for (const a of ['u', 'v']) HP[t + '.' + a] = [() => G[t][a], v => { G[t][a] = v; }];
for (const o of ['strike', 'bore', 'drift']) for (const a of ['x', 'y', 'r']) HP[o + '.' + a] = [() => G[o][a], v => { G[o][a] = v; }];
HP.orbit = [() => G.shape | 0, v => { G.shape = Math.round(v); }]; HP.pole = [() => G.pole | 0, v => { G.pole = Math.round(v); }]; HP.steep = [() => G.steep ? 1 : 0, v => { G.steep = v > 0.5 ? 1 : 0; }];
HP.volume = [() => MASTER, v => { MASTER = v; }];
HP['flt.cut'] = [() => G.fcut, v => { G.fcut = v; }]; HP['flt.res'] = [() => G.fres, v => { G.fres = v; }]; HP['flt.drive'] = [() => G.fdrive, v => { G.fdrive = v; }]; HP['flt.depth'] = [() => G.fdepth, v => { G.fdepth = v; }]; HP['flt.post'] = [() => G.fpost ? 1 : 0, v => { G.fpost = v > 0.5 ? 1 : 0; }];
for (const k in RZ) HP['rz.' + k] = [() => RZ[k], v => { RZ[k] = v; }];
for (const q of ['dly', 'cut', 'plate']) for (const k in FX[q]) HP[q + '.' + k] = [() => FX[q][k], v => { FX[q][k] = v; }];
const flat = () => { const f = {}; for (const id in HP) f[id] = +HP[id][0](); return f; };
let synced = !NATIVE, sent = null, holdSent = -1, learnOn = false; const motSent = {};
const motionPlaying = id => { const i = TOOLS.indexOf(id.split('.')[0]); return i >= 0 && (viz.mot >> i & 1) && !(surfDown && brush === i); };
function push() { if (!node || !synced) return;
  if (dirtyP) { dirtyP = false;
    if (NATIVE) { const f = flat(); let pick = null, big = 0; for (const id in f) { if (f[id] === sent[id] || motionPlaying(id)) continue; const d = Math.abs(f[id] - sent[id]) * (/\.on$/.test(id) ? 0.001 : 1); if (d > big) { big = d; pick = id; }
        node.port.postMessage({ type: 'set', id, v: f[id] }); sent[id] = f[id]; } if (learnOn && pick) learnPick(pick); }
    else node.port.postMessage({ type: 'P', P }); }
  if (dirtyS) { node.port.postMessage({ type: 'S', S: SEQ, reset: dirtyS === 2 }); dirtyS = false; }
  if (NATIVE) { // recorded motion plays in the engine, so it carries on with the window closed
    for (let i = 0; i < TOOLS.length; i++) { const id = TOOLS[i], m = motion[id] || null; if (m === (motSent[id] || null)) continue; motSent[id] = m;
      const st = m ? Math.ceil(m.pts.length / 500) : 1; node.port.postMessage({ type: 'motion', tool: i, len: m ? Math.round(m.len) : 0, pts: m ? m.pts.filter((_, k) => k % st === 0).map(q => [Math.round(q[0]), Math.round(q[1] * 1000) / 1000, Math.round(q[2] * 1000) / 1000]) : [] }); }
    const h = surfDown ? brush : -1; if (h !== holdSent) { if (holdSent >= 0) node.port.postMessage({ type: 'hold', tool: holdSent, on: 0 }); if (h >= 0) node.port.postMessage({ type: 'hold', tool: h, on: 1 }); holdSent = h; } } }
function showPatch(light) { document.querySelectorAll('.mat').forEach((x, n) => x.setAttribute('aria-pressed', n === fi)); $('formName').textContent = FORMS[fi].name; $('bOrbit').textContent = 'orbit: ' + ORBN[G.shape | 0];
  touch(); paintOrbs(); paintBrush(); paintFx(); paintFilter(); if (light) return; document.querySelectorAll('.pin').forEach(p => p.setAttribute('aria-pressed', !!SEQ.mx[+p.dataset.k])); paintSeq(); }

// ---------- forms and wave families ----------
$('forms').innerHTML = FORMS.map((m, i) => '<button class="mat" data-i="' + i + '" aria-pressed="' + (i === 0) + '"><i></i><b>' + m.name + '</b><span class="lab">' + m.note + '</span></button>').join('');
function selectForm(i) { fi = i; presetName = ''; paintMenu(); const sh = G.shape, po = G.pole, sp = G.steep; for (const k in motion) delete motion[k]; const fp = G.fpost; G = kerfNeutral(i); G.shape = sh; G.pole = po; G.steep = sp; G.fpost = fp; document.querySelectorAll('.mat').forEach((x, n) => x.setAttribute('aria-pressed', n === fi)); $('formName').textContent = FORMS[fi].name; touch(); paintOrbs(); paintBrush(); paintFilter(); }
$('forms').addEventListener('click', e => { const b = e.target.closest('.mat'); if (b) selectForm(+b.dataset.i); });
for (const [id, key] of [['modeA', 'mode1'], ['modeB', 'mode2']]) { $(id).innerHTML = MODES.map((n, i) => '<button class="chip lab" data-i="' + i + '">' + n + '</button>').join('');
  $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; G[key] = +b.dataset.i; touch(); }); }

// ---------- motion: record one drag on a tool and it loops, each tool on its own ----------
let armed = false, take = null, surfDown = false; const motion = {};
function playMotion(now) { if (NATIVE) return; let any = false;
  for (const b of BR) { const m = motion[b.id]; if (!m || (surfDown && BR[brush].id === b.id)) continue; any = true;
    const t = (now - m.t0) % m.len, p = m.pts; let i = 1; while (i < p.length - 1 && p[i][0] < t) i++;
    const a = p[i - 1], c = p[i], f = c[0] > a[0] ? clamp((t - a[0]) / (c[0] - a[0]), 0, 1) : 0; let u = a[1] + (c[1] - a[1]) * f, v = a[2] + (c[2] - a[2]) * f;
    const tail = (t / m.len - 0.88) / 0.12; if (tail > 0) { u += (p[0][1] - u) * tail; v += (p[0][2] - v) * tail; }
    G[b.id] = { u, v }; }
  if (any) { touch(); paintBrush(); } }
function paintMotion() { const m = motion[BR[brush].id];
  $('bRec').setAttribute('aria-pressed', armed); $('bRec').textContent = take ? 'recording ' + BR[brush].name : armed ? 'drag on the block now' : 'rec motion: ' + BR[brush].name;
  $('rMotion').textContent = m ? (m.len / 1000).toFixed(1) + ' s' : ''; $('bClear').style.visibility = m ? 'visible' : 'hidden'; $('bClearAll').style.visibility = Object.keys(motion).length ? 'visible' : 'hidden';
  document.querySelectorAll('#brushes .mdot').forEach((d, i) => d.style.display = motion[BR[i].id] ? 'block' : 'none'); }
$('bRec').addEventListener('click', () => { armed = !armed; paintMotion(); });
$('bClear').addEventListener('click', () => { delete motion[BR[brush].id]; paintMotion(); });
$('bClearAll').addEventListener('click', () => { for (const k in motion) delete motion[k]; take = null; armed = false; paintMotion(); });

// ---------- tools ----------
const BR = [
  { id: 'carve', name: 'carve', icon: 'M4 7 H9 L12 16 L15 7 H20 M4 19 H20', u: 'wave a', v: 'wave b', L: 'earlier a', R: 'later a', T: 'later b', B: 'earlier b' },
  { id: 'pull', name: 'pull', icon: 'M5 19 C9 15 12 12 19 5 M13 5 H19 V11', u: 'weight', v: 'open', L: 'lighter', R: 'heavier', T: 'open', B: 'closed' },
  { id: 'pinch', name: 'pinch', icon: 'M4 6 L10 12 L4 18 M20 6 L14 12 L20 18', u: 'grain', v: 'crush', L: 'gliding', R: 'grainy', T: 'crushed', B: 'hiss' },
  { id: 'smear', name: 'smear', icon: 'M4 8 C9 4 15 12 20 8 M4 13 C9 9 15 17 20 13 M4 18 C9 14 15 22 20 18', u: 'warp', v: 'smear', L: 'partials down', R: 'partials up', T: 'smeared', B: 'holes' },
  { id: 'twist', name: 'twist', icon: 'M8.5 3 C8.5 7.5 15.5 7.5 15.5 12 C15.5 16.5 8.5 16.5 8.5 21 M15.5 3 C15.5 7.5 8.5 7.5 8.5 12 C8.5 16.5 15.5 16.5 15.5 21', u: 'cross', v: 'sweep', L: 'ring', R: 'fm', T: 'sweep down into note', B: 'sweep up into note' }
];
$('brushes').innerHTML = BR.map((b, i) => '<button data-i="' + i + '" aria-label="' + b.name + ' tool" aria-pressed="' + (i === 0) + '"><i class="mdot"></i><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"><path d="' + b.icon + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>').join('');
$('brushes').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; brush = +b.dataset.i; paintBrush(); dirtyBody = true; });
function paintBrush() { const b = BR[brush], g = G[b.id];
  document.querySelectorAll('#brushes button').forEach((x, i) => x.setAttribute('aria-pressed', i === brush));
  $('rBrush').textContent = b.name; $('rAxU').textContent = b.u + ' '; $('rAxV').textContent = b.v + ' '; $('rU').textContent = Math.round(g.u * 100); $('rV').textContent = Math.round(g.v * 100);
  paintMotion();
  $('eL').textContent = '← ' + b.L; $('eR').textContent = b.R + ' →'; $('eT').textContent = '↑ ' + b.T; $('eB').textContent = '↓ ' + b.B; }

// ---------- the block: sixteen slices of a slab whose top is the two waves crossed ----------
const GX = 28, GY = 16, VW = 714, VH = 388, CXh = 357, CYh = 194, REACH = 170, SQ = 0.5;
const dent = new Float32Array(GX * GY); let dentLive = false, dentSent = 0;
const BY = 192, BW = 320, BS = 110, BD = 116, BZ = 84, proj = (u, v, z) => [357 + (u - 0.5) * BW + (v - 0.5) * BS, BY - (v - 0.5) * BD - z * BZ];
$('rows').innerHTML = Array.from({ length: GY }, () => '<path fill="#e9e1ce" stroke="#4a4450" stroke-width="1" stroke-linejoin="round"/>').join('');
const rowEls = [...$('rows').children];
const ORBN = ['ring', 'eight', 'knot', 'spiral'];
function orbXY(a) { const rr = P.orbRad * 0.46, k = P.orbShape === 1 ? 2 : P.orbShape === 2 ? 3 : 1, sp = P.orbShape === 3 ? 0.5 + 0.5 * Math.cos(a * 0.21) : 1; return [0.5 + rr * Math.cos(a) * sp, 0.5 + rr * Math.sin(a * k + (k > 1 ? 0.6 : 0)) * sp]; }
function height(u, v, i, j) { const tw = G.twist.u, wp = Math.pow(2, P.warp * 0.9);
  let uu = clamp(Math.pow(u, wp) + Math.sin(v * 6.283) * G.twist.v * 0.07, 0, 0.999), vv = clamp(v + Math.sin(u * 6.283) * tw * 0.06, 0, 0.999);
  const a = W1[(uu * 64) | 0], b = W2[(vv * 64) | 0]; let rel = 0.5 * (a + b) * (1 - Math.abs(tw) * 0.6) + a * b * Math.abs(tw) * 0.6;
  if (P.blur > 0.01) rel = rel * (1 - P.blur * 0.75) + P.blur * 0.3 * Math.sin(u * 5 + v * 3);
  const edge = (1 - Math.pow(2 * u - 1, 8)) * (1 - Math.pow(2 * v - 1, 8));
  let z = edge * (0.46 + 0.16 * G.pull.v + rel * 0.4) * (0.86 + 0.14 * Math.min(1, lvl * 3));
  if (P.grain > 0.01) { const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; z += (h - Math.floor(h) - 0.5) * P.grain * 0.14 * edge; }
  if (P.holes > 0.01 && ((i >> 1) & ((((P.m1 | 0) >> 2) & 31) | 1)) === 0) z -= P.holes * 0.3 * edge;
  z -= dent[j * GX + i] * 0.62;
  if (P.crush > 0.01) { const q = 14 - P.crush * 10; z = Math.round(z * q) / q; }
  return z; }
function renderBody() { const zb = -0.16 - 0.12 * (G.pull.u + 1), s2 = v => Math.round(v * 0.5) * 2; let cut = '';
  for (let j = GY - 1; j >= 0; j--) { const v = j / (GY - 1); let p = proj(0, v, zb), d = 'M' + s2(p[0]) + ' ' + s2(p[1]), prev = null;
    for (let i = 0; i < GX; i++) { const u = i / (GX - 1), q = proj(u, v, height(u, v, i, j)), X = s2(q[0]), Y = s2(q[1]); d += 'L' + X + ' ' + Y;
      if (dent[j * GX + i] > 0.04) { if (prev) cut += 'M' + prev[0] + ' ' + prev[1] + 'L' + X + ' ' + Y; prev = [X, Y]; } else prev = null; }
    p = proj(1, v, zb); d += 'L' + s2(p[0]) + ' ' + s2(p[1]) + 'Z'; const el = rowEls[GY - 1 - j]; el.setAttribute('d', d); el.setAttribute('stroke', j === 0 ? '#74688a' : '#4a4450'); el.setAttribute('stroke-width', j === 0 ? 1.5 : 1); el.setAttribute('opacity', (1 - 0.8 * (P.opac || 0)).toFixed(2)); }
  $('pCut').setAttribute('d', cut);
  let o = ''; const hz = (u, v) => height(u, v, clamp((u * GX) | 0, 0, GX - 1), clamp(Math.round(v * (GY - 1)), 0, GY - 1));
  const turns = P.orbShape === 3 ? 30 : 1; for (let k = 0; k <= 96 * (turns > 1 ? 3 : 1); k++) { const a = k / 96 * 6.2832 * (turns > 1 ? turns / 3 : 1), xy = orbXY(a), q = proj(xy[0], xy[1], hz(xy[0], xy[1]) + 0.02); o += (k ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }
  $('pOrbit').setAttribute('d', o); $('pOrbit').style.opacity = 0.25 + 0.75 * Math.min(1, P.orbDepth * 3);
  const oq = proj(viz.ox, viz.oy, hz(viz.ox, viz.oy) + 0.03); $('cOrb').setAttribute('cx', oq[0]); $('cOrb').setAttribute('cy', oq[1]); $('cOrb').setAttribute('r', 2.5 + 3 * Math.min(1, P.orbDepth * 3));
  const g = G[BR[brush].id], hx = CXh + g.u * REACH, hy = CYh - g.v * REACH * SQ;
  $('pTether').setAttribute('d', 'M' + CXh + ' ' + CYh + 'L' + hx + ' ' + hy); for (const id of ['hRing', 'hOut', 'hIn']) { $(id).setAttribute('cx', hx); $(id).setAttribute('cy', hy); }
  $('ghosts').innerHTML = BR.map((b, i) => i === brush || (!G[b.id].u && !G[b.id].v) ? '' : '<circle r="5" cx="' + (CXh + G[b.id].u * REACH) + '" cy="' + (CYh - G[b.id].v * REACH * SQ) + '"/>').join(''); }
function surfSet(e) { const r = $('surf').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * VW, y = (e.clientY - r.top) / r.height * VH;
  let u = (x - CXh) / REACH, v = -(y - CYh) / (REACH * SQ); const l = Math.hypot(u, v); if (l > 1) { u /= l; v /= l; } if (l < 0.05) { u = 0; v = 0; }
  G[BR[brush].id] = { u, v }; if (take) take.pts.push([performance.now() - take.t0, u, v]);
  // the cut itself: where the pointer meets the top of the block, material comes away for a moment
  const tv = 0.5 + (BY - 0.5 * BZ - y) / BD, tu = 0.5 + (x - 357 - (tv - 0.5) * BS) / BW;
  if (tu > -0.05 && tu < 1.05 && tv > -0.1 && tv < 1.1) { const ci = tu * (GX - 1), cj = tv * (GY - 1), rad = brush === 1 ? 3.2 : brush === 3 ? 4 : 2;
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const d2 = ((i - ci) * (i - ci) + (j - cj) * (j - cj) * 2.2) / (rad * rad); if (d2 < 4) dent[j * GX + i] = Math.min(1, dent[j * GX + i] + 0.22 * Math.exp(-d2)); } dentLive = true; }
  touch(); paintBrush(); }
$('surf').addEventListener('pointerdown', e => { if (e.button) return; $('surf').setPointerCapture(e.pointerId); surfDown = true; if (armed) { take = { t0: performance.now(), pts: [] }; delete motion[BR[brush].id]; paintMotion(); } surfSet(e); });
$('surf').addEventListener('pointermove', e => { if (surfDown) surfSet(e); });
const surfEnd = () => { if (!surfDown) return; surfDown = false; if (take) { const id = BR[brush].id, len = performance.now() - take.t0; if (len > 250 && take.pts.length > 3) motion[id] = { pts: take.pts, len, t0: performance.now() }; take = null; armed = false; paintMotion(); } }; $('surf').addEventListener('pointerup', surfEnd); $('surf').addEventListener('pointercancel', surfEnd);
$('surf').addEventListener('dblclick', () => { delete motion[BR[brush].id]; G[BR[brush].id] = { u: 0, v: 0 }; touch(); paintBrush(); });
$('bOrbit').addEventListener('click', () => { G.shape = (G.shape + 1) % 4; $('bOrbit').textContent = 'orbit: ' + ORBN[G.shape]; touch(); });
function heal(dt) { if (!dentLive) return; let any = false; const k = Math.exp(-dt / 1.5); for (let i = 0; i < dent.length; i++) { if (dent[i] > 0.004) { dent[i] *= k; any = true; } else dent[i] = 0; }
  dirtyBody = true; const now = performance.now(); if (node && (now - dentSent > 50 || !any)) { node.port.postMessage({ type: 'dent', d: dent }); dentSent = now; } dentLive = any; }

// ---------- three dials under the screen: a ball to roll and a ring to turn ----------
const ORB = [
  { id: 'strike', name: 'Strike', ax: 'attack trim', ay: 'length trim', ring: 'envelope' },
  { id: 'bore', name: 'Bore', ax: 'line', ay: 'by envelope', ring: 'bend' },
  { id: 'drift', name: 'Drift', ax: 'orbit rate', ay: 'orbit size', ring: 'depth' }
];
$('orbs').innerHTML = ORB.map((o, i) => { let tk = ''; for (let k = 0; k <= 20; k++) tk += '<line x1="0" y1="-58" x2="0" y2="' + (k % 5 === 0 ? -50 : -53.5) + '" stroke="#74688a" stroke-width="' + (k % 5 === 0 ? 1.4 : 0.8) + '" transform="rotate(' + (220 + k * 14) + ')"/>';
  return '<div class="orbG"><button class="orb grab" data-i="' + i + '" aria-label="' + o.name + '. Drag the ball: ' + o.ax + ' sideways, ' + o.ay + ' up and down. Drag the outer ring for ' + o.ring + '. Double-click to centre.">' +
  '<span style="inset:0;background:radial-gradient(circle at 50% 40%,#f7f5f0,#dcd9d2);box-shadow:0 0 0 1px #bdb8b1,0 2px 0 #f9f8f5"></span><svg viewBox="-59 -59 118 118" aria-hidden="true">' + tk + '<path class="arc" fill="none" stroke="#e0661f" stroke-width="3" stroke-linecap="round" filter="url(#glow)"/><g class="hd"><path d="M-9 -57 L0 -44 L9 -57 Z" fill="#2a211c" stroke="#f6f1e6" stroke-width="1"/></g></svg>' +
  '<span class="ball" style="inset:19px;box-shadow:0 8px 16px rgba(60,40,40,.35),0 0 0 1px #2a211c"></span><span class="dot" style="width:9px;height:9px;margin:-4.5px;background:#f6f1e6"></span></button>' +
  '<div class="orbT"><span style="display:flex;align-items:center;gap:9px"><span style="font-family:Newsreader,serif;font-style:italic;font-size:25px;line-height:28px">' + o.name + '</span>' + '</span><span class="lab" style="font-size:11px">↔ ' + o.ax + '</span><span class="lab" style="font-size:11px">↕ ' + o.ay + '</span><span class="lab rv" style="color:var(--or);font-size:11px"></span></div></div>'; }).join('');
function paintOrbs() { document.querySelectorAll('.orb').forEach((el, i) => { const o = G[ORB[i].id], a0 = 220 * Math.PI / 180, a1 = (220 + o.r * 280) * Math.PI / 180, R = 55;
  el.querySelector('.arc').setAttribute('d', 'M' + (R * Math.sin(a0)).toFixed(1) + ' ' + (-R * Math.cos(a0)).toFixed(1) + 'A' + R + ' ' + R + ' 0 ' + (o.r * 280 > 180 ? 1 : 0) + ' 1 ' + (R * Math.sin(a1)).toFixed(1) + ' ' + (-R * Math.cos(a1)).toFixed(1));
  el.querySelector('.hd').setAttribute('transform', 'rotate(' + (220 + o.r * 280).toFixed(1) + ')');
  el.querySelector('.ball').style.background = 'radial-gradient(circle at ' + (38 + o.x * 22) + '% ' + (30 + o.y * 22) + '%,#7a6c61 0%,#2c231e 50%,#17110e 100%)';
  const d = el.querySelector('.dot'); d.style.left = (50 + o.x * 24) + '%'; d.style.top = (50 + o.y * 24) + '%';
  el.parentNode.querySelector('.rv').textContent = i === 0 ? (o.r < 0.12 ? 'click' : o.r < 0.4 ? 'pluck' : o.r < 0.6 ? 'long' : o.r < 0.82 ? 'swell' : 'pad') + ' ' + Math.round(o.r * 127)
    : i === 1 ? LINES[Math.min(4, Math.round((o.x + 1) * 2))] + ' · bend ' + Math.round(o.r * 127) : (P.orbLock ? 'in tune ×' + P.orbLock : P.orbRate < 1 ? P.orbRate.toFixed(2) + ' Hz' : P.orbRate.toFixed(1) + ' Hz') + ' · ' + Math.round(o.r * 127); }); }
const LINES = ['saw', 'square', 'pulse', 'double', 'saw pulse'];
$('pole').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (+b.dataset.i === 3) G.steep = G.steep ? 0 : 1; else G.pole = +b.dataset.i; touch(); paintFilter(); });
// ---------- filter: drag the curve; sideways is cutoff, up and down is resonance ----------
const FMIN = 30, FMAX = 18000, fx01 = f => Math.log(f / FMIN) / Math.log(FMAX / FMIN);
function paintFilter() { const k = G.fres * G.fres * 3.85, md = G.pole | 0, deep = !!G.steep, pts = [];
  for (let i = 0; i <= 80; i++) { const f = FMIN * Math.pow(FMAX / FMIN, i / 80), w = f / G.fcut, ar = 1 / (1 + w * w), ai = -w / (1 + w * w);   // one stage, as a complex number
    const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], A = [ar, ai], A2 = mul(A, A), A3 = mul(A2, A), A4 = mul(A2, A2), den = [1 + k * A4[0], k * A4[1]], dm = den[0] * den[0] + den[1] * den[1];
    const num = md === 0 ? (deep ? A4 : A2) : md === 1 ? (deep ? [(A2[0] - 2 * A3[0] + A4[0]) * 8, (A2[1] - 2 * A3[1] + A4[1]) * 8] : [(A[0] - A2[0]) * 4, (A[1] - A2[1]) * 4]) : deep ? [1 - 4 * A[0] + 6 * A2[0] - 4 * A3[0] + A4[0], -4 * A[1] + 6 * A2[1] - 4 * A3[1] + A4[1]] : [1 - 2 * A[0] + A2[0], -2 * A[1] + A2[1]];
    const m = Math.sqrt((num[0] * num[0] + num[1] * num[1]) / dm) * (1 + k * 0.45), db = clamp(20 * Math.log10(m + 1e-6), -40, 26); pts.push((i * 3).toFixed(1) + ' ' + clamp(34 - db * 1.15, 2, 66).toFixed(1)); }
  $('fLine').setAttribute('d', 'M' + pts.join('L')); $('fFill').setAttribute('d', 'M0 64L' + pts.join('L') + 'L240 64Z'); $('fDot').setAttribute('cx', (fx01(G.fcut) * 240).toFixed(1)); $('fDot').setAttribute('cy', (56 - G.fres * 48).toFixed(1));
  $('rFlt').textContent = (G.fcut < 1000 ? Math.round(G.fcut) + ' Hz' : (G.fcut / 1000).toFixed(1) + ' kHz') + ' · ' + Math.round(G.fres * 100); $('bPost').textContent = G.fpost ? 'drive after' : 'drive before';
  document.querySelectorAll('#pole button').forEach((b, i) => b.setAttribute('aria-pressed', i === 3 ? !!G.steep : (G.pole | 0) === i)); for (const p of fltPaint) p(); }
const fltPaint = [];
(function () { const el = $('fsvg'); let dn = false; const drag = e => { const r = el.getBoundingClientRect(); G.fcut = FMIN * Math.pow(FMAX / FMIN, clamp((e.clientX - r.left) / r.width, 0, 1)); G.fres = clamp(1 - (e.clientY - r.top - 8) / (r.height - 16), 0, 1); touch(); paintFilter(); };
  el.addEventListener('pointerdown', e => { if (e.button) return; el.setPointerCapture(e.pointerId); dn = true; drag(e); }); el.addEventListener('pointermove', e => { if (dn) drag(e); }); el.addEventListener('pointerup', () => { dn = false; }); el.addEventListener('pointercancel', () => { dn = false; });
  el.addEventListener('dblclick', () => { G.fcut = FORMS[fi].cut; G.fres = FORMS[fi].res; touch(); paintFilter(); }); })();
$('bPost').addEventListener('click', () => { G.fpost = G.fpost ? 0 : 1; touch(); paintFilter(); });
let od = null;
document.querySelectorAll('.orb').forEach((el, i) => { const o = () => G[ORB[i].id];
  const ringSet = e => { const r = el.getBoundingClientRect(), ux = (e.clientX - r.left) / r.width * 2 - 1, uy = (e.clientY - r.top) / r.height * 2 - 1, rel = ((Math.atan2(ux, -uy) * 180 / Math.PI) - 220 + 720) % 360; o().r = rel > 280 ? (rel > 320 ? 0 : 1) : rel / 280; };
  el.addEventListener('pointerdown', e => { if (e.button) return; el.setPointerCapture(e.pointerId); const r = el.getBoundingClientRect(), l = Math.hypot((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1);
    od = { i, mode: l > 0.7 ? 'ring' : 'ball', x: e.clientX, y: e.clientY, w: r.width }; if (od.mode === 'ring') { ringSet(e); touch(); paintOrbs(); } });
  el.addEventListener('pointermove', e => { if (!od || od.i !== i) return;
    if (od.mode === 'ring') ringSet(e); else { let x = o().x + (e.clientX - od.x) / (od.w * 0.55), y = o().y + (e.clientY - od.y) / (od.w * 0.55); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } o().x = x; o().y = y; od.x = e.clientX; od.y = e.clientY; }
    touch(); paintOrbs(); });
  const end = () => { od = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => { G[ORB[i].id] = kerfNeutral(fi)[ORB[i].id]; touch(); paintOrbs(); }); });

// ---------- resonator ----------
$('rzView').innerHTML = Array.from({ length: 12 }, () => '<i></i>').join(''); const rzBars = [...$('rzView').children];
$('rzOn').addEventListener('click', () => { RZ.on = RZ.on ? 0 : 1; touch(); });
$('rzMode').innerHTML = ['notes', 'scale', 'fixed'].map((n, i) => '<button class="chip lab" data-i="' + i + '">' + n + '</button>').join('');
$('rzMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; RZ.lock = +b.dataset.i; if (!RZ.on) RZ.on = 1; touch(); });
for (const [k, label] of [['amt', 'amount'], ['decay', 'ring'], ['tilt', 'tilt'], ['waves', 'waves'], ['tube', 'tube']]) mkSlider($('rzS'), { label, min: 0, max: 1, get: () => RZ[k], set: v => { RZ[k] = v; if (!RZ.on) RZ.on = 1; touch(); } });
function paintBands() { const b = RZ.on && viz.bands; for (let i = 0; i < 12; i++) { const v = b ? Math.min(1, b[i]) : 0; rzBars[i].style.height = (4 + v * 96) + '%'; rzBars[i].classList.toggle('hot', v > 0.7); } }
mkSlider($('volW'), { label: 'vol', min: 0, max: 1, get: () => MASTER, set: v => { MASTER = v; touch(); } });
$('volW').querySelector('.lab').style.width = 'auto'; $('volW').querySelector('.sv').style.display = 'none';
fltPaint.push(mkSlider($('fS'), { label: 'drive', min: 0, max: 1, def: 0, get: () => G.fdrive, set: v => { G.fdrive = v; touch(); } }));
fltPaint.push(mkSlider($('fS'), { label: 'strike depth', min: -1, max: 1, def: 0.3, get: () => G.fdepth, set: v => { G.fdepth = Math.abs(v) < 0.03 ? 0 : v; touch(); }, fmt: v => Math.round(v * 100) }));

function fmtT(t) { return t < 1 ? Math.round(t * 1000) + ' ms' : t.toFixed(1) + ' s'; }
function paintSide() {
  $('rzOn').setAttribute('aria-pressed', !!RZ.on); $('rzView').style.opacity = RZ.on ? 1 : 0.5; document.querySelectorAll('#rzMode button').forEach((b, i) => b.setAttribute('aria-pressed', RZ.lock === i));
  document.querySelectorAll('#modeA button').forEach((b, i) => b.setAttribute('aria-pressed', i === P.mode1)); document.querySelectorAll('#modeB button').forEach((b, i) => b.setAttribute('aria-pressed', i === P.mode2));
  $('oscName').textContent = 'a ' + KERF.name(P.mode1, P.m1) + ' · b ' + KERF.name(P.mode2, P.m2);
  const w = t => 10 + 44 * clamp((Math.log10(t) + 3) / 3.6, 0, 1), y = l => 66 - l * 58, x1 = 4 + w(P.atk), x2 = x1 + w(P.dec), x3 = x2 + 22, x4 = x3 + w(P.rel), ys = y(P.sus);
  $('envPath').setAttribute('d', 'M4 66L' + x1.toFixed(1) + ' ' + y(1) + 'Q' + (x1 + (x2 - x1) * 0.2).toFixed(1) + ' ' + ys.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + ys.toFixed(1) + 'L' + x3.toFixed(1) + ' ' + ys.toFixed(1) + 'Q' + (x3 + (x4 - x3) * 0.2).toFixed(1) + ' 66 ' + x4.toFixed(1) + ' 66');
  $('envR1').textContent = 'rise ' + fmtT(P.atk); $('envR2').textContent = 'fall ' + fmtT(P.rel); paintAll(); }

// ---------- keys ----------
const LOW = 36, HIGH = 72, WW = 1224 / 22, isBlack = n => [1, 3, 6, 8, 10].includes(n % 12);
(function () { let h = '', w = 0; for (let n = LOW; n <= HIGH; n++) { if (isBlack(n)) h += '<button class="bk" data-n="' + n + '" aria-label="note ' + n + '" style="left:' + (w * WW - 17) + 'px;width:34px"></button>';
  else { h += '<button class="wk" data-n="' + n + '" aria-label="note ' + n + '" style="left:' + (w * WW) + 'px;width:' + (WW - 2) + 'px">' + (n % 12 === 0 ? '<span class="lab">C' + (n / 12 - 1) + '</span>' : '') + '</button>'; w++; } } $('keys').innerHTML = h; })();
let kbOct = -1;   // the keys on screen start an octave lower than their first build; the chips beside them move them
function paintKeys() { document.querySelectorAll('#keys button').forEach(b => { const n = +b.dataset.n + 12 * kbOct; b.classList.toggle('on', held.has(n)); const l = b.querySelector('.lab'); if (l) l.textContent = 'C' + (n / 12 - 1); }); $('rOct').textContent = 'C' + (LOW / 12 - 1 + kbOct) + ' – C' + (HIGH / 12 - 1 + kbOct); }
function setOct(d) { kbOct = clamp(kbOct + d, -3, 2); if (!hold) for (const n of [...held]) noteOff(n, true); paintKeys(); }
function noteOn(n, v) { if (!node) return; if (hold && held.has(n)) { noteOff(n, true); return; } node.port.postMessage({ type: 'on', n, v }); held.add(n); paintKeys(); }
function noteOff(n, force) { if (!node || (hold && !force)) return; node.port.postMessage({ type: 'off', n }); held.delete(n); paintKeys(); }
$('keys').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; b.setPointerCapture(e.pointerId); const r = b.getBoundingClientRect(); b.dataset.p = +b.dataset.n + 12 * kbOct; noteOn(+b.dataset.p, clamp(0.45 + 0.55 * (e.clientY - r.top) / r.height, 0.3, 1)); });
const kUp = e => { const b = e.target.closest('button'); if (b && b.dataset.p !== undefined) noteOff(+b.dataset.p); };
$('bOctDn').addEventListener('click', () => setOct(-1)); $('bOctUp').addEventListener('click', () => setOct(1)); $('keys').addEventListener('pointerup', kUp); $('keys').addEventListener('pointercancel', kUp);
const KB = 'awsedftgyhujkolp;', down = new Set();
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target && e.target.tagName === 'INPUT')) return; const k = e.key.toLowerCase(); if (k === 'z') { octave = Math.max(-3, octave - 1); return; } if (k === 'x') { octave = Math.min(1, octave + 1); return; }
  const i = KB.indexOf(k); if (i < 0 || k === '') return; const n = 36 + 12 * octave + i; down.add(k + ':' + n); noteOn(n, 0.85); });
addEventListener('keyup', e => { const k = e.key.toLowerCase(); for (const d of [...down]) if (d.indexOf(k + ':') === 0) { down.delete(d); noteOff(+d.split(':')[1]); } });
$('bHold').addEventListener('click', () => { hold = !hold; $('bHold').setAttribute('aria-pressed', hold); if (!hold) for (const n of [...held]) noteOff(n, true); });
$('bReset').addEventListener('click', () => selectForm(fi));
$('bQuiet').addEventListener('click', () => { if (node) node.port.postMessage({ type: 'panic' }); held.clear(); paintKeys(); if (SEQ.run) { SEQ.run = 0; seqTouch(); paintSeq(); } });

// ---------- pages ----------
const PG = [['tBody', 'main', 'flex'], ['tSeq', 'seqPg', 'flex'], ['tFx', 'fxPg', 'flex']];
PG.forEach(([t, p], i) => $(t).addEventListener('click', () => { PG.forEach(([t2, p2, d], k) => { $(t2).setAttribute('aria-pressed', k === i); $(p2).style.display = k === i ? d : 'none'; }); if (i === 1) paintSeq(); }));

// ---------- sequence: a byte per step, sent through a row of binary modules ----------
const lamps = n => '<span class="busL">' + Array.from({ length: n || 8 }, () => '<i class="lamp"></i>').join('') + '</span>';
const mod = (id, title, sub, body) => '<div class="mod" id="' + id + '"><h4>' + title + '</h4><span class="sub">' + sub + '</span>' + body + '</div>';
const bits = id => '<div style="display:flex;gap:2px" id="' + id + '">' + [128, 64, 32, 16, 8, 4, 2, 1].map((b, i) => '<button class="bit" data-b="' + b + '" aria-label="bit ' + b + '"><i class="lamp"></i></button>').join('') + '</div>';
$('mods').innerHTML =
  mod('mClk', 'Clock', 'tempo', '<button class="chip lab" id="sRun" aria-pressed="false" style="height:34px;width:100%;display:flex;align-items:center;justify-content:center;gap:8px"><i class="lamp"></i>run</button><div class="dials" style="display:flex"></div>') +
  mod('mCnt', 'Counter', 'adds each tick', '<div class="dials" style="display:flex"></div><div style="display:flex;gap:6px;align-items:center"><button class="tog" id="sDir" aria-label="Count up or down"></button><span class="lab" id="sDirL" style="font-size:10px">up</span><button class="chip lab" id="sRst" style="height:24px;font-size:10px;padding:0 8px">reset</button></div>' + lamps()) +
  mod('mJen', 'Shape', 'transfer curve', '<div style="display:flex;gap:6px;align-items:center"><svg class="crt" id="jScope" width="58" height="46" viewBox="0 0 58 46"><path fill="none" stroke="#ff9a4a" stroke-width="1.6"/></svg><div class="dials"></div></div><button class="tog" id="jOn" aria-label="Shape on or off"></button>' + lamps()) +
  mod('mXor', 'Invert', 'flips bits', bits('bXor') + '<span class="lab" style="font-size:9.5px;color:var(--dim)">128 · · · · · · 1</span><span class="num" id="xorV" style="font-size:18px">0</span>' + lamps()) +
  mod('mAnd', 'Mask', 'lets bits through', bits('bAnd') + '<span class="lab" style="font-size:9.5px;color:var(--dim)">128 · · · · · · 1</span><span class="num" id="andV" style="font-size:18px">255</span>' + lamps()) +
  mod('mRos', 'Pipeline', 'bytes held in line', '<div class="dials" style="display:flex"></div><div style="display:flex;gap:6px;align-items:center"><button class="tog" id="rLoop" aria-label="Loop what is in the line"></button><span class="lab" style="font-size:10px">loop</span></div>' + lamps()) +
  mod('mDac', 'Converter', 'byte to note', '<div class="dials" style="display:flex"></div><div class="row2" style="width:100%;grid-template-columns:40px minmax(0,1fr)"><button class="chip lab" id="sRoot" style="height:26px;font-size:10px">C</button><button class="chip lab" id="sMode" style="height:26px;font-size:10px">minor</button></div>');
const dl = id => $(id).querySelector('.dials');
mkDial(dl('mClk'), { label: 'tempo', min: 40, max: 240, int: 1, def: 110, get: () => SEQ.bpm, set: v => { SEQ.bpm = v; seqTouch(); }, fmt: v => v });
mkDial(dl('mClk'), { label: 'per beat', min: 1, max: 8, int: 1, def: 4, get: () => SEQ.div, set: v => { SEQ.div = v; seqTouch(); }, fmt: v => v });
mkDial(dl('mCnt'), { label: 'add', min: 1, max: 15, int: 1, def: 1, get: () => SEQ.inc, set: v => { SEQ.inc = v; seqTouch(); }, fmt: v => '+' + v });
mkDial(dl('mCnt'), { label: 'steps', min: 1, max: 64, int: 1, def: 16, get: () => SEQ.len, set: v => { SEQ.len = v; seqTouch(); paintSeq(); }, fmt: v => v });
mkDial(dl('mJen'), { label: 'curve', min: 0, max: 15, int: 1, def: 0, get: () => SEQ.jShape, set: v => { SEQ.jShape = v; if (!SEQ.jOn) SEQ.jOn = 1; seqTouch(); paintSeq(); }, fmt: v => KERF.JNAME[v] });
mkDial(dl('mRos'), { label: 'stages', min: 0, max: 64, int: 1, def: 0, get: () => SEQ.rosN, set: v => { SEQ.rosN = v; seqTouch(); }, fmt: v => v || 'off' });
mkDial(dl('mRos'), { label: 'scramble', min: 0, max: 1, def: 0, get: () => SEQ.rosScr, set: v => { SEQ.rosScr = v; seqTouch(); } });
mkDial(dl('mDac'), { label: 'range', min: 1, max: 60, int: 1, def: 24, get: () => SEQ.range, set: v => { SEQ.range = v; seqTouch(); paintSeq(); }, fmt: v => v + ' st' });
mkDial(dl('mDac'), { label: 'lowest', min: 12, max: 72, int: 1, def: 36, get: () => SEQ.base, set: v => { SEQ.base = v; seqTouch(); paintSeq(); }, fmt: v => NOTE(v) });
mkDial(dl('mDac'), { label: 'gate', min: 0.05, max: 1, def: 0.5, get: () => SEQ.gate, set: v => { SEQ.gate = v; seqTouch(); }, fmt: v => v > 0.98 ? 'tie' : Math.round(v * 100) });
const MODEN = ['all 12', 'major', 'minor', 'dorian', 'phrygian', 'penta', 'minor 5', 'whole'], SC = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10], [0, 1, 3, 5, 7, 8, 10], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 4, 6, 8, 10]];
const stepNote = b => { const sc = SC[SEQ.mode], deg = Math.round(b / 255 * SEQ.range * sc.length / 12); return SEQ.base + SEQ.root + Math.floor(deg / sc.length) * 12 + sc[deg % sc.length]; };
$('sRun').addEventListener('click', () => { SEQ.run = SEQ.run ? 0 : 1; seqTouch(); paintSeq(); });
$('sDir').addEventListener('click', () => { SEQ.dir = -SEQ.dir; seqTouch(); paintSeq(); }); $('sRst').addEventListener('click', () => seqTouch(true));
$('jOn').addEventListener('click', () => { SEQ.jOn = SEQ.jOn ? 0 : 1; seqTouch(); paintSeq(); }); $('rLoop').addEventListener('click', () => { SEQ.rosLoop = SEQ.rosLoop ? 0 : 1; seqTouch(); paintSeq(); });
$('sRoot').addEventListener('click', () => { SEQ.root = (SEQ.root + 1) % 12; seqTouch(); paintSeq(); }); $('sMode').addEventListener('click', () => { SEQ.mode = (SEQ.mode + 1) % 8; seqTouch(); paintSeq(); });
for (const [id, key] of [['bXor', 'xor'], ['bAnd', 'and']]) $(id).addEventListener('click', e => { const b = e.target.closest('.bit'); if (!b) return; SEQ[key] ^= +b.dataset.b; seqTouch(); paintSeq(); });
$('steps').innerHTML = Array.from({ length: 64 }, (_, i) => '<div class="st" data-i="' + i + '"><span class="nn"></span><span class="tr"></span><span class="cap"></span><button class="g" aria-label="step ' + (i + 1) + ' sounds"><i class="lamp"></i>' + (i + 1) + '</button></div>').join('');
const stEls = [...document.querySelectorAll('.st')]; let stDown = -1;
stEls.forEach((el, i) => { const set = e => { const r = el.querySelector('.tr').getBoundingClientRect(); SEQ.steps[i] = Math.round(clamp(1 - (e.clientY - r.top) / r.height, 0, 1) * 255); seqTouch(); paintStep(i); };
  el.addEventListener('pointerdown', e => { if (e.button) return; if (e.target.closest('.g')) { SEQ.gates[i] = SEQ.gates[i] ? 0 : 1; seqTouch(); paintStep(i); return; } el.setPointerCapture(e.pointerId); stDown = i; set(e); });
  el.addEventListener('pointermove', e => { if (stDown === i) set(e); }); el.addEventListener('pointerup', () => { stDown = -1; }); el.addEventListener('pointercancel', () => { stDown = -1; }); });
function paintStep(i) { const el = stEls[i], v = SEQ.steps[i] / 255; el.querySelector('.cap').style.top = 'calc(15px + ' + (1 - v) + ' * (100% - 36px))'; el.querySelector('.nn').textContent = NOTE(stepNote(SEQ.steps[i])); el.querySelector('.lamp').classList.toggle('on', !!SEQ.gates[i]); el.classList.toggle('off', i >= SEQ.len); }
const DEST = ['gate', 'mute', 'accent', 'octave', 'wave a', 'wave b', 'ping', 'cut'];
$('mx').innerHTML = '<span></span>' + DEST.map(d => '<span class="lab vt">' + d + '</span>').join('') + [128, 64, 32, 16, 8, 4, 2, 1].map((b, r) => '<span class="lab" style="font-size:10.5px;display:flex;align-items:center;gap:4px;letter-spacing:0"><i class="lamp" id="mxl' + r + '"></i>' + b + '</span>' + DEST.map((d, c) => '<button class="pin" data-k="' + (r * 8 + c) + '" aria-label="bit ' + b + ' to ' + d + '" aria-pressed="false"></button>').join('')).join('');
$('mx').addEventListener('click', e => { const b = e.target.closest('.pin'); if (!b) return; const k = +b.dataset.k; SEQ.mx[k] = SEQ.mx[k] ? 0 : 1; b.setAttribute('aria-pressed', !!SEQ.mx[k]); seqTouch(); });
$('sRand').addEventListener('click', () => { for (let i = 0; i < 64; i++) { SEQ.steps[i] = (Math.random() * 256) | 0; SEQ.gates[i] = Math.random() < 0.8 ? 1 : 0; } seqTouch(); paintSeq(); });
$('sUnpin').addEventListener('click', () => { SEQ.mx.fill(0); document.querySelectorAll('.pin').forEach(p => p.setAttribute('aria-pressed', false)); seqTouch(); });
function paintSeq() { for (let i = 0; i < 64; i++) paintStep(i); const rows = Math.ceil(SEQ.len / 16); $('steps').style.gridTemplateRows = 'repeat(' + rows + ',minmax(0,1fr))'; stEls.forEach((el, i) => el.style.display = i < rows * 16 ? '' : 'none');
  $('sRun').setAttribute('aria-pressed', !!SEQ.run); $('sRun').querySelector('.lamp').classList.toggle('on', !!SEQ.run); $('sDir').setAttribute('aria-pressed', SEQ.dir < 0); $('sDirL').textContent = SEQ.dir < 0 ? 'down' : 'up';
  $('jOn').setAttribute('aria-pressed', !!SEQ.jOn); $('rLoop').setAttribute('aria-pressed', !!SEQ.rosLoop); $('sRoot').textContent = NOTE(SEQ.root).replace(/-?\d+$/, ''); $('sMode').textContent = MODEN[SEQ.mode];
  for (const [id, key] of [['bXor', 'xor'], ['bAnd', 'and']]) $(id).querySelectorAll('.bit').forEach(b => { const on = !!(SEQ[key] & +b.dataset.b); b.setAttribute('aria-pressed', on); b.querySelector('.lamp').classList.toggle('on', on); });
  $('xorV').textContent = SEQ.xor; $('andV').textContent = SEQ.and; let d = ''; const T = KERF.JENA[SEQ.jShape]; for (let p = 0; p < 256; p += 4) d += (p ? 'L' : 'M') + (4 + p / 255 * 50).toFixed(1) + ' ' + (42 - T[p] / 255 * 38).toFixed(1); $('jScope').querySelector('path').setAttribute('d', d); $('jScope').style.opacity = SEQ.jOn ? 1 : 0.45; paintAll(); }
let lastStep = -2;
function paintBus() { const set = (id, b) => $(id).querySelectorAll('.busL .lamp').forEach((l, i) => l.classList.toggle('on', !!(b >> (7 - i) & 1))); const B = viz.bus, on = SEQ.run;
  set('mCnt', on ? viz.cnt : 0); set('mJen', on ? B[1] : 0); set('mXor', on ? B[2] : 0); set('mAnd', on ? B[3] : 0); set('mRos', on ? B[4] : 0);
  for (let r = 0; r < 8; r++) $('mxl' + r).classList.toggle('on', on && !!(B[4] >> (7 - r) & 1));
  if (viz.step !== lastStep) { if (lastStep >= 0 && stEls[lastStep]) stEls[lastStep].classList.remove('now'); if (viz.step >= 0) stEls[viz.step].classList.add('now'); lastStep = viz.step; }
  $('cStep').textContent = on && viz.step >= 0 ? String(viz.step + 1).padStart(2, '0') : '--'; $('cNote').textContent = on && viz.note >= 0 ? NOTE(viz.note) : '--'; $('cBin').textContent = on ? B[4].toString(2).padStart(8, '0').replace(/0/g, '·').replace(/1/g, '●') : '········'; }

// ---------- effects ----------
const pct = v => Math.round(v * 100), ms = v => v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s';
const FXD = [
  { k: 'dly', name: 'Dispersion delay', note: 'three bands, three clocks', s: [['time', 'time', 0.02, 1.6, 1, ms], ['spread', 'spread', 0, 1], ['fb', 'feedback', 0, 1], ['scatter', 'scatter', 0, 1], ['band', 'bands', -1, 1, 0, v => Math.round(250 * Math.pow(2, v * 2)) + ' Hz'], ['width', 'narrow', 0, 1], ['inp', 'input', -24, 24, 0, v => (v > 0 ? '+' : '') + v.toFixed(0) + ' dB']] },
  { k: 'cut', name: 'Cuts', note: 'slivers thrown back', s: [['amount', 'how often', 0, 1], ['size', 'size', 0, 1, 0, v => ms(0.008 * Math.pow(40, v))], ['chaos', 'chaos', 0, 1]] },
  { k: 'plate', name: 'Plate', note: 'figure-of-eight tank', s: [['decay', 'decay', 0, 1], ['size', 'size', 0, 1], ['damp', 'damping', 0, 1], ['diff', 'diffusion', 0.2, 0.72], ['pre', 'pre-delay', 0.001, 0.25, 1, ms], ['mod', 'movement', 0, 1], ['gate', 'gate', 0, 1, 0, v => v < 0.01 ? 'off' : Math.round(v * 100)]] }
];
$('fxPg').innerHTML = FXD.map((d, i) => '<div class="fxr org" data-i="' + i + '"><div class="hd"><div style="display:flex;align-items:center;gap:12px"><button class="tog fxOn" aria-label="' + d.name + ' on or off"></button><span class="num" style="font-size:24px">' + d.name + '</span></div><span class="lab" style="white-space:nowrap;color:var(--grey)">' + d.note + '</span></div><div class="gridS"></div><div class="wet"></div></div>').join('');
document.querySelectorAll('.fxr').forEach((el, i) => { const d = FXD[i], q = FX[d.k];
  for (const s of d.s) mkSlider(el.querySelector('.gridS'), { label: s[1], min: s[2], max: s[3], log: !!s[4], int: !!s[6], fmt: s[5], get: () => q[s[0]], set: v => { q[s[0]] = v; if (!q.on) q.on = 1; touch(); paintFx(); } });
  mkSlider(el.querySelector('.wet'), { label: 'wet', min: 0, max: 1, get: () => q.mix, set: v => { q.mix = v; if (!q.on) q.on = 1; touch(); paintFx(); } });
  el.querySelector('.fxOn').addEventListener('click', () => { q.on = q.on ? 0 : 1; touch(); paintFx(); }); });
function paintFx() { document.querySelectorAll('.fxr').forEach((el, i) => { const q = FX[FXD[i].k]; el.classList.toggle('off', !q.on); el.querySelector('.fxOn').setAttribute('aria-pressed', !!q.on); }); }

// ---------- audio ----------
const onEngine = e => { const d = e.data; if (d.type !== 'viz') return; viz = d;
  if (d.mot && d.tools) { let any = false; for (let i = 0; i < TOOLS.length; i++) if ((d.mot >> i & 1) && !(surfDown && brush === i)) { G[TOOLS[i]] = { u: d.tools[i * 2], v: d.tools[i * 2 + 1] }; any = true; } if (any) { touch(); paintBrush(); } } lvl += (d.rms - lvl) * 0.3; $('rOut').textContent = d.rms > 1e-4 ? (20 * Math.log10(d.rms)).toFixed(1).replace('-', '−') : '−∞'; $('rVoices').textContent = d.active; dirtyBody = true; paintBands(); };
async function srcOf(id, file) { const el = document.getElementById(id); return el ? el.textContent : await (await fetch(file)).text(); }
async function wake() {
  if (NATIVE) { node = window.kerfNative.node; node.port.onmessage = onEngine; $('wake').style.display = 'none'; node.port.postMessage({ type: 'ready' }); return; }
  $('wakeMsg').textContent = 'starting…';
  try { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const src = (await srcOf('srcCore', 'core.js')) + '\n' + (await srcOf('srcEngine', 'engine.js'));
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'application/javascript' })));
    node = new AudioWorkletNode(ctx, 'kerf', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -6; comp.knee.value = 4; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.15;
    node.connect(comp); comp.connect(ctx.destination); node.port.onmessage = onEngine; dirtyP = true; dirtyS = 1; push(); await ctx.resume(); $('wake').style.display = 'none';
  } catch (err) { $('wakeMsg').textContent = 'Audio could not start here: ' + (err && err.message ? err.message : err); } }
$('bWake').addEventListener('click', wake);

// ---------- a patch as text: what a preset holds ----------
function snapshot() { const mo = {}; for (const k in motion) mo[k] = { len: Math.round(motion[k].len), pts: motion[k].pts.map(q => [Math.round(q[0]), Math.round(q[1] * 1000) / 1000, Math.round(q[2] * 1000) / 1000]) };
  return JSON.stringify({ kerf: 3, fi, G, RZ, FX, SEQ: Object.assign({}, SEQ, { run: 0 }), MASTER, motion: mo }); }
// A patch saved before 0.3.0 kept resonance, cutoff and drive on the Bore dial and the envelope on the Strike ball; move them to where they live now.
function legacy(d) { const F = FORMS[clamp(d.fi | 0, 0, FORMS.length - 1)], g = Object.assign({}, d.G), b = g.bore || { x: 0, y: 0, r: 0 }, st = g.strike || { x: 0, y: 0, r: 0.5 };
  g.fcut = clamp(F.cut * Math.pow(2, -b.y * 5), 30, 18000); g.fres = clamp(F.res + b.x * 0.6, 0, 1); g.fdrive = b.r; g.fdepth = clamp(F.envAmt * st.r * 2 / 1.6, 0, 1); g.bore = { x: 0, y: 0, r: 0 };
  g.strike = { x: 0, y: 0, r: clamp(F.strike + st.x * 0.22 - st.y * 0.2, 0, 1) }; if (g.pinch) g.pinch = { u: Math.max(0, g.pinch.u), v: Math.max(0, g.pinch.v) }; if (g.steep === undefined) g.steep = 0; return Object.assign({}, d, { G: g }); }
window.kerfRestore = json => { let d; try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return; } if (!d || !d.kerf) return; if (!d.G || d.G.fcut === undefined) d = legacy(d); const run = SEQ.run;
  fi = clamp(d.fi | 0, 0, FORMS.length - 1); G = Object.assign(kerfNeutral(d.fi | 0), d.G); Object.assign(RZ, RES0(), d.RZ); const f0 = FX0(); for (const k in FX) Object.assign(FX[k], f0[k], d.FX && d.FX[k]); Object.assign(SEQ, SEQ0(), d.SEQ, { run }); if (d.MASTER >= 0) MASTER = d.MASTER;
  for (const k in motion) delete motion[k]; if (d.motion) for (const k in d.motion) if (d.motion[k] && d.motion[k].pts) motion[k] = { len: d.motion[k].len, pts: d.motion[k].pts, t0: performance.now() };
  seqTouch(); showPatch(); paintFilter(); };

// ---------- what the plugin tells the page ----------
let CC = {}, VERSION = '', SCALE = 1, userPresets = [], presetFolder = '';
window.kerfHost = d => {
  if (d.type === 'state') { for (const id in d.params) if (HP[id]) HP[id][1](d.params[id]);
    if (d.S && d.S.steps) { Object.assign(SEQ, d.S); dirtyS = false; } else seqTouch();
    for (const k in motion) delete motion[k]; for (const id of TOOLS) { const m = d.motion && d.motion[id]; if (m && m.pts) motion[id] = { len: m.len, pts: m.pts, t0: performance.now() }; motSent[id] = motion[id] || null; }
    CC = d.cc || {}; VERSION = d.version || ''; SCALE = d.scale || 1; showPatch(); sent = flat(); dirtyP = false; synced = true; paintMenu(); }
  else if (d.type === 'params') { for (const id in d.v) if (HP[id]) { HP[id][1](d.v[id]); sent[id] = +HP[id][0](); } showPatch(true); }
  else if (d.type === 'cc') { CC = d.cc || {}; if (d.learned) { learnOn = false; learnMsg = 'cc ' + CC[d.learned] + ' now moves ' + d.learned; } paintMenu(); }
  else if (d.type === 'presets') { userPresets = d.names || []; presetFolder = d.folder || ''; paintMenu(); }
  else if (d.type === 'preset') { window.kerfRestore(d.json); presetName = d.name; paintMenu(); } };

// ---------- menu: presets, window size, MIDI ----------
const NEUT = kerfNeutral(0), tool = (u, v) => ({ u, v });
const FACTORY = [
  { name: 'Chalk line', d: { fi: 0, G: { pull: tool(0.1, 0.25), strike: { x: -0.4, y: 0.1, r: 0.6 } }, FX: { plate: { on: 1, mix: 0.28, decay: 0.55 } } } },
  { name: 'Chalk and wire', d: { fi: 0, G: { carve: tool(0.2, -0.1), strike: { x: -0.4, y: 0, r: 0.5 } }, RZ: { on: 1, amt: 0.6, decay: 0.6, tube: 0.35 }, FX: { plate: { on: 1, mix: 0.46, decay: 0.6, size: 0.61, pre: 0.006 } } } },
  { name: 'Low plaster', d: { fi: 1, G: { pull: tool(0.6, -0.1), bore: { x: 0.3, y: 0.15, r: 0.35 }, strike: { x: -0.2, y: 0.3, r: 0.7 } } } },
  { name: 'Hollow bakelite', d: { fi: 2, G: { twist: tool(0.25, 0.3), smear: tool(0.15, 0.2), drift: { x: -0.2, y: -0.2, r: 0.5 } }, FX: { dly: { on: 1, mix: 0.3, time: 0.36, fb: 0.5, spread: 0.5 } } } },
  { name: 'Shellac reed', d: { fi: 3, G: { pinch: tool(-0.3, 0), bore: { x: 0.2, y: -0.1, r: 0.15 }, strike: { x: 0.3, y: -0.2, r: 0.4 } }, FX: { plate: { on: 1, mix: 0.22, decay: 0.45, damp: 0.5 } } } },
  { name: 'Struck enamel', d: { fi: 4, G: { carve: tool(-0.15, 0.3), twist: tool(0.35, 0) }, RZ: { on: 1, amt: 0.45, decay: 0.7, lock: 0 }, FX: { plate: { on: 1, mix: 0.35, decay: 0.7, size: 0.7 } } } },
  { name: 'Pumice steps', d: { fi: 5, G: { pull: tool(0, 0.25), strike: { x: -0.5, y: 0.35, r: 0.7 } }, SEQ: { bpm: 124, range: 29, gate: 0.45, mx: (() => { const m = new Array(64).fill(0); m[2 * 8 + 2] = 1; m[5 * 8 + 3] = 1; m[7 * 8 + 4] = 1; return m; })() }, FX: { dly: { on: 1, mix: 0.25, time: 0.242, fb: 0.4 }, plate: { on: 1, mix: 0.2, decay: 0.4, gate: 0.4 } } } },
  { name: 'Vellum drift', d: { fi: 6, G: { smear: tool(0.2, 0.55), drift: { x: -0.5, y: -0.4, r: 0.7 }, shape: 2 }, FX: { plate: { on: 1, mix: 0.5, decay: 0.85, size: 0.8, mod: 0.5 } } } },
  { name: 'Tin clock', d: { fi: 7, G: { pinch: tool(0.2, 0.25), bore: { x: 0.45, y: -0.1, r: 0.3 } }, SEQ: { bpm: 96, inc: 3, jOn: 1, jShape: 5, range: 36 }, FX: { cut: { on: 1, amount: 0.35, size: 0.4, chaos: 0.5, mix: 0.7 }, plate: { on: 1, mix: 0.25, decay: 0.5, gate: 0.3 } } } },
  { name: 'Bit choir', d: { fi: 5, G: { mode1: 2, mode2: 1, carve: tool(0.4, 0.2), smear: tool(-0.1, 0.4), strike: { x: 0.7, y: -0.5, r: 0.3 }, drift: { x: -0.3, y: 0, r: 0.6 } }, RZ: { on: 1, amt: 0.5, decay: 0.75, lock: 1, waves: 0.4 }, FX: { plate: { on: 1, mix: 0.45, decay: 0.8, size: 0.75 } } } }
];
FACTORY.push({ name: 'Glass beads', d: { kerf: 3, fi: 4, G: Object.assign(kerfNeutral(4), { pinch: tool(0, -0.75), carve: tool(0.2, 0.1), strike: { x: 0, y: 0, r: 0.5 } }), FX: { plate: { on: 1, mix: 0.4, decay: 0.7, size: 0.7 } } } },
  { name: 'Bent line', d: { kerf: 3, fi: 0, G: Object.assign(kerfNeutral(0), { bore: { x: -0.5, y: -0.7, r: 0.35 }, strike: { x: 0, y: 0, r: 0.3 }, fcut: 5200, fres: 0.3 }), FX: { dly: { on: 1, mix: 0.25, time: 0.3, fb: 0.4 } } } },
  { name: 'Terrain in tune', d: { kerf: 3, fi: 2, G: Object.assign(kerfNeutral(2), { drift: { x: 0.72, y: -0.5, r: 0.8 }, shape: 1, strike: { x: 0, y: 0, r: 0.62 }, fcut: 3200 }), FX: { plate: { on: 1, mix: 0.3, decay: 0.6 } } } },
  { name: 'Loose grains', d: { kerf: 3, fi: 6, G: Object.assign(kerfNeutral(6), { pinch: tool(0.25, 0), strike: { x: 0, y: 0, r: 0.8 }, fcut: 2400 }), FX: { plate: { on: 1, mix: 0.45, decay: 0.8, size: 0.8 } } } },
  { name: 'Bell ring', d: { kerf: 3, fi: 4, G: Object.assign(kerfNeutral(4), { twist: tool(-0.6, 0.1), strike: { x: 0, y: 0, r: 0.4 } }), RZ: { on: 1, amt: 0.35, decay: 0.6 }, FX: { plate: { on: 1, mix: 0.3, decay: 0.65 } } } });
for (const f of FACTORY) { f.d.kerf = f.d.kerf || 1; const g = f.d.G || {}; for (const k of ['strike', 'bore', 'drift']) if (g[k]) g[k] = Object.assign({}, NEUT[k], g[k]); }
let menuOpen = false, presetName = '', learnMsg = '';
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const local = { get() { try { return JSON.parse(localStorage.getItem('kerf.presets') || '{}') || {}; } catch (e) { return {}; } }, put(o) { try { localStorage.setItem('kerf.presets', JSON.stringify(o)); } catch (e) {} } };
if (!NATIVE) userPresets = Object.keys(local.get()).sort();
function presetSave(name) { name = name.trim().slice(0, 60); if (!name) return; const json = snapshot(); presetName = name;
  if (NATIVE) node.port.postMessage({ type: 'presetSave', name, json }); else { const o = local.get(); o[name] = json; local.put(o); userPresets = Object.keys(o).sort(); } paintMenu(); }
function presetLoad(name, factory) { if (factory) { window.kerfRestore(FACTORY[name].d); presetName = FACTORY[name].name; } else if (NATIVE) { node.port.postMessage({ type: 'presetLoad', name }); return; } else { const o = local.get(); if (o[name]) { window.kerfRestore(o[name]); presetName = name; } } paintMenu(); }
function presetDelete(name) { if (NATIVE) node.port.postMessage({ type: 'presetDelete', name }); else { const o = local.get(); delete o[name]; local.put(o); userPresets = Object.keys(o).sort(); paintMenu(); } }
function learnPick(id) { learnOn = false; learnMsg = 'now move a MIDI control for ' + id; node.port.postMessage({ type: 'learn', id }); paintMenu(); }
function paintMenu() { $('bMenu').setAttribute('aria-pressed', menuOpen); $('bMenu').textContent = presetName ? presetName : 'menu'; const m = $('menu'); m.style.display = menuOpen ? 'flex' : 'none'; if (!menuOpen) return;
  const row = (n, i, fac) => '<div class="pr"><button class="pl" data-n="' + esc(fac ? i : n) + '" data-f="' + (fac ? 1 : 0) + '"' + (n === presetName ? ' aria-current="true"' : '') + '>' + esc(n) + '</button>' + (fac ? '' : '<button class="px" data-n="' + esc(n) + '" aria-label="Delete ' + esc(n) + '">×</button>') + '</div>';
  let h = '<span class="lab">Presets</span><div style="display:flex;gap:6px"><input id="pName" class="inp" maxlength="60" placeholder="name this patch" value="' + esc(presetName) + '" aria-label="Preset name"><button class="chip lab" id="pSave" style="height:34px">save</button></div>' +
    '<div id="pList">' + (userPresets.length ? userPresets.map(n => row(n, 0, 0)).join('') + '<span class="lab sep">built in</span>' : '') + FACTORY.map((f, i) => row(f.name, i, 1)).join('') + '</div>' +
    (NATIVE ? '<button class="chip lab" id="pFolder" style="height:30px;font-size:10.5px">show the preset folder</button>' : '');
  if (NATIVE) { h += '<span class="lab" style="margin-top:8px">Window</span><div class="row4" id="wSize" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px">' + [0.75, 1, 1.25, 1.5, 2].map(v => '<button class="chip lab" data-v="' + v + '" aria-pressed="' + (Math.abs(SCALE - v) < 0.02) + '">' + Math.round(v * 100) + '</button>').join('') + '</div>';
    const ids = Object.keys(CC).sort((a, b) => CC[a] - CC[b]);
    h += '<span class="lab" style="margin-top:8px">MIDI controls</span><button class="chip lab" id="mLearn" aria-pressed="' + learnOn + '" style="height:34px">' + (learnOn ? 'move something on screen…' : 'teach a control') + '</button><span class="lab" style="font-size:10.5px;color:var(--or);min-height:14px;white-space:normal">' + esc(learnMsg) + '</span>' +
      '<div id="mList">' + ids.map(id => '<div class="pr"><span class="pl" style="cursor:default">cc ' + CC[id] + ' → ' + esc(id) + '</span><button class="px" data-id="' + esc(id) + '" aria-label="Forget ' + esc(id) + '">×</button></div>').join('') + '</div>' + (ids.length ? '<button class="chip lab" id="mForget" style="height:30px;font-size:10.5px">forget all controls</button>' : '') +
      '<span class="lab" style="font-size:10px;color:var(--dim);margin-top:6px">kerf ' + esc(VERSION) + '</span>'; }
  m.innerHTML = h; }
$('bMenu').addEventListener('click', () => { menuOpen = !menuOpen; paintMenu(); });
$('menu').addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'pSave') presetSave($('pName').value); else if (t.id === 'pFolder') node.port.postMessage({ type: 'presetFolder' });
  else if (t.classList.contains('pl')) presetLoad(+t.dataset.f ? +t.dataset.n : t.dataset.n, +t.dataset.f);
  else if (t.classList.contains('px') && t.dataset.n !== undefined) presetDelete(t.dataset.n);
  else if (t.classList.contains('px')) node.port.postMessage({ type: 'forget', id: t.dataset.id });
  else if (t.dataset.v) { SCALE = +t.dataset.v; node.port.postMessage({ type: 'scale', v: SCALE }); paintMenu(); }
  else if (t.id === 'mLearn') { learnOn = !learnOn; learnMsg = ''; if (!learnOn) node.port.postMessage({ type: 'learn', id: '' }); else sent = flat(); paintMenu(); }
  else if (t.id === 'mForget') node.port.postMessage({ type: 'forget', id: '' }); });
$('menu').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'pName') presetSave(e.target.value); });

// ---------- frame loop ----------
let lastT = performance.now();
function frame(now) { now = now || performance.now(); const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; playMotion(now); heal(dt); push(); if ($('seqPg').style.display === 'flex') paintBus(); if (dirtyBody && $('main').style.display !== 'none') { dirtyBody = false; renderBody(); } requestAnimationFrame(frame); }
touch(); paintOrbs(); paintBrush(); paintSeq(); paintFx(); paintFilter(); paintKeys(); paintMenu(); frame();
if (NATIVE) wake();
