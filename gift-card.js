import { $, modal, number } from './common.js'

// Keep the downloadable gift card independent from private photos and memories.
export async function giftCard({ player, reward }, back) {
  modal(
    '<div id="cardOutput">雪团 正在写祝福…</div><button class="text-link" id="giftBack">返回我的礼物</button>',
    '2027 新年祝福卡',
    'keepsake',
  )
  $('giftBack').onclick = back
  const dest = $('cardOutput')
  try {
    const [town, cat, gift] = await Promise.all(
      ['town', 'snowpal', reward.artwork].map(async (name) => {
        const img = new Image()
        img.src = 'art/' + name + '.webp'
        await img.decode()
        return img
      }),
    )
    if (!dest.isConnected) return
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1440
    const c = canvas.getContext('2d')
    function panel(x, y, w, h, r, color) {
      c.fillStyle = color
      c.beginPath()
      c.roundRect(x, y, w, h, r)
      c.fill()
    }
    function label(str, y, px, color, weight = 650) {
      c.fillStyle = color
      c.textAlign = 'center'
      c.font = weight + ' ' + px + 'px "PingFang SC","Microsoft YaHei",sans-serif'
      c.fillText(str, 540, y, 890)
    }
    panel(0, 0, 1080, 1440, 0, '#142f58')
    c.save()
    c.beginPath()
    c.roundRect(30, 30, 1020, 1380, 40)
    c.clip()
    c.drawImage(town, 28, 28, 1024, 576)
    const fade = c.createLinearGradient(0, 270, 0, 565)
    fade.addColorStop(0, '#fff5df00')
    fade.addColorStop(1, '#fff5df')
    c.fillStyle = fade
    c.fillRect(0, 270, 1080, 1200)
    c.restore()
    panel(270, 78, 540, 74, 37, '#112c54ed')
    label('双旦奇遇记   ✦   2027 新年好礼', 128, 34, '#fff1cd')
    c.drawImage(gift, 339, 342, 402, 402)
    label(reward.name, 852, 94, '#a53821', 850)
    label(reward.prize + '   ·   ' + number(reward.box), 920, 36, '#795333')
    panel(90, 984, 900, 310, 28, '#fffcf5')
    label('致  ' + player.name, 1058, 43, '#974321')
    const lines = []
    let line = ''
    for (const char of reward.blessing) {
      if (line.length >= 16 && !'，。！'.includes(char)) {
        lines.push(line)
        line = ''
      }
      line += char
    }
    lines.push(line)
    lines.forEach((v, i) => label(v, 1162 + (i - (lines.length - 1) / 2) * 60, 43, '#553121', 500))
    c.drawImage(cat, 816, 1205, 166, 166)
    label('✦   来自 雪团 的祝福   ✦', 1358, 32, '#995832')
    dest.innerHTML =
      '<img id="cardImg" alt="2027 新年祝福卡"><a class="primary" id="downloadCard" download="雪团的新年祝福-' +
      reward.name +
      '.png">保存祝福卡</a><p>也可长按图片保存</p>'
    $('cardImg').src = $('downloadCard').href = canvas.toDataURL('image/png')
  } catch {
    dest.textContent = '祝福卡暂时无法生成，请返回重试。'
  }
}
