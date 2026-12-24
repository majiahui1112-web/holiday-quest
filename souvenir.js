import { $, modal } from './common.js'

async function load(src) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

// Render locally. The memory and wish never travel to the gallery.
async function createCard(state, src) {
  const [photo, cat, header] = await Promise.all([load(src), load('art/snowpal.webp'), load('art/town.webp')])
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d')
  const ink = '#432318'
  const [deep, accent, label] = {
    christmas: ['#105144', '#ac3327', '圣诞松林'],
    newyear: ['#192f62', '#a34120', '跨年烟花'],
    momo: ['#124658', '#226375', '雪团 & Me'],
  }[state.photo.frame]
  const font = (px, weight = 500) => {
    c.font = weight + ' ' + px + 'px "PingFang SC","Microsoft Yahei",sans-serif'
  }
  function text(str, x, y, px, color, weight = 600) {
    font(px, weight)
    c.fillStyle = color
    c.fillText(str, x, y)
  }
  function wrap(str, width, px) {
    font(px)
    let line = ''
    const lines = []
    for (const ch of str.replace(/\s+/gu, ' ').trim()) {
      if (c.measureText(line + ch).width > width) {
        lines.push(line)
        line = ''
      }
      line += ch
    }
    if (line) lines.push(line)
    return lines
  }
  function box(x, y, w, h, r, color) {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fillStyle = color
    c.fill()
  }
  const caption = wrap(state.photo.caption, 880, 32)
  const sections = [
    ['2026  ·  难忘的一刻', wrap(state.memory, 868, 36)],
    ['2027  ·  我的心愿', wrap(state.player.wish, 868, 36)],
  ]
  const pictureHeight = Math.max(440, Math.min(1080, Math.round((904 * photo.height) / photo.width)))
  const h =
    408 +
    pictureHeight +
    caption.length * 48 +
    sections.reduce((sum, [, lines]) => sum + 96 + lines.length * 55, 0) +
    230
  canvas.width = 1080
  canvas.height = h
  box(0, 0, 1080, h, 0, deep)
  box(36, 36, 1008, h - 72, 34, '#fff9ea')
  c.save()
  c.beginPath()
  c.roundRect(36, 36, 1008, 300, [34, 34, 0, 0])
  c.clip()
  c.drawImage(header, 36, 10, 1008, 388)
  const grad = c.createLinearGradient(36, 0, 640, 0)
  grad.addColorStop(0, deep)
  grad.addColorStop(0.6, deep + 'd9')
  grad.addColorStop(1, deep + '00')
  c.fillStyle = grad
  c.fillRect(36, 36, 1008, 300)
  text('HOLIDAY QUEST     /     2026', 90, 112, 28, '#ffda96', 700)
  text('我的年度纪念卡', 87, 213, 70, '#fffaf2', 850)
  text(state.player.name + '    ·    ' + label, 90, 281, 34, '#fff2d0')
  c.restore()
  box(76, 370, 928, pictureHeight + 24, 10, '#f4e7cf')
  const scale = Math.min(904 / photo.width, pictureHeight / photo.height)
  const w = photo.width * scale,
    ph = photo.height * scale
  c.drawImage(photo, 540 - w / 2, 382 + (pictureHeight - ph) / 2, w, ph)
  let y = 408 + pictureHeight
  c.textAlign = 'center'
  for (const line of caption) {
    text(line, 540, y + 28, 32, accent, 500)
    y += 48
  }
  c.textAlign = 'left'
  for (const [title, lines] of sections) {
    text(title, 102, y + 59, 36, accent, 800)
    y += 96
    for (const line of lines) {
      text(line, 102, y + 28, 36, ink, 500)
      y += 55
    }
  }
  c.strokeStyle = '#c59e6e'
  c.lineWidth = 2
  c.setLineDash([9, 8])
  c.beginPath()
  c.moveTo(94, y + 10)
  c.lineTo(986, y + 10)
  c.stroke()
  c.drawImage(cat, 90, y + 26, 157, 157)
  text('愿你在新的一年，遇见更多值得按下快门的瞬间。', 268, y + 95, 29, deep, 700)
  text('来自 雪团 的新年祝福   ✦', 268, y + 144, 26, accent)
  return canvas.toDataURL('image/png')
}
export async function souvenir(state, src) {
  modal('<div id="cardOutput">雪团 正在冲印你的纪念卡…</div>', '我的 2026 年度纪念卡', 'keepsake')
  const dest = $('cardOutput')
  try {
    const data = await createCard(state, src)
    if (!dest.isConnected) return
    dest.innerHTML =
      '<img alt="我的 2026 年度纪念卡" id="cardImg"><a class="primary" id="downloadCard" download="我的2026年度纪念卡.png">保存纪念卡</a><p>也可长按图片保存。卡片含个人回忆，仅在本机生成。</p>'
    $('cardImg').src = data
    $('downloadCard').href = data
  } catch {
    dest.textContent = '纪念卡生成失败，请刷新后重试。'
  }
}
