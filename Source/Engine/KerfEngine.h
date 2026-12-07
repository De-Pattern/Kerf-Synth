// kerf engine. A line-for-line port of ui/core.js and ui/engine.js: the same waves, voices, putty, resonator, effects and sequencer.
// Plain C++17, no framework. process() does not allocate, lock or log.
#pragma once
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <memory>
#include <vector>

namespace kerf {
constexpr double TAU = 6.283185307179586;
constexpr int WN = 512, MAXV = 8, CTRL = 16, GX = 28, GY = 16, NB = 12, FN = 1024, HOP = 256;
inline double clampd(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
inline double ft(double x) { if (x > 3) return 1; if (x < -3) return -1; const double x2 = x * x; return x * (27 + x2) / (27 + 9 * x2); }

// ---------- what the surface sends ----------
struct Rz { float on = 0, amt = 0.5f, decay = 0.55f, tilt = 0.5f, waves = 0.25f, tube = 0.3f, lock = 0; };
struct Dly { float on = 0, mix = 0.35f, inp = 0, time = 0.32f, spread = 0.4f, fb = 0.45f, scatter = 0, band = 0, width = 0.3f; };
struct Cut { float on = 0, amount = 0.4f, size = 0.5f, chaos = 0.3f, mix = 0.9f; };
struct Plate { float on = 0, mix = 0.3f, pre = 0.01f, decay = 0.6f, damp = 0.35f, size = 0.5f, diff = 0.7f, mod = 0.3f, gate = 0; };
struct Params {
    float mode1 = 0, mode2 = 0, m1 = 31, m2 = 30, r2 = 1, mix2 = 0.3f, det = 0.3f, cut = 2400, grain = 0, form = 0, opac = 0, crush = 0, noise = 0, nFreq = 9000, nTrack = 0.5f;
    float warp = 0, blur = 0, holes = 0, fm = 0, ring = 0, mEnv = 0, mSpd = 3, atk = 0.004f, dec = 0.5f, rel = 0.5f, sus = 0.6f, envAmt = 0.5f, res = 0.15f, fmode = 0, f24 = 1, fdrive = 0, fpost = 0, track = 0.5f, pdx = 0.5f, pde = 0, pdd = 0;
    float orbRate = 1, orbLock = 0, orbRad = 0.5f, orbDepth = 0.12f, orbShape = 0, poly = 8, master = 1;
    Rz rz; Dly dly; Cut cutfx; Plate plate;
};
struct Seq { float run = 0, bpm = 110, div = 4, len = 16, inc = 1, dir = 1, jOn = 0, jShape = 0, xr = 0, an = 255, rosN = 0, rosLoop = 0, rosScr = 0, range = 24, base = 36, root = 0, mode = 2, gate = 0.5f;
    std::array<uint8_t, 64> steps {}, gates {}, mx {}; };

// ---------- the wave families ----------
struct Waves {
    std::array<std::array<uint8_t, 256>, 16> jena {};
    std::vector<float> tab[3];
    Waves() {
        for (int s = 0; s < 16; ++s) for (int p = 0; p < 256; ++p) { double v = 0;
            switch (s) { case 0: v = 128 + 127 * std::sin(TAU * p / 256); break; case 1: v = p < 128 ? p * 2 : 511 - p * 2; break; case 2: v = p; break; case 3: v = p < 128 ? 255 : 0; break;
                case 4: v = 255 * (std::pow(2.0, p / 32.0) - 1) / 255; break; case 5: v = 255 * (1 - std::pow(p / 127.5 - 1, 2)); break; case 6: v = 128 + 127 * std::sin(TAU * p / 128); break; case 7: v = 128 + 127 * std::sin(TAU * p * 3 / 256); break;
                case 8: v = 255 * std::sin(M_PI * p / 256); break; case 9: v = p ^ (p >> 1); break; case 10: { int r = 0; for (int b = 0; b < 8; ++b) if (p & (1 << b)) r |= 128 >> b; v = r; break; } case 11: v = (p * 3) & 255; break;
                case 12: v = (p * 5) & 255; break; case 13: v = p & 0xE0; break; case 14: v = 128 + 127 * std::sin(TAU * p / 256 + 2.2 * std::sin(TAU * p / 256)); break; default: v = ((p & (p >> 3)) << 2) & 255; }
            jena[(size_t) s][(size_t) p] = (uint8_t) std::max(0.0, std::min(255.0, std::floor(v + 0.5))); }
        for (int md : { 0, 2 }) { tab[md].assign((size_t) 512 * WN, 0.f); for (int m = 0; m < 512; ++m) { float* o = tab[md].data() + (size_t) m * WN; if (md) lbz(m, o); else mask(m, o); tidy(o); } }
    }
    static void tidy(float* o) { double dc = 0, pk = 0; for (int i = 0; i < WN; ++i) dc += o[i]; dc /= WN; for (int i = 0; i < WN; ++i) { o[i] = float(o[i] - dc); pk = std::max(pk, (double) std::fabs(o[i])); } const double g = pk > 1e-4 ? 1 / pk : 0; for (int i = 0; i < WN; ++i) o[i] = float(o[i] * g); }
    static void mask(int m, float* o) { const int h = (m >> 4) ^ 1, q = 15 - (m & 15);
        for (int i = 0; i < WN; ++i) { const int seg = i >> 5; int s = seg, t = i & 31; double amp = 1;
            if (h & 4) s &= ~1; if ((h & 2) && (seg & 2)) t = 31 - t;
            double x = double(s * 32 + t) / WN; if (h & 16) { x = std::fmod(x * 2, 1.0); if (seg >= 8) amp = 0.5; }
            double v = std::sin(TAU * x) * amp; if ((h & 1) && (seg & 1)) v = -v; if ((h & 8) && (seg & 3) == 3) v = 0;
            if (q) { const int mag = int(std::floor(std::fabs(v) * 127 + 0.5)) & ~(q << 3) & 127; v = (v < 0 ? -mag : mag) / 127.0; }
            o[i] = (float) v; } }
    void lbz(int m, float* o) const { const auto& T = jena[(size_t) (m >> 5)]; const int x = m & 31, xr = (x & 7) << 5, an = (0xFF << (((x >> 3) & 3) * 2)) & 0xFF;
        for (int i = 0; i < WN; ++i) o[i] = float((((T[(size_t) (i >> 1)] ^ xr) & an) - 128) / 128.0); }
    static double pd(int s, double a, double p) { double f = p, w, r;
        switch (s) {
            case 0: { const double d = 0.5 - a * 0.49; f = p < d ? p * 0.5 / d : 0.5 + (p - d) * 0.5 / (1 - d); break; }
            case 1: { const double k = 1 - a * 0.97, h = p < 0.5 ? 0 : 0.5, p2 = (p - h) * 2; f = h + std::min(p2 / k, 1.0) * 0.5; break; }
            case 2: f = std::min(p / (1 - a * 0.95), 1.0); break;
            case 3: { const double d = 1 - a * 0.5; f = p < d ? p / d : 1 + (p - d) / (1 - d); break; }
            case 4: { const double d = 0.5 - a * 0.45, q = std::min(p / (1 - a * 0.5), 1.0); f = q < d ? q * 0.5 / d : 0.5 + (q - d) * 0.5 / (1 - d); break; }
            case 5: r = 1 + a * 15; w = 1 - p; return 1 - w * (1 + std::cos(TAU * p * r));
            case 6: r = 1 + a * 15; w = 1 - std::fabs(2 * p - 1); return w * std::sin(TAU * p * r);
            default: r = 1 + a * 15; w = std::min(1.0, 2 * (1 - p)); return w * std::sin(TAU * p * r);
        } return -std::cos(TAU * f); }
    // the phase warp alone, for the five lines that keep the phase running forward
    static double pdp(int s, double a, double p) { double f;
        switch (s) {
            case 0: { const double d = 0.5 - a * 0.49; f = p < d ? p * 0.5 / d : 0.5 + (p - d) * 0.5 / (1 - d); break; }
            case 1: { const double k = 1 - a * 0.97, hh = p < 0.5 ? 0 : 0.5, p2 = (p - hh) * 2; f = hh + std::min(p2 / k, 1.0) * 0.5; break; }
            case 2: f = std::min(p / (1 - a * 0.95), 1.0); break;
            case 3: { const double d = 1 - a * 0.5; f = p < d ? p / d : 1 + (p - d) / (1 - d); break; }
            default: { const double d = 0.5 - a * 0.45, q = std::min(p / (1 - a * 0.5), 1.0); f = q < d ? q * 0.5 / d : 0.5 + (q - d) * 0.5 / (1 - d); }
        } return f; }
    // the Bore dial: x picks a place along the five lines (neighbours cross-fade), d is how far the phase is bent
    static double cz(double x, double d, double p) { const double z = x * 4; const int i = z >= 4 ? 3 : (int) z; const double fr = z - i, a = pdp(i, d, p); const double f = fr > 0.001 ? a + (pdp(i + 1, d, p) - a) * fr : a; return f - std::floor(f); }
    double osc(int md, double m, double p) const { m = m < 0 ? 0 : m > 510.999 ? 510.999 : m; const int mi = (int) m; const double fr = m - mi;
        if (md == 1) return pd(mi >> 6, ((mi & 63) + fr) / 64, p);
        const float* t = tab[md].data(); const double x = p * WN; const int i = (int) x; const size_t a = (size_t) mi * WN, b = a + WN;
        if (md == 2) { const double v = t[a + (size_t) (i & 511)]; return fr > 0.001 ? v + fr * (t[b + (size_t) (i & 511)] - v) : v; }
        const double f = x - i; const size_t i0 = (size_t) (i & 511), i1 = (size_t) ((i + 1) & 511); const double v0 = t[a + i0] + f * (t[a + i1] - t[a + i0]); if (fr < 0.001) return v0;
        return v0 + fr * (t[b + i0] + f * (t[b + i1] - t[b + i0]) - v0); }
};
inline const Waves& waves() { static const Waves w; return w; }

struct Rng { uint32_t s = 0x9E3779B9u; double next() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s >> 8) * (1.0 / 16777216.0); } };

