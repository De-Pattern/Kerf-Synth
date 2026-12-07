// Runs the plugin's processor with no window: host automation, a taught MIDI control, recorded motion, and the state round trip.
#include "../Source/Plugin/PluginProcessor.h"
#include <iostream>
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter();
static int fails = 0;
static void check(bool ok, const juce::String& what) { std::cout << (ok ? "ok    " : "FAIL  ") << what << "\n"; if (! ok) ++fails; }
static double run(KerfProcessor& p, int blocks, juce::MidiBuffer* first = nullptr) { juce::AudioBuffer<float> b(2, 256); double sum = 0; juce::MidiBuffer none;
    for (int i = 0; i < blocks; ++i) { b.clear(); p.processBlock(b, i == 0 && first ? *first : none); none.clear(); for (int s = 0; s < 256; ++s) sum += b.getSample(0, s) * b.getSample(0, s); p.serviceControls(); }
    return std::sqrt(sum / (blocks * 256.0)); }
static juce::var msg(const juce::String& json) { return juce::JSON::parse(json); }
int main() {
    juce::ScopedJuceInitialiser_GUI init; std::unique_ptr<KerfProcessor> p(dynamic_cast<KerfProcessor*>(createPluginFilter()));
    p->setPlayConfigDetails(0, 2, 48000, 256); p->prepareToPlay(48000, 256);
    check(p->getParameters().size() == kerf::kNumParams, "56 host parameters");
    juce::MidiBuffer on; on.addEvent(juce::MidiMessage::noteOn(1, 48, 0.9f), 0); on.addEvent(juce::MidiMessage::noteOn(1, 55, 0.9f), 0);
    const double open = run(*p, 200, &on); check(open > 0.01, "sounds: rms " + juce::String(open, 4));
    // host automation: close the bore filter all the way
    auto* bore = p->getParameters()[kerf::pBoreY]; bore->setValueNotifyingHost(1.0f); const double closed = run(*p, 200);
    check(closed < open * 0.5, "automating bore cutoff closes the filter: rms " + juce::String(closed, 4)); bore->setValueNotifyingHost(0.5f);
    // MIDI learn: teach cc 74 to the plate's wet level, then move it
    p->handleUiMessage(msg(R"({"type":"learn","id":"plate.mix"})")); juce::MidiBuffer cc; cc.addEvent(juce::MidiMessage::controllerEvent(1, 74, 127), 0); run(*p, 30, &cc);
    check(p->learned.load() == kerf::pPlMix, "cc 74 was taught to plate.mix"); check(std::abs(p->value(kerf::pPlMix) - 1.0f) < 0.01f, "moving cc 74 moves it: " + juce::String(p->value(kerf::pPlMix), 3));
    juce::MidiBuffer cc2; cc2.addEvent(juce::MidiMessage::controllerEvent(1, 74, 0), 0); run(*p, 30, &cc2); check(p->value(kerf::pPlMix) < 0.01f, "and back down");
    // motion, with no window anywhere
    p->handleUiMessage(msg(R"({"type":"motion","tool":1,"len":1000,"pts":[[0,0,0],[250,0.8,0.5],[500,0.2,-0.6],[750,-0.7,0.3],[1000,0,0]]})"));
    float lo = 9, hi = -9; for (int i = 0; i < 60; ++i) { run(*p, 4); lo = std::min(lo, p->toolOut[2].load()); hi = std::max(hi, p->toolOut[2].load()); }
    check(p->motionMask.load() == 2 && hi > 0.6f && lo < -0.5f, "recorded motion moves pull with no window: " + juce::String(lo, 2) + " to " + juce::String(hi, 2));
    check(std::abs(p->value(kerf::pPullU)) < 1e-6f, "the parameter under the motion stays where it was");
    p->handleUiMessage(msg(R"({"type":"hold","tool":1,"on":1})")); run(*p, 4); check(p->motionMask.load() == 0, "holding the tool pauses its motion"); p->handleUiMessage(msg(R"({"type":"hold","tool":1,"on":0})"));
    // state round trip
    p->handleUiMessage(msg(R"({"type":"set","id":"form","v":5})")); p->handleUiMessage(msg(R"({"type":"set","id":"dly.time","v":0.5})")); run(*p, 4);
    juce::MemoryBlock mb; p->getStateInformation(mb);
    std::unique_ptr<KerfProcessor> q(dynamic_cast<KerfProcessor*>(createPluginFilter())); q->setPlayConfigDetails(0, 2, 48000, 256); q->prepareToPlay(48000, 256); q->setStateInformation(mb.getData(), (int) mb.getSize()); run(*q, 40);
    bool same = true; for (int i = 0; i < kerf::kNumParams; ++i) if (std::abs(p->value(i) - q->value(i)) > 1e-4f) { same = false; std::cout << "   differs: " << kerf::paramDefs()[i].id << "\n"; }
    check(same, "every parameter comes back from a saved state"); check(std::abs(q->value(kerf::pDlyTime) - 0.5f) < 1e-3f && q->value(kerf::pForm) == 5.0f, "form 5, delay time 0.5 s");
    check(q->motionMask.load() == 2, "the motion comes back and plays"); check((int) q->ccMapVar()["plate.mix"] == 74, "the taught control comes back");
    // a project saved by 0.1.0
    const juce::String old = R"({"kerf":1,"surface":"{\"kerf\":1,\"fi\":3,\"G\":{\"carve\":{\"u\":0.25,\"v\":-0.5},\"pull\":{\"u\":0,\"v\":0},\"pinch\":{\"u\":0,\"v\":0},\"smear\":{\"u\":0,\"v\":0},\"twist\":{\"u\":0,\"v\":0},\"strike\":{\"x\":0.1,\"y\":0.2,\"r\":0.7},\"bore\":{\"x\":0,\"y\":0,\"r\":0},\"drift\":{\"x\":0,\"y\":0,\"r\":0.35},\"mode1\":null,\"mode2\":2,\"shape\":1,\"pole\":2,\"steep\":1},\"RZ\":{\"on\":1,\"amt\":0.6,\"decay\":0.6,\"tilt\":0.5,\"waves\":0.25,\"tube\":0.35,\"lock\":1},\"FX\":{\"dly\":{\"on\":0},\"cut\":{\"on\":0},\"plate\":{\"on\":1,\"mix\":0.46,\"size\":0.61}},\"SEQ\":{\"bpm\":124},\"MASTER\":0.7,\"motion\":{}}"})";
    std::unique_ptr<KerfProcessor> o(dynamic_cast<KerfProcessor*>(createPluginFilter())); o->setStateInformation(old.toRawUTF8(), (int) old.getNumBytesAsUTF8());
    check(o->value(kerf::pForm) == 3 && std::abs(o->value(kerf::pCarveV) + 0.5f) < 1e-4f && o->value(kerf::pModeA) == 0 && o->value(kerf::pModeB) == 3 && o->value(kerf::pPole) == 2 && o->value(kerf::pSteep) == 1
          && std::abs(o->value(kerf::pStrikeR) - 0.7f) < 1e-4f && o->value(kerf::pRzLock) == 1 && std::abs(o->value(kerf::pPlSize) - 0.61f) < 1e-4f && std::abs(o->value(kerf::pVolume) - 0.7f) < 1e-4f, "a project saved by 0.1.0 loads");
    std::cout << (fails ? "FAILED" : "all checks passed") << "\n"; return fails;
}
