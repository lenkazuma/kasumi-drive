// A few seconds of reusable white noise, or irregular short bursts for raindrops.
function noise(ctx, rain = false) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  const decay = Math.exp(-1 / (0.006 * ctx.sampleRate))
  let envelope = 0
  for (let i = 0; i < samples.length; i++) {
    if (rain) envelope = Math.random() < 60 / ctx.sampleRate ? Math.random() : envelope * decay
    samples[i] = (2 * Math.random() - 1) * (rain ? 0.18 + 0.82 * envelope : 1)
  }
  return buffer
}

export class Sound {
  start() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    if (!this.ctx) {
      const ctx = (this.ctx = new Audio())
      this.master = ctx.createGain()
      this.master.gain.value = 0
      this.master.connect(ctx.destination)
      this.mute(this.muted)
      this.white = noise(ctx)

      // Each voice has a resonant filter and a smoothed level. No per-frame nodes.
      const voice = (source, type, q) => {
        const filter = ctx.createBiquadFilter()
        filter.type = type
        filter.Q.value = q
        const gain = ctx.createGain()
        gain.gain.value = 0
        source.connect(filter).connect(gain).connect(this.master)
        source.start()
        return (hz, level) => {
          filter.frequency.setTargetAtTime(hz, ctx.currentTime, 0.045)
          gain.gain.setTargetAtTime(level, ctx.currentTime, 0.045)
        }
      }
      const hiss = (type, q, buffer = this.white) => {
        const source = ctx.createBufferSource()
        source.buffer = buffer
        source.loop = true
        return voice(source, type, q)
      }
      // Four-cylinder, four-stroke: two firings per revolution. The weaker
      // crank-order partials add an uneven rumble below the main firing tone.
      const motor = ctx.createOscillator()
      const partials = Float32Array.of(0, 0.32, 1, 0.18, 0.65, 0.09, 0.36, 0.12, 0.22, 0.06, 0.14, 0.04, 0.1)
      motor.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length), partials))
      motor.frequency.value = 15
      this.crank = motor.frequency
      this.exhaust = voice(motor, 'lowpass', 0)
      this.intake = hiss('bandpass', 1.6)
      this.tires = hiss('bandpass', 7)
      this.wind = hiss('lowpass', 0)
      this.rain = hiss('highpass', 0, noise(ctx, true))
    }
    if (this.ctx.state !== 'running') return this.ctx.resume()
  }

  mute(muted) {
    this.muted = !!muted
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.68, this.ctx.currentTime, 0.015)
  }

  update(car, throttle, wet) {
    if (!this.ctx) return
    const speed = Math.min(1, Math.hypot(car.vx, car.vz) / 55)
    const rev = car.rpm / 7200
    const power = car.gear < 0 ? rev : throttle
    this.crank.setTargetAtTime(car.rpm / 60, this.ctx.currentTime, 0.025)
    this.exhaust(240 + 620 * rev + 1100 * power, 0.12 + 0.12 * rev + 0.21 * power)
    this.intake(150 + 660 * rev, 0.025 + 0.29 * power)
    this.tires(850 + 480 * speed + 370 * car.slip, 0.68 * car.slip + speed * (0.04 + 0.2 * wet))
    this.wind(210 + 1450 * speed, 0.44 * speed ** 1.4)
    this.rain(1300 + 950 * speed, wet * (0.24 + 0.11 * speed))
  }

  crash(strength) {
    if (!this.ctx || this.muted || strength <= 0) return
    const ctx = this.ctx,
      now = ctx.currentTime
    const burst = (source, peak, duration) => {
      const env = ctx.createGain()
      env.gain.setValueAtTime(0, now)
      env.gain.linearRampToValueAtTime(peak * strength, now + 0.003)
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration)
      source.connect(env).connect(this.master)
      source.start(now)
      source.stop(now + duration)
    }
    const thud = ctx.createOscillator()
    thud.frequency.setValueAtTime(145, now)
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.13)
    burst(thud, 0.72, 0.33)
    const crunch = ctx.createBufferSource()
    crunch.buffer = this.white
    crunch.playbackRate.value = 0.35 + Math.random() * 0.45
    burst(crunch, 0.58, 0.16 + strength * 0.46)
  }
}
