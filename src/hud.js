import { angle, clock } from './race.js'
import { grid } from './courses.js'
export const $ = (id) => document.getElementById(id)
const m = $('map').getContext('2d'),
  g = $('tach').getContext('2d')
const tau = Math.PI * 2
function circle(c, x, y, r, color, width = 0) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  if (width) {
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}
function mini(car, race, vehicles) {
  m.clearRect(0, 0, 420, 420)
  m.save()
  m.translate(210, 210)
  circle(m, 0, 0, 195, '#11182ada')
  m.clip()
  m.rotate(-car.yaw)
  m.translate(-car.x * 1.24, -car.z * 1.24)
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      const x = 148.8 * i,
        z = 148.8 * j
      if (Math.abs(x - car.x * 1.24) > 350 || Math.abs(z - car.z * 1.24) > 350) continue
      if (i !== 4 && j !== 4) {
        m.fillStyle = '#323951'
        m.fillRect(x + 14, z + 14, 54, 72)
        m.fillRect(x + 74, z + 14, 60, 72)
        m.fillRect(x + 14, z + 92, 120, 42)
        m.fillStyle = '#424960'
        m.fillRect(x + 21, z + 22, 39, 55)
        m.fillRect(x + 78, z + 23, 48, 55)
      }
      m.fillStyle = '#b6bfcd'
      if (i !== 4) m.fillRect(x - 8, z - 8, 165, 16)
      if (j !== 4) m.fillRect(x - 8, z - 8, 16, 165)
    }
  if (race.active) {
    const route = race.route
    m.beginPath()
    const [x, z] = route[race.next - 1] || grid
    m.moveTo(x * 1.24, z * 1.24)
    for (const [tx, tz] of route.slice(race.next)) m.lineTo(tx * 1.24, tz * 1.24)
    m.lineWidth = 11
    m.strokeStyle = '#10dac7'
    m.stroke()
    const [a, b] = route[race.next]
    circle(m, a * 1.24, b * 1.24, 14, 'white', 6)
    if (race.ghost) circle(m, race.ghost.x * 1.24, race.ghost.z * 1.24, 10, '#82ffff', 5)
  }
  for (const v of vehicles) circle(m, v.x * 1.24, v.z * 1.24, 4, '#313749')
  for (const v of race.rivals) circle(m, v.x * 1.24, v.z * 1.24, 8, '#fc4')
  m.restore()
  circle(m, 210, 210, 197, '#ffffffb0', 4)
  const x = 210 - 182 * Math.sin(car.yaw),
    y = 210 - 182 * Math.cos(car.yaw)
  circle(m, x, y, 22, '#161a2e')
  m.fillStyle = 'white'
  m.font = 'bold 23px Arial'
  m.textAlign = 'center'
  m.fillText('N', x, y + 8)
  m.beginPath()
  m.moveTo(210, 180)
  m.lineTo(230, 231)
  m.lineTo(210, 223)
  m.lineTo(190, 231)
  m.closePath()
  m.fillStyle = '#ff3057'
  m.fill()
  m.strokeStyle = 'white'
  m.lineJoin = 'round'
  m.lineWidth = 5
  m.stroke()
}
function gauge(car) {
  g.clearRect(0, 0, 510, 420)
  const start = Math.PI * 0.79,
    span = Math.PI * 1.42
  for (let i = 0; i <= 80; i++) {
    const a = start + (span * i) / 80,
      x = Math.cos(a),
      y = Math.sin(a)
    const major = i % 10 === 0,
      red = i >= 65
    const live = i <= car.rpm / 100
    const col = red ? '#ff3458' : live ? '#fff' : '#ffffff95'
    g.beginPath()
    g.moveTo(255 + x * 241, 248 + y * 241)
    g.lineTo(255 + x * (major ? 211 : 226), 248 + y * (major ? 211 : 226))
    g.lineWidth = major ? 5 : 2.5
    g.strokeStyle = col
    g.stroke()
    if (major) {
      g.font = 'italic bold 21px Arial'
      g.textAlign = 'center'
      g.fillStyle = red ? '#ff5271' : '#fff'
      g.fillText(i / 10, 255 + x * 191, 256 + y * 191)
    }
  }
  for (const [v, c] of [
    [1, '#ffffff40'],
    [car.rpm / 8000, '#fff'],
  ]) {
    g.beginPath()
    g.arc(255, 248, 219, start, start + span * v)
    g.strokeStyle = c
    g.lineWidth = 8
    g.stroke()
  }
  const n = Math.round(Math.hypot(car.vx, car.vz) * 3.6)
  const html = `<span>${'0'.repeat(Math.max(0, 3 - String(n).length))}</span>${n}`
  if ($('speed').innerHTML !== html) $('speed').innerHTML = html
  $('gear').textContent = car.gear === -1 ? 'R' : car.gear
}
const districts = [
  ['Shinjuku', '新宿'],
  ['Shibuya', '渋谷'],
  ['Ueno', '上野'],
  ['Ginza', '銀座'],
  ['Ikebukuro', '池袋'],
]
export function hud(car, race, vehicles) {
  const route = race.route
  mini(car, race, vehicles)
  gauge(car)
  const [name, area] = districts[car.x < -140 ? 4 : car.z > 160 ? 1 : car.z < -190 ? 2 : car.x > 140 ? 3 : 0]
  $('district').textContent = name
  $('area').textContent = area
  $('navigator').hidden = !race.active
  $('mode').textContent = race.active
    ? `${race.solo ? 'TRIAL' : `P${race.place}/3`}   ·   GATE ${race.next + 1}/${route.length}`
    : race.closedRoads ? 'RETRY  ·  R TO ROAM' : race.solo ? 'TIME TRIAL' : 'STREET RACE'
  $('title').textContent = race.active ? clock(Math.max(0, race.time)) + '  ·  Leave' : race.course.name
  $('center').classList.toggle('result', Boolean(race.result))
  $('center').textContent = race.active
    ? race.time < 0
      ? Math.ceil(-race.time)
      : race.time < 0.75
        ? 'GO!'
        : ''
    : race.result || ''
  const split = $('split')
  split.hidden = !race.result && !(race.active && race.next > 0)
  if (!split.hidden) {
    const delta = race.delta
    const comparison = delta === null
      ? clock(race.splits.at(-1))
      : `${delta > 0 ? '+' : ''}${delta.toFixed(2)} s vs PB`
    split.dataset.pace = delta === null ? '' : delta > 0 ? 'behind' : 'ahead'
    split.textContent = race.result
      ? `${Math.round(race.topSpeed)} km/h peak · ${comparison}${race.record.sessionOnly ? ' · Session only' : ''}`
      : `G${race.next}  ·  ${comparison}`
  }
  if (race.active) {
    const [x, z] = route[race.next]
    const a = angle(Math.atan2(x - car.x, car.z - z) - car.yaw)
    const dir = Math.abs(a) > 2.4 ? '↶' : a < -0.46 ? '←' : a > 0.46 ? '→' : '↑'
    $('navigator').textContent =
      `${dir}   ${Math.round(Math.hypot(x - car.x, z - car.z))} m   ·   ${race.course.notes[race.next]}`
  }
  document.querySelector('footer').style.opacity = Math.abs(car.speed) > 3 || race.active ? 0 : 1
}
