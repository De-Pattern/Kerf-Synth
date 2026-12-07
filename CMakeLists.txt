cmake_minimum_required(VERSION 3.22)
# macOS: one build for Apple silicon and Intel, back to macOS 11. These must be set before project().
set(CMAKE_OSX_DEPLOYMENT_TARGET "11.0" CACHE STRING "Oldest macOS the build runs on")

# A tagged build passes the tag's number in, so a release never carries a stale version.
set(KERF_VERSION "0.3.2" CACHE STRING "Version shown in the menu and reported to hosts")
project(Kerf VERSION ${KERF_VERSION} LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
# Static MSVC runtime so kerf.exe runs on any Windows machine without the VC++ redistributable.
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")

# JUCE: use a local checkout if given (-DKERF_JUCE_DIR=...), otherwise fetch the pinned release.
set(KERF_JUCE_DIR "" CACHE PATH "Path to a local JUCE checkout")
if(KERF_JUCE_DIR)
    add_subdirectory(${KERF_JUCE_DIR} juce)
else()
    include(FetchContent)
    FetchContent_Declare(juce GIT_REPOSITORY https://github.com/juce-framework/JUCE.git GIT_TAG 8.0.4 GIT_SHALLOW TRUE)
    FetchContent_MakeAvailable(juce)
endif()

# Standalone and VST3 everywhere, plus an Audio Unit on macOS.
set(KERF_FORMATS Standalone VST3)
if(APPLE)
    list(APPEND KERF_FORMATS AU)
endif()

juce_add_plugin(Kerf
    COMPANY_NAME "De-Pattern"
    PRODUCT_NAME "kerf"
    BUNDLE_ID "com.depattern.kerf"
    IS_SYNTH TRUE
    NEEDS_MIDI_INPUT TRUE
    NEEDS_MIDI_OUTPUT FALSE
    IS_MIDI_EFFECT FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    COPY_PLUGIN_AFTER_BUILD FALSE
    NEEDS_WEB_BROWSER TRUE
    NEEDS_WEBVIEW2 TRUE
    ICON_BIG "${CMAKE_CURRENT_SOURCE_DIR}/Source/Plugin/icon.png"
    PLUGIN_MANUFACTURER_CODE Dptn
    PLUGIN_CODE Kerf
    FORMATS ${KERF_FORMATS})

# The surface: the same files run in a browser (with engine.js) and inside the plugin (with the C++ engine).
juce_add_binary_data(KerfUi SOURCES ui/index.html ui/app.js ui/map.js ui/core.js ui/bridge.js ui/fonts/InterTight.ttf ui/fonts/Newsreader-Italic.ttf)
set_target_properties(KerfUi PROPERTIES POSITION_INDEPENDENT_CODE TRUE)

target_sources(Kerf PRIVATE Source/Plugin/PluginProcessor.cpp Source/Plugin/PluginEditor.cpp)
target_compile_definitions(Kerf PUBLIC JUCE_WEB_BROWSER=1 JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0 JUCE_DISPLAY_SPLASH_SCREEN=0 _USE_MATH_DEFINES)
if(MSVC)
    target_compile_options(Kerf PRIVATE /utf-8)
endif()
target_link_libraries(Kerf PRIVATE KerfUi juce::juce_audio_utils juce::juce_gui_extra PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags)

# Offline check of the C++ engine; tools/engine_check.js prints the same scenes from the JavaScript engine.
add_executable(kerf_engine_check tools/engine_check.cpp)
target_compile_definitions(kerf_engine_check PRIVATE _USE_MATH_DEFINES)
set_target_properties(kerf_engine_check PROPERTIES EXCLUDE_FROM_ALL TRUE)

# The processor with no window: automation, MIDI learn, motion and the state round trip (tools/plugin_check.cpp).
add_executable(kerf_plugin_check tools/plugin_check.cpp)
target_include_directories(kerf_plugin_check PRIVATE $<TARGET_PROPERTY:Kerf,INCLUDE_DIRECTORIES>)
target_compile_definitions(kerf_plugin_check PRIVATE $<TARGET_PROPERTY:Kerf,COMPILE_DEFINITIONS>)
target_link_libraries(kerf_plugin_check PRIVATE Kerf)
set_target_properties(kerf_plugin_check PROPERTIES EXCLUDE_FROM_ALL TRUE)

# The C++ gesture map against ui/map.js (cases from tools/map_dump.js).
add_executable(kerf_map_check tools/map_check.cpp)
target_compile_definitions(kerf_map_check PRIVATE _USE_MATH_DEFINES)
set_target_properties(kerf_map_check PROPERTIES EXCLUDE_FROM_ALL TRUE)
