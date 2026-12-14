// Author corners in city blocks. The simulation, route cards and navigator
// all use the same expanded list, with a gate at every intersection.
export const grid = [0, 44]

function course(id, name, district, targets, corners) {
  const gates = [[0, 0]]
  let x = 0, z = 0
  for (const [tx, tz] of corners) {
    if ((tx !== x) === (tz !== z)) throw new Error(`Invalid leg in ${name}`)
    while (x !== tx || z !== tz) {
      x += Math.sign(tx - x)
      z += Math.sign(tz - z)
      gates.push([x * 120, z * 120])
    }
  }
  gates.push(grid)
  const notes = gates.map(([x, z], i) => {
    if (i === gates.length - 1) return 'Finish'
    const [px, pz] = gates[i - 1] || grid
    const [nx, nz] = gates[i + 1]
    const turn = (x - px) * (nz - z) - (z - pz) * (nx - x)
    return turn > 0 ? 'Right' : turn < 0 ? 'Left' : 'Straight'
  })
  const distance = gates.reduce((sum, [x, z], i) => {
    const [px, pz] = gates[i - 1] || grid
    return sum + Math.hypot(x - px, z - pz)
  }, 0)
  return { id, name, district, targets, gates, notes, distance }
}

export const courses = [
  course('shinjuku', 'Shinjuku Sprint', '新宿', [48, 58, 75], [
    [0, -1], [2, -1], [2, 1], [0, 1],
  ]),
  course('ikebukuro', 'Ikebukuro Switch', '池袋', [78, 94, 120], [
    [0, -1], [-1, -1], [-1, -2], [-3, -2], [-3, 1], [-2, 1], [-2, 2], [0, 2], [0, 1],
  ]),
  course('ueno', 'Ueno Midnight', '上野', [110, 135, 165], [
    [0, -3], [3, -3], [3, 3], [-2, 3], [-2, 1], [0, 1],
  ]),
]

export function medal(course, time) {
  return ['Gold', 'Silver', 'Bronze'][course.targets.findIndex((limit) => time <= limit)] || ''
}
