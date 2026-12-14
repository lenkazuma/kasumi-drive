import * as T from 'three/webgpu'
import {
  cameraPosition,
  positionWorld,
  screenUV,
  reflector,
  texture,
  uniform,
  vec2,
  vec3,
  mix,
  uv,
} from 'three/tsl'
import { map, seed, paper, markings } from './art.js'

function asphalt() {
  const c = paper(1024),
    r = seed(86),
    image = c.createImageData(1024, 1024)
  for (let i = 0; i < image.data.length; i += 4) {
    const grit = r() ** 1.8
    image.data[i] = grit * 255
    image.data[i + 1] = r() * 255
    image.data[i + 2] = r() * 255
    image.data[i + 3] = 255
  }
  c.putImageData(image, 0, 0)
  const m = map(c, true)
  m.colorSpace = T.NoColorSpace
  return m
}
function road(scene, wet) {
  const material = new T.MeshBasicNodeMaterial()
  const mirror = reflector({ resolutionScale: 0.55, bounces: false })
  const p = positionWorld.xz
  const noise = asphalt()
  const grain = texture(noise, p.mul(0.13))
  const water = texture(noise, p.mul(0.002)).r
  const pools = texture(noise, p.mul(0.00037)).b
  const paint = texture(markings(), p.mul(vec2(1 / 120, -1 / 120)).add(0.5)).rgb
  const wobble = grain.gb.sub(0.5).mul(0.048).add(water.sub(0.5).mul(0.024))
  mirror.uvNode = screenUV.flipX().add(wobble.mul(vec2(0.29, 1.25)).mul(pools.mul(1.1).add(0.3)))
  const fresnel = positionWorld.sub(cameraPosition).normalize().y.abs().oneMinus().pow(3)
  const strength = wet.mul(0.7).add(0.047).mul(fresnel.mul(0.61).add(0.26)).mul(pools.mul(0.72).add(0.62))
  const tar = vec3(0.034, 0.041, 0.069).mul(grain.r.mul(0.88).add(0.52)).mul(wet.mul(-0.57).add(1))
  const base = tar.add(paint.mul(grain.r.mul(0.24).add(0.41)))
  material.colorNode = mix(base, mirror.rgb, strength.clamp(0.04, 0.84))
  const plane = new T.Mesh(new T.PlaneGeometry(1450, 1450), material)
  plane.rotation.x = -Math.PI / 2
  plane.add(mirror.target)
  scene.add(plane)
}

export async function atmosphere(scene) {
  const wet = uniform(0.84)
  const skyMap = await new T.TextureLoader().loadAsync('./sky.webp')
  skyMap.colorSpace = T.SRGBColorSpace
  skyMap.wrapS = T.RepeatWrapping
  const offset = uniform(0)
  const skyMat = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false })
  skyMat.colorNode = texture(skyMap, vec2(uv().x.add(offset), uv().y.mul(2).sub(1))).rgb.mul(
    wet.mul(-0.36).add(1.4),
  )
  const sky = new T.Mesh(new T.SphereGeometry(690, 72, 48), skyMat)
  sky.rotation.y = Math.PI / 2
  sky.renderOrder = -1
  scene.add(sky)
  scene.fog = new T.FogExp2(0x89799c, 0.005)
  const ambient = new T.HemisphereLight(0xdce5ff, 0x8a7198, 1.48)
  const sun = new T.DirectionalLight(0xffc4b5, 1.8)
  sun.position.set(5, 6, -10)
  scene.add(ambient, sun)
  // Coarse, prefiltered urban environment for curved bodywork.
  const env = paper(1536, 768),
    r = seed(19)
  env.drawImage(skyMap.image, 0, 0, 1536, 384)
  env.fillStyle = '#171b2a'
  env.fillRect(0, 384, 1536, 384)
  for (let i = 0; i < 1536; ) {
    const w = 12 + r() * 55,
      h = 45 + r() * 184
    env.fillStyle = r() > 0.5 ? '#343550' : '#151730'
    env.fillRect(i, 390 - h, w, h)
    for (let row = 0; row < h - 10; row += 9)
      for (let j = 0; j < w - 7; j += 7) {
        env.fillStyle = r() > 0.56 ? '#ffe0b7' : '#546887'
        env.fillRect(i + j, 390 - h + row, 4, 5)
      }
    env.fillStyle = ['#00e0ff', '#ff2140', '#f27132', '#eaeffa'][Math.floor(r() * 4)]
    env.fillRect(i, 317, 8, 56)
    i += w
  }
  const urban = map(env)
  urban.mapping = T.EquirectangularReflectionMapping
  scene.environment = urban
  scene.environmentIntensity = 1.55
  road(scene, wet)
  const drops = new Float32Array(6 * 2300)
  for (let i = 0; i < drops.length; i += 6) {
    drops[i] = (r() - 0.5) * 45
    drops[i + 1] = r() * 22
    drops[i + 2] = (r() - 0.5) * 45
  }
  const geometry = new T.BufferGeometry()
  const pos = new T.BufferAttribute(drops, 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', pos)
  const rain = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color: 0xc3deff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  rain.frustumCulled = false
  scene.add(rain)
  let time = 0
  return (dt, car, camera, value) => {
    time += dt
    wet.value = value
    offset.value = time * 0.00047
    sky.position.copy(camera.position)
    scene.fog.density = 0.0037 + 0.00165 * value
    sun.intensity = 2.5 - value * 1.2
    rain.material.opacity = 0.21 * value
    rain.visible = value > 0.03
    if (!rain.visible) return
    const count = 6 * Math.floor((value * drops.length) / 6)
    geometry.setDrawRange(0, count / 3)
    rain.position.copy(carPosition.set(car.x, 0, car.z))
    for (let i = 0; i < count; i += 6) {
      drops[i] = ((drops[i] + (2 - car.vx) * dt + 67.5) % 45) - 22.5
      drops[i + 1] = (drops[i + 1] + 22 - dt * 18) % 22
      drops[i + 2] = ((drops[i + 2] - car.vz * dt + 67.5) % 45) - 22.5
      drops[i + 3] = drops[i] - 0.03 + car.vx * 0.014
      drops[i + 4] = drops[i + 1] + 0.265
      drops[i + 5] = drops[i + 2] + car.vz * 0.014
    }
    pos.needsUpdate = true
  }
}
const carPosition = new T.Vector3()
