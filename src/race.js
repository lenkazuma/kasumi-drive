export const route = [
  [0, 0],
  [0, -120],
  [120, -120],
  [240, -120],
  [240, 0],
  [240, 120],
  [120, 120],
  [0, 120],
  [0, 44],
]
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const dist = (p, [x, z]) => Math.hypot(p.x - x, p.z - z)
export function clock(t) {
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`
}
export class Race {
  constructor() {
    this.active = false
    this.rivals = []
    this.best = Number(localStorage.getItem('kasumi.best')) || Infinity
  }
  start(car) {
    car.reset(-2.4, 44, 0)
    this.next = 0
    this.place = 3
    this.active = true
    this.time = -3
    this.result = null
    this.rivals = [-6.3, -2.4].map((x, i) => ({
      x,
      z: 42 - i * 8,
      yaw: 0,
      pace: 0,
      next: 0,
      vx: 0,
      vz: 0,
      max: 25 + i * 3.4,
      offset: i ? 2.4 : 5.7,
    }))
  }
  cancel() {
    this.active = false
    this.rivals = []
    this.result = null
  }
  update(dt, car, traffic, wet) {
    if (!this.active) {
      if (this.result && (this.resultTime -= dt) <= 0) this.result = null
      return
    }
    this.time += dt
    if (this.time < 0) return
    for (const ai of this.rivals) {
      if (ai.next === route.length) continue
      const target = route[ai.next],
        prev = route[ai.next - 1] || [0, 44],
        after = route[ai.next + 1] || target
      const d = dist(ai, target)
      const dir = Math.atan2(target[0] - prev[0], prev[1] - target[1])
      const corner =
        after !== target && Math.abs(angle(Math.atan2(after[0] - target[0], target[1] - after[1]) - dir)) > 1
      let lane = ai.offset
      const sx = Math.sin(dir),
        cz = Math.cos(dir)
      for (const v of traffic) {
        const dx = v.x - ai.x,
          dz = v.z - ai.z,
          ahead = dx * sx - dz * cz
        if (ahead > 0 && ahead < 21 && Math.abs(dx * cz + dz * sx) < 2.45) lane = ai.offset > 4 ? 2 : 6
      }
      const turn = corner ? clamp((17 - d) / 13, 0, 1) : 0
      const x = target[0] - cz * lane + (after[0] - target[0]) * turn * 0.14
      const z = target[1] - sx * lane + (after[1] - target[1]) * turn * 0.14
      const wanted = Math.atan2(x - ai.x, ai.z - z)
      ai.yaw += clamp(angle(wanted - ai.yaw), -dt * 1.8, dt * 1.8)
      const desired =
        (corner ? Math.min(ai.max, Math.sqrt(85 + 13 * Math.max(0, d - 14))) : ai.max) * (1 - wet * 0.11)
      ai.pace += clamp(desired - ai.pace, -dt * 9, dt * 4.6)
      ai.vx = Math.sin(ai.yaw) * ai.pace
      ai.vz = -Math.cos(ai.yaw) * ai.pace
      ai.x += ai.vx * dt
      ai.z += ai.vz * dt
      if (d < 9) ai.next++
    }
    if (dist(car, route[this.next]) < 11.5) this.next++
    const progress = (p, k) => (k === route.length ? Infinity : k * 1000 - dist(p, route[k]))
    const score = progress(car, this.next)
    this.place = 1 + this.rivals.filter((a) => progress(a, a.next) > score || a.next === route.length).length
    if (this.next === route.length) {
      this.active = false
      this.result = `P${this.place} / 3   ·   ${clock(this.time)}${this.time < this.best ? '   NEW BEST' : ''}`
      this.resultTime = 6
      this.best = Math.min(this.best, this.time)
      localStorage.setItem('kasumi.best', String(this.best))
      this.rivals = []
    }
  }
}

// Resolve contact at two points along the chassis. Each block is a solid AABB.
export function contacts(car, vehicles) {
  let hit = 0
  function resolve(nx, nz, overlap, vx = 0, vz = 0) {
    car.x += nx * overlap
    car.z += nz * overlap
    const closing = (vx - car.vx) * nx + (vz - car.vz) * nz
    if (closing <= 0) return
    car.vx += nx * closing * 1.17
    car.vz += nz * closing * 1.17
    hit = Math.max(hit, closing)
  }
  for (const u of [-1.22, 1.22]) {
    const x = car.x + Math.sin(car.yaw) * u,
      z = car.z - Math.cos(car.yaw) * u
    const dx = x - 120 * Math.round(x / 120),
      dz = z - 120 * Math.round(z / 120)
    const ax = Math.abs(dx),
      az = Math.abs(dz)
    if (Math.abs(x) > 488) resolve(-Math.sign(x), 0, Math.abs(x) - 488)
    if (Math.abs(z) > 488) resolve(0, -Math.sign(z), Math.abs(z) - 488)
    if (ax > 8 && az > 8) {
      if (ax < az) resolve(-Math.sign(dx), 0, ax - 8)
      else resolve(0, -Math.sign(dz), az - 8)
    }
    for (const v of vehicles) {
      if (Math.abs(v.x - x) > 4 || Math.abs(v.z - z) > 4) continue
      const sx = Math.sin(v.yaw),
        cz = Math.cos(v.yaw)
      const f = clamp((x - v.x) * sx - (z - v.z) * cz, -1.2, 1.2)
      const ox = x - v.x - sx * f,
        oz = z - v.z + cz * f,
        d = Math.hypot(ox, oz)
      if (d < 1.92 && d > 0.00001) resolve(ox / d, oz / d, 1.92 - d, v.vx, v.vz)
    }
  }
  return hit
}
