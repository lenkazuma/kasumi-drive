import * as T from 'three/webgpu'

const PI = Math.PI,
  HALF = PI / 2,
  BLOCK = 120
const INNER = 2.4,
  OUTER = 6.4,
  BEND = 6.6
const END = 476,
  STRAIGHT = 2 * END,
  RETURN = STRAIGHT + PI * INNER
const SIDE = BLOCK - 2 * (OUTER + BEND) + HALF * BEND
const white = 0xffffff,
  rubber = 0x14161c,
  silver = 0xb6bdc3,
  glass = 0x233446

// Bake each rigid part once. A whole car's trim, including its wheels, is one instance.
function model() {
  const positions = [],
    colors = [],
    indices = []
  const rgb = new T.Color(),
    p = new T.Vector3(),
    rotation = new T.Euler()
  function vertex(x, y, z) {
    positions.push(x, y, z)
    colors.push(rgb.r, rgb.g, rgb.b)
  }
  function shape(g, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const base = positions.length / 3
    rgb.set(color)
    rotation.set(rx, ry, rz)
    for (let i = 0; i < g.attributes.position.count; i++) {
      p.fromBufferAttribute(g.attributes.position, i).applyEuler(rotation)
      vertex(p.x + x, p.y + y, p.z + z)
    }
    for (const i of g.index.array) indices.push(base + i)
    g.dispose()
  }
  function box(c, x, y, z, w, h, d, rx, ry, rz) {
    shape(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz)
  }
  // Chamfered horizontal sections [height, half-width, front, back, corner].
  function hull(c, ...sections) {
    rgb.set(c)
    const rings = sections.map(([y, w, f, b, r]) => [
      [-w + r, y, f],
      [w - r, y, f],
      [w, y, f + r],
      [w, y, b - r],
      [w - r, y, b],
      [-w + r, y, b],
      [-w, y, b - r],
      [-w, y, f + r],
    ])
    for (let k = 1; k < rings.length; k++) {
      const a = rings[k - 1],
        b = rings[k]
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8,
          n = positions.length / 3
        vertex(...a[i])
        vertex(...b[i])
        vertex(...b[j])
        vertex(...a[j])
        indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
      }
    }
    for (const ring of [rings[0], rings.at(-1).slice().reverse()]) {
      const n = positions.length / 3
      for (const v of ring) vertex(...v)
      for (let i = 1; i < 7; i++) indices.push(n, n + i, n + i + 1)
    }
  }
  function bake() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }
  return { shape, box, hull, bake }
}

