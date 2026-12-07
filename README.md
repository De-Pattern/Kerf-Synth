# kerf

A synthesizer you carve. Two waves, each from one of three families (mask, bend, 8-bit), are crossed into a block on
screen; tools cut into it and the cut grows back. An orbit rides the surface and moves the sound. With a tuned band
resonator, a dispersion delay, cuts, a plate, and a binary step sequencer with a pin matrix.

## Install

**Windows** — `kerf.exe` runs on its own. For the plugin, copy the `kerf.vst3` folder to `C:\Program Files\Common Files\VST3`.
Needs the Microsoft Edge WebView2 runtime, which Windows 10 and 11 already have.

**macOS** (11 or later, Apple silicon and Intel) — copy `kerf.app` to Applications, `kerf.vst3` to
`~/Library/Audio/Plug-Ins/VST3` and `kerf.component` to `~/Library/Audio/Plug-Ins/Components`. The build is not signed by
Apple, so clear the download flag once in Terminal:
`xattr -dr com.apple.quarantine /Applications/kerf.app ~/Library/Audio/Plug-Ins/VST3/kerf.vst3 ~/Library/Audio/Plug-Ins/Components/kerf.component`

**Linux** (x86-64) — run `kerf`; copy `kerf.vst3` to `~/.vst3`. Needs `libwebkit2gtk-4.1`.

## Playing

`kerf-quick-start.pdf` (in every download, source in `docs/quick-start.html`) covers the tools, the three dials, the filter
and the sequence page stage by stage.

In short: hold a note, pick a tool at the left of the screen and drag on the block. Strike's ring is the whole envelope,
from a click to a slow pad. Bore bends the phase of the waves along five lines. Drift moves an orbit over the block and,
from about three-quarters across, locks it to the note so it becomes part of the tone. The filter is the dark box on the
right: drag it for cutoff and resonance. "Rec motion" records one drag on the current tool and loops it; in the plugin and
the app the loop runs in the engine, so it keeps playing with the window closed.

## Menu

The button at the top right (it shows the current preset's name) opens the menu.

- **Presets** — type a name and save; click a name to load. Ten are built in. Yours are files in `Documents/kerf/Presets`,
  so they can be copied between machines. A preset holds the whole patch: form, tools, dials, resonator, effects, the
  sequence and any recorded motion.
- **Window** — 75 to 200 percent. The window can also be dragged by its corner. The size is remembered.
- **MIDI controls** — press "teach a control", move something on screen, then move a knob or fader on your controller.
  Assignments are saved with the project. The × beside one forgets it.

## Automation

Every tool axis, dial, the filter and every effect setting is a host parameter (61 of them), so a DAW can record and play automation for
them. The sequence's steps and pins are saved with the project but are not automatable.

## Build

    cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
    cmake --build build --target Kerf_Standalone Kerf_VST3

`python3 tools/build.py` makes the single-file browser version in `dist/`. `node tools/test.js` renders every form offline.

Checks: `node tools/map_dump.js && kerf_map_check` compares the C++ gesture map with `ui/map.js`; `kerf_plugin_check`
runs the processor with no window (automation, MIDI learn, motion, state).
