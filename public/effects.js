import { $, icon, toast } from './common.js'

export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const canvas = $('snow')
const context = canvas.getContext('2d')
let snowflakes = []
let sparks = []
let width, height

function size() {
  width = innerWidth
  height = innerHeight
  const ratio = Math.min(devicePixelRatio, 2)
  canvas.width = width * ratio
  canvas.height = height * ratio
  context.scale(ratio, ratio)
  snowflakes = Array.from({ length: Math.min(185, width / 8) }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    size: 0.6 + Math.random() ** 2 * 2.2,
    phase: Math.random() * 6.28,
  }))
}
size()
addEventListener('resize', size)
let last = 0
function render(now) {
  requestAnimationFrame(render)
  if (now - last < 30 || document.hidden) return
  const dt = Math.min(50, now - last) / 1000
  last = now
  context.clearRect(0, 0, width, height)
  context.fillStyle = '#fff'
  for (const flake of snowflakes) {
    flake.y += dt * (10 + flake.size * 10)
    flake.x += Math.sin(now / 2150 + flake.phase) * dt * 12
    if (flake.y > height + 4) {
      flake.y = -3
      flake.x = Math.random() * width
    }
    context.globalAlpha = 0.58 + 0.25 * Math.sin(now / 900 + flake.phase)
    context.beginPath()
    context.arc(flake.x, flake.y, flake.size, 0, Math.PI * 2)
    context.fill()
  }
  context.lineCap = 'round'
  sparks = sparks.filter((p) => p.life > 0)
  for (const p of sparks) {
    context.strokeStyle = p.color
    context.globalAlpha = Math.min(1, p.life * 2)
    context.lineWidth = 2.6 * p.life
    context.beginPath()
    context.moveTo(p.x, p.y)
    p.vy += 85 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    context.lineTo(p.x + p.vx * dt, p.y + p.vy * dt)
    context.stroke()
    p.life -= dt
  }
}
if (!reduced) requestAnimationFrame(render)
export function fireworks(count = 11) {
  if (reduced) return
  const colors = ['#ffe59d', '#ff9cbd', '#9ffff1', '#fff7eb']
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const x = width * (0.09 + 0.82 * Math.random())
      const y = height * (0.1 + 0.38 * Math.random())
      for (let k = 0; k < 64; k++) {
        const angle = (k * Math.PI) / 32
        const speed = 60 + 100 * Math.random()
        sparks.push({
          x,
          y,
          vx: Math.sin(angle) * speed,
          vy: Math.cos(angle) * speed,
          life: 0.7 + Math.random() * 0.56,
          color: colors[i % 4],
        })
      }
      music([72, 79, 84])
    }, i * 340)
  }
}
export function celebrate() {
  music([72, 76, 79, 84, 88])
  if (reduced) return
  const layer = document.createElement('div')
  layer.className = 'confetti'
  $('dialog').append(layer)
  for (let i = 0; i < 70; i++) {
    const bit = document.createElement('div')
    const color = ['#ffbe35', '#ef5345', '#4ec2cb', '#ff8a94', '#f49a22'][i % 5]
    bit.style.cssText = 'position:absolute;width:8px;height:13px;border-radius:2px;background:' + color
    bit.style.left = Math.random() * 100 + '%'
    bit.style.top = '-20px'
    layer.append(bit)
    bit.animate([{ transform: 'rotate(0)' }, { transform: 'translateY(110vh) rotate(640deg)' }], {
      duration: 1550 + Math.random() * 1300,
      delay: Math.random() * 550,
      easing: 'ease-in',
    })
  }
  setTimeout(() => layer.remove(), 3600)
}

let audio
let timer
let beat = 0
const melody = [
  76, 79, 83, 86, 84, 0, 79, 76, 74, 78, 81, 84, 83, 0, 79, 0, 72, 76, 79, 83, 81, 0, 76, 74, 71, 74, 79, 81,
  79, 0, 0, 0,
]
function bell(note, start, volume) {
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12)
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(volume, start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.45)
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start(start)
  oscillator.stop(start + 1.5)
}
export function music(notes) {
  if (!timer) return
  notes.forEach((note, i) => bell(note, audio.currentTime + i * 0.095, 0.066))
}
function play() {
  if (document.hidden) return
  if (beat % 8 === 0) bell([48, 50, 45, 43][beat / 8], audio.currentTime, 0.048)
  if (melody[beat]) bell(melody[beat], audio.currentTime, 0.026)
  beat = (beat + 1) % melody.length
}
$('audio').onclick = async () => {
  if (timer) {
    clearInterval(timer)
    timer = undefined
    await audio.suspend()
  } else {
    audio ||= new AudioContext()
    await audio.resume()
    timer = setInterval(play, 360)
    play()
  }
  const label = timer ? '关闭音乐' : '开启音乐'
  $('audio').title = label
  $('audio').setAttribute('aria-label', label)
  $('audio').innerHTML = icon(timer ? 'sound' : 'mute')
  toast(timer ? '音乐已开启' : '音乐已关闭')
}
