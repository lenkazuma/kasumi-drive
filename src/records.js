const maxDuration = 600
const sampleRate = 10
const validTime = (value) => Number.isFinite(value) && value > 0
const key = (course, solo) => `kasumi.v1.${course.id}.${solo ? 'trial' : 'street'}`

// Timestamp in ms, position in cm, heading in milliradians. Keep the final
// pose even when the finish is between samples. Very long runs keep splits only.
export function capture(frames, time, car, finish = false) {
  if (time > maxDuration) {
    frames.length = 0
    return
  }
  const ms = Math.round(time * 1000)
  const last = frames.at(-1)
  if (last && ms - last[0] < 1000 / sampleRate && !finish) return
  if (last && ms === last[0]) frames.pop()
  frames.push([ms, Math.round(car.x * 100), Math.round(car.z * 100), Math.round(car.yaw * 1000)])
}

export function playback(frames, time) {
  const ms = time * 1000
  if (!frames.length || ms < 0 || ms > frames.at(-1)[0]) return null
  let lo = 0, hi = frames.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (frames[mid][0] <= ms) lo = mid
    else hi = mid
  }
  const a = frames[lo], b = frames[hi]
  const t = hi === lo ? 0 : Math.max(0, (ms - a[0]) / (b[0] - a[0]))
  const rotation = (b[3] - a[3]) / 1000
  return {
    x: (a[1] + t * (b[1] - a[1])) / 100,
    z: (a[2] + t * (b[2] - a[2])) / 100,
    yaw: a[3] / 1000 + t * Math.atan2(Math.sin(rotation), Math.cos(rotation)),
  }
}

function validFrames(frames, time) {
  return Array.isArray(frames) && frames.length >= 2 && frames.length <= maxDuration * sampleRate + 2 &&
    frames[0]?.[0] === 0 && frames.at(-1)?.[0] === Math.round(time * 1000) &&
    frames.every((f, i) => Array.isArray(f) && f.length === 4 && f.every(Number.isSafeInteger) &&
      Math.max(Math.abs(f[1]), Math.abs(f[2])) <= 50000 && (!i || f[0] > frames[i - 1][0]))
}

function load(course, solo) {
  const record = { time: Infinity, splits: [], frames: [] }
  try {
    if (course.id === 'shinjuku' && !solo) {
      const legacy = Number(localStorage.getItem('kasumi.best'))
      if (validTime(legacy)) record.time = legacy
    }
    const data = JSON.parse(localStorage.getItem(key(course, solo)) || 'null')
    if (validTime(data?.time) && data.time <= record.time) {
      record.time = data.time
      if (Array.isArray(data.splits) && data.splits.length === course.gates.length &&
          data.splits.at(-1) === data.time &&
          data.splits.every((t, i) => validTime(t) && (!i || t > data.splits[i - 1]))) {
        record.splits = data.splits
      }
      if (validFrames(data.frames, data.time)) record.frames = data.frames
    }
  } catch {
    // Private browsing and damaged saves must not prevent a race from starting.
  }
  return record
}

export class Records {
  cache = new Map()

  get(course, solo) {
    const id = key(course, solo)
    if (!this.cache.has(id)) this.cache.set(id, load(course, solo))
    return this.cache.get(id)
  }

  save(course, solo, record) {
    const id = key(course, solo)
    this.cache.set(id, record)
    try {
      localStorage.setItem(id, JSON.stringify(record))
    } catch {
      record.sessionOnly = true
    }
  }
}
