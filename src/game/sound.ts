// All sound is made here, so the game needs no audio files. It starts with the first button, because browsers allow sound only after a click.
let ctx: AudioContext | null = null, rain: GainNode, all: GainNode, noise: AudioBuffer
let on = true
export const audible = () => on
export function mute(quiet: boolean) { on = !quiet; if (ctx) all.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.05) }
export function wake() {
  if (ctx) return void ctx.resume()
  ctx = new AudioContext()
  all = ctx.createGain(); all.gain.value = on ? 0.5 : 0; all.connect(ctx.destination)
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const loop = (source: AudioBufferSourceNode, type: BiquadFilterType, hz: number) => { const f = ctx!.createBiquadFilter(), g = ctx!.createGain(); f.type = type; f.frequency.value = hz; g.gain.value = 0; source.connect(f).connect(g).connect(all); source.start(); return g }
  const hiss = ctx.createBufferSource(); hiss.buffer = noise; hiss.loop = true; rain = loop(hiss, 'lowpass', 1400)
}
/** Rain in mm an hour. */
export function mood(mm: number) { if (ctx) rain.gain.setTargetAtTime(Math.min(0.3, mm / 80), ctx.currentTime, 0.4) }
const TUNES = { cash: [988, 1319], good: [660, 880], bad: [330, 247], win: [523, 659, 784, 1047] }
export function play(name: keyof typeof TUNES) {
  if (!ctx) return
  TUNES[name].forEach((hz, i) => { const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.09; o.type = name === 'bad' ? 'square' : 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(name === 'cash' ? 0.07 : name === 'bad' ? 0.08 : 0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g).connect(all); o.start(t); o.stop(t + 0.4) })
  if (name === 'win') { // a crowd: noise around the pitch of voices, swelling and fading
    const c = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime
    c.buffer = noise; c.loop = true; f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.8; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 2.6); c.connect(f).connect(g).connect(all); c.start(t); c.stop(t + 2.7)
  }
}