function carModel(type) {
  const van = type === 2,
    taxi = type === 1
  const paint = model(),
    trim = model(),
    lights = model()
  const top = van ? 1.94 : taxi ? 1.53 : 1.42
  const front = van ? -1.59 : taxi ? -0.64 : -0.52
  const back = van ? 2.02 : taxi ? 1.15 : 1.02
  const sill = van ? -1.96 : -1.25,
    deck = van ? 2.16 : 1.77
  paint.hull(
    white,
    [0.19, 0.79, -2.14, 2.13, 0.19],
    [0.38, 0.89, -2.25, 2.24, 0.17],
    [0.78, 0.9, -2.21, 2.19, 0.16],
    [0.93, 0.85, van ? -2.09 : -1.77, 2.12, 0.14],
  )
  trim.hull(glass, [0.92, 0.848, sill, deck, 0.115], [top - 0.07, 0.73, front, back, 0.12])
  paint.hull(
    white,
    [top - 0.08, 0.75, front - 0.024, back + 0.03, 0.13],
    [top, 0.68, front + 0.08, back - 0.06, 0.17],
  )
  const stripe = taxi ? 0xeab440 : 0x414751
  for (const s of [-1, 1]) {
    const h = top - 0.995
    trim.box(rubber, s * 0.796, 0.92 + h / 2, 0.14, 0.05, h + 0.03, 0.095, 0, 0, (s * 0.116) / h)
    if (van) trim.box(rubber, s * 0.796, 1.4, 1.22, 0.052, 0.95, 0.093, 0, 0, s * 0.12)
    for (const z of [-0.02, 1.13]) trim.box(silver, s * 0.899, 0.792, z, 0.036, 0.036, 0.18)
    trim.box(stripe, s * 0.902, 0.675, 0, 0.012, taxi ? 0.108 : 0.027, 4.02)
    trim.box(rubber, s * 0.962, 0.972, sill + 0.24, 0.23, 0.105, 0.155)
    trim.box(silver, s * 0.972, 0.978, sill + 0.319, 0.18, 0.072, 0.009)
    for (const z of [-1.42, 1.42]) {
      trim.shape(new T.CylinderGeometry(0.335, 0.335, 0.22, 14), rubber, s * 0.81, 0.336, z, 0, 0, HALF)
      trim.shape(new T.CylinderGeometry(0.221, 0.221, 0.02, 12), silver, s * 0.925, 0.336, z, 0, 0, HALF)
      trim.shape(new T.CylinderGeometry(0.163, 0.163, 0.016, 10), 0x363d49, s * 0.94, 0.336, z, 0, 0, HALF)
      for (let j = 0; j < 3; j++) trim.box(silver, s * 0.953, 0.336, z, 0.015, 0.36, 0.041, (j * PI) / 3)
    }
    trim.box(rubber, s * 0.596, 0.659, -2.236, 0.457, 0.18, 0.064)
    lights.box(0xfff2d2, s * 0.563, 0.663, -2.275, 0.335, 0.111, 0.024)
    lights.box(0xff9d21, s * 0.784, 0.663, -2.269, 0.064, 0.115, 0.02)
    trim.box(0x510a0b, s * 0.601, 0.67, 2.221, 0.426, 0.206, 0.055)
    lights.box(0xff1510, s * 0.613, 0.695, 2.257, 0.383, 0.096, 0.019)
    lights.box(0xff350d, s * 0.754, 0.616, 2.257, 0.088, 0.064, 0.019)
    if (van) lights.box(0xfa1510, s * 0.803, 0.929, 2.174, 0.071, 0.34, 0.048)
  }
  trim.box(rubber, 0, 0.64, -2.233, 0.73, 0.237, 0.055)
  for (let i = 0; i < 3; i++) trim.box(silver, 0, 0.57 + i * 0.065, -2.264, 0.71, 0.012, 0.013)
  trim.box(rubber, 0, 0.346, -2.239, 1.28, 0.101, 0.053)
  trim.box(silver, 0, 0.482, 2.237, 1.46, 0.032, 0.028)
  for (const z of [-2.278, 2.264]) {
    trim.box(taxi ? 0x105142 : van ? 0xf5c842 : 0xf0efe2, 0, 0.477, z, 0.34, 0.174, 0.027)
    for (const x of [-0.113, -0.054, 0.054, 0.113])
      trim.box(taxi ? white : 0x173927, x, 0.456, z, 0.029, 0.068, 0.032)
  }
  if (taxi) {
    trim.box(rubber, 0, top + 0.026, 0.12, 0.51, 0.063, 0.21)
    lights.box(0xffdc6b, 0, top + 0.123, 0.12, 0.442, 0.15, 0.18)
    for (const z of [0.026, 0.214]) trim.box(0x564323, 0, top + 0.123, z, 0.23, 0.044, 0.012)
  }
  return [paint.bake(), trim.bake(), lights.bake()]
}

