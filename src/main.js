import * as T from 'three/webgpu'
import { pass } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Car } from './drive.js'
import { Sound } from './sound.js'
import { map, paper } from './art.js'
import { city } from './city.js'
import { atmosphere } from './weather.js'
import { makeLife } from './life.js'
import { aeroKit, tireSpray } from './garage.js'
import { Race, angle, contacts } from './race.js'
import { grid } from './courses.js'
import { raceBoard } from './board.js'
import { $, hud } from './hud.js'

function ghostCar(source) {
  const root = source.clone(true)
  const material = new T.MeshBasicMaterial({
    color: 0x85fffa, transparent: true, opacity: 0.24, depthWrite: false,
  })
  root.traverse((part) => {
    if (part.isMesh) part.material = material
  })
  return {
    root,
    update(pose, player) {
      const distance = pose ? Math.hypot(pose.x - player.x, pose.z - player.z) : 0
      root.visible = distance > 2
      if (!root.visible) return
      material.opacity = Math.min(0.24, (distance - 2) * 0.05)
      root.position.set(pose.x, 0, pose.z)
      root.rotation.y = -pose.yaw
    },
  }
}

function sportsCar(source, color) {
  const body = source.clone(true),
    root = new T.Group()
  root.add(body)
  let paint, tail
  body.traverse((o) => {
    if (!o.isMesh) return
    if (o.material.name === 'Paint') {
      paint = o.material = o.material.clone()
      paint.color.setHex(color)
    }
    if (o.material.name === 'Tail') {
      tail = o.material = o.material.clone()
      tail.emissive.setHex(0xff0620)
    }
  })
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((k) => body.getObjectByName(k))
  for (const w of wheels) root.attach(w)
  const ctx = paper(128),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'white')
  grad.addColorStop(0.38, '#fffc')
  grad.addColorStop(1, '#fff0')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const mask = map(ctx)
  function splash(x, z, w, d, col, opacity, add = true) {
    const mat = new T.MeshBasicMaterial({
      map: mask,
      transparent: true,
      depthWrite: false,
      opacity,
      color: col,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(w, d), mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, 0.022, z)
    root.add(mesh)
    return mat
  }
  splash(0, 0, 4.9, 8, 0x020310, 0.99, false)
  splash(0, 0, 3.3, 6.7, 0x020310, 0.95, false)
  const rear = []
  for (const s of [-1, 1]) {
    rear.push(splash(s * 0.7, 2.93, 1.38, 3, 0xff002a, 0.2))
    splash(s * 0.97, -5.7, 4.4, 10.8, 0xd2ecff, 0.19)
  }
  const update = (p, dt, brake = false) => {
    root.position.set(p.x, 0, p.z)
    root.rotation.y = -p.yaw
    body.position.y = p.heave || 0
    body.rotation.set(p.pitch || 0, 0, p.roll || 0)
    for (const w of wheels) {
      w.rotation.order = 'YXZ'
      // The wheel pivots sit one rolling radius above the model's ground plane.
      w.rotation.x -= ((p.speed ?? p.pace) * dt) / w.position.y
      if (w.name[0] === 'F') w.rotation.y = -p.steer || 0
    }
    tail.emissiveIntensity = brake ? 6 : 2.1
    for (const m of rear) m.opacity = brake ? 0.35 : 0.105
  }
  const kit = aeroKit()
  body.add(kit)
  kit.visible = false
  return { root, paint, update, kit }
}