struct SVF { double a = 0, b = 0, k = 1, a1 = 1, a2 = 0, a3 = 0, lp = 0, bp = 0, hp = 0;
    void set(double f, double q, double sr) { f = clampd(f, 16, sr * 0.45); const double g = std::tan(M_PI * f / sr); k = 1 / q; a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
    double tick(double x) { const double v3 = x - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b; lp = v2; bp = v1; hp = x - k * v1 - v2; return v2; }
    double out(int md) const { return md == 0 ? lp : md == 1 ? bp * k * 0.7 : md == 2 ? hp : lp + hp; } };

// the drive: a pentode pushed past its grid (see ui/engine.js)
inline double pent(double x, double d) { const double g = 1 + d * d * 28, u = x * g * 2.2; const double y = u > 0 ? u / (1 + 0.85 * u) : ft(u * 0.75) * 1.25; return y * 0.42 / std::sqrt(g); }
// a four-stage ladder in the diode style, feedback solved without a delay; low, band and high outputs, two or four stages deep
struct Diode { double s1 = 0, s2 = 0, s3 = 0, s4 = 0, G = 0.1, k = 0;
    void set(double f, double res, double sr) { const double g = std::tan(M_PI * clampd(f, 16, sr * 0.45) / sr); G = g / (1 + g); k = res * res * 3.85; }
    double tick(double x, int md, bool deep) { const double hh = 1 - G, S = hh * (G * G * G * s1 + G * G * s2 + G * s3 + s4); double u = (x * (1 + k * 0.45) - k * S) / (1 + k * G * G * G * G); u = u >= 0 ? ft(u) : ft(u * 1.35) / 1.35;
        double v = (u - s1) * G; const double y1 = v + s1; s1 = y1 + v; v = (y1 - s2) * G; const double y2 = v + s2; s2 = y2 + v; v = (y2 - s3) * G; const double y3 = v + s3; s3 = y3 + v; v = (y3 - s4) * G; const double y4 = v + s4; s4 = y4 + v;
        return md == 0 ? (deep ? y4 : y2) : md == 1 ? (deep ? (y2 - 2 * y3 + y4) * 8 : (y1 - y2) * 4) / (1 + k * 0.55) : (deep ? u - 4 * y1 + 6 * y2 - 4 * y3 + y4 : u - 2 * y1 + y2) / (1 + k * 0.25); } };

// the ground the orbit rides: the two waves crossed, minus whatever has just been carved out
struct Terrain { std::array<float, GX> w1 {}; std::array<float, GY> w2 {}; std::array<float, GX * GY> dent {}; double ox = 0.5, oy = 0.5, oh = 0;
    double height(double x, double y) const { const double gx = clampd(x * GX, 0, GX - 1.001), gy = clampd(y * GY, 0, GY - 1.001); const int i = (int) gx, j = (int) gy; return 0.5 * (w1[(size_t) i] + w2[(size_t) j]) - 1.6 * dent[(size_t) (j * GX + i)]; } };

struct Voice {
    bool on = false, gate = false; int n = 60, id = -1, st = 0; double f = 261, fT = 261, v = 1, p1 = 0, p2 = 0, p3 = 0, env = 0, fe = 0, me = 0, age = 0, nz = 0, nph = 0, gT = 0, gE = 0, gK = 0.999, flp = 0.3, lph = 0, oh = 0, cut = 1000, m1 = 31, m2 = 31, acc = 0; Diode flt;
    void start(int note, double vel, int ident, const Params&, bool) { fT = 440 * std::pow(2.0, (note - 69) / 12.0); f = fT;
        n = note; v = vel; id = ident; gate = true; st = 0; fe = 0; me = 1; age = 0; if (! on) { env = 0; p1 = 0; p2 = 0.25; p3 = 0; lph = 0; gT = 0; } on = true; }
    void ctrl(const Params& P, double mod, double dt, double sr) { const bool g = gate;
        if (st == 0) { env += dt / std::max(0.0004, (double) P.atk); if (env >= 1) { env = 1; st = 1; } }
        else { const double tgt = g ? P.sus : 0, tc = g ? P.dec : P.rel; env += (tgt - env) * (1 - std::exp(-dt / std::max(0.004, tc * 0.35))); }
        if (! g) { if (st == 0) st = 1; if (env < 0.0004) { on = false; env = 0; } }
        fe = st == 0 ? env : fe + ((g ? P.sus * 0.6 : 0) - fe) * (1 - std::exp(-dt / std::max(0.004, P.dec * 0.3)));
        me *= std::exp(-dt * P.mSpd); age += dt;
        m1 = clampd(P.m1 + P.mEnv * me + mod * P.orbDepth * 128 + acc, 0, 510.99); m2 = clampd(P.m2 - P.mEnv * 0.5 * me - mod * P.orbDepth * 96 + acc * 0.5, 0, 510.99);
        const double oct = std::log2(f / 261.6) * P.track + P.envAmt * 6 * fe * (0.4 + 0.6 * v) + mod * P.orbDepth * 0.5;
        cut = clampd(P.cut * std::pow(2.0, oct), 30, 18000); flt.set(cut, P.res, sr); }
    double tick(const Params& P, const Waves& W, Rng& rng, double sr, Terrain& E) { const double d = P.det * 0.006, inc1 = f * (1 - d) / sr, inc2 = f * P.r2 * (1 + d) / sr; double s = 0, a1 = m1, a2 = m2, pm = 0; const int md1 = (int) P.mode1, md2 = (int) P.mode2;
        if (P.orbLock > 0) { // the orbit turns in step with the note, so the terrain itself is read as sound
            lph += inc1 * P.orbLock; if (lph >= 4096) lph -= 4096; const double a = TAU * lph, rr = P.orbRad * 0.46; const int os = (int) P.orbShape, kk = os == 1 ? 2 : os == 2 ? 3 : 1; const double sp = os == 3 ? 0.5 + 0.5 * std::cos(a * 0.21) : 1;
            const double ox = 0.5 + rr * std::cos(a) * sp, oy = 0.5 + rr * std::sin(a * kk + (kk > 1 ? 0.6 : 0)) * sp; oh += (E.height(ox, oy) - oh) * 0.6; const double md = oh * P.orbDepth;
            a1 = clampd(a1 + md * 128, 0, 510.99); a2 = clampd(a2 - md * 96, 0, 510.99); pm = md * 0.12; E.ox = ox; E.oy = oy; E.oh = oh; }
        const double pdd = clampd(P.pdd + (P.pde >= 0 ? P.pde * fe : -P.pde * (1 - fe)), 0, 1), fmI = P.fm * 0.3 * std::min(1.0, 520 / f); double fs = 1, fl = 0;
        if (P.form > 0.001) { const double deep = clampd((P.form - 0.7) / 0.3, 0, 1); flp += (6.5 + 2.5 * std::sin(age * 1.9)) / sr; if (flp >= 1) flp -= 1; fl = deep * (0.5 - 0.5 * std::cos(TAU * flp)); fs = std::pow(2.0, P.form * 2 + fl * 0.12); }
        for (int k = 0; k < 2; ++k) { p1 += inc1 * 0.5; if (p1 >= 1) p1 -= 1; p2 += inc2 * 0.5; if (p2 >= 1) p2 -= 1;
            double ph = p1 + pm + fmI * std::sin(TAU * 2 * p1); ph -= std::floor(ph); double q2 = p2, w1 = 1, w2 = 1;
            if (fs > 1.001) { double t = ph * ph; w1 = 1 - t * t; ph *= fs; ph -= std::floor(ph); t = q2 * q2; w2 = 1 - t * t; q2 *= fs; q2 -= std::floor(q2); }
            if (pdd > 0.001) { ph = Waves::cz(P.pdx, pdd, ph); q2 = Waves::cz(P.pdx, pdd * 0.6, q2); }
            const double base = W.osc(md1, a1, ph) * w1 * (1 - P.mix2) + W.osc(md2, a2, q2) * w2 * P.mix2;
            if (P.ring > 0.001) { p3 += inc1 * 1.25; if (p3 >= 1) p3 -= 1; s += base * (1 - P.ring + P.ring * 1.5 * std::sin(TAU * p3)); } else s += base; }
        s *= 0.5 * (1 - fl * 0.55);
        if (P.noise > 0.001) { nph += P.nFreq * (1 + (n - 60) * P.nTrack * 0.02) / sr; if (nph >= 1) { nph -= 1; nz = rng.next() * 2 - 1; } s += nz * P.noise; }
        if (P.grain > 0.005) { const double g = P.grain; if (--gT <= 0) { const double rate = 1.5 * std::pow(45.0, g), jit = 1.5 - 1.1 * g; gT = sr / rate * (1 - jit * 0.5 + jit * rng.next()); gE = 1; gK = std::exp(-1 / (sr / rate * (0.28 - 0.12 * g))); p1 = rng.next() * 0.5; p2 = rng.next(); }
            const double dp = std::min(1.0, std::sqrt(g) * 1.6); s *= 1 - dp + dp * gE * 1.9; gE *= gK; }
        const bool post = P.fpost > 0.5f; if (P.fdrive > 0.001 && ! post) s = pent(s, P.fdrive);
        double y = flt.tick(s, (int) P.fmode, P.f24 > 0.5f); if (P.fdrive > 0.001 && post) y = pent(y, P.fdrive);
        return ft(y * 1.2) * env * env * (0.35 + 0.65 * v); }
};

inline void fft(double* re, double* im, int n) { for (int i = 1, j = 0; i < n; ++i) { int b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { std::swap(re[i], re[j]); std::swap(im[i], im[j]); } }
    for (int len = 2; len <= n; len <<= 1) { const double a = -TAU / len, wr = std::cos(a), wi = std::sin(a); for (int i = 0; i < n; i += len) { double cr = 1, ci = 0; for (int k = 0; k < len / 2; ++k) { const int x = i + k, y = x + len / 2; const double tr = re[y] * cr - im[y] * ci, ti = re[y] * ci + im[y] * cr; re[y] = re[x] - tr; im[y] = im[x] - ti; re[x] += tr; im[x] += ti; const double t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }

struct Putty { static constexpr int H = FN / 2 + 1;
    std::array<float, FN> inb {}, win {}; std::array<float, FN * 2> out {}; std::array<double, FN> re {}, im {}; std::array<float, H> mag {}, frq {}, lastPh {}, sum {}, om {}, of {}, hold {}, pk {}; int w = 0, r = 0, c = 0; double amt = 0;
    Putty() { for (int i = 0; i < FN; ++i) win[(size_t) i] = float(0.5 - 0.5 * std::cos(TAU * i / FN)); }
    void frame(const Params& P) { const double ex = TAU * HOP / FN;
        for (int i = 0; i < FN; ++i) { re[(size_t) i] = inb[(size_t) ((w + i) % FN)] * win[(size_t) i]; im[(size_t) i] = 0; } fft(re.data(), im.data(), FN);
        for (int k = 0; k < H; ++k) { const double m = std::hypot(re[(size_t) k], im[(size_t) k]), ph = std::atan2(im[(size_t) k], re[(size_t) k]); double d = ph - lastPh[(size_t) k] - k * ex; lastPh[(size_t) k] = (float) ph; d -= TAU * std::floor(d / TAU + 0.5); mag[(size_t) k] = (float) m; frq[(size_t) k] = float(k + d / ex); }
        if (P.opac > 0.001) { // opacity: the partials are picked out, rounded and pressed toward one level; everything between them fades
            const double o = P.opac, fade = (1 - o) * (1 - o); double top = 1e-9; for (int k = 2; k < H - 2; ++k) if (mag[(size_t) k] > top) top = mag[(size_t) k]; const double ref = top * 0.5, e = 1 - 0.65 * o;
            for (int k = 0; k < H; ++k) pk[(size_t) k] = (float) fade;
            for (int k = 2; k < H - 2; ++k) { const size_t K = (size_t) k; if (mag[K] > mag[K - 1] && mag[K] >= mag[K + 1] && mag[K] > mag[K - 2] && mag[K] >= mag[K + 2] && mag[K] > top * 0.003) { const float c = float(std::pow(mag[K] / ref, e) * ref / mag[K]); pk[K] = c; if (pk[K - 1] < c * 0.7f) pk[K - 1] = c * 0.7f; if (pk[K + 1] < c * 0.7f) pk[K + 1] = c * 0.7f; } }
            for (int k = 0; k < H; ++k) mag[(size_t) k] *= pk[(size_t) k]; }
        const double s = std::pow(2.0, P.warp * 0.75), dec = P.blur > 0.001 ? std::pow((double) P.blur, 0.35) * 0.985 + (P.blur > 0.97 ? 0.015 : 0) : 0; const int pm = ((((int) P.m1) >> 2) & 31) | 1;
        om.fill(0); of.fill(0);
        for (int k = 1; k < H; ++k) { const int j = (int) std::floor(k * s + P.warp * P.warp * 12 * std::sin(k * 0.05) + 0.5); if (j > 0 && j < H && mag[(size_t) k] > om[(size_t) j]) { om[(size_t) j] = mag[(size_t) k]; of[(size_t) j] = float(frq[(size_t) k] * s); } }
        for (int k = 0; k < H; ++k) { const size_t K = (size_t) k; double m = om[K]; const double h = hold[K] * dec; if (h > m) m = h; else hold[K] = (float) m; if (h > om[K]) hold[K] = (float) h; if (of[K] == 0) of[K] = (float) k;
            if (P.holes > 0.001 && ((k >> 1) & pm) == 0) m *= 1 - P.holes;
            sum[K] += float(of[K] * ex); if (sum[K] > 1e4f) sum[K] -= float(TAU * 1591); re[K] = m * std::cos((double) sum[K]); im[K] = -m * std::sin((double) sum[K]); }
        for (int k = 1; k < FN / 2; ++k) { re[(size_t) (FN - k)] = re[(size_t) k]; im[(size_t) (FN - k)] = -im[(size_t) k]; }
        fft(re.data(), im.data(), FN); const double g = 1 / (FN * 1.5);
        for (int i = 0; i < FN; ++i) out[(size_t) ((r + i) % (FN * 2))] += float(re[(size_t) i] * win[(size_t) i] * g); }
    double tick(double x, const Params& P) { const double want = (std::fabs(P.warp) > 0.01 || P.blur > 0.01 || P.holes > 0.01 || P.opac > 0.01) ? 1 : 0; amt += (want - amt) * 0.0004; if (amt < 0.0005 && want == 0) return x;
        inb[(size_t) w] = (float) x; w = (w + 1) % FN; const double y = out[(size_t) r]; out[(size_t) r] = 0; r = (r + 1) % (FN * 2);
        if (++c >= HOP) { c = 0; frame(P); } return x * (1 - amt) + y * amt; }
};

inline const int* scale(int mode, int& len) { static const int S[8][12] = { { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 }, { 0, 2, 4, 5, 7, 9, 11 }, { 0, 2, 3, 5, 7, 8, 10 }, { 0, 2, 3, 5, 7, 9, 10 }, { 0, 1, 3, 5, 7, 8, 10 }, { 0, 2, 4, 7, 9 }, { 0, 3, 5, 7, 10 }, { 0, 2, 4, 6, 8, 10 } };
    static const int L[8] = { 12, 7, 7, 7, 7, 5, 5, 6 }; mode = mode < 0 || mode > 7 ? 0 : mode; len = L[mode]; return S[mode]; }

struct Reson { static constexpr int N = 4096;
    SVF f[NB]; std::array<float, NB> env {}, g {}, lf {}, cur {}; std::array<float, N> buf {}; double s[4] {}, fb = 0, td = 200, eIn = 0, eOut = 0, mk = 1, l = 0, r = 0, mx = 1e-4; int w = 0, cc = 0;
    Reson() { Rng q; for (int i = 0; i < NB; ++i) { lf[(size_t) i] = (float) q.next(); cur[(size_t) i] = 200; } }
    void ctrl(const Rz& q, double f0, const Seq& S, double sr) { static const double HARM[NB] = { 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16 };
        const double tau = 0.03 * std::pow(40.0, (double) q.decay); double m = 1e-5; for (int i = 0; i < NB; ++i) if (env[(size_t) i] > m) m = env[(size_t) i]; mx = m;
        int sl; const int* sc = scale((int) S.mode, sl); const int st = (sl + 3) / 4, root = 36 + (int) S.root, lock = (int) q.lock;
        for (int i = 0; i < NB; ++i) { const size_t I = (size_t) i; double fq; if (lock == 2) fq = 110 * std::pow(2.0, i * 0.42); else if (lock == 1 && sl < 12) { const int d = i * st; fq = 440 * std::pow(2.0, (root + (d / sl) * 12 + sc[d % sl] - 69) / 12.0); } else fq = f0 * HARM[i];
            while (fq > 9000) fq *= 0.5; while (fq < 40) fq *= 2; cur[I] += float((fq - cur[I]) * 0.35); f[i].set(cur[I], clampd(M_PI * cur[I] * tau, 2, 500), sr);
            lf[I] += float((0.07 + i * 0.023) * 32 / sr * (0.5 + q.waves * 3)); if (lf[I] > 1) lf[I] -= 1;
            const double tilt = std::pow(2.0, (q.tilt - 0.5) * 4 * (i - 5.5) / 5.5), wav = 1 - q.waves * (0.5 + 0.5 * std::sin(TAU * lf[I])), dyn = 0.35 + 0.65 * std::pow(env[I] / m, 0.7);
            g[I] = float(tilt * wav * dyn); }
        td += (clampd(sr / (lock == 2 ? 110 : f0), 8, N - 4) - td) * 0.3; }
    void tick(double L, double R, const Rz& q, double f0, const Seq& S, double sr) { if (cc-- <= 0) { cc = 31; ctrl(q, f0, S, sr); }
        const double dry = (L + R) * 0.5, x = dry + fb; double sl = 0, srr = 0;
        for (int i = 0; i < NB; ++i) { const size_t I = (size_t) i; f[i].tick(x); const double y = f[i].bp * f[i].k * g[I], a = y < 0 ? -y : y; env[I] += float((a - env[I]) * (a > env[I] ? 0.01 : 0.0004)); if (i & 1) { sl += y * 0.45; srr += y * 0.85; } else { sl += y * 0.85; srr += y * 0.45; } }
        buf[(size_t) w] = float((sl + srr) * 0.5); double p = w - td; if (p < 0) p += N; const int i0 = (int) p; const double fr = p - i0; double d = buf[(size_t) i0] + fr * (buf[(size_t) ((i0 + 1) % N)] - buf[(size_t) i0]); w = (w + 1) % N;
        for (int k = 0; k < 4; ++k) { s[k] += 0.35 * (d - s[k]); d = s[k]; } fb = ft(d * q.tube * 1.5) * 0.85;
        const double wm = (sl + srr) * 0.5; eIn += (dry * dry - eIn) * 0.0002; eOut += (wm * wm - eOut) * 0.0002;
        if (eIn > 2e-6 && eOut > 1e-9) mk += (clampd(std::sqrt(eIn / eOut), 0.3, 40) - mk) * 0.0006;
        const double m = q.amt, dg = std::cos(m * 1.5708), wg = std::sin(m * 1.5708) * mk; l = L * dg + ft(sl * wg * 0.7) / 0.7; r = R * dg + ft(srr * wg * 0.7) / 0.7; }
};

struct Line { std::vector<float> b; int i = 0, m = 0; void size(int n) { int p = 64; while (p < n) p <<= 1; b.assign((size_t) p, 0.f); m = p - 1; i = 0; }
    float rd(int off) const { return b[(size_t) ((i - off) & m)]; }
    double ap(double x, double g, int len) { const double z = b[(size_t) ((i - len) & m)], v = x - g * z; b[(size_t) i] = (float) v; i = (i + 1) & m; return z + g * v; }
    double dl(double x, int len) { const double z = b[(size_t) ((i - len) & m)]; b[(size_t) i] = (float) x; i = (i + 1) & m; return z; } };

struct Fx { static constexpr int M = 12000;
    double sr = 48000, l = 0, r = 0, f0 = 220, fb = 0, bK = -9, bG = 1, dIn = 0, dOut = 0, dMk = 1.6; Rng rng;
    struct St { std::vector<float> buf; int w = 0, guard = 0; double ph = 0, held = 0, li = 0, lo = 0, t = 0.3, mul = 1, tm = 0; SVF bp; } st[3];
    std::vector<float> mL, mR; int cap = 0, cw = 0, cs = 0, fl = 0, cp = 0, left = 0, fade = 32; bool rev = false; double duck = 0;
    Line pre, iap[4], mA, dA1, aA, dA2, mB, dB1, aB, dB2; double gE = 0, gH = 0, gG = 1, bw = 0, dmA = 0, dmB = 0, oA = 0, oB = 0, mph = 0, k = 1;
    void prepare(double rate) { sr = rate; for (auto& s : st) s.buf.assign((size_t) M, 0.f); cap = int(sr * 2.6); mL.assign((size_t) cap, 0.f); mR.assign((size_t) cap, 0.f);
        const double kk = sr / 29761 * 1.6; auto D = [kk](Line& ln, int n) { ln.size(int(std::ceil(n * kk)) + 64); }; pre.size(int(sr * 0.26));
        const int ia[4] = { 142, 107, 379, 277 }; for (int i = 0; i < 4; ++i) D(iap[i], ia[i]); D(mA, 672); D(dA1, 4453); D(aA, 1800); D(dA2, 3720); D(mB, 908); D(dB1, 4217); D(aB, 2656); D(dB2, 3163); k = sr / 29761; }
    void dly(const Dly& q) { const double key = q.band * 10 + q.width; if (key != bK) { bK = key; const double Q = 0.6 * std::pow(10.0, (double) q.width); bG = std::pow(Q / 1.2, 0.45); const double fr[3] = { 250, 1000, 4000 }; for (int i = 0; i < 3; ++i) st[i].bp.set(fr[i] * std::pow(2.0, q.band * 2.0), Q, sr); }
        const double x = (l + r) * 0.5 * std::pow(10.0, q.inp / 20.0) + fb; double sum = 0, wl = 0, wr = 0;
        for (int i = 0; i < 3; ++i) { auto& s = st[i]; s.bp.tick(x); const double band = s.bp.bp * s.bp.k * bG;
            if (q.scatter > 0.01) { if ((s.tm -= 1 / sr) <= 0) { s.tm = 0.08 + rng.next() * 0.5; static const double MU[5] = { 0.5, 0.75, 1.5, 2, 1 }; s.mul = rng.next() < q.scatter ? MU[(int) (rng.next() * 5) % 5] : 1; } } else s.mul = 1;
            const double tgt = clampd(q.time * (1 + q.spread * (i == 1 ? 0.33 : i == 2 ? 0.77 : 0)) * s.mul, 0.02, 1.6); s.t += (tgt - s.t) * 0.0006;
            const double fs = M / s.t, a = 1 - std::exp(-TAU * std::min(0.42 * fs, 15000.0) / sr), bits = std::pow(2.0, clampd(13 - s.t * 5, 7, 12));
            s.li += (band - s.li) * a; s.ph += fs / sr; int guard = 0;
            while (s.ph >= 1 && guard++ < 16) { s.ph -= 1; s.held = s.buf[(size_t) s.w]; s.buf[(size_t) s.w] = float(std::floor(s.li * bits + 0.5) / bits); s.w = (s.w + 1) % M; } if (s.ph > 1) s.ph = 0;
            s.lo += (s.held - s.lo) * a; sum += s.lo; wl += s.lo * (i == 0 ? 1 : i == 1 ? 0.6 : 0.15); wr += s.lo * (i == 2 ? 1 : i == 1 ? 0.6 : 0.15); }
        fb = ft(sum * q.fb * 0.62);
        const double dm = (l + r) * 0.5, wm = (wl + wr) * 0.5; dIn += (dm * dm - dIn) * 0.00004; dOut += (wm * wm - dOut) * 0.00004; if (dIn > 2e-6 && dOut > 1e-9) dMk += (clampd(std::sqrt(dIn / dOut), 0.6, 8) - dMk) * 0.0002;
        const double m = q.mix, dg = std::cos(m * 1.5708), wg = std::sin(m * 1.5708) * dMk; l = l * dg + ft(wl * wg * 0.7) / 0.7; r = r * dg + ft(wr * wg * 0.7) / 0.7; }
    void cutNow(const Cut& q) { const double ch = q.chaos, size = 0.008 * std::pow(40.0, (double) q.size) * (1 + (rng.next() - 0.5) * ch); fl = std::max(32, int(size * sr));
        const int reach = std::min(cap - fl - 8, int((0.1 + ch * 1.8) * sr)), back = fl + int(rng.next() * std::max(0, reach - fl));
        cs = cw - back; while (cs < 0) cs += cap; rev = rng.next() < ch * 0.6; cp = 0; left = fl * (1 + int(rng.next() * (1 + ch * 9))); fade = std::min(fl >> 1, 24 + int((1 - ch) * 0.3 * fl)); }
    void cut(const Cut& q) { mL[(size_t) cw] = (float) l; mR[(size_t) cw] = (float) r; cw = (cw + 1) % cap;
        if (left <= 0 && rng.next() < q.amount * q.amount * 14 / sr) cutNow(q);
        const double tgt = left > 0 ? q.mix : 0; duck += (tgt - duck) * 0.02;
        if (left > 0) { const int p = rev ? fl - 1 - cp : cp, idx = (cs + p) % cap; const double e = std::min({ 1.0, double(cp + 1) / fade, double(fl - cp) / fade });
            l = l * (1 - duck) + mL[(size_t) idx] * e * (0.5 + 0.5 * q.mix); r = r * (1 - duck) + mR[(size_t) idx] * e * (0.5 + 0.5 * q.mix); if (++cp >= fl) cp = 0; left--; }
        else if (duck > 1e-4) { l *= 1 - duck; r *= 1 - duck; } }
    void plate(const Plate& q) { const double sz = (0.35 + q.size * 1.25) * k; auto L = [sz](double n) { return std::max(1, int(n * sz)); };
        const double dec = 0.15 + q.decay * 0.84, dmp = q.damp * 0.85, id1 = 0.75 * q.diff / 0.7, id2 = 0.625 * q.diff / 0.7, dd1 = std::min(0.72, (double) q.diff), dd2 = clampd(dec + 0.15, 0.25, 0.5);
        const double din = (l + r) * 0.5, ad = din < 0 ? -din : din; gE += (ad - gE) * (ad > gE ? 0.05 : 0.002);
        if (q.gate > 0.01) { if (gE > 0.004 + q.gate * 0.05) gH = (0.03 + (1 - q.gate) * 0.5) * sr; const double open = gH > 0 ? 1 : 0; if (gH > 0) gH--; gG += (open - gG) * (open > 0 ? 0.02 : 0.0012 + q.gate * 0.004); } else gG = 1;
        double x = pre.dl(din, std::max(1, int(q.pre * sr))); bw += (x - bw) * 0.9; x = bw;
        x = iap[0].ap(x, id1, L(142)); x = iap[1].ap(x, id1, L(107)); x = iap[2].ap(x, id2, L(379)); x = iap[3].ap(x, id2, L(277));
        mph += (0.3 + q.mod * 1.5) / sr; if (mph > 1) mph -= 1; const double ex = q.mod * 16 * sz * std::sin(TAU * mph), ex2 = q.mod * 16 * sz * std::cos(TAU * mph);
        double a = mA.ap(x + dec * oB, -dd1, int(L(672) + ex)); a = dA1.dl(a, L(4453)); dmA += (a - dmA) * (1 - dmp); a = aA.ap(dmA * dec, dd2, L(1800)); const double nA = dA2.dl(a, L(3720));
        double b = mB.ap(x + dec * oA, -dd1, int(L(908) + ex2)); b = dB1.dl(b, L(4217)); dmB += (b - dmB) * (1 - dmp); b = aB.ap(dmB * dec, dd2, L(2656)); const double nB = dB2.dl(b, L(3163));
        oA = ft(nA); oB = ft(nB);
        const double yl = 0.6 * (dB1.rd(L(266)) + dB1.rd(L(2974)) - aB.rd(L(1913)) + dB2.rd(L(1996)) - dA1.rd(L(1990)) - aA.rd(L(187)) - dA2.rd(L(1066)));
        const double yr = 0.6 * (dA1.rd(L(353)) + dA1.rd(L(3627)) - aA.rd(L(1228)) + dA2.rd(L(2673)) - dB1.rd(L(2111)) - aB.rd(L(335)) - dB2.rd(L(121)));
        const double m = q.mix, dg = std::cos(m * 1.5708), wg = std::sin(m * 1.5708) * 0.8 * gG; l = l * dg + yl * wg; r = r * dg + yr * wg; }
    void tick(double L, double R, const Params& p) { l = L; r = R; if (p.dly.on > 0.5f) dly(p.dly); if (p.cutfx.on > 0.5f) cut(p.cutfx); if (p.plate.on > 0.5f) plate(p.plate); }
};

// what the editor shows; written by the audio thread, read by the message thread, tearing is harmless
struct Viz { std::atomic<float> rms { 0 }, ox { 0.5f }, oy { 0.5f }, oh { 0 }; std::atomic<int> active { 0 }, step { -1 }, cnt { 0 }, note { -1 }, rzOn { 0 }; std::atomic<int> bus[5]; std::atomic<float> bands[NB];
    Viz() { for (auto& b : bus) b = 0; for (auto& b : bands) b = 0; } };

class Engine {
public:
    Viz viz;
    void prepare(double rate) { sr = rate; fx.prepare(rate); for (auto& v : voices) v = Voice(); putty = std::make_unique<Putty>(); res = std::make_unique<Reson>(); (void) waves(); }
    void noteOn(int n, float vel) { on(n, vel, n, 0); }
    void noteOff(int n) { off(n, n); }
    void panic() { for (auto& v : voices) { v.on = false; v.gate = false; v.env = 0; } }
    void setDent(const float* d) { std::memcpy(T.dent.data(), d, sizeof(float) * GX * GY); }
    void seqReset(const Seq& S) { cnt = 256 - (int) S.inc; }
    // one block: P and S are the current parameters, held by the caller
    void process(const Params& P, const Seq& S, float* L, float* R, int n) {
        const Waves& W = waves();
        if (P.mode1 != wM1 || P.mode2 != wM2 || P.m1 != wA || P.m2 != wB) { wM1 = P.mode1; wM2 = P.mode2; wA = P.m1; wB = P.m2; for (int i = 0; i < GX; ++i) T.w1[(size_t) i] = (float) W.osc((int) P.mode1, P.m1, (i + 0.5) / GX); for (int j = 0; j < GY; ++j) T.w2[(size_t) j] = (float) W.osc((int) P.mode2, P.m2, (j + 0.5) / GY); }
        const bool run = S.run > 0.5f; if (run && ! wasRun) { sT = 0; cnt = S.dir < 0 ? 0 : 256 - (int) S.inc; } if (! run && wasRun && sNote >= 0) { off(sNote, 1000); sNote = -1; } wasRun = run;
        spb = sr * 60 / clampd(S.bpm, 20, 400) / std::max(1.0, (double) S.div);
        for (int i = 0; i < n; ++i) {
            if (run) { if (sT <= 0) { sT += spb; seqStep(P, S); } sT--; if (sNote >= 0 && (sOff -= 1) <= 0) { off(sNote, 1000); sNote = -1; } }
            if (cc-- <= 0) { cc = CTRL - 1; const double dt = CTRL / sr;
                const bool lock = P.orbLock > 0;
                if (! lock) { oph += dt * P.orbRate; if (oph > 1e6) oph -= 1e6; const double a = TAU * oph, rr = P.orbRad * 0.46; const int os = (int) P.orbShape, kk = os == 1 ? 2 : os == 2 ? 3 : 1; const double sp = os == 3 ? 0.5 + 0.5 * std::cos(a * 0.21) : 1;
                    T.ox = 0.5 + rr * std::cos(a) * sp; T.oy = 0.5 + rr * std::sin(a * kk + (kk > 1 ? 0.6 : 0)) * sp; T.oh += (T.height(T.ox, T.oy) - T.oh) * 0.5; }
                for (auto& v : voices) if (v.on) v.ctrl(P, lock ? 0 : T.oh, dt, sr); }
            double s = 0; int act = 0; for (auto& v : voices) if (v.on) { s += v.tick(P, W, rng, sr, T); ++act; } s *= 0.5;
            if (P.crush > 0.01) { crC += 1 / (1 + P.crush * P.crush * 60); if (crC >= 1) { crC -= 1; const double q = std::pow(2.0, 12 - P.crush * 9); crH = std::floor(s * q + 0.5) / q; } s = crH; }
            s = putty->tick(s, P);
            double l = s, r = s; if (ping > 0) { const double pg = (rng.next() * 2 - 1) * ping; l += pg; r += pg; ping *= 0.992; if (ping < 0.001) ping = 0; }
            if (P.rz.on > 0.5f) { res->tick(l, r, P.rz, f0, S, sr); l = res->l; r = res->r; }
            fx.f0 = f0; fx.tick(l, r, P); l = ft(fx.l * P.master * 1.4) / 1.4 * 1.2; r = ft(fx.r * P.master * 1.4) / 1.4 * 1.2;
            L[i] = (float) l; R[i] = (float) r; ms += l * l + r * r; mn = act; }
        mt += n; if (mt >= sr / 30) { viz.rms = (float) std::sqrt(ms / (2 * mt)); viz.active = mn; viz.ox = (float) T.ox; viz.oy = (float) T.oy; viz.oh = (float) T.oh; viz.step = run ? step : -1; viz.cnt = cnt; viz.note = note; viz.rzOn = P.rz.on > 0.5f;
            for (int b = 0; b < 5; ++b) viz.bus[b] = bus[b]; for (int b = 0; b < NB; ++b) viz.bands[b] = float(res->env[(size_t) b] / res->mx); mt = 0; ms = 0; }
    }
private:
    void on(int n, double vel, int id, double acc) { if (lastP == nullptr) return; const Params& P = *lastP; Voice* v = nullptr; for (auto& x : voices) if (x.on && x.id == id) { v = &x; break; }
        if (v == nullptr) { const int lim = (int) clampd(P.poly, 1, MAXV); if (lim == 1) v = &voices[0]; else { for (int i = 0; i < lim; ++i) if (! voices[(size_t) i].on) { v = &voices[(size_t) i]; break; }
                if (v == nullptr) { v = &voices[0]; for (int i = 1; i < lim; ++i) { auto& c = voices[(size_t) i]; if ((int) c.gate < (int) v->gate || (c.gate == v->gate && c.age > v->age)) v = &c; } } } }
        v->acc = acc; v->start(n, vel, id, P, P.poly <= 1 && v->gate); f0 = 440 * std::pow(2.0, (n - 69) / 12.0); }
    void off(int n, int id) { for (auto& v : voices) if (v.on && v.id == id && v.n == n) v.gate = false; }
    void seqStep(const Params& P, const Seq& S) { if (sNote >= 0) { off(sNote, 1000); sNote = -1; }
        const int inc = (int) S.inc; cnt = (cnt + (S.dir < 0 ? 256 - inc : inc)) & 255; const int len = (int) clampd(S.len, 1, 64), a = cnt % len; step = a;
        const int b0 = S.steps[(size_t) a], b1 = S.jOn > 0.5f ? waves().jena[(size_t) ((int) S.jShape & 15)][(size_t) b0] : b0, b2 = b1 ^ ((int) S.xr & 255), b3 = b2 & (int) S.an & 255; int b4 = b3;
        const int nn = (int) clampd(S.rosN, 0, 64); if (nn > 0) { int inb = b3; if (S.rosLoop > 0.5f) inb = reg[(size_t) (nn - 1)]; if (S.rosScr > 0 && rng.next() < S.rosScr * 0.5) inb ^= 1 << (int) (rng.next() * 8); b4 = reg[(size_t) (nn - 1)]; for (int i = 63; i > 0; --i) reg[(size_t) i] = reg[(size_t) (i - 1)]; reg[0] = (uint8_t) inb; }
        bus[0] = b0; bus[1] = b1; bus[2] = b2; bus[3] = b3; bus[4] = b4;
        auto pat = [&](int d) { for (int r = 0; r < 8; ++r) if (S.mx[(size_t) (r * 8 + d)] && ((b4 >> (7 - r)) & 1)) return true; return false; };
        bool gate = S.gates[(size_t) a] != 0 || pat(0); if (pat(1)) gate = false;
        int sl; const int* sc = scale((int) S.mode, sl); const int deg = (int) std::floor(b4 / 255.0 * S.range * sl / 12 + 0.5), nt = (int) S.base + (int) S.root + (deg / sl) * 12 + sc[deg % sl] + (pat(3) ? 12 : 0);
        if (pat(6)) ping = 1; if (pat(7) && P.cutfx.on > 0.5f) fx.cutNow(P.cutfx);
        if (gate) { on(nt, pat(2) ? 1 : 0.62, 1000, (pat(4) ? 32 : 0) + (pat(5) ? -24 : 0)); sNote = nt; sOff = S.gate >= 0.99f ? 1e9 : spb * S.gate; }
        note = gate ? nt : -1; }
public:
    void bind(const Params* p) { lastP = p; }
private:
    double sr = 48000; std::array<Voice, MAXV> voices; std::unique_ptr<Putty> putty; std::unique_ptr<Reson> res; Fx fx; Rng rng; const Params* lastP = nullptr;
    Terrain T; float wM1 = -1, wM2 = -1, wA = -1, wB = -1;
    double oph = 0, crH = 0, crC = 0, ms = 0, f0 = 220, ping = 0, sT = 0, sOff = 0, spb = 1e9; int cc = 0, mt = 0, mn = 0, cnt = 0, sNote = -1, step = -1, note = -1, bus[5] {}; bool wasRun = false; std::array<uint8_t, 64> reg {};
};
}
