// Renders a few fixed scenes with the C++ engine and prints their levels; tools/engine_check.js prints the same from the JavaScript engine.
#include "../Source/Engine/KerfEngine.h"
#include <cstdio>
#include <memory>
int main() { using namespace kerf; int fail = 0;
    for (int sc = 0; sc < 11; ++sc) { auto e = std::make_unique<Engine>(); Params P; Seq S; e->prepare(48000); e->bind(&P); P.atk = 0.00173f; P.dec = 1.617f; P.rel = 1.426f; P.sus = 0.167f; P.envAmt = 0.5f; P.f24 = 1; P.orbRate = 0.3364f; P.orbDepth = 0.1225f;
        static const int st[16] = { 0, 96, 160, 96, 0, 200, 128, 64, 0, 96, 255, 160, 32, 128, 96, 220 }; for (int i = 0; i < 64; ++i) { S.steps[(size_t) i] = (uint8_t) st[i % 16]; S.gates[(size_t) i] = (i % 16 != 4 && i % 16 != 11); }
        if (sc == 1) { P.mode1 = 1; P.m1 = 50; P.mode2 = 0; P.m2 = 23; P.r2 = 0.5f; P.cut = 900; P.res = 0.25f; }
        if (sc == 2) { P.mode1 = 2; P.m1 = 70; P.mode2 = 2; P.m2 = 305; }
        if (sc == 3) { P.rz.on = 1; P.rz.amt = 1; P.plate.on = 1; P.dly.on = 1; }
        if (sc == 4) { P.warp = 0.4f; P.blur = 0.5f; P.crush = 0.2f; P.fm = 0.6f; P.cutfx.on = 1; }
        if (sc == 6) { P.pdx = 0.3f; P.pdd = 0.5f; P.pde = 0.6f; P.fdrive = 0.6f; P.fpost = 1; P.fmode = 1; P.f24 = 0; P.cut = 1200; P.res = 0.7f; }
        if (sc == 7) { P.orbLock = 2; P.orbRad = 0.8f; P.orbDepth = 1; P.orbShape = 2; P.ring = 0.7f; }
        if (sc == 8) { P.form = 1; P.opac = 0.8f; }
        if (sc == 9) { P.fmode = 2; P.f24 = 1; P.cut = 300; P.res = 0.9f; P.envAmt = -0.8f; P.pdx = 1; P.pdd = 1; }
        if (sc == 10) { P.atk = 0.0005f; P.dec = 0.05f; P.sus = 0; P.rel = 0.05f; P.cut = 6000; P.res = 1; P.fdrive = 1; }
        if (sc == 5) { S.run = 1; S.jOn = 1; S.xr = 0x40; S.an = 0xFC; S.rosN = 5; S.mx[0] = 1; S.mx[2 * 8 + 3] = 1; }
        float L[128], R[128]; double sum = 0, pk = 0; int bad = 0; const int blocks = 4 * 48000 / 128;
        for (int b = 0; b < blocks; ++b) { if (sc != 5 && b == 2) for (int n : { 48, 55, 60, 64 }) e->noteOn(n, 0.9f); if (sc != 5 && b == blocks * 6 / 10) for (int n : { 48, 55, 60, 64 }) e->noteOff(n);
            e->process(P, S, L, R, 128); for (int i = 0; i < 128; ++i) { if (! std::isfinite(L[i]) || ! std::isfinite(R[i])) ++bad; pk = std::max(pk, (double) std::fabs(L[i])); sum += (double) L[i] * L[i]; } }
        const double rms = std::sqrt(sum / (blocks * 128)); if (bad || pk > 1.25 || rms < 0.0008) ++fail; std::printf("scene %d  peak %.3f  rms %.4f%s\n", sc, pk, rms, bad ? "  NAN" : ""); }
    std::printf(fail ? "FAIL\n" : "ok\n"); return fail; }
