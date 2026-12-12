// Original score, "Signal / Noise". Each voicing begins with a bass note.
// Four variations of the same motif carry over between districts and fights.
const harmony = [
  [40, 55, 59, 64, 66], // Em9
  [36, 55, 59, 62, 64], // Cmaj9
  [38, 54, 57, 62, 64], // Dadd9
  [35, 54, 57, 62, 66], // Bm7
  [31, 55, 59, 62, 69], // Gadd9
  [33, 55, 59, 60, 64], // Am9
  [38, 55, 59, 62, 67], // G/D
  [35, 54, 57, 64, 66], // B7sus4
]
const changes = [
  [0, 0, 1, 1, 4, 2, 3, 3],
  [1, 2, 0, 0, 5, 1, 7, 3],
  [4, 6, 5, 1, 0, 3, 1, 2],
  [0, 3, 4, 1, 5, 0, 7, 7],
  [1, 5, 0, 6, 1, 2, 3, 0],
]
const motifs = [
  [
    [0, 1],
    [3, 3],
    [6, 4],
    [12, 2],
  ],
  [
    [0, 3],
    [6, 2],
    [10, 4],
    [14, 3],
  ],
  [
    [2, 4],
    [5, 3],
    [8, 1],
    [15, 2],
  ],
  [
    [0, 1],
    [7, 2],
    [10, 3],
  ],
]
const bassLines = [
  [0, 6, 10],
  [0, 3, 6, 10, 14],
  [0, 4, 7, 10, 12],
  [0, 2, 6, 8, 11, 14],
]
const step = 60 / 108 / 4
const hz = (note) => 440 * 2 ** ((note - 69) / 12)

