import { courses, grid, medal } from './courses.js'
import { capture, playback, Records } from './records.js'
import { solveContacts } from './contacts.js'
export { contacts } from './contacts.js'

export const route = courses[0].gates
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const dist = (p, [x, z]) => Math.hypot(p.x - x, p.z - z)
export function clock(t) {
  const ticks = Math.round(t * 100)
  return `${Math.floor(ticks / 6000)}:${((ticks % 6000) / 100).toFixed(2).padStart(5, '0')}`
}
export class Race {
  course = courses[0]
  solo = false
  showGhost = true
  records = new Records()
  active = false
  rivals = []

  get record() {
    return this.records.get(this.course, this.solo)
  }
  get best() {
    return this.record.time
  }
  get route() {
    return this.course.gates
  }
  start(car, course = this.course, solo = this.solo) {
    this.course = course
    this.solo = solo
    this.closedRoads = solo
    car.reset(-2.4, grid[1], 0)
    this.frames = []
    capture(this.frames, 0, car)
    this.splits = []
    this.delta = null
    this.ghost = null
    this.topSpeed = 0
    this.next = 0
    this.place = 3
    this.active = true
    this.time = -3
    this.result = null
    this.rivals = solo ? [] : [-6.3, -2.4].map((x, i) => ({
      x,
      z: 42 - i * 8,
      yaw: 0,
      pace: 0,
      next: 0,
      vx: 0,
      vz: 0,
      max: 25 + i * 3.4,
      offset: i ? 2.4 : 6.3,
      lane: i ? 2.4 : 6.3,
      stopped: 0,
      reverse: 0,
    }))
  }
  cancel() {
    this.active = false
    this.closedRoads = false
    this.ghost = null
    this.rivals = []
    this.result = null
  }
  update(dt, car, traffic, wet) {
    if (!this.active) {
      if (this.result && (this.resultTime -= dt) <= 0) this.result = null
      return
    }
    this.time += dt
    if (this.time < 0) return 0
    const route = this.route
    this.topSpeed = Math.max(this.topSpeed, Math.hypot(car.vx, car.vz) * 3.6)
    this.ghost = this.showGhost ? playback(this.record.frames, this.time) : null
    const hit = this.updateRivals(Math.min(dt, this.time), car, traffic, wet)
    if (dist(car, route[this.next]) < 11.5) {
      const bestSplit = this.record.splits[this.next]
      this.delta = bestSplit === undefined ? null : this.time - bestSplit
      this.splits.push(this.time)
      this.next++
    }
    const finished = this.next === route.length
    capture(this.frames, this.time, car, finished)
    const progress = (p, k) => (k === route.length ? Infinity : k * 1000 - dist(p, route[k]))
    const score = progress(car, this.next)
    this.place = 1 + this.rivals.filter((a) => progress(a, a.next) > score || a.next === route.length).length
    if (finished) this.finish()
    return hit
  }
  finish() {
    const improved = this.time < this.best
    if (improved) {
      this.records.save(this.course, this.solo, { time: this.time, splits: this.splits, frames: this.frames })
    }
    const award = medal(this.course, this.time)
    this.result = [
      this.solo ? 'Time trial' : `P${this.place} / 3`,
      clock(this.time),
      award,
      improved ? 'NEW BEST' : '',
    ].filter(Boolean).join('  ·  ')
    this.resultTime = 7
    this.active = false
    this.ghost = null
    this.rivals = []
  }
  updateRivals(dt, car, traffic, wet) {
    const route = this.route
    const drivers = [car, ...this.rivals.filter((a) => a.next < route.length)]
    const obstacles = drivers.concat(traffic)
    for (let i = 1; i < drivers.length; i++) {
      const ai = drivers[i]
      const target = route[ai.next],
        prev = route[ai.next - 1] || grid
      const d = dist(ai, target)
      const dir = Math.atan2(target[0] - prev[0], prev[1] - target[1])
      const note = this.course.notes[ai.next]
      const corner = note === 'Left' || note === 'Right'
      const sx = Math.sin(dir),
        cz = Math.cos(dir)
      const lateral = (target[0] - ai.x) * cz + (target[1] - ai.z) * sx
      const ahead = (target[0] - ai.x) * sx - (target[1] - ai.z) * cz
      const limit = planPass(ai, lateral, sx, cz, obstacles, corner ? ahead : Infinity, wet)
      const lane = ai.lane
      // Aim a few car lengths ahead instead of steering at a gate up to 120 m away.
      const back = Math.max(0, ahead - Math.max(5, ai.pace * 0.48))
      const x = target[0] - sx * back - cz * lane
      const z = target[1] + cz * back - sx * lane
      // When pinned nose-first against a stopped car, back up for steering
      // room. Reverse moves through the same solver, never a position warp.
      const backing = ai.reverse > 0
      const wanted = backing ? dir : Math.atan2(x - ai.x, ai.z - z)
      ai.yaw += clamp(angle(wanted - ai.yaw), -dt * 1.8, dt * 1.8)
      const desired =
        (corner ? Math.min(ai.max, Math.sqrt(104 + 18 * Math.max(0, d - 5))) : ai.max) * (1 - wet * 0.065)
      const targetSpeed = backing ? -3.5 : Math.min(limit, desired)
      ai.braking = targetSpeed < ai.pace - 0.3
      ai.pace += clamp(targetSpeed - ai.pace, -dt * 9, dt * 6.4)
      ai.vx = Math.sin(ai.yaw) * ai.pace
      ai.vz = -Math.cos(ai.yaw) * ai.pace
      ai.x += ai.vx * dt
      ai.z += ai.vz * dt
    }
    const hit = solveContacts(drivers, traffic)
    for (let i = 1; i < drivers.length; i++) {
      const ai = drivers[i]
      // Carry the impact through to the next steering step, including a full stop.
      ai.pace = clamp(ai.vx * Math.sin(ai.yaw) - ai.vz * Math.cos(ai.yaw), ai.reverse > 0 ? -3.5 : 0, ai.max)
      ai.stopped = ai.reverse <= 0 && ai.pace < 0.5 ? ai.stopped + dt : 0
      ai.reverse = Math.max(0, ai.reverse - dt)
      if (ai.stopped > 0.65) ai.reverse = 0.85
      const note = this.course.notes[ai.next]
      if (dist(ai, route[ai.next]) < (note === 'Left' || note === 'Right' ? 5.4 : 9)) ai.next++
    }
    return hit
  }
}

