#include "PluginProcessor.h"
#include "PluginEditor.h"

using namespace kerf;
static float num(const juce::var& v, float fallback = 0) {
    if (v.isBool()) return v ? 1.f : 0.f;
    if (v.isInt() || v.isInt64() || v.isDouble()) return float(double(v));
    return fallback;
}
namespace {
template <typename T> void fill(T& t, const juce::var& o, std::initializer_list<std::pair<const char*, float T::*>> fields) { for (auto& f : fields) { const auto v = o[f.first]; if (! v.isVoid()) t.*(f.second) = num(v, t.*(f.second)); } }
const char* const kToolNames[KerfProcessor::kTools] = { "carve", "pull", "pinch", "smear", "twist" };
juce::NormalisableRange<float> rangeFor(const ParamDef& d) {
    if (d.kind == kStep) return { d.mn, d.mx, 1.0f };
    if (d.kind == kLog) return { d.mn, d.mx,
        [](float a, float b, float t) { return a * std::pow(b / a, t); },
        [](float a, float b, float v) { return std::log(juce::jlimit(a, b, v) / a) / std::log(b / a); } };
    return { d.mn, d.mx };
}
}

int KerfProcessor::indexOf(const juce::String& id) { const auto* d = paramDefs(); for (int i = 0; i < kNumParams; ++i) if (id == d[i].id) return i; return -1; }

KerfProcessor::KerfProcessor() : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo(), true)) {
    const auto* d = paramDefs();
    for (int i = 0; i < kNumParams; ++i) { auto* p = new juce::AudioParameterFloat(juce::ParameterID { d[i].id, 1 }, d[i].name, rangeFor(d[i]), d[i].def); params[(size_t) i] = p; addParameter(p); }
    static const int st[16] = { 0, 96, 160, 96, 0, 200, 128, 64, 0, 96, 255, 160, 32, 128, 96, 220 };
    for (int i = 0; i < 64; ++i) { pendS.steps[(size_t) i] = (juce::uint8) st[i % 16]; pendS.gates[(size_t) i] = (i % 16 != 4 && i % 16 != 11); }
    liveS = pendS; motPend.reset(new Motion[kTools]); motLive.reset(new Motion[kTools]);
    for (auto& c : ccMap) c = -1; for (auto& c : ccPending) c = -1.0f; for (auto& t : toolOut) t = 0.0f;
    float v[kNumParams]; for (int i = 0; i < kNumParams; ++i) v[i] = d[i].def; buildParams(v, liveP); engine.bind(&liveP);
    startTimerHz(60);
}
KerfProcessor::~KerfProcessor() { stopTimer(); }

void KerfProcessor::prepareToPlay(double sampleRate, int) { rate = sampleRate; engine.prepare(sampleRate); engine.bind(&liveP); }
bool KerfProcessor::isBusesLayoutSupported(const BusesLayout& layouts) const { return layouts.getMainOutputChannelSet() == juce::AudioChannelSet::stereo(); }

void KerfProcessor::pushEvent(int type, int note, float v) {
    const auto scope = evFifo.write(1);
    if (scope.blockSize1 > 0) evBuf[scope.startIndex1] = { type, note, v }; else if (scope.blockSize2 > 0) evBuf[scope.startIndex2] = { type, note, v };
}

// v is in the parameter's own units. A move from the window is wrapped in a gesture, which the timer closes once the moving stops,
// so a host recording automation sees one touch for one drag.
void KerfProcessor::setParam(int i, float v, bool gesture) {
    if (i < 0 || i >= kNumParams) return; auto* p = params[(size_t) i];
    if (gesture) { if (! inGesture[i]) { p->beginChangeGesture(); inGesture[i] = true; } lastSet[i] = juce::Time::getMillisecondCounter(); }
    p->setValueNotifyingHost(p->convertTo0to1(juce::jlimit(p->range.start, p->range.end, v)));
}

// 60 times a second, on the message thread: MIDI controls that moved, and gestures that have gone quiet
void KerfProcessor::serviceControls() {
    const auto now = juce::Time::getMillisecondCounter();
    for (int i = 0; i < kNumParams; ++i) {
        const float c = ccPending[i].exchange(-1.0f);
        if (c >= 0) { auto* p = params[(size_t) i]; p->setValueNotifyingHost(p->convertTo0to1(p->convertFrom0to1(c))); }
        if (inGesture[i] && now - lastSet[i] > 400) { params[(size_t) i]->endChangeGesture(); inGesture[i] = false; }
    }
}

