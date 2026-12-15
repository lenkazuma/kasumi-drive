// Horizontal oriented boxes in metres. Use the GLB's entire footprint, not
// just two points on its centreline: those missed the corners in side impacts.
const halfWidth = 1.04
const halfLength = 2.33
const reach = Math.hypot(halfWidth, halfLength)

// Separating axis theorem. The minimum translation points from b towards a.
function overlap(a, b, width = halfWidth, length = halfLength) {
  const dx = a.x - b.x,
    dz = a.z - b.z
  const ax = Math.cos(a.yaw),
    az = Math.sin(a.yaw)
  const bx = Math.cos(b.yaw ?? 0),
    bz = Math.sin(b.yaw ?? 0)
  const cos = Math.abs(ax * bx + az * bz)
  const sin = Math.abs(az * bx - ax * bz)
  let depth = Infinity,
    nx,
    nz
  function axis(x, z, span) {
    const distance = dx * x + dz * z
    const penetration = span - Math.abs(distance)
    if (penetration <= 0) return false
    if (penetration < depth) {
      depth = penetration
      nx = distance < 0 ? -x : x
      nz = distance < 0 ? -z : z
    }
    return true
  }
  if (
    !axis(ax, az, halfWidth + width * cos + length * sin) ||
    !axis(az, -ax, halfLength + width * sin + length * cos) ||
    !axis(bx, bz, width + halfWidth * cos + halfLength * sin) ||
    !axis(bz, -bx, length + halfWidth * sin + halfLength * cos)
  )
    return null
  return { nx, nz, depth }
}

function separate(a, b, { nx, nz, depth }, dynamic = false) {
  const share = dynamic ? 0.5 : 1
  const correction = (depth + 0.0001) * share
  const closing = Math.max(0, ((b.vx ?? 0) - a.vx) * nx + ((b.vz ?? 0) - a.vz) * nz)
  const impulse = closing * 1.17 * share
  a.x += nx * correction
  a.z += nz * correction
  a.vx += nx * impulse
  a.vz += nz * impulse
  if (dynamic) {
    b.x -= nx * correction
    b.z -= nz * correction
    b.vx -= nx * impulse
    b.vz -= nz * impulse
  }
  return closing
}

function streetContact(a) {
  const x = Math.floor(a.x / 120) * 120 + 60,
    z = Math.floor(a.z / 120) * 120 + 60
  if (Math.abs(a.x - x) <= 51 + reach && Math.abs(a.z - z) <= 51 + reach) {
    const block = { x, z, yaw: 0 }
    const contact = overlap(a, block, 51, 51)
    if (contact) return separate(a, block, contact)
  }
  if (Math.max(Math.abs(a.x), Math.abs(a.z)) > 489 - reach) {
    const sx = Math.abs(Math.sin(a.yaw)),
      cz = Math.abs(Math.cos(a.yaw))
    const dx = Math.abs(a.x) + sx * halfLength + cz * halfWidth - 489
    const dz = Math.abs(a.z) + cz * halfLength + sx * halfWidth - 489
    if (dx > 0) return separate(a, {}, { nx: -Math.sign(a.x), nz: 0, depth: dx })
    if (dz > 0) return separate(a, {}, { nx: 0, nz: -Math.sign(a.z), depth: dz })
  }
  return null
}

// Drivers exchange equal impulses. Traffic follows its own lane simulation,
// so its position is read-only. Revisit contacts after a pile-up or curb hit.
export function solveContacts(drivers, traffic) {
  let playerHit = 0
  for (let pass = 0; pass < 6; pass++) {
    let changed = false
    for (let i = 0; i < drivers.length; i++) {
      const a = drivers[i]
      for (let j = i + 1; j < drivers.length + traffic.length; j++) {
        const dynamic = j < drivers.length
        const b = dynamic ? drivers[j] : traffic[j - drivers.length]
        if (a === b || Math.abs(a.x - b.x) > reach * 2 || Math.abs(a.z - b.z) > reach * 2) continue
        const contact = overlap(a, b)
        if (!contact) continue
        const hit = separate(a, b, contact, dynamic)
        if (i === 0) playerHit = Math.max(playerHit, hit)
        changed = true
      }
      const curb = streetContact(a)
      if (curb !== null) {
        if (i === 0) playerHit = Math.max(playerHit, curb)
        changed = true
      }
    }
    if (!changed) break
  }
  return playerHit
}

export function contacts(car, vehicles) {
  return solveContacts([car], vehicles)
}
