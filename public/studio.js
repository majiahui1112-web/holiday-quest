import { $, api, modal, submit, escapeHTML, close, icon } from './common.js'
import { music } from './effects.js'
import { souvenir } from './souvenir.js'

const frames = { christmas: '圣诞松林', newyear: '跨年烟花', momo: '雪团' }
const scopes = { private: '私密保存', anonymous: '匿名上墙', signed: '署名上墙' }
const camera =
  '<svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h5l3-4h8l3 4h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2Z"/><circle cx="16" cy="17" r="6"/><path d="M25 13h2"/></svg>'
const theme = { christmas: '❄　冬日留影　❄', newyear: '✦　2026 → 2027　✦', momo: '雪团 & Me' }
const url = (item, small = false) => '/api/image?key=' + (item.original || item.uid) + (small ? '&small' : '')
const imageFrame = (item, src) =>
  `<div class="instant frame-${item.frame}"><img src="${src}" alt="年度照片"><b>${theme[item.frame]}</b></div>`
const heart = (item) =>
  `<button class="heart" aria-pressed="${!!item.liked}" aria-label="${item.liked ? '取消点赞' : '点赞'}" data-like="${item.uid}">${item.liked ? '♥' : '♡'} ${item.likes}</button>`
const options = (items, key) =>
  Object.entries(items)
    .map(([value, text]) => `<button data-${key}="${value}">${text}</button>`)
    .join('')

async function encode(file) {
  if (!file || file.size > 20 * 1024 * 1024) throw Error('请选择 20 MB 以内的照片')
  if (!/image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) throw Error('请选择 JPG、PNG 或 WebP 照片')
  const img = new Image()
  const blob = URL.createObjectURL(file)
  try {
    img.src = blob
    await img.decode()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { alpha: false })
    function scaled(max, quality) {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/jpeg', quality)
    }
    let photo = scaled(1920, 0.88)
    if (photo.length > 2700000) photo = scaled(1500, 0.78)
    const thumb = scaled(420, 0.76)
    if (!photo.startsWith('data:image/jpeg') || !thumb.startsWith('data:image/jpeg')) throw Error()
    return { photo, thumb }
  } catch {
    throw Error('读取失败，请换一张 JPG、PNG 或 WebP 照片')
  } finally {
    URL.revokeObjectURL(blob)
  }
}

