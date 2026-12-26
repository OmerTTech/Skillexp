import { useStore } from '../store/store.ts';
export type Cue = 'complete' | 'step' | 'big';

/** Synthesised in the browser, no samples. Created on the first click, as autoplay rules require. */
let ctx: AudioContext | undefined;
export function play(cue: Cue): void {
  const { sound, volume, soundStyle } = useStore.getState().settings;
  if (!sound || volume <= 0 || typeof AudioContext === 'undefined') return;
  ctx ??= new AudioContext();
  void ctx.resume();
  const t0 = ctx.currentTime + 0.01;
  const out = ctx.createGain();
  out.gain.value = volume * 0.5;
  out.connect(ctx.destination);
  const tone = (freq: number, at: number, len: number, gain: number, type: OscillatorType = 'sine') => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0 + at);
    g.gain.linearRampToValueAtTime(gain, t0 + at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
    o.connect(g).connect(out);
    o.start(t0 + at); o.stop(t0 + at + len + 0.02);
  };
  const notes = cue === 'big' ? [523.25, 659.25, 783.99, 1046.5] : cue === 'complete' ? [659.25, 987.77] : [783.99];
  notes.forEach((f, i) => {
    if (soundStyle === 'click') { tone(f * 1.5, i * 0.06, 0.05, 0.5, 'triangle'); return; }
    if (soundStyle === 'soft') { tone(f / 2, i * 0.1, 0.7, 0.55); tone(f, i * 0.1, 0.4, 0.12); return; }
    // Slightly inharmonic partials are what makes a tone sound like glass.
    tone(f, i * 0.075, 0.9, 0.42); tone(f * 2.76, i * 0.075, 0.45, 0.13); tone(f * 5.4, i * 0.075, 0.2, 0.05);
  });
}
