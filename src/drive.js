const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const unit = (v) => clamp(v, 0, 1)
const approach = (v, target, rate, dt) => v + (target - v) * -Math.expm1(-rate * dt)

// Wheel speed (m/s) at 7000 rpm, and full-load wheel force per kg.
const redline = [0, 15, 24, 34, 44, 55, 68]
const pull = [0, 7.7, 5.6, 4.4, 3.65, 3.1, 2.7]
const front = 1.21,
  rear = 1.43 // axle distances from centre of mass (m)

// Friction circle: braking or driving uses up lateral grip on that axle.
function corner(angle, load, longitudinal, stiffness) {
  const grip = Math.sqrt(Math.max(0, load * load - longitudinal * longitudinal))
  return -grip * Math.tanh(stiffness * angle)
}

class Spring {
  value = 0
  velocity = 0

  step(target, frequency, damping, dt) {
    const w = 2 * Math.PI * frequency
    this.velocity += ((target - this.value) * w * w - 2 * damping * w * this.velocity) * dt
    this.value += this.velocity * dt
    return this.value
  }
}

export class Car {
  trackSpec = false

  constructor(x, z, yaw) {
    this.reset(x, z, yaw)
  }

  reset(x = 0, z = 0, yaw = 0) {
    this.x = x
    this.z = z
    this.yaw = yaw
    this.vx = this.vz = this.yawRate = 0
    this.steer = this.roll = this.pitch = this.heave = this.slip = 0
    this.distance = this.reverseHold = this.shiftTime = 0
    this.gear = 1
    this.rpm = 900
    this.rollSpring = new Spring()
    this.pitchSpring = new Spring()
    this.heaveSpring = new Spring()
  }

  // Always project the current world velocity, including external collision impulses.
  get speed() {
    return this.vx * Math.sin(this.yaw) - this.vz * Math.cos(this.yaw)
  }

  step(dt, { throttle = 0, brake = 0, steer = 0, handbrake = false } = {}, wet = 0) {
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw)
    const u = this.vx * sin - this.vz * cos
    const v = this.vx * cos + this.vz * sin
    const speed = Math.abs(u)
    const pace = Math.hypot(u, v)
    const lock = 0.585 / (1 + 0.0082 * pace * pace) + 0.014
    this.steer = approach(this.steer, steer * lock, steer ? 8 : 12, dt)

    // Holding the brake at rest engages reverse. Throttle brakes a reversing car first.
    if ((throttle > 0 && u >= -0.1) || u > 0.5) this.gear = Math.max(1, this.gear)
    if (brake > 0 && !throttle && !handbrake && u < 0.1 && this.gear > 0) {
      this.reverseHold += dt
      if (this.reverseHold >= 0.22) this.gear = -1
    } else {
      this.reverseHold = 0
    }
    const reverse = this.gear < 0
    const pedal = reverse ? brake : throttle
    const stopping = reverse || u < -0.1 ? throttle : brake
    this.shiftTime = Math.max(0, this.shiftTime - dt)
    if (!reverse && this.shiftTime === 0) {
      const ratio = speed / redline[this.gear]
      const previous = this.gear
      if (ratio > 0.96 && this.gear < 6) this.gear++
      else if (ratio < 0.51 && this.gear > 1) this.gear--
      if (previous !== this.gear) this.shiftTime = 0.18
    }
    const revs = speed / (reverse ? 10 : redline[this.gear])
    const load = stopping || handbrake ? 0 : pedal
    const rpm = Math.max(900 + load * 1450, 7000 * revs)
    this.rpm = approach(this.rpm, Math.min(7150, rpm), 12, dt)
    const torque = (0.86 + 0.14 * Math.sin(Math.PI * unit(revs))) * unit((1.02 - revs) * 20)
    const power = pull[this.gear] * (this.trackSpec ? 1.16 : 1)
    const drive = load * (reverse ? -4.2 : power) * torque * (this.shiftTime > 0.06 ? 0.24 : 1)

    // Forces are expressed per unit mass (m/s²). Pitch transfers load to the rear.
    const grip =
      (10.9 + (this.trackSpec ? speed * speed * 0.0011 : 0)) * (1 - (this.trackSpec ? 0.425 : 0.36) * wet)
    const frontLoad = grip * clamp(rear / (front + rear) - 1.35 * this.pitch, 0.43, 0.65)
    const rearLoad = grip - frontLoad
    const braking = Math.min(speed / dt, 10.2 * stopping + (handbrake ? 4.6 : 0))
    const total = drive - Math.sign(u) * braking
    const bias = handbrake ? 0.18 : stopping ? 0.62 : 0.42
    // ABS and traction control reserve steering authority even on wet asphalt.
    const limitF = frontLoad * (0.96 - 0.24 * unit(Math.abs(this.steer) * 2))
    const limitR = rearLoad * (handbrake ? 1 : 0.94)
    const fxF = clamp(total * bias, -limitF, limitF)
    const fxR = clamp(total * (1 - bias), -limitR, limitR)

    // Single-track tires. Resolve front contact velocity in the steered wheel frame;
    // soften the slip denominator near standstill, including when rolling backwards.
    const c = Math.cos(this.steer),
      s = Math.sin(this.steer)
    const lateralF = v + front * this.yawRate
    const angleF = Math.atan2(lateralF * c - u * s, Math.max(3, Math.abs(u * c + lateralF * s)))
    const angleR = Math.atan2(v - rear * this.yawRate, Math.max(3, speed))
    const fyF = corner(angleF, frontLoad, fxF, 10)
    const fyR = corner(angleR, rearLoad, fxR, 12) * (handbrake ? 0.24 : 1)
    const sideF = fyF * c + fxF * s
    const lateral = sideF + fyR
    const resistance = 0.18 + 0.00056 * speed * speed + (1 - load) * Math.min(0.85, speed * 0.045)
    let accel = fxF * c - fyF * s + fxR - Math.sign(u) * Math.min(resistance, speed / dt)
    if (!drive && (u + accel * dt) * u < 0) accel = -u / dt

    this.vx += (sin * accel + cos * lateral) * dt
    this.vz += (sin * lateral - cos * accel) * dt
    this.x += this.vx * dt
    this.z += this.vz * dt
    // Extra yaw damping at large slip angles helps a released drift catch again.
    const damping = handbrake ? 0.75 : 0.45 + 4 * unit((Math.abs(angleR) - 0.09) * 4)
    this.yawRate += ((front * sideF - rear * fyR) / 1.62 - damping * this.yawRate) * dt
    this.yaw += this.yawRate * dt
    const slide = Math.max(Math.abs(angleR), Math.abs(angleF) * 0.75)
    const skid = handbrake ? 1 : unit((slide - 0.065) * 5 + wet * 0.08)
    this.slip = approach(this.slip, skid * unit(pace / 5), 13, dt)

    // Three.js local -Z nose: +X lifts the nose, +Z leans left on a right turn.
    this.roll = this.rollSpring.step(lateral * 0.008, 1.8, 0.62, dt)
    this.pitch = this.pitchSpring.step(accel * 0.006, 2, 0.65, dt)
    this.distance += pace * dt
    const road = 0.009 * Math.sin(this.distance * 0.69) + 0.005 * Math.sin(this.distance * 1.87)
    this.heave = this.heaveSpring.step(road * unit(pace / 6) - 0.001 * Math.abs(lateral), 2.4, 0.53, dt)
  }
}