void KerfProcessor::applyS(const juce::var& S) {
    if (! S.isObject()) return;
    Seq s;
    fill<Seq>(s, S, { { "run", &Seq::run }, { "bpm", &Seq::bpm }, { "div", &Seq::div }, { "len", &Seq::len }, { "inc", &Seq::inc }, { "dir", &Seq::dir }, { "jOn", &Seq::jOn }, { "jShape", &Seq::jShape }, { "xor", &Seq::xr }, { "and", &Seq::an },
        { "rosN", &Seq::rosN }, { "rosLoop", &Seq::rosLoop }, { "rosScr", &Seq::rosScr }, { "range", &Seq::range }, { "base", &Seq::base }, { "root", &Seq::root }, { "mode", &Seq::mode }, { "gate", &Seq::gate } });
    auto bytes = [](const juce::var& a, std::array<juce::uint8, 64>& out) { if (auto* arr = a.getArray()) for (int i = 0; i < juce::jmin(64, arr->size()); ++i) out[(size_t) i] = (juce::uint8) juce::jlimit(0, 255, int(num(arr->getReference(i)))); };
    bytes(S["steps"], s.steps); bytes(S["gates"], s.gates); bytes(S["mx"], s.mx);
    { const juce::SpinLock::ScopedLockType l(pLock); pendS = s; pDirty = true; }
    { const juce::ScopedLock l(stateLock); lastS = S; }
}

// m is { len: milliseconds, pts: [[t, u, v], ...] }; anything else clears the tool's motion
void KerfProcessor::setMotion(int tool, const juce::var& m) {
    if (tool < 0 || tool >= kTools) return;
    Motion mo; juce::var kept;
    if (auto* a = m["pts"].getArray()) { const float len = num(m["len"]);
        if (len > 100 && a->size() > 3) { const int total = a->size(), stride = (total + kMaxPts - 1) / kMaxPts; juce::Array<juce::var> pts;
            for (int i = 0; i < total && mo.n < kMaxPts; i += stride) { const auto& p = a->getReference(i); if (auto* q = p.getArray(); q != nullptr && q->size() >= 3) {
                const float t = juce::jlimit(0.0f, len, num(q->getReference(0))), u = juce::jlimit(-1.0f, 1.0f, num(q->getReference(1))), w = juce::jlimit(-1.0f, 1.0f, num(q->getReference(2)));
                mo.pts[mo.n][0] = t; mo.pts[mo.n][1] = u; mo.pts[mo.n][2] = w; ++mo.n; pts.add(juce::Array<juce::var> { juce::roundToInt(t), std::round(u * 1000) / 1000.0, std::round(w * 1000) / 1000.0 }); } }
            if (mo.n > 3) { mo.len = len; auto* o = new juce::DynamicObject(); o->setProperty("len", juce::roundToInt(len)); o->setProperty("pts", pts); kept = juce::var(o); } else mo.n = 0; } }
    { const juce::SpinLock::ScopedLockType l(pLock); motPend[tool] = mo; motDirty[tool] = true; pDirty = true; }
    { const juce::ScopedLock l(stateLock); motionVar[tool] = kept; }
}

void KerfProcessor::handleUiMessage(const juce::var& m) {
    const juce::String type = m["type"].toString();
    if (type == "set") setParam(indexOf(m["id"].toString()), num(m["v"]), true);
    else if (type == "S") { applyS(m["S"]); if (num(m["reset"]) > 0.5f) pushEvent(evSeqReset); }
    else if (type == "on") pushEvent(evOn, int(num(m["n"])), num(m["v"], 0.8f));
    else if (type == "off") pushEvent(evOff, int(num(m["n"])));
    else if (type == "panic") pushEvent(evPanic);
    else if (type == "dent") { if (auto* a = m["d"].getArray()) { const juce::SpinLock::ScopedLockType l(pLock); for (int i = 0; i < juce::jmin((int) pendDent.size(), a->size()); ++i) pendDent[(size_t) i] = num(a->getReference(i)); dentDirty = true; pDirty = true; } }
    else if (type == "motion") setMotion(int(num(m["tool"], -1)), m);
    else if (type == "hold") { const int t = int(num(m["tool"], -1)); if (t >= 0 && t < kTools) { if (num(m["on"]) > 0.5f) motHold |= (1 << t); else motHold &= ~(1 << t); } }
    else if (type == "learn") learnTarget = indexOf(m["id"].toString());
    else if (type == "forget") { const int i = indexOf(m["id"].toString()); for (auto& c : ccMap) if (i < 0 || c.load() == i) c = -1; }
}