export function studio(state, save, done) {
  const { player, round } = state
  const current = state.photo
  let frame = current?.frame || 'christmas',
    visibility = current?.visibility || 'private',
    caption = current?.caption || ''
  let upload = null,
    selected = 0,
    photos = [],
    serial = 0
  const src = () => upload?.photo || (current ? url(current) : '')
  const visible = () => !current?.hidden && visibility !== 'private'
  function scene(page, body) {
    modal(
      `<div class="studio-hero"><small>姜饼小屋　/　2026</small><h2>时光照相馆</h2><span>把这一刻，留在冬天。</span></div>
 <div class="studio-tabs"><button id="editPhoto" aria-pressed="${page === 'edit'}">${camera}我的照片</button><button id="wallTab" aria-pressed="${page === 'wall'}">${icon('people', 17)}大家的照片墙</button></div>
 ${body}`,
      '2026 时光照相馆',
      'studio scenic',
    )
    $('editPhoto').onclick = editor
    $('wallTab').onclick = wall
  }
  function editor() {
    serial++
    scene(
      'edit',
      `<div class="photo-editor">
 <strong>如果只选一张照片，你会怎样记住 2026？</strong>
 <input type="file" id="choosePhoto" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden>
 <button id="pick" aria-label="选择或更换照片"></button>
 <label class="caption"><input id="caption" type="text" placeholder="写一句照片背后的故事（选填）" aria-label="照片故事"><small id="chars"></small></label>
 <div class="studio-row"><b>相框</b>${options(frames, 'frame')}</div>
 <div class="studio-row"><b>展示</b>${options(scopes, 'scope')}</div>
 <div id="privacy"></div>
 <button id="print" class="primary"></button></div>`,
    )
    const pick = $('pick'),
      input = $('choosePhoto'),
      print = $('print')
    $('caption').value = caption
    $('caption').oninput = (e) => {
      if (e?.isComposing) return
      caption = [...$('caption').value].slice(0, 30).join('')
      if ($('caption').value !== caption) $('caption').value = caption
      $('chars').textContent = [...caption].length + ' / 30'
    }
    $('caption').oninput()
    function preview() {
      pick.innerHTML = src()
        ? imageFrame({ frame }, src()) + '<span class="change">换一张</span>'
        : `<span class="empty-shot">${camera}<b>选一张喜欢的照片</b><small>JPG / PNG / WebP　·　20 MB 以内</small></span>`
      document
        .querySelectorAll('[data-frame]')
        .forEach((b) => b.setAttribute('aria-pressed', b.dataset.frame === frame))
      document
        .querySelectorAll('[data-scope]')
        .forEach((b) => b.setAttribute('aria-pressed', b.dataset.scope === visibility))
      $('privacy').textContent = current?.hidden
        ? '管理员已隐藏照片，更新后仍不会上墙。'
        : visibility === 'private'
          ? '不上墙，仅自己和管理员可查看。'
          : (visibility === 'signed'
              ? player.name + ' 将和照片一起展示。'
              : '照片墙不展示姓名，管理员可见。') + '请确认已获出镜人同意。'
      print.disabled = !src()
      print.textContent = visible() ? '打印并挂上照片墙' : current ? '保存照片' : '打印并收藏'
    }
    preview()
    pick.onclick = () => input.click()
    input.onchange = async () => {
      const file = input.files[0]
      if (!file) return
      const token = ++serial
      input.value = ''
      const error = document.querySelector('#dialog .error')
      error.textContent = ''
      pick.disabled = print.disabled = true
      try {
        const next = await encode(file)
        if (token === serial) upload = next
      } catch (e) {
        error.textContent = e.message
      } finally {
        if (pick.isConnected && token === serial) {
          pick.disabled = false
          preview()
        }
      }
    }
    document.querySelectorAll('[data-frame],[data-scope]').forEach(
      (b) =>
        (b.onclick = () => {
          if (pick.disabled) return
          frame = b.dataset.frame || frame
          visibility = b.dataset.scope || visibility
          preview()
        }),
    )
    print.onclick = async () => {
      if (!src()) return
      const editor = document.querySelector('.studio .panel')
      editor.inert = true
      const data = { previous: current?.uid ?? null, visibility, frame, caption: caption.trim(), ...upload }
      const ok = await submit(print, () => save(data))
      editor.inert = false
      if (!ok) return
      const posted = visible()
      modal(
        `<div class="printer ${posted ? 'hung' : ''}"><div class="print-slot"></div>${imageFrame({ frame }, src())}</div>
 <div class="kicker">时光照相馆 · 照片已保存</div>
 <h2>${posted ? '照片挂上灯串啦！' : '这一刻，收藏好啦！'}</h2>
 <p>${posted ? '在照片墙上可以看到这张拍立得。' : '这张照片不会出现在照片墙上。'}</p>
 <button class="primary" id="finishPhoto">${!state.visited.includes(0) ? '领取照相馆印记' : '完成'}</button>`,
        '照片已保存',
        'print-result',
      )
      music([72, 76, 84])
      $('finishPhoto').onclick = () => done()
    }
  }
  function bindHearts() {
    document.querySelectorAll('[data-like]').forEach(
      (b) =>
        (b.onclick = async () => {
          const item = photos.find((p) => p.uid === b.dataset.like)
          let result
          if (
            await submit(b, async () => {
              result = await api('heart', { round, id: player.id, uid: item.uid, liked: !item.liked })
            })
          ) {
            Object.assign(item, result)
            b.setAttribute('aria-pressed', String(result.liked))
            b.setAttribute('aria-label', result.liked ? '取消点赞' : '点赞')
            b.textContent = (result.liked ? '♥ ' : '♡ ') + item.likes
          }
        }),
    )
  }
  function detail(i) {
    selected = i
    const item = photos[i]
    modal(
      `<div class="full-photo">${imageFrame(item, url(item))}</div>
 <p>${escapeHTML(item.caption)}</p>
 <div class="shot-info"><b>${item.author || '匿名伙伴'}</b>${heart(item)}</div>
 <div class="actions"><button class="secondary" id="backWall">返回照片墙</button>${photos.length > 1 ? '<button class="primary" id="random">随机看一张</button>' : ''}</div>`,
      '放大照片',
      'lightbox',
    )
    const back = $('backWall')
    back.onclick = wall
    async function checkPhoto() {
      if (!back.isConnected || !$('dialog').open) return
      try {
        const feed = await api('wall?id=' + player.id)
        if (!back.isConnected || !$('dialog').open) return
        const fresh = feed.find((row) => row.uid === item.uid)
        if (
          !fresh ||
          fresh.author !== item.author ||
          fresh.caption !== item.caption ||
          fresh.frame !== item.frame
        )
          return wall()
      } catch {}
      if (back.isConnected) setTimeout(checkPhoto, 3000)
    }
    setTimeout(checkPhoto, 3000)
    if ($('random'))
      $('random').onclick = () =>
        detail((selected + 1 + Math.floor(Math.random() * (photos.length - 1))) % photos.length)
    bindHearts()
  }
  async function wall() {
    serial++
    scene('wall', '<div id="gallery">正在点亮灯串…</div>')
    const el = $('gallery')
    let last = ''
    async function sync() {
      const active = () => el.isConnected && $('dialog').open
      if (!active()) return
      try {
        const data = await api('wall?id=' + player.id)
        if (!active()) return
        if (last !== JSON.stringify(data)) {
          last = JSON.stringify(data)
          photos = data
          if (!photos.length)
            el.innerHTML = `<div class="empty-wall">${camera}<b>灯串在等第一张照片</b><span>选择匿名或署名上墙，让大家看到这一刻。</span><button class="secondary" id="firstPhoto">去选照片</button></div>`
          else
            el.innerHTML = `<div class="wall-heading">共 ${photos.length} 张回忆<button id="surprise">随机看一张 ↗</button></div><div class="boards">${photos.map((item, i) => `<article><button class="zoom" data-photo="${i}" aria-label="放大第 ${i + 1} 张照片">${imageFrame(item, url(item, true))}<span>${escapeHTML(item.caption) || '我的 2026'}</span></button><div class="shot-info"><b>${item.author || '匿名伙伴'}</b>${heart(item)}</div></article>`).join('')}</div>`
          if ($('firstPhoto')) $('firstPhoto').onclick = editor
          if ($('surprise')) $('surprise').onclick = () => detail(Math.floor(Math.random() * photos.length))
          el.querySelectorAll('[data-photo]').forEach(
            (b) => (b.onclick = () => detail(Number(b.dataset.photo))),
          )
          bindHearts()
        }
      } catch {
        if (active() && !last) el.textContent = '正在重新连接照片墙…'
      }
      if (active()) setTimeout(sync, 3500)
    }
    sync()
  }
  editor()
}

export function addCard(state, visitStudio) {
  if (state.visited.length !== 5) return
  const link = document.createElement('button')
  link.className = 'text-link card-link'
  link.id = 'annualCard'
  link.textContent = state.photo ? '查看我的 2026 年度纪念卡' : '补一张照片，制作年度纪念卡'
  document.querySelector('#dialog .panel .error').before(link)
  link.onclick = () => {
    if (state.photo) souvenir(state, url(state.photo))
    else {
      close()
      visitStudio()
    }
  }
}
