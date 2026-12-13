// Tiny WebAudio synth: splashes, reel clicks, a soft catch chime, rain patter.
// No audio files, everything is generated so the game stays offline and small.
let ctx = null;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null) {
  try {
    const a = ac(); const t = a.currentTime;
    const o = a.createOscillator(); const g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
  } catch { /* audio is decoration */ }
}
function noise(dur, gain = 0.06, freq = 900) {
  try {
    const a = ac(); const t = a.currentTime;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = a.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(a.destination); src.start(t);
  } catch { /* audio is decoration */ }
}
export const sfx = {
  cast: () => noise(0.25, 0.04, 1600),
  splash: () => { noise(0.35, 0.09, 700); tone(320, 0.18, 'sine', 0.03, 140); },
  bite: () => tone(880, 0.12, 'triangle', 0.07, 1320),
  click: () => tone(1400, 0.03, 'square', 0.015),
  snap: () => { noise(0.12, 0.1, 3000); tone(220, 0.3, 'sawtooth', 0.04, 60); },
  catchIt: () => { tone(523, 0.16, 'triangle', 0.07); setTimeout(() => tone(784, 0.22, 'triangle', 0.07), 110); },
  coin: () => tone(1568, 0.14, 'triangle', 0.05, 2093),
  rainTick: () => noise(0.08, 0.012, 2400),
};
