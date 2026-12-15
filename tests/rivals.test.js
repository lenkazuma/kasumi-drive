import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three/webgpu'
import { Car } from '../src/drive.js'
import { Race } from '../src/race.js'
import { courses } from '../src/courses.js'
import { makeLife } from '../src/life.js'

const dt = 1 / 120
const parked = (x, z, yaw = 0) => ({ x, z, yaw, vx: 0, vz: 0 })

function setup() {
  const car = new Car(),
    race = new Race()
  race.start(car)
  race.time = 0
  race.rivals.shift()
  const [ai] = race.rivals
  return { ai, car, race }
}

// Independently project the model footprints onto both pairs of local axes.
// Positive clearance on any one axis means the bodies are disjoint.
function clearance(a, b, traffic = false) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  if (Math.abs(dx) > 6 || Math.abs(dz) > 6) return Infinity
  let gap = -Infinity
  for (const theta of [a.yaw, b.yaw]) {
    for (const axis of [theta, theta + Math.PI / 2]) {
      const projection = Math.abs(dx * Math.cos(axis) + dz * Math.sin(axis))
      const extent = (angle, w, l) =>
        w * Math.abs(Math.cos(angle - axis)) + l * Math.abs(Math.sin(angle - axis))
      const span =
        extent(a.yaw, 1.035, 2.325) + (traffic ? extent(b.yaw, 0.92, 2.3) : extent(b.yaw, 1.035, 2.325))
      gap = Math.max(gap, projection - span)
    }
  }
  return gap
}

test('Shinjuku straight: a rival can pass a stationary car but never through it', () => {
  const { race, car, ai } = setup()
  const blocker = parked(-2.4, -60)
  for (let i = 0; i < 1200; i++) {
    race.update(dt, car, [blocker], 0)
    assert.ok(clearance(ai, blocker, true) >= 0)
  }
  assert.ok(ai.z < -65)
  assert.deepEqual(blocker, parked(-2.4, -60))
})

test('boxed in: brake, stop against traffic and accelerate again when it clears', () => {
  const { race, car, ai } = setup()
  Object.assign(ai, { z: -38, next: 1, vz: -26, pace: 26 })
  const queue = [-6.3, -2.4, 0, 2.4, 6.3].map((x) => parked(x, -48))
  for (let i = 0; i < 120; i++) {
    race.update(dt, car, queue, 1)
    assert.ok(ai.z >= -48 + 4.63)
    if (i === 12) assert.ok(ai.braking && ai.pace < 26)
  }
  assert.ok(ai.pace < 1)
  for (let i = 0; i < 480; i++) race.update(dt, car, [], 1)
  assert.ok(ai.z < -53 && ai.pace > 5)
})

test('a moving broadside hit separates both bodies and does not mutate lane traffic', () => {
  const { race, car, ai } = setup()
  const crossing = { ...parked(-7, 0, Math.PI / 2), vx: 10 }
  Object.assign(ai, { x: 0, z: 5, vz: -9, pace: 9 })
  for (let i = 0; i < 120; i++) {
    crossing.x += crossing.vx * dt
    race.update(dt, car, [crossing], 0)
    assert.ok(clearance(ai, crossing, true) >= 0)
  }
  assert.ok(Math.abs(crossing.x - 3) < 1e-8)
})

test('opponents exchange impulses with one another and with the player, not a ghost or a finisher', () => {
  for (const player of [true, false]) {
    const { race, car, ai } = setup()
    const target = player ? car : { ...ai }
    if (!player) race.rivals.push(target)
    target.z = 29.25
    ai.pace = 24
    ai.vz = -24
    const hit = race.update(dt, car, [], 0)
    assert.ok(ai.pace < 18 && target.vz < -5)
    assert.ok(clearance(ai, target) >= 0)
    assert.equal(hit > 0, player)
  }
  const { race, car, ai } = setup()
  race.rivals.push({ ...ai, next: race.route.length })
  race.record.frames = [
    [0, -240, 3400, 0],
    [100, -240, 3400, 0],
  ]
  race.update(dt, car, [], 0)
  assert.ok(race.ghost)
  assert.equal(ai.x, -2.4)
  assert.ok(ai.z < 34 && ai.z > 33.99)
})

test('rivals cannot drive into a block or out of the city', () => {
  for (const x of [7.8, 487.8]) {
    const { race, car, ai } = setup()
    Object.assign(ai, { x, z: 44, yaw: Math.PI / 2, vx: 20, pace: 20 })
    race.update(dt, car, [], 0)
    assert.ok(ai.x + 2.325 <= (x > 480 ? 489 : 9))
    assert.ok(ai.pace < 1)
  }
})

test('traffic beyond the player draw distance is still collidable near a rival', () => {
  const { car, ai } = setup()
  const life = makeLife(new Scene())
  ai.z = -320
  life.advance(dt, car, [ai])
  assert.ok(life.vehicles.some((v) => Math.hypot(v.x - ai.x, v.z - ai.z) < 65))
  life.advance(dt, car, [ai], true)
  assert.equal(life.vehicles.length, 0)
})

for (const course of courses) {
  test(`${course.name}: full street traffic, dry and wet, both rivals clear every gate without overlap`, () => {
    for (const wet of [0, 1]) {
      const car = new Car(),
        race = new Race(),
        life = makeLife(new Scene())
      race.start(car, course)
      for (let i = 0; i < (course.targets[2] + 25) / dt; i++) {
        const active = race.rivals.filter((a) => a.next < course.gates.length)
        if (!active.length) break
        life.advance(dt, car, active)
        race.update(dt, car, life.vehicles, wet)
        for (const ai of active) {
          assert.ok(Number.isFinite(ai.pace))
          assert.ok(clearance(ai, car) >= 0)
          for (const v of life.vehicles) {
            if (clearance(ai, v, true) < 0)
              assert.fail(`Traffic overlap: wet=${wet}, t=${race.time}, gate=${ai.next}`)
          }
        }
        if (active.length === 2) assert.ok(clearance(...active) >= 0)
      }
      assert.ok(race.rivals.every((a) => a.next === course.gates.length))
    }
  })
}
