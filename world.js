import { $, parcel, icon } from './common.js'
import { reduced, music } from './effects.js'

// Coordinates are percentages of the illustrated town. The last pair is the arrival point.
export const places = [
  { name: '时光照相馆', x: 17, y: 20, w: 23, h: 33, to: [16, 58], focus: [17, 36] },
  { name: '圣诞广场', x: 50, y: 30, w: 17, h: 25, to: [50, 62], focus: [50, 28] },
  { name: '心愿邮局', x: 85, y: 22, w: 22, h: 31, to: [84, 58], focus: [85, 37] },
  { name: '跨年列车', x: 11, y: 60, w: 18, h: 27, to: [22, 77], focus: [10, 74] },
  { name: '冰晶湖', x: 87, y: 76, w: 18, h: 11, to: [73, 75], focus: [86, 78] },
]
const points = [
  [40, 63.2, 4.65],
  [23, 64, 4.4],
  [64, 47, 3.5],
  [60, 62.8, 4.45],
  [36, 48, 3.65],
  [77, 64, 4.25],
  [63, 84, 5.15],
  [37, 84, 4.8],
  [73, 58, 3.6],
  [27.6, 60, 3.55],
  [67.8, 53, 3.8],
  [32, 54, 3.8],
  [69, 78, 3.95],
  [54.2, 60.2, 3.75],
  [31.7, 80, 3.85],
  [82.5, 62, 3.55],
  [45.4, 60.6, 3.65],
  [34.8, 66.3, 4.25],
  [70.5, 62.4, 4.3],
  [28.4, 74, 4.25],
  [58.5, 81, 3.65],
  [42, 81, 3.55],
  [65.7, 67.1, 4.4],
  [15.5, 59.2, 3.65],
]
const world = $('world')
const hero = $('hero')
const target = $('destination')
let width, height, offsetX, offsetY
let arrivalTimer,
  walking = false,
  stepPhase = 0
let facing = 2,
  mirror = 1,
  pose = 0
let x = 50,
  y = 78,
  animation
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const mapAspect = 941 / 1672
const distanceBetween = (a, b) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * mapAspect)
const interpolate = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
function position(item, left, top) {
  item.style.left = left + '%'
  item.style.top = top + '%'
}
function positionHero() {
  position(hero, x, y)
  hero.style.zIndex = Math.round(y * 10) + 1
  hero.style.setProperty('--depth', 0.81 + clamp((y - 40) / 55, 0, 1) * 0.25)
}
function camera(left, top) {
  offsetX = clamp(left, innerWidth - width, 0)
  offsetY = clamp(top, innerHeight - height, 0)
  world.style.transform = 'translate3d(' + offsetX + 'px,' + offsetY + 'px,0)'
}
function follow(snap = false) {
  const side = Math.min(innerWidth * 0.3, 155)
  const px = (x * width) / 100 + offsetX
  const py = (y * height) / 100 + offsetY
  const ease = snap ? 1 : 0.2
  camera(
    offsetX + (clamp(px, side, innerWidth - side) - px) * ease,
    offsetY + (clamp(py, 100, innerHeight * 0.84) - py) * ease,
  )
}
function resize() {
  width = Math.round(Math.max(innerWidth, innerHeight * (innerWidth < 760 ? 1.38 : 1.54)))
  height = Math.round(Math.max(innerHeight, width / 2.04))
  world.style.width = width + 'px'
  world.style.height = height + 'px'
  camera(innerWidth / 2 - (width * x) / 100, (innerHeight - height) * 0.55)
  follow(true)
}
positionHero()
resize()
addEventListener('resize', resize)

// The edge of the snowfield follows the buildings, tree base, train and lake.
const edges = [
  [12, 58, 62],
  [16, 57, 69],
  [24, 56, 86],
  [30, 52, 93],
  [36, 41, 95],
  [39, 47, 95],
  [42, 55, 95],
  [46, 58, 95],
  [55, 58, 95],
  [60, 52, 95],
  [64, 41, 95],
  [71, 53, 91],
  [76, 55, 74],
  [84, 57, 66],
  [91, 57, 59],
]
function snow(x, y) {
  x = clamp(x, 12, 91)
  let i = 1
  while (x > edges[i][0]) i++
  const left = edges[i - 1],
    right = edges[i]
  const t = (x - left[0]) / (right[0] - left[0])
  return [x, clamp(y, left[1] + t * (right[1] - left[1]), left[2] + t * (right[2] - left[2]))]
}

