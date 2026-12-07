// Inside the kerf plugin this stands in for the browser's audio engine: what the page would post to its AudioWorklet
// goes to the C++ engine, and the engine's picture comes back the same way. In a plain browser this file does nothing.
(function () {
  const B = window.__JUCE__ && window.__JUCE__.backend; if (!B || !window.__JUCE__.initialisationData || !window.__JUCE__.initialisationData.__juce__platform || !window.__JUCE__.initialisationData.__juce__platform.length) return;
  const port = { onmessage: null, postMessage(m) { if (m.type === 'dent') m = { type: 'dent', d: Array.from(m.d, v => Math.round(v * 1000) / 1000) }; B.emitEvent('kerfIn', m); } };
  B.addEventListener('kerfOut', d => { if (d.type === 'viz') { if (port.onmessage) port.onmessage({ data: d }); } else if (window.kerfHost) window.kerfHost(d); });
  window.kerfNative = { node: { port } };
})();
