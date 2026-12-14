import test from 'node:test'
import assert from 'node:assert/strict'
import { Car } from '../src/drive.js'

const dt = 1 / 120
function run(car, seconds, input = {}, wet = 0) {
  for (let i = 0; i < Math.round(seconds / dt); i++) car.step(dt, input, wet)
  return car
}

function rolling(speed) {
  const car = new Car(0, 0, 0)
  car.vz = -speed
  return car
}

test('heading, external collision impulses and reset use world coordinates', () => {
  const car = run(new Car(2, 3, Math.PI / 2), 1, { throttle: 1 })
  assert.ok(car.x > 4 && Math.abs(car.z - 3) < 1e-8)
  car.vx = -4
  car.vz = 2
  assert.ok(Math.abs(car.speed + 4) < 1e-8)
  const { x, z } = car
  car.step(dt, {})
  assert.ok(car.x < x && car.z > z)
  car.reset(-3, 5, 0.5)
  assert.deepEqual(car, new Car(-3, 5, 0.5))
})

test('full throttle shifts through six gears, drops rpm and downshifts under braking', () => {
  const car = rolling(0)
  const gears = new Set()
  let peak = 0,
    drop = 0
  for (let i = 0; i < 22 * 120; i++) {
    car.step(dt, { throttle: 1 })
    gears.add(car.gear)
    assert.ok(car.rpm >= 900 && car.rpm <= 7200)
    peak = Math.max(peak, car.rpm)
    drop = Math.max(drop, peak - car.rpm)
  }
  assert.deepEqual([...gears], [1, 2, 3, 4, 5, 6])
  assert.ok(drop > 1000 && car.speed > 50 && car.z < 0)
  run(car, 3, { brake: 1 })
  assert.ok(car.gear < 5 && car.pitch < 0)
})

test('brake stops first, then reverses; throttle brings the car forward again', () => {
  const car = rolling(16)
  for (let i = 0; i < 300 && car.speed > 0.01; i++) car.step(dt, { brake: 1 })
  assert.ok(Math.abs(car.speed) < 0.01 && car.gear === 1)
  run(car, 0.1, { brake: 1 })
  assert.ok(Math.abs(car.speed) < 0.01)
  run(car, 2, { brake: 1 })
  assert.ok(car.speed < -5 && car.gear === -1)
  run(car, 0.5, { brake: 1, steer: 1 })
  assert.ok(car.yaw < 0)
  run(car, 2, { throttle: 1 })
  assert.ok(car.speed > 2 && car.gear === 1)
})

test('right turn is positive, left is mirrored, steering lock falls with speed', () => {
  const right = run(rolling(16), 0.5, { steer: 1 })
  const left = run(rolling(16), 0.5, { steer: -1 })
  const fast = run(rolling(36), 0.5, { steer: 1 })
  assert.ok(right.x > 0 && right.yaw > 0 && right.roll > 0 && right.steer > 0)
  assert.equal(left.x, -right.x)
  assert.equal(left.yaw, -right.yaw)
  assert.ok(fast.steer < right.steer / 2)
})

test('wet tires have less cornering authority and need more stopping distance', () => {
  const dry = run(rolling(16), 0.5, { steer: 1 })
  const wet = run(rolling(16), 0.5, { steer: 1 }, 1)
  assert.ok(wet.x < dry.x && wet.slip > dry.slip)
  const stop = (rain) => {
    const car = rolling(20)
    for (let i = 0; i < 480 && car.speed > 0.01; i++) car.step(dt, { brake: 1 }, rain)
    assert.ok(Math.abs(car.speed) < 0.01)
    return -car.z
  }
  assert.ok(stop(1) > stop(0) * 1.2)
})

test('handbrake breaks rear traction and releasing it lets the car straighten', () => {
  const normal = run(rolling(16), 0.5, { steer: 1 })
  const drift = run(rolling(16), 0.5, { steer: 1, handbrake: true })
  assert.ok(drift.slip > 0.9 && drift.yaw > normal.yaw && drift.speed < normal.speed)
  run(drift, 3)
  assert.ok(drift.slip < 0.01 && Math.abs(drift.roll) < 0.001 && drift.speed > 0)
})

test('suspension responds to acceleration and road travel, then settles at rest', () => {
  const car = run(rolling(0), 2, { throttle: 1 })
  assert.ok(car.pitch > 0 && Math.abs(car.heave) > 0.0001)
  run(car, 7, { handbrake: true })
  for (const key of ['speed', 'heave', 'pitch', 'roll', 'slip']) assert.ok(Math.abs(car[key]) < 1e-5, key)
})
