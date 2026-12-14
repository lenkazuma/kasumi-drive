import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three/webgpu'
import { Car } from '../src/drive.js'
import { makeLife } from '../src/life.js'
import { courses, grid, medal } from '../src/courses.js'
import { Race, clock } from '../src/race.js'
import { capture, playback } from '../src/records.js'

const data = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key) => data.get(key),
    setItem: (key, value) => data.set(key, value),
  },
})

test('every block has a gate and every course ends on the common grid', () => {
  assert.deepEqual(courses.map((c) => c.distance), [960, 1680, 2640])
  for (const course of courses) {
    let [x, z] = grid
    for (const [tx, tz] of course.gates) {
      assert.notEqual(tx === x, tz === z)
      assert.ok(Math.hypot(x - tx, z - tz) <= 120)
      assert.ok(Math.max(Math.abs(tx), Math.abs(tz)) <= 480)
      x = tx
      z = tz
    }
    assert.deepEqual([x, z], grid)
    assert.equal(course.notes.at(-1), 'Finish')
    assert.deepEqual(course.targets.map((t) => medal(course, t)), ['Gold', 'Silver', 'Bronze'])
    assert.equal(medal(course, Infinity), '')
  }
  assert.equal(courses[1].notes[1], 'Left')
  assert.equal(courses[0].notes[1], 'Right')
  assert.equal(clock(59.999), '1:00.00')
})

for (const course of courses) {
  test(`${course.name}: both opponents stay on the road and finish in dry and wet conditions`, () => {
    for (const wet of [0, 1]) {
      const race = new Race(), car = new Car()
      race.start(car, course)
      for (let i = 0; i < course.targets[2] * 120; i++) {
        race.update(1 / 120, car, [], wet)
        for (const ai of race.rivals) {
          assert.ok([ai.x, ai.z].some((v) => Math.abs(v - 120 * Math.round(v / 120)) <= 8))
        }
      }
      assert.ok(race.rivals.every((r) => r.next === course.gates.length))
    }
  })
}

function complete(race, car, course, solo, step = 1) {
  race.start(car, course, solo)
  race.update(3, car, [], 0)
  for (const [x, z] of course.gates) {
    Object.assign(car, { x, z })
    race.update(step, car, [], 0)
  }
}

test('a PB replays only on its own course and mode; slower runs retain the old splits', () => {
  data.clear()
  const race = new Race(), car = new Car(), course = courses[1]
  complete(race, car, course, true)
  assert.match(race.result, /Gold.*NEW BEST/)
  assert.equal(race.records.get(course, false).time, Infinity)
  assert.equal(race.records.get(courses[0], true).time, Infinity)
  const retry = new Race()
  retry.start(car, course, true)
  assert.equal(retry.rivals.length, 0)
  retry.update(3.5, car, [], 0)
  assert.equal(retry.ghost.z, 22)
  retry.showGhost = false
  retry.update(0.1, car, [], 0)
  assert.equal(retry.ghost, null)
  complete(retry, car, course, true, 2)
  assert.doesNotMatch(retry.result, /NEW BEST/)
  assert.equal(retry.delta, course.gates.length)
  assert.equal(retry.best, course.gates.length)
  retry.start(car)
  assert.equal(retry.delta, null)
  assert.equal(retry.splits.length, 0)
  assert.equal(retry.solo, true)
  assert.equal(retry.course, course)
})

test('closed roads remove visible and collidable traffic until returning to free roam', () => {
  const life = makeLife(new Scene()), car = new Car(), race = new Race()
  complete(race, car, courses[0], true)
  life.update(1 / 60, car, 0, [], race.closedRoads)
  assert.equal(life.vehicles.length, 0)
  race.cancel()
  life.update(1 / 60, car, 0, [], race.closedRoads)
  assert.ok(life.vehicles.length > 0)
})

test('ghost takes short arc across ±π, stops at finish and caps long recordings', () => {
  const frames = []
  capture(frames, 0, { x: 0, z: 1, yaw: 3.13 })
  capture(frames, 0.05, { x: 1, z: 1, yaw: 0 })
  capture(frames, 0.1, { x: 2, z: 1, yaw: -3.13 })
  assert.equal(frames.length, 2)
  assert.ok(Math.abs(playback(frames, 0.05).yaw - Math.PI) < 1e-6)
  assert.equal(playback(frames, 0.05).x, 1)
  assert.equal(playback(frames, -1), null)
  assert.equal(playback(frames, 0.11), null)
  capture(frames, 601, new Car())
  assert.equal(frames.length, 0)
})

test('legacy Shinjuku time, malformed replay and unavailable writes degrade gracefully', (t) => {
  data.clear()
  data.set('kasumi.best', '68')
  data.set('kasumi.v1.shinjuku.street', '{')
  assert.equal(new Race().best, 68)
  data.set('kasumi.v1.shinjuku.street', JSON.stringify({ time: 62, splits: [-5], frames: [[0], null] }))
  assert.deepEqual(new Race().record, { time: 62, splits: [], frames: [] })
  t.mock.method(localStorage, 'setItem', () => { throw new Error('quota') })
  const race = new Race()
  complete(race, new Car(), courses[0], false)
  assert.equal(race.record.sessionOnly, true)
  assert.equal(race.best, 9)
})