juce::var KerfProcessor::ccMapVar() { auto* o = new juce::DynamicObject(); const auto* d = paramDefs(); for (int c = 0; c < 128; ++c) { const int i = ccMap[c].load(); if (i >= 0 && i < kNumParams) o->setProperty(d[i].id, c); } return juce::var(o); }

juce::var KerfProcessor::fullState() {
    auto* o = new juce::DynamicObject(); auto* p = new juce::DynamicObject(); const auto* d = paramDefs();
    for (int i = 0; i < kNumParams; ++i) p->setProperty(d[i].id, value(i));
    o->setProperty("params", juce::var(p)); o->setProperty("cc", ccMapVar()); o->setProperty("scale", uiScale.load());
    const juce::ScopedLock l(stateLock); o->setProperty("S", lastS);
    auto* mo = new juce::DynamicObject(); for (int t = 0; t < kTools; ++t) if (motionVar[t].isObject()) mo->setProperty(kToolNames[t], motionVar[t]); o->setProperty("motion", juce::var(mo));
    return juce::var(o);
}

void KerfProcessor::processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) {
    juce::ScopedNoDenormals noDenormals;
    const int n = buffer.getNumSamples();
    if (pDirty.load()) { const juce::SpinLock::ScopedTryLockType l(pLock); if (l.isLocked()) { liveS = pendS; if (dentDirty) { engine.setDent(pendDent.data()); dentDirty = false; }
        for (int t = 0; t < kTools; ++t) if (motDirty[t]) { motLive[t] = motPend[t]; motPos[t] = 0; motDirty[t] = false; } pDirty = false; } }
    { const auto scope = evFifo.read(evFifo.getNumReady());
      auto run = [&](const Ev& e) { switch (e.type) { case evOn: engine.noteOn(e.note, e.v); break; case evOff: engine.noteOff(e.note); break; case evPanic: engine.panic(); break; case evSeqReset: engine.seqReset(liveS); break; default: break; } };
      for (int i = 0; i < scope.blockSize1; ++i) run(evBuf[scope.startIndex1 + i]);
      for (int i = 0; i < scope.blockSize2; ++i) run(evBuf[scope.startIndex2 + i]); }
    for (const auto meta : midi) { const auto msg = meta.getMessage();
        if (msg.isNoteOn()) engine.noteOn(msg.getNoteNumber(), msg.getFloatVelocity());
        else if (msg.isNoteOff()) engine.noteOff(msg.getNoteNumber());
        else if (msg.isAllNotesOff() || msg.isAllSoundOff()) engine.panic();
        else if (msg.isController() && msg.getControllerNumber() < 120) { const int cc = msg.getControllerNumber();
            const int target = learnTarget.exchange(-1);
            if (target >= 0) { for (auto& c : ccMap) if (c.load() == target) c = -1; ccMap[cc] = target; learned = target; }
            const int i = ccMap[cc].load(); if (i >= 0 && i < kNumParams) ccPending[i] = (float) msg.getControllerValue() / 127.0f; } }
    midi.clear();

    // the parameters, with any recorded motion laid over its tool, become the engine's numbers
    float v[kNumParams]; for (int i = 0; i < kNumParams; ++i) v[i] = params[(size_t) i]->get();
    int mask = 0; const int hold = motHold.load(); const double ms = 1000.0 * n / rate;
    for (int t = 0; t < kTools; ++t) { const Motion& m = motLive[t]; const int iu = pCarveU + t * 2;
        if (m.n > 3 && m.len > 0) { motPos[t] = std::fmod(motPos[t] + ms, (double) m.len);
            if (! (hold & (1 << t))) { const float tt = (float) motPos[t]; int i = 1; while (i < m.n - 1 && m.pts[i][0] < tt) ++i;
                const float* a = m.pts[i - 1]; const float* c = m.pts[i]; const float f = c[0] > a[0] ? juce::jlimit(0.0f, 1.0f, (tt - a[0]) / (c[0] - a[0])) : 0.0f;
                float u = a[1] + (c[1] - a[1]) * f, w = a[2] + (c[2] - a[2]) * f; const float tail = (tt / m.len - 0.88f) / 0.12f;   // the end of a take eases back to its start
                if (tail > 0) { u += (m.pts[0][1] - u) * tail; w += (m.pts[0][2] - w) * tail; }
                v[iu] = u; v[iu + 1] = w; mask |= (1 << t); } }
        toolOut[t * 2] = v[iu]; toolOut[t * 2 + 1] = v[iu + 1]; }
    motionMask = mask; buildParams(v, liveP);

    float* L = buffer.getWritePointer(0); float* R = buffer.getNumChannels() > 1 ? buffer.getWritePointer(1) : nullptr;
    float tmp[512];
    for (int pos = 0; pos < n; ) { const int c = juce::jmin(512, n - pos); engine.process(liveP, liveS, L + pos, R != nullptr ? R + pos : tmp, c); pos += c; }
    for (int ch = 2; ch < buffer.getNumChannels(); ++ch) buffer.clear(ch, 0, n);
}

