import { account } from './account.js'
import { studio, addCard } from './studio.js'
import { challenge } from './lake.js'
import {
  $,
  api,
  art,
  close,
  parcel,
  escapeHTML,
  formatTime,
  icon,
  modal,
  number,
  submit,
  toast,
} from './common.js'
import { goToPlace, places, renderBoxes, renderPlaces, stop } from './world.js'
import { giftCard } from './gift-card.js'
import { celebrate, fireworks, music, reduced } from './effects.js'

let id
let state
let request = 0
const button = (label, action = 'action') => `<button class="primary" id="${action}">${label}</button>`
const showArt = (name) => art(name, 'showcase')
const heading = (title, body) => `<h2>${title}</h2><p>${body}</p>`
function guidance() {
  if (!state) return
  const narrow = innerWidth < innerHeight * 1.5
  const detail = state.reward
    ? '已领取礼物，继续探索吧'
    : state.visited.length === 5
      ? '用金钥匙打开礼盒'
      : '点地名集齐 5 枚印记'
  $('guidance').textContent = (narrow ? '拖动看全景，' : '点击雪地移动，') + detail
}
addEventListener('resize', guidance)

async function refresh() {
  const serial = ++request
  const data = await api('town')
  if (serial !== request) return
  const next = data.player.id
  if (id && next !== id) {
    location.reload()
    return
  }
  const changed = (field) => JSON.stringify(data[field]) !== JSON.stringify(state?.[field])
  if (changed('boxes') || changed('visited') || changed('reward'))
    renderBoxes(data.boxes, choose, data.visited.length === 5, !!data.reward)
  if (changed('visited')) renderPlaces(data.visited, visit)
  if (id !== next || data.round !== state?.round) $('tip').classList.remove('moved')
  id = next

  state = data
  $('username').textContent = state.player.name
  $('count').textContent = '× ' + (data.reward || data.visited.length < 5 ? 0 : 1)
  $('progress').textContent = data.visited.length + ' / 5'
  $('mine').classList.toggle('received', !!data.reward)
  const missing = data.reward?.requiresSize && !data.reward.issued && !data.reward.clothingSize
  $('mine').querySelector('b').textContent = missing ? '待填尺码' : '我的礼物'
  guidance()
}
async function write(action, data) {
  try {
    return await api(action, { id, round: state.round, ...data })
  } finally {
    await refresh()
  }
}
function openHelp() {
  stop()
  modal(
    `<h2>小镇怎么玩？</h2>
    <div class="rules">
      <div>${art('snowpal')}点击雪地或用方向键移动 雪团。手机上可以左右拖动小镇。</div>
      <div>${art('key')}集齐五枚任务印记，获得金钥匙和年度纪念卡。选任意礼盒，从剩余奖品中随机抽一份。每人一次，礼盒颜色不影响结果。</div>
      <div>${art('map')}点地名或地图前往任务地点。冰晶湖有三次挑战机会，五题全对才能拿到印记。</div>
      <div>${art('red')}试玩进度仅保存在此浏览器。可通过顶部菜单查看演示后台或重新开始。</div>
    </div>${button('出发寻礼')}`,
    '玩法说明',
  )
  $('action').onclick = close
}
$('help').onclick = openHelp
$('profile').onclick = () => {
  if (!state) return
  stop()
  account(state.player.name)
}
function cardLink() {
  addCard(state, () => goToPlace(0, visit))
}
function sizePanel(gift, editing) {
  if (!gift.requiresSize) return ''
  if (gift.issued || (gift.clothingSize && !editing))
    return `
    <div class="size-done"><span>外套尺码　<strong>${escapeHTML(gift.clothingSize || '未登记')}</strong></span>
      ${gift.issued ? '' : '<button id="editSize" type="button">修改尺码</button>'}</div>`
  return `<form id="sizeForm">
    <label for="coatSize">你的外套尺码</label>
    <div class="size-line">
      <input id="coatSize" type="text" required maxlength="20" autocomplete="off" autocapitalize="characters"
        placeholder="例如 XL 或 175/96A" aria-describedby="sizeHelp">
      <button type="submit" id="saveSize">保存尺码</button>
    </div>
    <small id="sizeHelp">请按平时穿的尺码填写，发放前可修改。</small>
  </form>`
}
function setupSize(gift) {
  if ($('editSize'))
    $('editSize').onclick = () => {
      myGift(false, true)
      $('coatSize').focus()
    }
  if (!$('sizeForm')) return
  const field = $('coatSize')
  field.value = gift.clothingSize || ''
  const err = document.querySelector('#dialog .error')
  $('sizeForm').append(err)
  $('sizeForm').onsubmit = async (e) => {
    e.preventDefault()
    const size = field.value.trim()
    if (!size) {
      err.textContent = '请先填写外套尺码'
      field.focus()
      return
    }
    err.textContent = ''
    field.readOnly = true
    const ok = await submit($('saveSize'), () =>
      write('size', { box: gift.box, size, previous: gift.clothingSize }),
    )
    field.readOnly = false
    if (ok) myGift()
  }
}
function myGift(justOpened = false, editing = false) {
  if (!state.reward && state.visited.length < 5) return locked()
  const gift = state.reward
  if (!gift && !state.boxes.length) {
    modal(heading('礼物已经领完啦', '你可以继续游览小镇，保存年度纪念卡。') + button('回到小镇'), '我的礼物')
  } else if (!gift) {
    modal(
      showArt('key') +
        heading('还有一把金钥匙', '挑一个闪闪发光的礼盒，<br>拆开后就能在这里查看礼物。') +
        button('去挑礼盒'),
      '我的礼物',
    )
  } else {
    const description = gift.issued ? '已发放 · ' + formatTime(gift.issued) : '待发放 · 请留意领取或寄送通知'
    modal(
      `<div class="kicker">✦　2027 新年好礼　✦</div>
      <div class="reward-art">${showArt(gift.artwork)}${art('snowpal', 'gift-cat')}</div>
      <h2>${gift.name}</h2>
      <div class="gift-caption">${escapeHTML(gift.prize)}　·　${number(gift.box)}</div>
      ${sizePanel(gift, editing)}
      <div class="blessing"><strong>致 ${escapeHTML(state.player.name)}</strong><p>${gift.blessing}</p><b>— 雪团</b></div>
      <p class="delivery">${description}</p>
      ${button('保存新年祝福卡', 'saveGift')}
      <button class="text-link" id="action">返回小镇</button>`,
      '我的礼物',
      'present' + (justOpened ? ' unwrapped' : '') + (gift.requiresSize ? ' coat' : ''),
    )
    $('saveGift').onclick = () => giftCard(state, () => myGift())
    if (justOpened) celebrate()
  }
  cardLink()
  if (gift?.requiresSize) setupSize(gift)
  $('action').onclick = close
}
$('mine').onclick = () => {
  stop()
  if (state) myGift()
}
function choose(boxId) {
  const box = state.boxes.find((b) => b.id === boxId)
  if (!box || state.reward) return myGift()
  const image = parcel(boxId, 'showcase')
  const title = box.name
  if (state.visited.length < 5) return locked()
  modal(
    image +
      heading(title, '奖品随机抽取，颜色不影响结果。<br>每人只有一把金钥匙，拆开后无法更换。') +
      `
    <div class="actions"><button class="secondary" data-dismiss>再看看</button>${button('确认拆开')}</div>`,
    title,
  )
  const round = state.round
  $('action').onclick = async (e) => {
    const ok = await submit(e.currentTarget, () => write('claim', { box: box.id, round }))
    if (!ok || !state.reward) return
    if (!reduced) {
      modal(
        `<div class="opening">${art('snowpal', 'watch')}${art('key', 'flying')}${parcel(box.id, 'lid')}${parcel(box.id, 'base')}</div>
      <h2>新年好运，开箱！</h2><button class="text-link" id="skip">跳过动画</button>`,
        '打开礼物',
        'unboxing',
      )
      const skip = $('skip')
      music([72, 79, 83])
      await new Promise((resolve) => {
        skip.onclick = resolve
        setTimeout(resolve, 1750)
      })
      if (!skip.isConnected || !$('dialog').open) return
    }
    myGift(true)
  }
}
function map() {
  if (!state) return
  stop()
  const tasks = ['选照片', '看弹幕', '写心愿', '记下回忆', '答五题']
  const rows = places
    .map((place, i) => {
      const done = state.visited.includes(i)
      return `<button data-place="${i}">${icon(done ? 'tick' : 'star', 18)}${place.name}
      <em class="${done ? 'done' : ''}">${done ? '已集章' : tasks[i]}</em>${icon('arrow', 15)}</button>`
    })
    .join('')
  const n = state.visited.length
  const stars = places
    .map((_, i) => `<span class="${i < n ? '' : 'empty'}">${icon('star', 22)}</span>`)
    .join('')
  const pins = places
    .map(
      ({ name, focus }, i) => `
    <button class="pin" aria-label="前往${name}" data-place="${i}" style="left:${focus[0]}%;top:${focus[1]}%">
      ${icon(state.visited.includes(i) ? 'tick' : 'star', 16)}
    </button>`,
    )
    .join('')
  modal(
    `<div class="preview-wrap panorama"><img src="art/town.webp" alt="小镇全景">${pins}</div>
    <h2>小镇地图</h2><div class="stars">${stars} ${n} / 5</div>
    <div class="list places">${rows}</div>
    ${n === 5 ? button('点亮新年烟花秀') : state.reward ? '<p>你已领取礼物，集齐印记还可以观看烟花秀</p>' : '<p>集齐印记，解锁金钥匙和年度纪念卡</p>'}`,
    '小镇地图',
    'scenic',
  )
  document.querySelectorAll('[data-place]').forEach(
    (el) =>
      (el.onclick = () => {
        close()
        goToPlace(Number(el.dataset.place), visit)
      }),
  )
  if (n === 5) $('action').onclick = showFireworks
  cardLink()
}
$('map').onclick = map
function showFireworks() {
  close()
  toast('新年快乐，' + state.player.name + '！')
  fireworks()
}
function locked() {
  modal(
    showArt('key') +
      heading(
        '还差 ' + (5 - state.visited.length) + ' 枚印记',
        '完成小镇的五个任务，就能用金钥匙<br>打开一份喜欢的礼盒。',
      ) +
      button('查看任务地图'),
    '收集印记',
  )
  $('action').onclick = map
}
function completed(i, isNew) {
  const n = state.visited.length
  const final = isNew && n === 5 && !state.reward
  if (final) {
    modal(
      `<div class="reward-art">${showArt('key')}</div><div class="kicker">任务印记　5 / 5</div>` +
        heading('获得金钥匙！', '小镇的五枚印记集齐啦。<br>去挑一个还在闪光的礼盒吧。') +
        button('去挑礼盒') +
        '<button class="text-link" id="encore">先看一场新年烟花</button>',
      '获得金钥匙',
      'unwrapped',
    )
    $('action').onclick = close
    $('encore').onclick = showFireworks
    cardLink()
    celebrate()
    return
  }
  if (i === 0) {
    if (!isNew && n < 5) {
      close()
      toast('照片已更新')
      return
    }
    modal(
      showArt('snowpal') +
        '<div class="kicker">时光照相馆 · 印记 ' +
        n +
        ' / 5</div>' +
        heading(n === 5 ? '纪念卡已解锁！' : '已获得照相馆印记', '去看看大家的照片，或者继续探索小镇。') +
        button('继续探索') +
        '<button class="text-link" id="seeWall">看看照片墙</button>',
      '时光照相馆',
    )
    $('action').onclick = close
    $('seeWall').onclick = () => {
      close()
      visit(0)
      $('wallTab').click()
    }
    cardLink()
    if (isNew) celebrate()
    return
  }
  const titles = ['', '点亮圣诞树', '心愿已寄出', '回忆已收藏', '五题全对！']
  const notes = [
    '',
    '谢谢你为小镇点亮一颗星。',
    '去圣诞广场看看大家的心愿吧。',
    '带着这份回忆，向 2027 年出发。',
    '冰晶湖挑战成功，获得湖畔印记。',
  ]
  const preview = i === 3 ? ticket() : showArt(i === 4 ? 'snowpal' : 'map')
  modal(
    preview +
      `<div class="kicker">${places[i].name} · 印记 ${n} / 5</div>` +
      heading(titles[i], notes[i]) +
      button('继续探索') +
      (n < 5 ? '<button class="text-link" id="route">查看任务地图</button>' : ''),
    titles[i],
    'unwrapped',
  )
  $('action').onclick = close
  if ($('route')) $('route').onclick = map
  cardLink()
  if (isNew) celebrate()
}
function ticket() {
  return (
    '<div class="ticket"><small>跨年专列　·　' +
    state.player.name +
    '</small><strong>2026　→　2027</strong><small>12 月 31 日　　单程票　　01 月 01 日</small></div>'
  )
}
function postcard(index) {
  const [fx, fy] = places[index].focus
  return `<div class="preview-wrap"><img src="art/town.webp" alt="" style="object-position:${fx}% ${fy}%;transform-origin:${fx}% ${fy}%"></div>`
}
function liveSquare() {
  const wall = $('wall')
  let last = '',
    previous = state.claimed
  function paint(data) {
    if (data.claimed > previous) fireworks(2)
    previous = data.claimed
    $('wishesCount').textContent = data.wishes.length
    $('claimed').textContent = data.claimed
    if (last === JSON.stringify(data.wishes)) return
    last = JSON.stringify(data.wishes)
    if (!data.wishes.length) {
      wall.innerHTML = '<div class="silent">还没有心愿，去心愿邮局寄出第一封吧</div>'
      return
    }
    const lanes = Math.min(3, data.wishes.length)
    wall.innerHTML = Array.from({ length: lanes }, (_, i) => {
      const wishes = data.wishes.filter((_, n) => n % lanes === i)
      const line = wishes.map((w) => '<span>✦　' + escapeHTML(w) + '</span>').join('')
      return `<div class="stream" style="--sec:${Math.max(12, wishes.join('').length * 0.36 + wishes.length * 3) + i * 1.6}s"><div>${line}</div><div aria-hidden="true">${line}</div></div>`
    }).join('')
  }
  paint(state)
  $('pause').onclick = () => {
    const paused = wall.classList.toggle('paused')
    $('pause').textContent = paused ? '继续滚动' : '暂停弹幕'
  }
  async function watch() {
    const active = () => wall.isConnected && $('dialog').open
    if (!active()) return
    try {
      const result = await api('plaza')
      if (active()) paint(result)
    } catch {}
    if (active()) setTimeout(watch, 2000)
  }
  watch()
}
function visit(index) {
  if (!state || $('dialog').open) return
  const isNew = !state.visited.includes(index)
  const name = places[index].name
  const intro = `<div class="kicker">${isNew ? '任务印记' : '已集章'} · ${state.visited.length} / 5</div><h2>${name}</h2>`
  const frame = (html, label, photo = true) =>
    modal((photo ? postcard(index) : '') + intro + html + button(label), name, photo ? 'scenic' : '')
  const save = async (action, payload = {}) => {
    if (await submit($('action'), () => write(action, payload))) completed(index, isNew)
  }
  if (index === 1) {
    frame(
      `<p>已有 <strong id="claimed"></strong> 人领到礼物　·　<strong id="wishesCount"></strong> 份心愿</p><div id="wall"></div>
 <div class="wall-tools"><span>匿名心愿 · 实时更新</span><button id="pause">暂停弹幕</button></div>`,
      isNew ? '点亮圣诞树 · 领取印记' : '继续探索',
      false,
    )
    liveSquare()
    $('action').onclick = isNew ? () => save('plaza') : close
  } else if (index === 2 || index === 3) {
    const wish = index === 2,
      field = wish ? 'wish' : 'memory',
      limit = wish ? 100 : 200
    frame(
      (wish ? '<p>写下你的 2027 新年心愿</p>' : ticket() + '<p>2026 年，你印象最深的一件事是什么？</p>') +
        `<textarea id="${field}" maxlength="${limit}" rows="4" placeholder="${wish ? '新的一年，我希望……' : '这一年，我最难忘的是……'}" aria-label="${wish ? '新年心愿' : '年度回忆'}"></textarea>
 <div class="wall-tools"><span>${wish ? '请输入虚拟心愿，仅在当前浏览器内展示' : '请输入虚拟回忆，仅在当前浏览器内保存'}</span><span id="letters"></span></div>`,
      wish ? (isNew ? '寄出心愿' : '更新心愿') : isNew ? '收藏回忆 · 领取车票' : '更新回忆',
      wish,
    )
    const area = $(field)
    area.value = wish ? state.player.wish : state.memory
    area.oninput = () => {
      $('letters').textContent = area.value.length + ' / ' + limit
      $('action').disabled = !area.value.trim()
    }
    area.oninput()
    $('action').onclick = () => save(field, { [field]: area.value.trim() })
  } else if (index === 0) {
    studio(
      state,
      (data) => write('photo', data),
      () => completed(0, isNew),
    )
  } else lakeIntro()
}
function lakeIntro(score) {
  const left = 3 - state.attempts.length,
    passed = state.visited.includes(4)
  const canPlay = left > 0 && !passed
  const title = passed
    ? '已获得冰晶湖印记'
    : score !== undefined
      ? '本轮答对 ' + score + ' / 5 题'
      : '冰晶湖挑战'
  const desc = passed
    ? '五题全对，挑战成功！'
    : left
      ? '五题全对即可获得印记。<br>整轮交卷扣一次机会，退出不扣次数。'
      : '三次机会已用完，本次未获得印记。'
  const history = state.attempts
    .map((a) => '<span>第 ' + a.attempt + ' 轮　' + a.score + ' / 5</span>')
    .join('')
  modal(
    postcard(4) +
      `<div class="kicker">冰晶湖　·　${passed ? '已通过' : '剩余 ' + left + ' / 3 次'}</div>` +
      heading(title, desc) +
      '<div class="history">' +
      history +
      '</div>' +
      button(canPlay ? (left === 3 ? '开始挑战' : '再试一次') : '返回小镇'),
    '冰晶湖',
    'scenic',
  )
  $('action').onclick = canPlay
    ? (e) =>
        challenge(e.currentTarget, 4 - left, async (btn, payload) => {
          let result
          if (
            await submit(btn, async () => {
              result = await write('quiz', payload)
            })
          ) {
            if (result.score === 5) completed(4, true)
            else lakeIntro(result.score)
          }
        })
    : close
}

async function start() {
  try {
    await refresh()
  } catch {
    modal(heading('小镇暂时无法连接', '请确认本地服务正在运行。') + button('重新连接'), '连接失败')
    $('action').onclick = () => {
      close()
      start()
    }
    return
  }
  if (new URLSearchParams(location.search).get('place') === 'studio') goToPlace(0, visit)
  setInterval(() => {
    if (!document.hidden && !$('dialog').open) refresh().catch(() => toast('正在重新连接小镇…'))
  }, 2500)
}
start()
