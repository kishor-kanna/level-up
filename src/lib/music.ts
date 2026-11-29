// 8-bit background soundtrack, sequenced live with the Web Audio API (no audio files).
// A mellow A-minor loop: triangle bass, square arpeggio, square lead, noise drums.
// Scheduling uses a small look-ahead so timing stays tight even if the main thread is busy.

import { getAudio } from './sound'

const BPM = 96
const STEP = 60 / BPM / 4 // one 16th note
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)

// Am – F – C – G
const BASS = [45, 41, 48, 43]
const CHORDS = [[69, 72, 76], [65, 69, 72], [64, 67, 72], [62, 67, 71]]
const ARP = [0, 1, 2, 3, 2, 1, 0, 1, 0, 1, 2, 3, 2, 1, 2, 1]
// Lead melody for the B section: [step, note, length in steps]
const LEAD: [number, number, number][][] = [
  [[0, 76, 3], [4, 74, 2], [6, 72, 2], [8, 74, 2], [10, 76, 6]],
  [[0, 77, 3], [4, 76, 2], [6, 74, 2], [8, 72, 4], [12, 69, 4]],
  [[0, 72, 2], [2, 74, 2], [4, 76, 4], [8, 79, 4], [12, 76, 4]],
  [[0, 74, 4], [4, 71, 2], [6, 72, 2], [8, 74, 8]],
]
// Section plan (each entry is 4 bars): intro, groove, melody, melody up an octave on the arp
const SECTIONS = ['intro', 'groove', 'lead', 'lead'] as const

let bus: GainNode | null = null
let timer: ReturnType<typeof setInterval> | null = null
let step = 0
let nextTime = 0
let volume = 0.5
let noise: AudioBuffer | null = null

function ensureBus(c: AudioContext) {
  if (bus) return bus
  bus = c.createGain()
  bus.gain.value = 0
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 3800
  bus.connect(lp).connect(c.destination)
  const len = c.sampleRate * 0.5
  noise = c.createBuffer(1, len, c.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  return bus
}

function note(c: AudioContext, type: OscillatorType, freq: number, t: number, dur: number, gain: number) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008)
  g.gain.setValueAtTime(gain, t + Math.max(0.01, dur - 0.04))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(bus!)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function drum(c: AudioContext, kind: 'kick' | 'snare' | 'hat', t: number) {
  if (kind === 'kick') {
    const o = c.createOscillator()
    const g = c.createGain()
    o.frequency.setValueAtTime(150, t)
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12)
    g.gain.setValueAtTime(0.22, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
    o.connect(g).connect(bus!)
    o.start(t); o.stop(t + 0.18)
    return
  }
  const src = c.createBufferSource()
  src.buffer = noise
  const f = c.createBiquadFilter()
  const g = c.createGain()
  if (kind === 'hat') { f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(0.035, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04) }
  else { f.type = 'bandpass'; f.frequency.value = 1800; g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12) }
  src.connect(f).connect(g).connect(bus!)
  src.start(t); src.stop(t + 0.15)
}

function schedule(c: AudioContext, s: number, t: number) {
  const bar = Math.floor(s / 16) % 16
  const pos = s % 16
  const chord = bar % 4
  const section = SECTIONS[Math.floor(bar / 4)]

  // Bass: root on 8ths, octave pop on the off-beat
  if (pos % 2 === 0) note(c, 'triangle', midi(BASS[chord] + (pos % 4 === 2 ? 12 : 0)), t, STEP * 1.8, 0.16)

  // Arpeggio
  const tones = [...CHORDS[chord], CHORDS[chord][0] + 12]
  const lift = bar >= 12 ? 12 : 0
  note(c, 'square', midi(tones[ARP[pos]] + lift), t, STEP * 0.9, section === 'intro' ? 0.022 : 0.03)

  // Lead melody
  if (section === 'lead') {
    for (const [st, n, len] of LEAD[chord]) if (st === pos) note(c, 'square', midi(n), t, STEP * len * 0.95, 0.045)
  }

  // Drums
  if (section !== 'intro') {
    if (pos === 0 || pos === 8 || (pos === 10 && chord === 3)) drum(c, 'kick', t)
    if (pos === 4 || pos === 12) drum(c, 'snare', t)
  }
  if (section === 'intro' ? pos % 4 === 2 : pos % 2 === 1) drum(c, 'hat', t)
}

export function setMusicVolume(v: number) {
  volume = v
  if (bus && timer) bus.gain.setTargetAtTime(volume * 0.55, bus.context.currentTime, 0.1)
}

export function isMusicPlaying() {
  return timer !== null
}

export function startMusic() {
  const c = getAudio()
  if (!c || timer) return
  ensureBus(c)
  if (c.state === 'suspended') void c.resume()
  bus!.gain.cancelScheduledValues(c.currentTime)
  bus!.gain.setTargetAtTime(volume * 0.55, c.currentTime, 0.6)
  nextTime = c.currentTime + 0.1
  timer = setInterval(() => {
    while (nextTime < c.currentTime + 0.2) {
      schedule(c, step, nextTime)
      step = (step + 1) % (16 * 16)
      nextTime += STEP
    }
  }, 25)
}

export function stopMusic() {
  if (!timer) return
  clearInterval(timer)
  timer = null
  if (bus) bus.gain.setTargetAtTime(0, bus.context.currentTime, 0.15)
}