// A patch in the window's own format { fi, G, RZ, FX, SEQ, MASTER, motion }: what presets hold, and what 0.1.0 saved with a project.
void KerfProcessor::loadSnapshot(const juce::var& d) {
    if (! d.isObject()) return; const auto G = d["G"]; float v[kNumParams]; const auto* def = paramDefs(); for (int i = 0; i < kNumParams; ++i) v[i] = def[i].def;
    v[pForm] = num(d["fi"]); v[pModeA] = G["mode1"].isVoid() ? 0 : num(G["mode1"]) + 1; v[pModeB] = G["mode2"].isVoid() ? 0 : num(G["mode2"]) + 1;
    for (int t = 0; t < kTools; ++t) { v[pCarveU + t * 2] = num(G[kToolNames[t]]["u"]); v[pCarveU + t * 2 + 1] = num(G[kToolNames[t]]["v"]); }
    const char* orbs[3] = { "strike", "bore", "drift" }; for (int o = 0; o < 3; ++o) { const auto q = G[orbs[o]]; if (q.isObject()) { v[pStrikeX + o * 3] = num(q["x"]); v[pStrikeX + o * 3 + 1] = num(q["y"]); v[pStrikeX + o * 3 + 2] = num(q["r"], v[pStrikeX + o * 3 + 2]); } }
    v[pOrbit] = num(G["shape"]); v[pPole] = num(G["pole"]); v[pSteep] = num(G["steep"]); v[pVolume] = num(d["MASTER"], 0.8f);
    { const auto& F = forms()[(int) juce::jlimit(0.0f, 7.0f, v[pForm])]; v[pFltCut] = num(G["fcut"], F.cut); v[pFltRes] = num(G["fres"], F.res); v[pFltDrive] = num(G["fdrive"]); v[pFltDepth] = num(G["fdepth"], juce::jmin(1.0f, F.envAmt / 1.6f)); v[pFltPost] = num(G["fpost"]); }
    auto group = [&](const juce::var& o, int first, int count) { for (int i = first; i < first + count; ++i) { const auto x = o[juce::String(def[i].id).fromFirstOccurrenceOf(".", false, false).toRawUTF8()]; if (! x.isVoid()) v[i] = num(x, v[i]); } };
    group(d["RZ"], pRzOn, 7); group(d["FX"]["dly"], pDlyOn, 9); group(d["FX"]["cut"], pCutOn, 5); group(d["FX"]["plate"], pPlOn, 9);
    for (int i = 0; i < kNumParams; ++i) setParam(i, v[i], false);
    applyS(d["SEQ"]); for (int t = 0; t < kTools; ++t) setMotion(t, d["motion"][kToolNames[t]]);
}

void KerfProcessor::getStateInformation(juce::MemoryBlock& destData) {
    auto root = fullState(); root.getDynamicObject()->setProperty("kerf", 2);
    const auto text = juce::JSON::toString(root, true); destData.append(text.toRawUTF8(), text.getNumBytesAsUTF8());
}
void KerfProcessor::setStateInformation(const void* data, int sizeInBytes) {
    const auto root = juce::JSON::parse(juce::String::fromUTF8(static_cast<const char*>(data), sizeInBytes));
    if (! root.isObject()) return;
    if (int(num(root["kerf"])) < 2) loadSnapshot(juce::JSON::parse(root["surface"].toString()));
    else {
        const auto* d = paramDefs(); const auto p = root["params"];
        for (int i = 0; i < kNumParams; ++i) { const auto x = p[d[i].id]; if (! x.isVoid()) setParam(i, num(x, d[i].def), false); }
        applyS(root["S"]); for (int t = 0; t < kTools; ++t) setMotion(t, root["motion"][kToolNames[t]]);
        for (auto& c : ccMap) c = -1;
        if (auto* cc = root["cc"].getDynamicObject()) for (auto& e : cc->getProperties()) { const int i = indexOf(e.name.toString()), c = int(num(e.value, -1)); if (i >= 0 && c >= 0 && c < 120) ccMap[c] = i; }
        const float sc = num(root["scale"], 0); if (sc >= 0.5f && sc <= 3.0f) uiScale = sc;
    }
    ++stateSerial;
}

juce::AudioProcessorEditor* KerfProcessor::createEditor() { return new KerfEditor(*this); }
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new KerfProcessor(); }