function pedestrianModels() {
  const coat = model(),
    head = model(),
    leg = model(),
    arm = model(),
    longHair = model()
  const bag = model(),
    canopy = model()
  coat.hull(
    white,
    [0.735, 0.206, -0.135, 0.134, 0.07],
    [1.05, 0.163, -0.124, 0.107, 0.045],
    [1.336, 0.207, -0.126, 0.113, 0.066],
    [1.403, 0.118, -0.098, 0.096, 0.04],
  )
  coat.box(0x969696, 0, 1.055, -0.136, 0.012, 0.59, 0.011)
  const skin = 0xe9b89b
  head.box(skin, 0, 1.42, 0, 0.115, 0.14, 0.117)
  head.shape(new T.SphereGeometry(1, 9, 7).scale(0.111, 0.146, 0.119), skin, 0, 1.554, -0.022)
  head.shape(new T.SphereGeometry(1, 10, 6).scale(0.13, 0.119, 0.139), 0x271f22, 0, 1.627, 0.004)
  head.box(0x271f22, 0, 1.559, 0.072, 0.207, 0.161, 0.092)
  head.box(0xc4c3be, 0, 1.391, -0.015, 0.254, 0.061, 0.208)
  longHair.hull(0x39272a, [1.306, 0.148, 0.007, 0.156, 0.041], [1.617, 0.115, -0.031, 0.13, 0.038])
  leg.hull(
    white,
    [-0.758, 0.062, -0.068, 0.067, 0.022],
    [-0.39, 0.068, -0.073, 0.075, 0.028],
    [0.028, 0.083, -0.086, 0.09, 0.036],
  )
  leg.box(0x393939, 0, -0.782, -0.037, 0.135, 0.094, 0.237)
  leg.box(white, 0, -0.824, -0.037, 0.14, 0.019, 0.24)
  arm.shape(new T.CylinderGeometry(0.079, 0.056, 0.522, 7), white, 0, -0.207, 0)
  arm.shape(new T.SphereGeometry(0.058, 7, 5), 0xffdcc9, 0, -0.487, 0)
  bag.box(0x513c34, 0, 0, 0, 0.136, 0.277, 0.344)
  bag.box(0x8a6652, 0, 0.081, 0, 0.145, 0.13, 0.348)
  for (const z of [-0.088, 0.088]) bag.box(0x60463a, 0, 0.196, z, 0.024, 0.164, 0.023)
  canopy.shape(new T.CylinderGeometry(0.012, 0.012, 1.03, 7), 0xb1b1b1, 0, -0.49, 0)
  canopy.shape(new T.CylinderGeometry(0.015, 0.292, 0.068, 10), white, 0, -0.034, 0)
  canopy.shape(new T.CylinderGeometry(0.292, 0.566, 0.158, 10, 1, true), white, 0, -0.147, 0)
  canopy.shape(new T.CylinderGeometry(0.566, 0.581, 0.041, 10, 1, true), 0xdcdcdc, 0, -0.246, 0)
  canopy.shape(new T.CylinderGeometry(0.016, 0.016, 0.076, 6), 0x525252, 0, 0.026, 0)
  return [coat, head, leg, arm, longHair, bag, canopy].map((part) => part.bake())
}

// All paths are closed and advance in metres of arc length. Kerb lanes turn
// left around a block; through lanes reverse at the unused terminal junctions.
function pose(c) {
  let x, z, yaw
  if (c.local) {
    const side = Math.floor(c.s / SIDE),
      d = c.s - side * SIDE
    const a = Math.max(0, (d - (BLOCK - 2 * (OUTER + BEND))) / BEND)
    x = BLOCK / 2 - OUTER - BEND * (1 - Math.cos(a))
    z = a ? -BLOCK / 2 + OUTER + BEND - BEND * Math.sin(a) : BLOCK / 2 - OUTER - BEND - d
    for (let i = 0; i < side; i++) [x, z] = [z, -x]
    yaw = -side * HALF - a
  } else {
    const reverse = c.s >= RETURN,
      d = c.s % RETURN
    const a = Math.max(0, (d - STRAIGHT) / INNER)
    x = -INNER * Math.cos(a)
    z = a ? -END - INNER * Math.sin(a) : END - d
    yaw = a
    if (reverse) {
      x = -x
      z = -z
      yaw += PI
    }
    if (c.axis === 2) {
      ;[x, z] = [-z, x]
      yaw += HALF
    }
  }
  c.x = c.ox + x
  c.z = c.oz + z
  c.yaw = yaw
  c.vx = Math.sin(yaw) * c.speed
  c.vz = -Math.cos(yaw) * c.speed
}

