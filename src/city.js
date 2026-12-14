import * as T from 'three/webgpu'
import { seed, makeAtlas } from './art.js'

// Bake street furniture and buildings into one indexed mesh per block and detail level.
class Blocks {
  constructor(atlas) {
    this.regions = atlas.regions
    this.xyz = []
    this.rgb = []
    this.uv = []
    this.index = []
    this.frame(0, 0, 0, 1)
  }
  frame(x, z, nx, nz) {
    Object.assign(this, { x, z, nx, nz })
  }
  quad(a, b, c, d, col, gain = 1, key = 'white', shade = 1) {
    const n = this.xyz.length / 3
    const [u, v, s, t] = this.regions[key]
    this.uv.push(u, v, s, v, s, t, u, t)
    const color = new T.Color(col).multiplyScalar(gain)
    for (const [x, y, z] of [a, b, c, d]) {
      this.xyz.push(this.x + x * this.nz + z * this.nx, y, this.z - x * this.nx + z * this.nz)
      this.rgb.push(color.r * shade, color.g * shade, color.b * shade)
      if (this.xyz.length / 3 === n + 2) shade = 1
    }
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  panel(x, y, z, w, h, key, gain = 1, col = 0xffffff) {
    this.quad(
      [x - w / 2, y, z],
      [x + w / 2, y, z],
      [x + w / 2, y + h, z],
      [x - w / 2, y + h, z],
      col,
      gain,
      key,
    )
  }
  box(x, y, z, w, h, d, col, gain = 1, key = 'white') {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      b = z - d / 2,
      t = y + h
    this.quad([l, y, f], [r, y, f], [r, t, f], [l, t, f], col, gain, key, 0.76)
    this.quad([r, y, b], [l, y, b], [l, t, b], [r, t, b], col, gain * 0.72, key, 0.72)
    this.quad([r, y, f], [r, y, b], [r, t, b], [r, t, f], col, gain * 0.75, key, 0.78)
    this.quad([l, y, b], [l, y, f], [l, t, f], [l, t, b], col, gain * 0.84, key, 0.76)
    this.quad([l, t, f], [r, t, f], [r, t, b], [l, t, b], col, gain)
    this.quad([l, y, b], [r, y, b], [r, y, f], [l, y, f], col, gain * 0.54)
  }
  wire(x, y, z, X, Y, Z, width, col, gain = 1) {
    this.quad([x, y, z], [X, Y, Z], [X, Y + width, Z], [x, y + width, z], col, gain)
    this.quad(
      [x - width / 2, y, z - width / 2],
      [X - width / 2, Y, Z - width / 2],
      [X + width / 2, Y, Z + width / 2],
      [x + width / 2, y, z + width / 2],
      col,
      gain,
    )
  }
  bake(material) {
    const geo = new T.BufferGeometry()
    for (const [key, array, n] of [
      ['position', this.xyz, 3],
      ['color', this.rgb, 3],
      ['uv', this.uv, 2],
    ])
      geo.setAttribute(key, new T.Float32BufferAttribute(array, n))
    geo.setIndex(this.index)
    geo.computeBoundingSphere()
    const mesh = new T.Mesh(geo, material)
    mesh.matrixAutoUpdate = false
    return mesh
  }
}
const steel = 0x34405a,
  dark = 0x181d30,
  white = 0xffffff
function street(b, r) {
  for (let j = -36; j <= 36; j += 24) {
    b.box(j, 0.15, 4.4, 0.16, 7.4, 0.16, steel)
    b.box(j, 0.13, 4.4, 0.34, 1, 0.34, dark)
    b.box(j, 7.45, 5.44, 0.12, 0.12, 2.25, steel)
    b.box(j, 7.31, 6.45, 0.45, 0.16, 1.45, dark)
    b.box(j, 7.27, 6.45, 0.4, 0.07, 1.29, 0xffdec0, 5)
    b.box(j, 4.3, 4.23, 0.93, 1.95, 0.06, dark)
    b.panel(j, 4.35, 4.27, 0.85, 1.87, 'v' + Math.floor(r() * 16), 1.28)
    if (j < 36) {
      for (let k = 0; k < 4; k++) {
        b.box(j + 2.5 + k * 1.9, 0.18, 4.5, 0.08, 0.85, 0.08, steel)
        b.box(j + 2.5 + k * 1.9, 0.87, 4.5, 0.095, 0.075, 0.095, 0xffd59b)
      }
      for (const y of [0.48, 0.94]) b.box(j + 5.35, y, 4.5, 5.72, 0.065, 0.07, steel)
    }
  }
  for (let j = -44; j <= 44; j += 44) {
    b.box(j, 0.14, 3.94, 0.27, 11.3, 0.27, 0x404052)
    b.box(j, 9.46, 3.94, 0.15, 0.14, 2.5, dark)
    b.box(j, 8.29, 3.5, 0.7, 0.95, 0.7, steel)
    for (let k = 0; k < 4; k++) {
      const dz = 3.15 + k * 0.47,
        h = k === 3 ? 11 : 9.54,
        sag = r() * 0.7 + 0.58
      if (j === 44) continue
      for (let i = 0; i < 8; i++) {
        const height = (t) => h - sag * Math.sin((t * Math.PI) / 8)
        b.wire(j + 5.5 * i, height(i), dz, j + 5.5 * (i + 1), height(i + 1), dz, 0.035, dark)
      }
    }
  }
  for (let j = -42; j < 46; j += 6) {
    b.quad([j - 3, 0.164, 5], [j + 3, 0.164, 5], [j + 3, 0.164, 0], [j - 3, 0.164, 0], 0xababbb, 0.8, 'tile')
    b.box(j, 0.165, 3.27, 5.985, 0.009, 0.34, 0xb78944, 0.71)
  }
  // Cantilever signal facing approaching cars.
  b.box(44, 5.47, 6.56, 0.13, 0.14, 5.3, steel)
  b.box(44, 4.89, 8.65, 0.43, 0.68, 2.02, dark)
  for (let k = 0; k < 3; k++) {
    b.box(43.76, 5.02, 8.03 + k * 0.62, 0.13, 0.39, 0.39, k === 0 ? 0x12ffc9 : 0x592835, k === 0 ? 4 : 0.5)
  }
}
function tower(b) {
  b.frame(27, -275, 0, 1)
  let prev = 14
  for (let k = 0; k < 22; k++) {
    const y = k * 5,
      rad = 2 + 12 * (1 - k / 22) ** 3
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2
      b.frame(27, -275, Math.sin(a), Math.cos(a))
      const col = k % 6 < 4 ? 0xff5727 : 0xffe3bf
      for (const i of [-1, 1]) {
        b.wire(i * prev, y, prev, i * rad, y + 5, rad, 0.64, col, 3.2)
        b.wire(i * prev, y, prev, -i * rad, y + 5, rad, 0.31, col, 2)
      }
      b.box(0, y, prev, prev * 2, 0.34, 0.39, col, 3)
    }
    if (k === 11 || k === 18) b.box(0, y, 0, rad * 3.2, 3, rad * 3.2, 0xffb164, 3.6)
    prev = rad
  }
  b.box(0, 110, 0, 1, 24, 1, 0xff5937, 4)
  for (let j = 0; j < 5; j++) b.box(0, 110 + j * 5, 0, 1.22, 2, 1.22, white, 3)
}
export function city(scene) {
  const atlas = makeAtlas()
  const material = new T.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, side: T.DoubleSide })
  const world = new Blocks(atlas),
    chunks = []
  const r = seed(545)
  for (let i = -5; i < 5; i++)
    for (let j = -5; j < 5; j++) {
      const x = 120 * i + 60,
        z = 120 * j + 60
      const near = new Blocks(atlas),
        far = new Blocks(atlas)
      far.frame(x, z, 0, 1)
      far.box(0, 0, 0, 102, 0.16, 102, 0x797886)
      for (let k = 0; k < 4; k++) {
        const h = 24 + r() ** 2 * 100
        far.box((k % 2) * 36 - 18, 0, k < 2 ? -18 : 18, 31, h, 32, white, 0.8, 'face' + Math.floor(r() * 16))
      }
      for (const [nx, nz] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        for (const b of [far, near]) b.frame(x + nx * 46, z + nz * 46, nx, nz)
        let u = -46
        while (u < 45.9) {
          let w = 11 + r() * 10
          if (u + w > 35) w = 46 - u
          const m = u + w / 2,
            h = 11 + Math.floor(r() ** 1.7 * 14) * 3.3,
            depth = 10 + r() * 6
          const shop = Math.floor(r() * 16),
            type = Math.floor(r() * 16),
            accent = [0xff2046, 0xff944a, 0x27dfff, 0xf9c7ff][shop % 4]
          far.box(m, 0, -depth / 2 - 0.12, w - 0.06, h, depth, white, 0.98, 'face' + type)
          far.box(m, h - 0.27, -depth / 2 - 0.12, w + 0.06, 0.39, depth + 0.24, steel)
          far.box(m, h, -depth * 0.54, w * 0.53, 2 + r() * 3, depth * 0.46, steel)
          if (r() > 0.5) far.box(m, h + 3, -4, 0.16, 4, 0.16, dark)
          const fascia = type % 3 === 0 ? 0x5c5769 : dark
          near.box(m, 0.16, 0.01, w - 0.05, 4.72, 0.5, fascia)
          for (let k = 0; k < 2; k++)
            near.panel(m + (k - 0.5) * w * 0.49, 0.24, 0.28, w * 0.48, 3.12, 'store' + shop, 1.66)
          near.box(m, 3.2, 0.36, w - 0.16, 1.55, 0.49, dark)
          near.panel(m, 3.28, 0.616, w - 0.44, 1.37, 's' + shop, 1.98)
          near.box(m, 3.14, 0.84, w - 0.16, 0.12, 1.31, fascia)
          near.box(m, 3.08, 1.38, w - 0.4, 0.07, 0.09, accent, 2.4)
          if (shop % 4 === 1 || shop % 4 === 3) {
            // Slatted timber entrance, split noren and warm paper lanterns.
            for (let l = -6; l <= 6; l++) {
              if (Math.abs(l) < 2) continue
              near.box(m + (l * w) / 14, 0.18, 0.39, 0.09, 2.95, 0.19, 0x41262b)
            }
            for (let l = -3; l <= 3; l++)
              near.box(m + l * 0.54, 2.14, 0.98, 0.51, 0.91, 0.06, shop % 4 === 1 ? 0xb41c37 : 0x252648)
            for (const s of [-1, 1]) {
              near.box(m + s * 2.31, 2.34, 1.16, 0.36, 0.68, 0.36, 0xff5929, 2)
              for (const y of [2.29, 3.02]) near.box(m + s * 2.31, y, 1.16, 0.29, 0.07, 0.29, dark)
            }
          }
          for (const s of [-1, 1]) near.box(m + s * (w / 2 - 0.21), 0.16, 0.32, 0.39, 3.04, 0.68, fascia)
          if (type % 2)
            for (let y = 5.2; y < h - 0.3; y += 3.45) near.box(m, y, 0.05, w - 0.08, 0.16, 0.58, steel)
          if (type % 3 === 0)
            for (let k = 0; k < 5; k++) near.box(u + (w * k) / 5, 4.85, 0.12, 0.24, h - 4.83, 0.45, steel)
          const height = Math.min(h - 4, 6 + r() * 9),
            sign = Math.floor(r() * 16)
          const anchor = u + 1.5
          far.box(anchor, 4.66, 1.88, 0.5, height, 2.48, dark)
          for (const side of [-1, 1]) {
            const a = anchor + side * 0.26
            far.quad(
              [a, 4.78, 1.88 + side * 1.13],
              [a, 4.78, 1.88 - side * 1.13],
              [a, 4.55 + height, 1.88 - side * 1.13],
              [a, 4.55 + height, 1.88 + side * 1.13],
              white,
              2.55,
              'v' + sign,
            )
          }
          far.box(anchor, 4.68, 3.14, 0.17, height - 0.04, 0.05, accent, 2.3)
          if (r() > 0.38) {
            const y = r() > 0.5 ? h : 5.54
            far.box(m + 1, y, 0.24, w * 0.76, w * 0.41, 0.37, dark)
            far.panel(m + 1, y + 0.1, 0.44, w * 0.75, w * 0.39, 'ad' + Math.floor(r() * 8), 1.73)
          }
          if (r() > 0.58) {
            near.box(u + 2, 0.16, 0.92, 1.39, 2.1, 0.86, accent, 0.96)
            near.panel(u + 2, 0.63, 1.36, 1.27, 1.5, 'store' + shop, 2.5)
          }
          u += w
        }
        street(near, r)
        if ((i + j) % 2 !== 0) {
          near.box(37, 0.16, 4.43, 0.29, 7.47, 0.29, steel)
          near.box(37, 7.51, 9.29, 0.26, 0.24, 10, steel)
          near.box(37, 5.12, 10, 0.25, 2.84, 7.36, dark)
          near.quad(
            [36.85, 5.17, 6.4],
            [36.85, 5.17, 13.6],
            [36.85, 7.9, 13.6],
            [36.85, 7.9, 6.4],
            white,
            0.96,
            'blue',
          )
        }
      }
      const low = far.bake(material),
        high = near.bake(material)
      scene.add(low, high)
      chunks.push({ x, z, low, high })
    }
  tower(world)
  // Close the avenues with a skyline and elevated railway at the city limit.
  for (const [nx, nz] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    world.frame(-nx * 490, -nz * 490, nx, nz)
    world.box(0, 0, 1, 980, 0.94, 0.45, steel)
    world.box(0, 6, -4, 1000, 2.1, 8, steel)
    for (let x = -480; x <= 480; x += 24) {
      world.box(x, 0, -4, 1.6, 6, 1.6, dark)
      world.box(x, 0, -65, 23, 29 + r() * 72, 29, white, 0.68, 'face' + Math.floor(r() * 16))
      world.box(x, 8, -1, 23, 0.09, 0.09, 0xffcc96, 2)
      world.box(x, 0.7, 1.26, 18, 0.09, 0.09, 0xffac46, 1.5)
    }
  }
  scene.add(world.bake(material))
  return ({ x, z }) => {
    for (const c of chunks) {
      const d = (c.x - x) ** 2 + (c.z - z) ** 2
      c.low.visible = d < 410 ** 2
      c.high.visible = d < 186 ** 2
    }
  }
}
