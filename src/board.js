import { courses, grid, medal } from './courses.js'
import { clock } from './race.js'
import { $ } from './hud.js'

function routeArt({ gates }) {
  const points = [grid, ...gates]
  const xs = points.map(([x]) => x), zs = points.map(([, z]) => z)
  const left = Math.min(...xs), top = Math.min(...zs)
  const width = Math.max(...xs) - left, height = Math.max(...zs) - top
  return `<svg aria-hidden="true" viewBox="${left - 40} ${top - 40} ${width + 80} ${height + 80}">
    <polyline points="${points.join(' ')}" fill="none" stroke="currentColor" stroke-width="4"
      stroke-linejoin="round" vector-effect="non-scaling-stroke" />
    <circle cx="${grid[0]}" cy="${grid[1]}" r="${height / 18}" fill="#ff3458" stroke="white"
      stroke-width="2" vector-effect="non-scaling-stroke" />
  </svg>`
}

// Selection is a draft until launch: browsing another event never changes
// the course, record or playback of a paused run.
export function raceBoard(race, launch) {
  let selected, solo
  const cards = courses.map((course, index) => {
    const button = document.createElement('button')
    button.innerHTML = `
      <small>0${index + 1} &nbsp; / &nbsp; ${course.district}</small>
      ${routeArt(course)}
      <strong>${course.name}</strong>
      <span>${(course.distance / 1000).toFixed(2)} km · ${course.gates.length} gates</span>
      <b></b>
      <span class="targets">${course.targets.map((t) => `<i>${clock(t)}</i>`).join('')}</span>`
    button.onclick = () => {
      selected = course
      render()
    }
    $('courses').append(button)
    return button
  })
  function render() {
    $('street').setAttribute('aria-pressed', !solo)
    $('trial').setAttribute('aria-pressed', solo)
    $('brief').textContent = solo
      ? 'Closed roads. Just you and your best run. Beat the gold, silver and bronze times below.'
      : 'Two rivals and live traffic. Beat the gold, silver and bronze times below.'
    $('launch').textContent = `${race.active ? 'Restart on' : 'Start'} ${selected.name} →`
    $('toggleGhost').textContent = `PB ghost · ${race.showGhost ? 'On' : 'Off'}`
    $('toggleGhost').setAttribute('aria-pressed', race.showGhost)
    cards.forEach((card, i) => {
      const course = courses[i]
      card.setAttribute('aria-pressed', course === selected)
      const { time, frames, sessionOnly } = race.records.get(course, solo)
      card.querySelector('b').textContent = Number.isFinite(time)
        ? [medal(course, time) || 'PB', clock(time), frames.length ? '◆' : '', sessionOnly ? 'Session' : '']
            .filter(Boolean).join(' ')
        : 'No time yet'
    })
  }
  $('street').onclick = () => { solo = false; render() }
  $('trial').onclick = () => { solo = true; render() }
  $('toggleGhost').onclick = () => {
    race.showGhost = !race.showGhost
    render()
  }
  $('launch').onclick = () => launch(selected, solo)
  return () => {
    selected = race.course
    solo = race.solo
    $('restart').textContent = race.active ? 'Retry' : 'Reset car'
    $('leave').hidden = !race.active && !race.closedRoads
    render()
  }
}
