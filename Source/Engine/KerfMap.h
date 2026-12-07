// kerf map in C++: the list of host parameters, the forms, and how the tools and dials become the engine's numbers.
// A port of ui/map.js (kerfBuild). The order of the parameter list is permanent: new parameters go at the end.
#pragma once
#include "KerfEngine.h"

namespace kerf {
enum ParamKind { kLin, kLog, kStep };
struct ParamDef { const char* id; const char* name; float mn, mx; ParamKind kind; float def; };
enum ParamIndex { pForm, pModeA, pModeB, pCarveU, pCarveV, pPullU, pPullV, pPinchU, pPinchV, pSmearU, pSmearV, pTwistU, pTwistV,
    pStrikeX, pStrikeY, pStrikeR, pBoreX, pBoreY, pBoreR, pDriftX, pDriftY, pDriftR, pOrbit, pPole, pSteep, pVolume,
    pRzOn, pRzAmt, pRzDecay, pRzTilt, pRzWaves, pRzTube, pRzLock,
    pDlyOn, pDlyMix, pDlyInp, pDlyTime, pDlySpread, pDlyFb, pDlyScatter, pDlyBand, pDlyWidth,
    pCutOn, pCutAmount, pCutSize, pCutChaos, pCutMix,
    pPlOn, pPlMix, pPlPre, pPlDecay, pPlDamp, pPlSize, pPlDiff, pPlMod, pPlGate,
    pFltCut, pFltRes, pFltDrive, pFltDepth, pFltPost, kNumParams };
inline const ParamDef* paramDefs() { static const ParamDef d[kNumParams] = {
    { "form", "Form", 0, 7, kStep, 0 }, { "modeA", "Wave A family", 0, 3, kStep, 0 }, { "modeB", "Wave B family", 0, 3, kStep, 0 },
    { "carve.u", "Carve wave A", -1, 1, kLin, 0 }, { "carve.v", "Carve wave B", -1, 1, kLin, 0 }, { "pull.u", "Pull weight", -1, 1, kLin, 0 }, { "pull.v", "Pull open", -1, 1, kLin, 0 },
    { "pinch.u", "Pinch grain", -1, 1, kLin, 0 }, { "pinch.v", "Pinch crush", -1, 1, kLin, 0 }, { "smear.u", "Smear warp", -1, 1, kLin, 0 }, { "smear.v", "Smear", -1, 1, kLin, 0 },
    { "twist.u", "Twist cross", -1, 1, kLin, 0 }, { "twist.v", "Twist sweep", -1, 1, kLin, 0 },
    { "strike.x", "Strike attack trim", -1, 1, kLin, 0 }, { "strike.y", "Strike length trim", -1, 1, kLin, 0 }, { "strike.r", "Strike envelope", 0, 1, kLin, 0.45f },
    { "bore.x", "Bore line", -1, 1, kLin, 0 }, { "bore.y", "Bore envelope", -1, 1, kLin, 0 }, { "bore.r", "Bore bend", 0, 1, kLin, 0 },
    { "drift.x", "Drift orbit rate", -1, 1, kLin, 0 }, { "drift.y", "Drift orbit size", -1, 1, kLin, 0 }, { "drift.r", "Drift depth", 0, 1, kLin, 0.35f },
    { "orbit", "Orbit path", 0, 3, kStep, 0 }, { "pole", "Filter type", 0, 2, kStep, 0 }, { "steep", "Filter 24 dB", 0, 1, kStep, 1 }, { "volume", "Volume", 0, 1, kLin, 0.8f },
    { "rz.on", "Resonator", 0, 1, kStep, 0 }, { "rz.amt", "Resonator amount", 0, 1, kLin, 0.5f }, { "rz.decay", "Resonator ring", 0, 1, kLin, 0.55f }, { "rz.tilt", "Resonator tilt", 0, 1, kLin, 0.5f },
    { "rz.waves", "Resonator waves", 0, 1, kLin, 0.25f }, { "rz.tube", "Resonator tube", 0, 1, kLin, 0.3f }, { "rz.lock", "Resonator tuning", 0, 2, kStep, 0 },
    { "dly.on", "Delay", 0, 1, kStep, 0 }, { "dly.mix", "Delay wet", 0, 1, kLin, 0.35f }, { "dly.inp", "Delay input", -24, 24, kLin, 0 }, { "dly.time", "Delay time", 0.02f, 1.6f, kLog, 0.32f },
    { "dly.spread", "Delay spread", 0, 1, kLin, 0.4f }, { "dly.fb", "Delay feedback", 0, 1, kLin, 0.45f }, { "dly.scatter", "Delay scatter", 0, 1, kLin, 0 }, { "dly.band", "Delay bands", -1, 1, kLin, 0 }, { "dly.width", "Delay narrow", 0, 1, kLin, 0.3f },
    { "cut.on", "Cuts", 0, 1, kStep, 0 }, { "cut.amount", "Cuts how often", 0, 1, kLin, 0.4f }, { "cut.size", "Cuts size", 0, 1, kLin, 0.5f }, { "cut.chaos", "Cuts chaos", 0, 1, kLin, 0.3f }, { "cut.mix", "Cuts wet", 0, 1, kLin, 0.9f },
    { "plate.on", "Plate", 0, 1, kStep, 0 }, { "plate.mix", "Plate wet", 0, 1, kLin, 0.3f }, { "plate.pre", "Plate pre-delay", 0.001f, 0.25f, kLog, 0.01f }, { "plate.decay", "Plate decay", 0, 1, kLin, 0.6f },
    { "plate.damp", "Plate damping", 0, 1, kLin, 0.35f }, { "plate.size", "Plate size", 0, 1, kLin, 0.5f }, { "plate.diff", "Plate diffusion", 0.2f, 0.72f, kLin, 0.7f }, { "plate.mod", "Plate movement", 0, 1, kLin, 0.3f }, { "plate.gate", "Plate gate", 0, 1, kLin, 0 },
    { "flt.cut", "Filter cutoff", 30, 18000, kLog, 2400 }, { "flt.res", "Filter resonance", 0, 1, kLin, 0.15f }, { "flt.drive", "Filter drive", 0, 1, kLin, 0 }, { "flt.depth", "Filter strike depth", -1, 1, kLin, 0.31f }, { "flt.post", "Filter drive after", 0, 1, kStep, 0 } };
    return d; }

struct Form { const char* name; float mode1, m1, mode2, m2, semi2, mix2, cut, res, envAmt, atk, dec, sus, rel, noise, mEnv, det; };
// (cut, res, envAmt and the four envelope times are the form's starting values in the page; here the parameters carry them)
inline const Form* forms() { static const Form f[8] = {
    { "Chalk", 0, 31, 0, 30, 0, 0.3f, 2400, 0.15f, 0.5f, 0.004f, 0.5f, 0.6f, 0.5f, 0, 0, 0.3f },
    { "Plaster", 1, 50, 0, 23, -12, 0.35f, 900, 0.25f, 0.75f, 0.003f, 0.4f, 0.45f, 0.4f, 0, 0, 0.5f },
    { "Bakelite", 0, 72, 2, 40, 0, 0.4f, 1500, 0.4f, 0.5f, 0.006f, 0.7f, 0.5f, 0.6f, 0, 24, 0.2f },
    { "Shellac", 1, 360, 1, 100, 7, 0.25f, 1800, 0.3f, 0.4f, 0.03f, 0.9f, 0.7f, 0.5f, 0.03f, -30, 0.15f },
    { "Enamel", 0, 29, 0, 158, 19, 0.3f, 5200, 0.1f, 0.3f, 0.001f, 1.6f, 0.0f, 1.6f, 0, 40, 0.1f },
    { "Pumice", 2, 70, 2, 305, -12, 0.45f, 3200, 0.2f, 0.4f, 0.002f, 0.35f, 0.5f, 0.25f, 0.02f, 0, 0.25f },
    { "Vellum", 0, 127, 1, 20, 12, 0.4f, 700, 0.2f, 0.35f, 0.5f, 2.2f, 0.8f, 1.8f, 0.02f, 60, 0.6f },
    { "Tin", 2, 428, 0, 201, 24, 0.3f, 2600, 0.55f, 0.9f, 0.001f, 0.18f, 0.0f, 0.2f, 0.08f, -60, 0.05f } };
    return f; }

// v holds every parameter in its own units, in ParamIndex order
inline void buildParams(const float* v, Params& P) {
    auto c = [](double x, double a, double b) { return float(x < a ? a : x > b ? b : x); };
    const Form& F = forms()[(int) c(v[pForm] + 0.5f, 0, 7)];
    const int ma = (int) (v[pModeA] + 0.5f), mb = (int) (v[pModeB] + 0.5f);
    P.mode1 = ma == 0 ? F.mode1 : float(ma - 1); P.mode2 = mb == 0 ? F.mode2 : float(mb - 1);
    P.m1 = c(F.m1 + v[pCarveU] * 96, 0, 510); P.m2 = c(F.m2 + v[pCarveV] * 96, 0, 510);
    const double w = v[pPullU]; P.r2 = (float) std::pow(2.0, (F.semi2 - (w > 0.5 ? 12 : 0)) / 12.0); P.mix2 = c(F.mix2 + w * 0.3, 0, 1); P.det = c(F.det + std::fabs(w) * 0.5, 0, 1.5);
    const double g = v[pPinchU], k = v[pPinchV]; P.grain = c(g, 0, 1); P.form = c(-g, 0, 1);
    P.crush = c(k, 0, 1); P.opac = c(-k, 0, 1); P.noise = F.noise; P.nFreq = 9000; P.nTrack = 0.5f;
    P.warp = v[pSmearU]; P.blur = c(v[pSmearV], 0, 1); P.holes = c(-v[pSmearV], 0, 1);
    P.fm = c(v[pTwistU], 0, 1); P.ring = c(-v[pTwistU], 0, 1); P.mEnv = F.mEnv + v[pTwistV] * 160; P.mSpd = 3;
    { // the Strike ring is the whole envelope (kerfEnv in ui/map.js)
      const double r = v[pStrikeR], a = c(r / 0.55, 0, 1), b = c((r - 0.55) / 0.45, 0, 1), len = std::pow(2.0, -v[pStrikeY] * 2.5);
      P.atk = c((0.0005 + 0.0015 * a) * std::pow(1200.0, b * b) * std::pow(2.0, v[pStrikeX] * 4.0), 0.0004, 6); P.dec = c(0.05 * std::pow(70.0, a) * std::pow(2.6, b) * len, 0.012, 14);
      P.rel = c(0.05 * std::pow(60.0, a) * std::pow(2.8, b) * len, 0.012, 14); P.sus = c(0.25 * a * a + 0.7 * b, 0, 0.95); }
    P.pdx = (v[pBoreX] + 1) / 2; P.pde = -v[pBoreY]; P.pdd = v[pBoreR];
    P.cut = c(v[pFltCut] * std::pow(2.0, v[pPullV] * 3.5 - w * 0.8), 30, 18000); P.res = c(v[pFltRes], 0, 1); P.fdrive = c(v[pFltDrive], 0, 1); P.envAmt = c(v[pFltDepth], -1, 1) * 1.6f; P.fpost = v[pFltPost] > 0.5f ? 1.f : 0.f;
    P.fmode = float((int) (v[pPole] + 0.5f)); P.f24 = v[pSteep] > 0.5f ? 1.f : 0.f; P.track = 0.5f;
    { static const float RAT[8] = { 0.5f, 1, 2, 3, 4, 5, 6, 8 }; const double du = (v[pDriftX] + 1) / 2.0; P.orbRate = float(0.01 * std::pow(40000.0, std::pow(du, 1.6)));
      P.orbLock = P.orbRate >= 25 ? RAT[std::min(7, (int) std::floor(std::log(P.orbRate / 25.0) / std::log(16.0) * 8))] : 0; }
    P.orbRad = c((1 - v[pDriftY]) / 2, 0.02, 1); P.orbDepth = v[pDriftR] * v[pDriftR]; P.orbShape = float((int) (v[pOrbit] + 0.5f));
    P.poly = 8; const float mg = v[pVolume] / 0.8f; P.master = mg * mg;
    P.rz = { v[pRzOn], v[pRzAmt], v[pRzDecay], v[pRzTilt], v[pRzWaves], v[pRzTube], float((int) (v[pRzLock] + 0.5f)) };
    P.dly = { v[pDlyOn], v[pDlyMix], v[pDlyInp], v[pDlyTime], v[pDlySpread], v[pDlyFb], v[pDlyScatter], v[pDlyBand], v[pDlyWidth] };
    P.cutfx = { v[pCutOn], v[pCutAmount], v[pCutSize], v[pCutChaos], v[pCutMix] };
    P.plate = { v[pPlOn], v[pPlMix], v[pPlPre], v[pPlDecay], v[pPlDamp], v[pPlSize], v[pPlDiff], v[pPlMod], v[pPlGate] };
}
}