// The snowfield is a strip with piecewise-linear edges. A segment is
// walkable if it stays inside both edges at every intermediate breakpoint.
function inBetween(a, b, value) {
  return value > Math.min(a, b) && value < Math.max(a, b)
}
function lineClear(a, b) {
  return edges.every(([at, top, bottom]) => {
    if (!inBetween(a[0], b[0], at)) return true
    const v = interpolate(a, b, (at - a[0]) / (b[0] - a[0]))[1]
    return v >= top + 0.8 && v <= bottom - 0.8
  })
}
function routeTo(start, end) {
  if (lineClear(start, end)) return [start, end]
  const waypoints = edges
    .filter(([at]) => inBetween(start[0], end[0], at))
    .map(([at, top, bottom]) => [
      at,
      clamp(interpolate(start, end, (at - start[0]) / (end[0] - start[0]))[1], top + 2, bottom - 2),
    ])
  if (start[0] > end[0]) waypoints.reverse()
  const candidates = [start, ...waypoints, end]
  const path = [start]
  let i = 0
  while (i < candidates.length - 1) {
    let next = candidates.length - 1
    while (next > i + 1 && !lineClear(candidates[i], candidates[next])) next--
    path.push(candidates[next])
    i = next
  }
  // Round tight corners with a short quadratic curve while keeping the paws on snow.
  const rounded = [start]
  for (let j = 1; j < path.length - 1; j++) {
    const [previous, corner, next] = path.slice(j - 1, j + 2)
    const before = interpolate(corner, previous, Math.min(0.4, 2 / distanceBetween(corner, previous)))
    const after = interpolate(corner, next, Math.min(0.4, 2 / distanceBetween(corner, next)))
    rounded.push(before)
    for (let k = 1; k <= 6; k++) {
      const t = k / 6
      rounded.push(snow(...interpolate(interpolate(before, corner, t), interpolate(corner, after, t), t)))
    }
  }
  rounded.push(end)
  return rounded
}