async function main() {
  const renderer = new T.WebGPURenderer({
    canvas: $('view'),
    antialias: true,
    forceWebGL: location.search.includes('webgl'),
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(56, 1, 0.11, 950)
  const [model, weather] = await Promise.all([
    new GLTFLoader().loadAsync('./kasumi.glb'),
    atmosphere(scene),
    renderer.init(),
  ])
  const api = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
  const pipeline = new T.RenderPipeline(renderer)
  const beauty = pass(scene, camera)
  const color = beauty.getTextureNode()
  pipeline.outputNode = color.add(bloom(color, 0.32, 0.38, 0.86))
  let quality = 1
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, 2100 / innerWidth) * quality)
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  resize()
  const blocks = city(scene),
    life = makeLife(scene)
  const car = new Car(-2.4, grid[1], 0),
    sound = new Sound(),
    race = new Race()
  const paints = [0xf1f5ff, 0xff3025, 0x0a65f5, 0xf9c428, 0x201d2e]
  const models = [paints[0], 0xff3722, 0x2873ff].map((c) => sportsCar(model.scene, c))
  models.forEach((m) => scene.add(m.root))
  const ghost = ghostCar(model.scene)
  scene.add(ghost.root)
  models[2].kit.visible = true
  const spray = tireSpray(scene)
  const gate = new T.Group()
  const gateMat = new T.MeshBasicMaterial({
    color: new T.Color(0x1affde).multiplyScalar(2.1),
    transparent: true,
    opacity: 0.78,
  })
  for (const s of [-1, 1]) {
    const pole = new T.Mesh(new T.BoxGeometry(0.25, 5.5, 0.25), gateMat)
    pole.position.set(s * 8, 2.75, 0)
    gate.add(pole)
  }
  const bar = new T.Mesh(new T.BoxGeometry(16, 0.11, 0.14), gateMat)
  bar.position.y = 5.48
  gate.add(bar)
  scene.add(gate)
  let orbit = 0,
    view = 0,
    paint = 0,
    muted = false,
    paused = false,
    wet = 0.88,
    climate = 0,
    elapsed = 0
  let accumulator = 0,
    last = performance.now(),
    frames = 0,
    windowStart = last,
    fps = 0,
    flash = 0
  const keys = new Set(),
    dialog = document.querySelector('dialog')
  const updateSound = () => {
    sound.mute(muted || paused)
    $('waves').setAttribute('d', muted ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8m3-11q7 7 0 14')
  }
  function start(course, solo) {
    life.clearGrid()
    race.start(car, course, solo)
    orbit = 0
  }
  const showBoard = raceBoard(race, (course, solo) => {
    start(course, solo)
    pause(false)
  })
  function pause(value) {
    paused = value
    keys.clear()
    updateSound()
    if (value) {
      $('renderer').textContent = `${api}   ·   ${fps} FPS`
      showBoard()
      $('spec').disabled = race.active
      dialog.showModal()
    } else {
      dialog.close()
      last = windowStart = performance.now()
      frames = 0
    }
  }
  function leave(resetCar = false) {
    if (race.closedRoads || resetCar) {
      life.clearGrid()
      car.reset(-2.4, grid[1], 0)
      orbit = 0
    }
    race.cancel()
  }
  function reset() {
    if (race.active) start()
    else leave(true)
  }
  const actions = {
    Escape: () => pause(!paused),
    KeyQ: () => pause(!paused),
    KeyC: () => {
      view = (view + 1) % 3
    },
    KeyM: () => {
      muted = !muted
      updateSound()
    },
    KeyT: () => {
      climate = (climate + 1) % 3
    },
    KeyR: reset,
    KeyE: () => {
      if (race.active) leave()
      else start()
    },
  }
  for (const [id, key] of Object.entries({
    event: 'KeyE',
    board: 'KeyQ',
    weather: 'KeyT',
    sound: 'KeyM',
    pause: 'Escape',
    resume: 'Escape',
  }))
    $(id).onclick = actions[key]
  $('restart').onclick = () => {
    reset()
    pause(false)
  }
  $('leave').onclick = () => {
    leave()
    pause(false)
  }
  $('change').onclick = () => {
    models[0].paint.color.setHex(paints[++paint % paints.length])
    pause(false)
  }
  $('spec').onclick = () => {
    car.trackSpec = !car.trackSpec
    models[0].kit.visible = car.trackSpec
    $('spec').textContent = car.trackSpec
      ? 'Switch to Kasumi S · Street tires'
      : 'Switch to Kasumi GT · Track aero'
    pause(false)
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    pause(false)
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (paused && !['Escape', 'KeyQ'].includes(e.code)) return
    if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Escape') e.preventDefault()
    if (!e.repeat) {
      sound.start()
      actions[e.code]?.()
    }
    if (!paused) keys.add(e.code)
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  addEventListener('pointerdown', () => sound.start())
  addEventListener('blur', () => {
    keys.clear()
    if (!paused && (race.active || Math.abs(car.speed) > 1)) pause(true)
  })
  for (const btn of document.querySelectorAll('[data-key]')) {
    btn.onpointerdown = (e) => {
      btn.setPointerCapture(e.pointerId)
      keys.add(btn.dataset.key)
      btn.classList.add('active')
    }
    btn.onlostpointercapture = () => {
      keys.delete(btn.dataset.key)
      btn.classList.remove('active')
    }
  }
  const held = (a, b) => Number(keys.has(a) || keys.has(b))
  function frame(now) {
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.075))
    last = now
    if (paused) return
    elapsed += dt
    const input = {
      throttle: held('KeyW', 'ArrowUp'),
      brake: held('KeyS', 'ArrowDown'),
      steer: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
      handbrake: keys.has('Space'),
    }
    const target = climate === 0 ? 0.51 + 0.47 * Math.cos(elapsed / 37) : climate === 1 ? 0 : 1
    wet += (target - wet) * (1 - Math.exp(-dt * 0.6))
    $('weatherName').textContent =
      climate === 1
        ? 'Clear'
        : climate === 2
          ? 'Rain'
          : wet > 0.62
            ? 'Rain'
            : wet > 0.23
              ? 'Drizzle'
              : 'Cloudy'
    $('showers').style.opacity = target > 0.23 ? 1 : 0
    const route = race.route
    const step = 1 / 120
    accumulator += dt
    while (accumulator >= step) {
      const racing = race.rivals.filter((a) => a.next < route.length)
      life.advance(step, car, racing, race.closedRoads)
      if (!race.active || race.time >= 0) car.step(step, input, wet)
      // In a race the shared solver handles the player and opponents together.
      const hit = race.update(step, car, life.vehicles, wet) ?? contacts(car, life.vehicles)
      if (hit > 2 && flash < 0.03) {
        flash = 0.19
        sound.crash(Math.min(1, hit / 20))
      }
      accumulator -= step
    }
    life.draw(car, wet, race.closedRoads)
    flash = Math.max(0, flash - dt)
    models[0].update(car, dt, input.brake || input.handbrake)
    ghost.update(race.ghost, car)
    spray(car, dt, wet)
    for (let i = 0; i < 2; i++) {
      const ai = race.rivals[i],
        m = models[i + 1]
      m.root.visible = Boolean(ai && ai.next < route.length)
      if (m.root.visible) m.update(ai, dt, ai.braking)
    }
    gate.visible = race.active
    if (race.active) {
      const [x, z] = route[race.next],
        prev = route[race.next - 1] || grid
      gate.position.set(x, 0, z)
      gate.rotation.y = x === prev[0] ? 0 : Math.PI / 2
    }
    sound.update(car, input.throttle, wet)
    const pace = Math.min(1, Math.abs(car.speed) / 50)
    orbit += angle(car.yaw - orbit) * (1 - Math.exp(-dt * (view === 2 ? 60 : 7.4)))
    const sx = Math.sin(orbit),
      cz = Math.cos(orbit)
    const behind = [7.04, 8.8, -0.38][view] + pace * (view === 2 ? 0 : 0.8)
    const height = [2.52, 4.22, 1.44][view] + flash * Math.sin(now * 0.12) * 0.25
    camera.position.set(car.x - sx * behind, height, car.z + cz * behind)
    camera.lookAt(car.x + sx * 8, [0.71, 0.46, 1.12][view], car.z - cz * 8)
    camera.fov = (innerWidth < innerHeight ? 71 : 56) + pace * 10
    camera.updateProjectionMatrix()
    weather(dt, car, camera, wet)
    blocks(car)
    pipeline.render()
    if (frames % 2 === 0) hud(car, race, life.vehicles)
    frames++
    if (now - windowStart > 2000) {
      fps = Math.round((frames * 1000) / (now - windowStart))
      if (elapsed > 4 && fps < 50 && quality > 0.68) {
        quality -= 0.12
        resize()
      } else if (fps > 70 && quality < 0.99) {
        quality = Math.min(1, quality + 0.12)
        resize()
      }
      windowStart = now
      frames = 0
    }
  }
  frame(performance.now())
  $('loading').hidden = true
  $('hud').hidden = false
  renderer.setAnimationLoop(frame)
}
main().catch((err) => {
  console.error(err)
  document.querySelector('#loading span').textContent =
    `Unable to start: ${err.message}. Try an updated browser with hardware acceleration.`
})
