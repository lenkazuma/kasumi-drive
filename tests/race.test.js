import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three/webgpu'
import { Car } from '../src/drive.js'
import { Race, contacts, route } from '../src/race.js'
import { makeLife } from '../src/life.js'

const records = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    setItem: (k, v) => records.set(k, v),
    getItem: (k) => records.get(k),
  },
})

test('countdown, gate order, finish and best time', () => {
  const car = new Car(),
    race = new Race()
  race.start(car)
  car.z = 0
  race.update(2, car, [], 0)
  assert.equal(race.next, 0)
  car.z = -120
  race.update(2, car, [], 0)
  assert.equal(race.next, 0)
  for (const [x, z] of route) {
    car.x = x
    car.z = z
    race.update(1 / 120, car, [], 0)
  }
  assert.equal(race.active, false)
  assert.equal(new Race().best, race.time)
  race.start(car)
  race.cancel()
  assert.equal(race.rivals.length, 0)
})

test('both rivals complete the route with traffic; a parked car stays clear', () => {
  const car = new Car(),
    race = new Race(),
    life = makeLife(new Scene())
  race.start(car)
  life.clearGrid()
  for (let i = 0; i < 60 * 60; i++) {
    life.update(1 / 60, car, 1, race.rivals)
    race.update(1 / 60, car, life.vehicles, 1)
    assert.equal(contacts(car, life.vehicles), 0)
    for (const ai of race.rivals) {
      assert.ok(Math.min(...[ai.x, ai.z].map((v) => Math.abs(v - 120 * Math.round(v / 120)))) <= 8)
    }
  }
  assert.deepEqual(
    race.rivals.map((a) => a.next),
    [route.length, route.length],
  )
  assert.equal(car.z, 44)
})

test('curbs, city limits and vehicle impacts push the chassis back onto the road', () => {
  const car = new Car(8.2, 28, 0)
  car.vx = 15
  assert.equal(contacts(car, []), 15)
  assert.ok(car.vx <= 0 && car.x <= 8)
  car.reset(0, -487, 0)
  car.vz = -9
  assert.ok(contacts(car, []) > 0 && car.vz > 0)
  car.reset(0, 0, 0)
  car.vz = -15
  assert.ok(contacts(car, [{ x: 0, z: -3.8, yaw: 0, vx: 0, vz: 0 }]) > 0)
  assert.ok(car.z > 0 && car.vz > 0)
})