function traffic(rand, pick) {
  const fleet = [],
    nodes = new Uint8Array(81)
  const paints = [0xf5f4ee, 0xc3ccd4, 0x343843, 0x1c2639, 0x9e3035, 0x54718a, 0x888580, 0xe8ebed]
  function route(ox, oz, axis, starts) {
    const local = !axis,
      length = local ? 4 * SIDE : 2 * RETURN
    const cars = starts.map((s) => {
      const type = pick([0, 0, 0, 1, 2])
      const color =
        type === 1
          ? pick([0x122127, 0x16644d, 0xf4aa32, 0x23232b])
          : type === 2
            ? pick([0xf0f1ee, 0xabc1cd, 0xcecbc0])
            : pick(paints)
      const cruise = local ? 6 + rand() * 2 : 9 + rand() * 3.5
      const c = { ox, oz, axis, local, length, s, type, color, cruise, speed: cruise, collision: {} }
      pose(c)
      if (Math.abs(c.x) < 10 && c.z >= 19 && c.z <= 52) {
        c.s += c.vz < 0 ? c.z - 16 : 48 - c.z
        pose(c)
      }
      return c
    })
    cars.forEach((c, i) => {
      c.next = fleet.length + ((i + 1) % cars.length)
    })
    fleet.push(...cars)
  }
  for (let i = -4; i < 4; i++)
    for (let j = -4; j < 4; j++) {
      const starts = []
      for (let k = 0; k < 4; k++) if (rand() < 0.76) starts.push(k * SIDE + 8 + rand() * 76)
      route((i + 0.5) * BLOCK, (j + 0.5) * BLOCK, 0, starts)
    }
  for (let i = -3; i <= 3; i++)
    for (const axis of [1, 2]) {
      const starts = []
      for (let k = 0; k < 2; k++)
        for (let j = 0; j < 8; j++) {
          const start = k * RETURN + j * BLOCK
          starts.push(start + 18 + rand() * 20)
          if (rand() < 0.67 || i === 0) starts.push(start + 69 + rand() * 26)
        }
      route(axis === 1 ? i * BLOCK : 0, axis === 2 ? i * BLOCK : 0, axis, starts)
    }
  function step(dt, obstacles) {
    // Keep the crossing reserved for one axis until the last rear bumper clears.
    nodes.fill(0)
    for (const c of fleet) {
      if (c.local) continue
      const along = END - (c.s % RETURN)
      c.distance = along - Math.round(along / BLOCK) * BLOCK
      c.node = (Math.round(c.x / BLOCK) + 4) * 9 + Math.round(c.z / BLOCK) + 4
      // Leave margin between the stop line and the reservation boundary:
      // roundoff at a standstill must never give a waiting car right of way.
      if (Math.abs(c.distance) < 9.5) nodes[c.node] = c.axis
    }
    // Yield before the stop line to racers approaching a junction. Cars
    // already in the intersection keep moving and remain solid obstacles.
    if (obstacles.length > 1) {
      const bothAxes = 3
      for (const p of obstacles) {
        const i = Math.round(p.x / BLOCK), j = Math.round(p.z / BLOCK)
        const dx = i * BLOCK - p.x, dz = j * BLOCK - p.z
        const speed = Math.hypot(p.vx, p.vz)
        if (speed > 3 && dx * p.vx + dz * p.vz > 0 && Math.hypot(dx, dz) < 13 + speed * 1.45)
          nodes[(i + 4) * 9 + j + 4] = bothAxes
      }
    }
    for (const c of fleet) {
      const gap = (fleet[c.next].s - c.s + c.length) % c.length || c.length
      let free = gap - 6.4
      for (const p of obstacles) {
        const dx = p.x - c.x,
          dz = p.z - c.z
        if (Math.abs(dx) > 27 || Math.abs(dz) > 27) continue
        const sx = Math.sin(c.yaw),
          cz = Math.cos(c.yaw)
        const ahead = dx * sx - dz * cz
        if (ahead > 0 && Math.abs(dx * cz + dz * sx) < 2.12) free = Math.min(free, ahead - 5.7)
      }
      const turn = c.local ? SIDE - (c.s % SIDE) - HALF * BEND : STRAIGHT - (c.s % RETURN)
      const slow = c.local ? 5 : 3.1
      let target = Math.min(c.cruise, Math.sqrt(slow * slow + 6 * Math.max(0, turn)))
      if (!c.local && c.distance >= 9.5 && c.distance < 32) {
        if ((nodes[c.node] && nodes[c.node] !== c.axis) || gap < c.distance + 13) {
          free = Math.min(free, c.distance - 10)
        } else if (c.distance <= 10 + c.speed * dt + 0.1) nodes[c.node] = c.axis
      }
      target = Math.min(target, Math.sqrt(7 * Math.max(0, free)))
      c.speed = Math.max(
        0,
        Math.min(free / dt, c.speed + Math.max(-5 * dt, Math.min(2.4 * dt, target - c.speed))),
      )
    }
    for (const c of fleet) {
      c.s = (c.s + c.speed * dt) % c.length
      pose(c)
    }
  }
  return { fleet, step }
}

