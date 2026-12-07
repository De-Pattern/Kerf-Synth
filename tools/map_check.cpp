// Reads cases written by tools/map_dump.js (parameter values in, engine numbers out) and checks the C++ map against them.
#include "../Source/Engine/KerfMap.h"
#include <cstdio>
#include <fstream>
int main(int argc, char** argv) { std::ifstream in(argc > 1 ? argv[1] : "/tmp/kerf_map_cases.txt"); int cases = 0, bad = 0; double worst = 0; using namespace kerf;
    while (in) { float v[kNumParams]; for (auto& x : v) in >> x; if (! in) break; float e[65]; for (auto& x : e) in >> x; Params P; buildParams(v, P);
        const float got[65] = { P.mode1, P.mode2, P.m1, P.m2, P.r2, P.mix2, P.det, P.cut, P.grain, P.form, P.opac, P.crush, P.noise, P.nFreq, P.nTrack, P.warp, P.blur, P.holes, P.fm, P.ring, P.mEnv, P.mSpd, P.atk, P.dec, P.rel, P.sus, P.envAmt, P.res, P.fmode, P.f24, P.fdrive, P.track, P.orbRate, P.orbRad, P.orbDepth, P.orbShape, P.poly, P.master,
            P.rz.on, P.rz.amt, P.rz.decay, P.rz.tilt, P.rz.waves, P.rz.tube, P.rz.lock, P.dly.mix, P.dly.inp, P.dly.time, P.dly.band, P.dly.width, P.cutfx.amount, P.cutfx.size, P.cutfx.chaos, P.cutfx.mix, P.plate.mix, P.plate.pre, P.plate.decay, P.plate.size, P.plate.diff, P.plate.gate, P.pdx, P.pde, P.pdd, P.fpost, P.orbLock };
        ++cases; for (int i = 0; i < 65; ++i) { const double d = std::fabs(got[i] - e[i]) / std::max(1e-3, (double) std::fabs(e[i])); worst = std::max(worst, d); if (d > 2e-3) { if (bad < 8) std::printf("case %d field %d: %g vs %g\n", cases, i, got[i], e[i]); ++bad; } } }
    std::printf("%d cases, %d values differ, worst relative difference %.5f\n", cases, bad, worst); return bad || cases == 0; }