export function createAudio() {
  let ctx, master, score, fx, air, echo, hiss, glass, strings, pulse
  let muted = false,
    next = 0,
    tick = 0
  let state = { paused: false, combat: false, flight: false, boost: false, slow: false }
  const stateKeys = Object.keys(state)
  const last = Object.create(null)

  function gain(bus, level) {
    const g = ctx.createGain()
    g.gain.value = level
    g.connect(bus)
    return g
  }

  function filter(bus, type, freq, q) {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    if (bus) f.connect(bus)
    return f
  }

  function start() {
    const WebAudio = window.AudioContext || window.webkitAudioContext
    if (!WebAudio) return
    if (!ctx) {
      ctx = new WebAudio()
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -9
      limiter.knee.value = 6
      limiter.ratio.value = 12
      limiter.attack.value = 0.003
      limiter.release.value = 0.2
      limiter.connect(ctx.destination)
      master = gain(limiter, muted ? 0 : 0.9)
      fx = gain(master, 1)
      score = gain(master, 0.7)
      air = gain(master, 0)
      // Crossed stereo taps for the trail behind the synth and phase effects.
      echo = gain(score, 1)
      const delay = ctx.createDelay()
      delay.delayTime.value = step * 3
      const dull = filter(delay, 'lowpass', 2800, 0.45)
      echo.connect(gain(dull, 0.35))
      const first = ctx.createStereoPanner(),
        second = ctx.createStereoPanner()
      first.pan.value = -0.65
      second.pan.value = 0.65
      const answer = ctx.createDelay()
      answer.delayTime.value = step * 2
      delay.connect(first).connect(score)
      delay.connect(answer).connect(second).connect(gain(score, 0.65))
      answer.connect(gain(dull, 0.28))

      hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = hiss.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const wind = ctx.createBufferSource()
      wind.buffer = hiss
      wind.loop = true
      wind.connect(filter(air, 'lowpass', 590, 0.55))
      wind.connect(filter(gain(air, 0.1), 'bandpass', 1900, 0.6))
      wind.start()
      const wave = (parts) =>
        ctx.createPeriodicWave(new Float32Array(parts.length), new Float32Array(parts))
      glass = wave([0, 1, 0.3, 0.05, 0.09, 0.025, 0, 0.008])
      strings = wave([0, 1, 0.47, 0.31, 0.19, 0.13, 0.105, 0.07, 0.04, 0.02, 0.015])
      pulse = wave([0, 1, 0.2, 0.4, 0.1, 0.2, 0.02, 0.09])
      next = ctx.currentTime + 0.04
      applyMix()
      schedule()
      window.setInterval(schedule, 60)
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) ctx.suspend().catch(() => {})
        else ctx.resume().catch(() => {})
      })
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  }

  function mute(value) {
    muted = value
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02)
  }

  function applyMix() {
    const { paused, boost, flight, slow } = state
    const now = ctx.currentTime
    score.gain.setTargetAtTime(paused ? 0.37 : slow ? 0.48 : 0.77, now, 0.16)
    fx.gain.setTargetAtTime(paused ? 0.45 : 0.9, now, 0.04)
    air.gain.setTargetAtTime(paused ? 0 : boost ? 0.31 : flight ? 0.145 : 0.036, now, 0.24)
  }

  function update(settings) {
    if (stateKeys.every((key) => state[key] === settings[key])) return
    state = { ...settings }
    if (ctx) applyMix()
  }

  // All one-shots use a short attack and an exponential tail to avoid clicks.
  function play(source, endNode, bus, at, length, level, attack) {
    const amp = gain(bus, 0)
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(level, at + attack)
    amp.gain.exponentialRampToValueAtTime(0.00005, at + length)
    endNode.connect(amp)
    source.start(at)
    source.stop(at + length + 0.01)
  }

  function tone(bus, at, wave, freq, end, length, level, attack = 0.005, sweep = length) {
    const osc = ctx.createOscillator()
    if (typeof wave === 'string') osc.type = wave
    else osc.setPeriodicWave(wave)
    osc.frequency.setValueAtTime(freq, at)
    if (freq !== end) osc.frequency.exponentialRampToValueAtTime(end, at + sweep)
    play(osc, osc, bus, at, length, level, attack)
  }

  function noise(bus, at, freq, end, length, level, attack = 0.003, q = 0.65) {
    const src = ctx.createBufferSource()
    src.buffer = hiss
    const f = filter(null, 'bandpass', freq, q)
    f.frequency.setValueAtTime(freq, at)
    f.frequency.exponentialRampToValueAtTime(end, at + length)
    play(src, f, bus, at, length, level, attack)
    src.connect(f)
  }

  function pad(notes, at, key) {
    const span = step * 16
    const low = filter(echo, 'lowpass', 430, 0.5)
    low.frequency.setValueAtTime(430, at)
    low.frequency.linearRampToValueAtTime(state.slow ? 880 : state.flight ? 2800 : 1220, at + span * 0.6)
    low.frequency.linearRampToValueAtTime(640, at + span * 1.6)
    for (const sign of [-1, 1]) {
      const pan = ctx.createStereoPanner()
      pan.pan.value = sign * 0.58
      pan.connect(low)
      for (const note of notes.slice(1)) {
        const osc = ctx.createOscillator(),
          amp = gain(pan, 0)
        osc.setPeriodicWave(strings)
        osc.frequency.value = hz(note + key + sign * 0.042)
        amp.gain.setValueAtTime(0, at)
        amp.gain.linearRampToValueAtTime(0.031, at + span * 0.29)
        amp.gain.linearRampToValueAtTime(0.021, at + span * 0.88)
        amp.gain.exponentialRampToValueAtTime(0.0001, at + span * 1.75)
        osc.connect(amp)
        osc.start(at)
        osc.stop(at + span * 1.8)
      }
    }
  }

  function sequence(i, at) {
    const bar = Math.floor(i / 16),
      s = i % 16,
      phrase = Math.floor(bar / 8)
    const { combat, boost, flight, paused, slow } = state
    const key = [0, -2, 0, 3, 5, 3, -2][Math.floor(phrase / 4) % 7]
    const row = changes[(phrase + Math.floor(phrase / 4)) % changes.length]
    const chord = harmony[row[bar % 8]]
    const bass = hz(chord[0] + key)
    if (s === 0) {
      pad(chord, at, key)
      tone(score, at, 'sine', bass, bass, 3.5, 0.114, 0.085)
    }
    if (paused || slow) return
    const drive = combat || boost
    const breakBar = !drive && (phrase % 4 === 3 || bar % 8 === 7)
    const pattern = bassLines[(phrase + (drive ? 3 : 0)) % 4]
    if (pattern.includes(s) || (drive && s === 8)) {
      const f = bass * (s === 14 ? 2 : 1)
      tone(score, at, pulse, f, f, breakBar ? 0.9 : 0.57, 0.106, 0.018)
    }
    const motif = motifs[(phrase + (bar % 2) + Math.floor(bar / 4)) % 4]
    const pitch = motif.find(([pos]) => s === pos)
    if (pitch && (flight || drive || bar % 4 < 3)) {
      const f = hz(chord[pitch[1]] + key + (flight || phrase % 3 === 1 ? 12 : 0))
      tone(echo, at, glass, f, f * 1.004, flight ? 1.9 : 1.25, 0.065, 0.02)
      tone(echo, at, 'sine', f * 2.007, f * 2, 0.32, 0.015)
    }
    if (breakBar) return
    if (s === 0 || s === 10 || (drive && (s % 4 === 0 || (s === 15 && bar % 2 === 1)))) {
      tone(score, at, 'sine', 164, 47, 0.48, 0.24, 0.002, 0.084)
      noise(score, at, 1800, 470, 0.07, 0.067)
    }
    if (s === 8 || (drive && s % 8 === 4)) {
      noise(echo, at, 2300, 860, 0.36, 0.113)
      tone(score, at, 'triangle', 197, 132, 0.23, 0.088)
    }
    if (s % 4 === 2 || (drive && s % 2 === 0)) {
      noise(score, at, 7900, 4700, s === 14 ? 0.24 : 0.105, s % 4 === 2 ? 0.038 : 0.018, 0.003, 1.3)
    }
  }

  function schedule() {
    if (ctx.state === 'closed') return
    const now = ctx.currentTime
    if (next < now) next = now + 0.01
    while (next < now + 0.27) {
      if (!muted) sequence(tick, next)
      tick++
      next += step
    }
  }

  function sound(name) {
    if (!ctx || muted) return
    const t = ctx.currentTime + 0.004
    if (t - (last[name] ?? -1) < (name === 'warning' ? 0.65 : name === 'shot' ? 0.12 : 0.066)) return
    last[name] = t
    const shift = 0.94 + Math.random() * 0.12
    const note = (a, b, len, vol, wave = 'sine', delay = 0, attack = 0.004) =>
      tone(fx, t + delay, wave, a * shift, b * shift, len, vol, attack)
    const airHit = (a, b, len, vol, attack, q) => noise(fx, t, a, b, len, vol, attack, q)
    switch (name) {
      case 'blast':
        note(740, 74, 0.25, 0.17, glass)
        note(165, 34, 0.3, 0.21)
        airHit(4100, 350, 0.31, 0.19)
        break
      case 'shot':
        note(360, 108, 0.27, 0.104, pulse)
        airHit(1500, 540, 0.17, 0.104)
        break
      case 'arc':
        airHit(6500, 530, 0.76, 0.31)
        for (let i = 0; i < 6; i++) {
          const at = t + i * 0.042
          noise(fx, at, 2800, 460, 0.09, 0.24)
          tone(fx, at, pulse, 760 + Math.random() * 600, 82, 0.12, 0.078)
        }
        note(240, 43, 0.8, 0.19)
        break
      case 'boom':
      case 'land':
      case 'wave':
        note(129, 30, 1.32, 0.32)
        note(83, 34, 0.91, 0.2, pulse, 0.04)
        airHit(840, 80, 1.68, 0.59)
        noise(fx, t + 0.037, 4100, 380, name === 'land' ? 0.34 : 0.92, 0.16)
        if (name === 'wave') {
          note(120, 1260, 0.64, 0.108, glass, 0, 0.17)
          noise(fx, t + 0.09, 280, 2900, 0.88, 0.31, 0.23)
        }
        break
      case 'grab':
      case 'slow':
        airHit(1850, 145, 1.1, 0.17, 0.16, 2)
        note(440, name === 'grab' ? 898 : 61, 1.45, 0.124, glass, 0, 0.086)
        note(330, name === 'grab' ? 675 : 46, 1.6, 0.103, glass, 0.024, 0.1)
        break
      case 'launch':
      case 'boost':
        airHit(380, 3200, 1, 0.34, 0.11)
        note(63, 680, 0.7, 0.163, pulse, 0, 0.084)
        note(110, 34, 0.87, 0.24, 'sine', 0.116)
        break
      case 'warning':
        note(466, 466, 0.28, 0.093, glass)
        note(466, 466, 0.4, 0.089, glass, 0.18)
        break
      case 'hurt':
        note(124, 32, 0.53, 0.22, pulse)
        airHit(900, 80, 0.43, 0.31)
        break
      case 'hit':
      case 'kill':
        airHit(3650, 600, 0.21, 0.21)
        note(185, 56, 0.21, 0.146)
        if (name === 'kill') note(760, 1330, 0.32, 0.095, glass)
        break
      case 'unlock':
      case 'mission':
      case 'death': {
        const chime =
          name === 'death'
            ? [52, 47, 42, 40]
            : name === 'mission'
              ? [59, 64, 66, 71]
              : [64, 67, 71, 74, 78, 83]
        chime.forEach((pitch, i) => {
          const f = hz(pitch)
          tone(fx, t + i * 0.116, glass, f, f, 1.33, 0.112, 0.022)
          tone(echo, t + i * 0.116, 'sine', f * 0.501, f * 0.5, 2.35, 0.08, 0.13)
        })
        break
      }
      case 'click':
        note(730, 1010, 0.084, 0.068)
        break
    }
  }
  return { start, mute, sound, update }
}
