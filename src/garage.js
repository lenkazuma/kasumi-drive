import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Club-spec kit for the shared chassis. Geometry in metres, forward along -Z.
export function aeroKit() {
  const kit = new T.Group(),
    carbon = [],
    metal = []
  const part = (list, x, y, z, w, h, d, pitch = 0, roll = 0) => {
    const geo = new T.BoxGeometry(w, h, d)
    geo.rotateX(pitch)
    geo.rotateZ(roll)
    geo.translate(x, y, z)
    list.push(geo)
  }
  for (const s of [-1, 1]) {
    part(carbon, s * 0.94, 0.115, 0, 0.18, 0.079, 1.96)
    part(carbon, s * 0.97, 0.156, 0.85, 0.115, 0.135, 0.27, 0.32)
    part(metal, s * 0.614, 1.147, 2.012, 0.026, 0.411, 0.098, 0.28, -s * 0.22)
    part(carbon, s * 1.046, 1.337, 2.083, 0.032, 0.207, 0.41, -0.16)
    part(metal, s * 1.065, 1.35, 2.062, 0.008, 0.038, 0.31, -0.16)
    part(carbon, s * 0.4, 0.122, -2.182, 0.936, 0.062, 0.39, 0.04, -s * 0.02)
    for (let l = 0; l < 3; l++) part(carbon, s * 0.85, 0.41 + l * 0.074, -2.07, 0.24, 0.024, 0.21, 0.14)
  }
  part(carbon, 0, 1.34, 2.058, 2.09, 0.046, 0.258, -0.135)
  part(carbon, 0, 1.4, 2.192, 2.09, 0.027, 0.092, -0.34)
  for (let i = 0; i < 7; i++) {
    const t = i / 6
    part(carbon, 0, 1.309 - 0.303 * t, 0.788 + 0.743 * t, 1.27 + 0.08 * t, 0.02, 0.125, 0.11)
  }
  for (const [pieces, color] of [
    [carbon, 0x151826],
    [metal, 0x94a0ae],
  ]) {
    kit.add(
      new T.Mesh(
        mergeGeometries(pieces),
        new T.MeshStandardMaterial({ color, metalness: 0.63, roughness: 0.29 }),
      ),
    )
    for (const g of pieces) g.dispose()
  }
  return kit
}

// Trail particles are emitted in world space so they hang behind a sliding car.
export function tireSpray(scene) {
  const count = 176,
    particles = Array.from({ length: count }, () => ({ age: 1 }))
  const mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.075,
      depthWrite: false,
      color: 0xc1daed,
    }),
    count,
  )
  const temp = new T.Object3D()
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  let cursor = 0,
    bank = 0
  return (p, dt, wet) => {
    const sx = Math.sin(p.yaw),
      cz = Math.cos(p.yaw),
      pace = Math.min(1, Math.abs(p.speed) / 26)
    const intensity = Math.min(1, Math.max(p.slip, pace * wet * 0.8))
    if (intensity > 0.12) bank += dt * intensity * 150
    while (bank >= 1) {
      bank--
      for (const side of [-1, 1]) {
        const offset = side * (0.78 + Math.random() * 0.2)
        const a = particles[cursor++ % count]
        a.x = p.x + offset * cz - 1.69 * sx
        a.z = p.z + offset * sx + 1.69 * cz
        a.y = 0.09
        a.age = 0
        a.scale = 0.11 + Math.random() * 0.13
        a.dx = offset * cz * 1.8 - sx * 2
        a.dz = offset * sx * 1.8 + cz * 2
        a.dy = 0.26 + Math.random() * 0.9
      }
    }
    mesh.count = 0
    for (const a of particles) {
      if (a.age >= 1) continue
      a.age += dt * 2
      a.x += dt * a.dx
      a.z += dt * a.dz
      a.y += dt * a.dy
      temp.position.set(a.x, a.y, a.z)
      temp.scale.setScalar(Math.max(0, 1 - a.age ** 3) * a.scale * (1 + a.age))
      temp.updateMatrix()
      mesh.setMatrixAt(mesh.count++, temp.matrix)
    }
    mesh.visible = mesh.count > 0
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
  }
}
