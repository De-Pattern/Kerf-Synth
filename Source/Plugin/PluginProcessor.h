// kerf plugin processor. Every tool, dial and effect setting is a host parameter, so a host can automate it, a MIDI control
// can be taught to it, and the sound is right whether or not the window is open. The sequence, the recorded motion and the
// MIDI assignments are kept in the state beside the parameters.
#pragma once
#include <juce_audio_utils/juce_audio_utils.h>
#include "../Engine/KerfMap.h"

class KerfProcessor : public juce::AudioProcessor, private juce::Timer {
public:
    enum { kTools = 5, kMaxPts = 512 };
    KerfProcessor();
    ~KerfProcessor() override;
    void prepareToPlay(double sampleRate, int samplesPerBlock) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported(const BusesLayout& layouts) const override;
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }
    const juce::String getName() const override { return "kerf"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 8.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}
    void getStateInformation(juce::MemoryBlock& destData) override;
    void setStateInformation(const void* data, int sizeInBytes) override;

    // message thread, for the window
    void handleUiMessage(const juce::var& message);
    juce::var fullState();                              // everything the window needs to draw itself
    juce::var ccMapVar();
    void serviceControls();                             // MIDI controls that moved, gestures that went quiet; the timer calls it 60 times a second
    float value(int i) const { return params[(size_t) i]->get(); }
    static int indexOf(const juce::String& id);
    std::atomic<int> stateSerial { 0 };                 // goes up when a project state was loaded
    std::atomic<int> learned { -1 };                    // parameter a control was just taught to, or -1
    std::atomic<float> uiScale { 1.0f };
    kerf::Engine engine;                                // its viz is read by the window
    std::atomic<float> toolOut[kTools * 2];             // where each tool is right now, motion included
    std::atomic<int> motionMask { 0 };                  // which tools are being moved by a recorded motion

private:
    struct Motion { int n = 0; float len = 0; float pts[kMaxPts][3]; };
    void timerCallback() override { serviceControls(); }
    void setParam(int i, float v, bool gesture);
    void applyS(const juce::var& S);
    void setMotion(int tool, const juce::var& m);
    void loadSnapshot(const juce::var& d);              // the window's own patch format: presets and states from 0.1.0
    void pushEvent(int type, int note = 0, float v = 0);
    std::array<juce::AudioParameterFloat*, kerf::kNumParams> params {};
    kerf::Params liveP; kerf::Seq pendS, liveS; std::array<float, kerf::GX * kerf::GY> pendDent {}; bool dentDirty = false;
    juce::SpinLock pLock; std::atomic<bool> pDirty { false };
    std::unique_ptr<Motion[]> motPend, motLive; bool motDirty[kTools] {}; double motPos[kTools] {}; std::atomic<int> motHold { 0 };
    std::atomic<int> ccMap[128]; std::atomic<float> ccPending[kerf::kNumParams]; std::atomic<int> learnTarget { -1 };
    bool inGesture[kerf::kNumParams] {}; juce::uint32 lastSet[kerf::kNumParams] {};
    struct Ev { int type, note; float v; }; enum { evOn = 1, evOff, evPanic, evSeqReset };
    juce::AbstractFifo evFifo { 1024 }; Ev evBuf[1024];
    juce::CriticalSection stateLock; juce::var lastS, motionVar[kTools];
    double rate = 48000;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(KerfProcessor)
};