// Compare the two left-hand lanes and the centre passing line in road space.
// Keep the selected line while alongside a slower car, then return when clear.
const lanes = [6.3, 2.4, 0]
function planPass(ai, lateral, sx, cz, obstacles, toTurn, wet) {
  const preferred = toTurn < 52 || ai.reverse > 0 ? 0 : ai.offset
  const cost = lanes.map((lane) => Math.abs(lane - preferred) + (lane === ai.lane ? 0 : 2))
  const limits = [Infinity, Infinity, Infinity]
  for (const v of obstacles) {
    if (v === ai) continue
    const dx = v.x - ai.x, dz = v.z - ai.z
    const ahead = dx * sx - dz * cz
    if (ahead < -7 || ahead > Math.min(toTurn + 3, 22 + ai.pace * 1.3)) continue
    const side = dx * cz + dz * sx
    if (Math.abs(side) > 12) continue
    const otherLane = lateral - side
    const speed = (v.vx ?? 0) * sx - (v.vz ?? 0) * cz
    const crossing = Math.abs(Math.cos(v.yaw) * sx - Math.sin(v.yaw) * cz) > 0.65
    if (crossing && Math.abs(otherLane) > 7.5) continue
    const width = crossing ? 3.6 : 2.25
    const closing = ahead > 0 && Math.abs(side) < width && speed < ai.pace + 1
    const gap = Math.max(0, ahead - (crossing ? 4.4 : 5.3))
    const follow = closing ? Math.sqrt(Math.max(0, speed) ** 2 + (18 - 4 * wet) * gap) : Infinity
    for (let j = 0; j < lanes.length; j++) {
      const blocked = Math.abs(lanes[j] - otherLane) < width
      const cutsAcross = (lanes[j] - otherLane) * side < 0
      if (blocked) cost[j] += 80 - Math.max(0, ahead)
      else if (cutsAcross && ahead < Math.max(8, ai.pace)) cost[j] += 100
      // If the planned line clears the other car, keep enough speed to
      // complete the lane change. A genuinely blocked line must stop.
      limits[j] = Math.min(limits[j], blocked ? follow : Math.max(5, follow))
    }
  }
  const choice = toTurn < 11 ? 2 : cost.indexOf(Math.min(...cost))
  ai.lane = lanes[choice]
  return limits[choice]
}