function showPose(frame) {
  if (frame !== pose) {
    hero.style.setProperty('--frame', frame * 25 + '%')
    pose = frame
  }
}
function lookTowards(dx, dy) {
  const angle = Math.atan2(dy * mapAspect, dx)
  const direction = (Math.round(angle / (Math.PI / 2)) + 4) % 4
  const row = [0, 2, 0, 1][direction]
  const side = direction === 2 ? -1 : 1
  if (row !== facing) {
    facing = row
    hero.style.setProperty('--direction', row * 50 + '%')
  }
  if (side !== mirror) {
    mirror = side
    hero.style.setProperty('--mirror', mirror)
  }
}
// Integrate a smooth acceleration and braking ramp so the middle of
// the journey has a steady pace, regardless of the route length.
function travelProgress(elapsed, duration) {
  const ramp = Math.min(185, duration * 0.36)
  const rampDistance = (t) => t / 2 - (ramp / (2 * Math.PI)) * Math.sin((Math.PI * t) / ramp)
  if (elapsed < ramp) return rampDistance(elapsed) / (duration - ramp)
  if (elapsed > duration - ramp) return 1 - rampDistance(duration - elapsed) / (duration - ramp)
  return (elapsed - ramp / 2) / (duration - ramp)
}
export function stop() {
  cancelAnimationFrame(animation)
  clearTimeout(arrivalTimer)
  walking = false
  stepPhase = 0
  showPose(0)
  hero.classList.remove('walking')
  target.hidden = true
}
function walk(tx, ty, arrived) {
  cancelAnimationFrame(animation)
  clearTimeout(arrivalTimer)
  const [endX, endY] = snow(tx, ty)
  $('tip').classList.add('moved')
  const path = routeTo([x, y], [endX, endY])
  const segments = []
  let distance = 0
  for (let i = 1; i < path.length; i++) {
    const length = distanceBetween(path[i - 1], path[i])
    if (length < 0.001) continue
    segments.push({ from: path[i - 1], to: path[i], begin: distance, length })
    distance += length
  }
  if (distance < 0.06 || reduced) {
    if (distance >= 0.06) lookTowards(endX - x, endY - y)
    x = endX
    y = endY
    positionHero()
    follow(true)
    stop()
    arrived?.()
    return
  }
  const duration = Math.max(240, (distance / 23.5) * 1000 + 185)
  target.hidden = !!arrived
  if (!arrived) {
    position(target, endX, endY)
  }
  const phaseAtStart = walking ? stepPhase : 0
  walking = true
  const start = performance.now()
  hero.classList.add('walking')
  let segmentIndex = 0
  function frame(now) {
    const elapsed = clamp(now - start, 0, duration)
    const traveled = distance * travelProgress(elapsed, duration)
    while (
      segmentIndex < segments.length - 1 &&
      traveled >= segments[segmentIndex].begin + segments[segmentIndex].length
    ) {
      segmentIndex++
    }
    const segment = segments[segmentIndex]
    const next = interpolate(
      segment.from,
      segment.to,
      clamp((traveled - segment.begin) / segment.length, 0, 1),
    )
    lookTowards(segment.to[0] - segment.from[0], segment.to[1] - segment.from[1])
    x = next[0]
    y = next[1]
    positionHero()
    follow()
    stepPhase = (phaseAtStart + (traveled / 9) * 4) % 4
    showPose(1 + Math.floor(stepPhase))
    if (elapsed < duration) animation = requestAnimationFrame(frame)
    else {
      stop()
      if (arrived) arrivalTimer = setTimeout(arrived, 110)
    }
  }
  animation = requestAnimationFrame(frame)
}
export function goToPlace(index, fn) {
  walk(...places[index].to, () => fn(index))
}
export function renderPlaces(visited, fn) {
  $('landmarks').replaceChildren()
  places.forEach((p, index) => {
    const spot = document.createElement('button')
    const done = visited.includes(index)
    spot.className = done ? 'spot done' : 'spot'
    position(spot, p.x, p.y)
    spot.style.width = p.w + '%'
    spot.style.height = p.h + '%'
    spot.innerHTML = '<span>' + icon(done ? 'tick' : 'star', 17) + p.name + '</span>'
    spot.onclick = () => goToPlace(index, fn)
    $('landmarks').append(spot)
  })
}
export function renderBoxes(boxes, choose, ready, received) {
  $('boxes').className = received ? 'decor' : ready ? 'ready' : 'waiting'
  $('boxes').replaceChildren()
  for (const box of boxes) {
    const [bx, by, size] = points[box.id - 1]
    const button = document.createElement('button')
    position(button, bx, by)
    button.style.zIndex = Math.round(by * 10)
    button.className = 'box'
    button.style.width = size + 'cqw'
    button.style.setProperty('--delay', -0.39 * box.id + 's')
    button.setAttribute(
      'aria-label',
      box.name + ' ' + box.id + (received ? '，已抽奖' : ready ? '，可开启' : '，集齐印记后开启'),
    )
    button.innerHTML = parcel(box.id) + (ready && !received ? '<i></i><i></i><i></i>' : '')
    if (received) button.inert = true
    button.onclick = () => {
      music([76, 81])
      walk(bx + (bx < 50 ? 6.4 : -6.4), by + 4, () => choose(box.id))
    }
    $('boxes').append(button)
  }
}

let drag, didDrag
world.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: offsetX, top: offsetY }
  didDrag = false
})
world.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (!didDrag && Math.hypot(dx, dy) > 7) {
    didDrag = true
    world.setPointerCapture(e.pointerId)
    stop()
  }
  if (didDrag) camera(drag.left + dx, drag.top + dy)
})
for (const event of ['pointerup', 'pointercancel'])
  addEventListener(event, () => {
    drag = null
  })
world.addEventListener(
  'click',
  (e) => {
    if (didDrag && e.detail) {
      e.stopPropagation()
      return
    }
    if (!e.target.closest('button'))
      walk(((e.clientX - offsetX) * 100) / width, ((e.clientY - offsetY) * 100) / height)
  },
  true,
)
const directions = {
  ArrowUp: [0, -4],
  ArrowDown: [0, 4],
  ArrowLeft: [-3, 0],
  ArrowRight: [3, 0],
  w: [0, -4],
  s: [0, 4],
  a: [-3, 0],
  d: [3, 0],
}
addEventListener('keydown', (e) => {
  if ($('dialog').open || e.metaKey || e.altKey || e.ctrlKey) return
  const delta = directions[e.key]
  if (!delta) return
  e.preventDefault()
  if (e.repeat && walking) return
  walk(x + delta[0], y + delta[1])
})