export function makeLife(scene) {
  let seed = 7741,
    time = 0
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const { fleet, step } = traffic(rand, pick)
  const initial = fleet.map((c) => c.s)
  const people = [],
    vehicles = [],
    batches = []
  const root = new T.Group()
  root.name = 'Street life'
  scene.add(root)
  const lit = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 })
  const enamel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.16 })
  const glow = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  glow.color.multiplyScalar(2.5)
  const transform = new T.Object3D(),
    matrix = new T.Matrix4(),
    tint = new T.Color()
  function batch(geo, count, material = lit) {
    const mesh = new T.InstancedMesh(geo, material, count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.count = 0
    batches.push(mesh)
    root.add(mesh)
    return (m, color) => {
      const i = mesh.count++
      mesh.setMatrixAt(i, m)
      if (color !== undefined) mesh.setColorAt(i, tint.set(color))
    }
  }
  const autos = [0, 1, 2].map((type) => {
    const [body, trim, lamps] = carModel(type)
    return [batch(body, 180, enamel), batch(trim, 180, enamel), batch(lamps, 180, glow)]
  })
  const [coat, head, leg, arm, hair, bag, umbrella] = pedestrianModels().map((g, i) =>
    batch(
      g,
      i === 2 || i === 3 ? 256 : 128,
      i === 6 ? new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }) : lit,
    ),
  )
  const texels = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 1024; i++) {
    const r = Math.hypot((i % 32) - 15.5, Math.floor(i / 32) - 15.5) / 16
    texels.set([255, 255, 255, 255 * Math.max(0, 1 - r * r) ** 2], i * 4)
  }
  const mask = new T.DataTexture(texels, 32, 32)
  mask.magFilter = T.LinearFilter
  mask.needsUpdate = true
  const plane = new T.PlaneGeometry(1, 1).rotateX(-HALF)
  const shadow = batch(
    plane,
    320,
    new T.MeshBasicMaterial({
      map: mask,
      color: 0x050711,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  )
  const beamMat = new T.MeshBasicMaterial({
    map: mask,
    color: 0xffe9ba,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const beam = batch(plane, 180, beamMat)
  const jackets = [0xe1d4c7, 0x373846, 0x25324b, 0xb05b4b, 0x748889, 0xab905a, 0x323033, 0x644951]
  const shades = [0x182037, 0x392f37, 0x83535f, 0xc1cddd, 0x597483, 0x252630, 0xd7c4b4]
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j < 4; j++) {
      for (const alongX of [false, true])
        for (const side of [-1, 1]) {
          if (Math.abs(i + side * 0.1) > 4) continue
          for (let k = 0; k < 2; k++) {
            people.push({
              alongX,
              line: BLOCK * i + side * (11.5 + rand()),
              start: BLOCK * j + 17 + k * 44,
              phase: rand() * 80,
              speed: 1 + rand() * 0.56,
              scale: 0.91 + rand() * 0.16,
              jacket: pick(jackets),
              pants: pick([0x313442, 0x424f68, 0x28262c, 0x686257]),
              shade: pick(shades),
              rain: rand() * 1.24,
              long: rand() < 0.43,
              bag: rand() < 0.47,
            })
          }
        }
    }

  function place(x, y, z, yaw, w, h, d) {
    transform.position.set(x, y, z)
    transform.rotation.set(0, -yaw, 0)
    transform.scale.set(w, h, d)
    transform.updateMatrix()
    return transform.matrix
  }
  const parent = new T.Matrix4()
  function limb(draw, x, y, z, angle, color) {
    transform.position.set(x, y, z)
    transform.rotation.set(angle, 0, 0)
    transform.scale.setScalar(1)
    transform.updateMatrix()
    draw(matrix.multiplyMatrices(parent, transform.matrix), color)
  }
  function advance(dt, player, rivals = [], closedRoads = false) {
    time += dt
    vehicles.length = 0
    if (closedRoads) return
    const steps = Math.ceil(dt / 0.05)
    const obstacles = [player, ...rivals]
    for (let i = 0; i < steps; i++) step(dt / steps, obstacles)
    for (const c of fleet) {
      // Rendering is player-centred. Distant rivals still need local traffic
      // for both braking lookahead and contact resolution.
      if ((c.x - player.x) ** 2 + (c.z - player.z) ** 2 > 180 ** 2 &&
          !rivals.some((a) => (c.x - a.x) ** 2 + (c.z - a.z) ** 2 < 70 ** 2)) continue
      const v = c.collision
      v.x = c.x
      v.z = c.z
      v.yaw = c.yaw
      v.vx = c.vx
      v.vz = c.vz
      vehicles.push(v)
    }
  }
  function draw(player, wet = 1, closedRoads = false) {
    for (const mesh of batches) mesh.count = 0
    beamMat.opacity = 0.085 + 0.12 * wet
    for (const c of closedRoads ? [] : fleet) {
      if ((c.x - player.x) ** 2 + (c.z - player.z) ** 2 > 180 ** 2) continue
      const [body, trim, lamps] = autos[c.type]
      const m = place(c.x, 0, c.z, c.yaw, 1, 1, 1)
      body(m, c.color)
      trim(m)
      lamps(m)
      shadow(place(c.x, 0.019, c.z, c.yaw, 3.8, 1, 7.8))
      beam(place(c.x + 4.3 * Math.sin(c.yaw), 0.024, c.z - 4.3 * Math.cos(c.yaw), c.yaw, 4.1, 1, 8.5))
    }
    for (const p of people) {
      const d = (p.phase + time * p.speed) % 80
      const along = p.start + Math.min(d, 80 - d)
      const x = p.alongX ? along : p.line,
        z = p.alongX ? p.line : along
      if ((x - player.x) ** 2 + (z - player.z) ** 2 > 165 ** 2) continue
      const turn = Math.min(1, Math.max(0, ((d % 40) - 39.5) * 2))
      const yaw = (p.alongX ? HALF : PI) + (d >= 40 ? PI : 0) + turn * PI
      const stride = Math.sin(d * 4.72),
        s = p.scale,
        open = p.rain < wet
      shadow(place(x, 0.171, z, yaw, 0.93, 1, 1.21))
      parent.copy(place(x, 0.16 - 0.041 * s * stride * stride, z, yaw, s, s, s))
      coat(parent, p.jacket)
      head(parent)
      if (p.long) hair(parent)
      for (const side of [-1, 1]) {
        limb(leg, side * 0.091, 0.835, 0, side * 0.39 * stride, p.pants)
        limb(arm, side * 0.217, 1.312, 0, side === 1 && open ? 0.96 : -side * 0.33 * stride, p.jacket)
      }
      if (p.bag) limb(bag, -0.262, 0.57, 0.065, 0.19 * stride)
      if (open) limb(umbrella, 0.206, 1.967, -0.286, 0.124, p.shade)
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  function update(dt, player, wet = 1, rivals = [], closedRoads = false) {
    advance(dt, player, rivals, closedRoads)
    draw(player, wet, closedRoads)
  }
  update(0, { x: -2.4, z: 44 })
  function clearGrid() {
    for (const [i, c] of fleet.entries()) {
      c.s = initial[i]
      c.speed = c.cruise
      pose(c)
    }
  }
  return { update, advance, draw, vehicles, clearGrid }
}
