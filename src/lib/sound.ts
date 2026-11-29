// Sci-fi HUD sound effects, synthesised with the Web Audio API (no audio files, works offline).

let ctx: AudioContext | null = null
let master: GainNode | null = null
let enabled = true
let volume = 0.6

export function configureSound(on: boolean, vol: number) {
  enabled = on
  volume = vol
  if (master) master.gain.value = volume * 0.5
}

/** Shared AudioContext (created lazily; must be resumed from a user gesture on iOS). */
export function getAudio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ctx = new AC()
      master = ctx.createGain()
      master.gain.value = volume * 0.5
      const comp = ctx.createDynamicsCompressor()
      master.connect(comp).connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function ac(): AudioContext | null {
  return enabled ? getAudio() : null
}

interface ToneOpts { freq: number; to?: number; type?: OscillatorType; at?: number; dur?: number; gain?: number; attack?: number }

function tone({ freq, to, type = 'sine', at = 0, dur = 0.18, gain = 0.3, attack = 0.005 }: ToneOpts) {
  const c = ac()
  if (!c || !master) return
  const t = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function shimmer(at: number, dur: number, gain = 0.06) {
  const c = ac()
  if (!c || !master) return
  const len = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'highpass'
  f.frequency.value = 6000
  const g = c.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(master)
  src.start(c.currentTime + at)
}

const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5]

export const sfx = {
  /** Charging a side; pitch climbs with the side's charge. */
  charge(step: number) {
    const f = NOTES[Math.min(step, NOTES.length - 1)]
    tone({ freq: f, type: 'triangle', dur: 0.14, gain: 0.22 })
    tone({ freq: f * 2, type: 'sine', at: 0.03, dur: 0.12, gain: 0.08 })
  },
  /** A side becomes fully lit. */
  sideLit() {
    tone({ freq: 880, type: 'triangle', dur: 0.12, gain: 0.2 })
    tone({ freq: 1318.5, type: 'sine', at: 0.07, dur: 0.35, gain: 0.16 })
    shimmer(0.05, 0.25, 0.03)
  },
  untick() {
    tone({ freq: 420, to: 260, type: 'sine', dur: 0.12, gain: 0.14 })
  },
  tap() {
    tone({ freq: 1400, type: 'sine', dur: 0.04, gain: 0.05 })
  },
  levelUp() {
    tone({ freq: 110, to: 55, type: 'sine', dur: 1.2, gain: 0.35, attack: 0.01 })
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    chord.forEach((f, i) => tone({ freq: f, type: 'triangle', at: 0.15 + i * 0.09, dur: 1.4, gain: 0.14, attack: 0.02 }))
    chord.forEach((f, i) => tone({ freq: f * 1.005, type: 'sawtooth', at: 0.6 + i * 0.02, dur: 1.6, gain: 0.025, attack: 0.3 }))
    shimmer(0.5, 1.4, 0.05)
  },
  achievement() {
    ;[987.77, 1318.5, 1975.5].forEach((f, i) => tone({ freq: f, type: 'sine', at: i * 0.08, dur: 0.5, gain: 0.12 }))
    shimmer(0.1, 0.5, 0.03)
  },
  save() {
    tone({ freq: 1200, type: 'sine', dur: 0.05, gain: 0.04 })
  },
}

export function haptic(ms = 10) {
  try { navigator.vibrate?.(ms) } catch { /* iOS has no vibrate API */ }
}
