import { account } from './account.js'
import { $, api, art, close, escapeHTML, formatTime, icon, modal, number, submit, toast } from './common.js'

const labels = { signed: '署名上墙', anonymous: '匿名上墙', private: '私密保存' }
const photoStatus = (p) => (p.hidden ? '已隐藏' : labels[p.visibility])
const frames = { christmas: '圣诞松林', newyear: '跨年烟花', momo: '雪团' }

function groupRows(rows, keyFor) {
  const groups = Object.create(null)
  for (const row of rows) {
    const key = keyFor(row)
    if (!groups[key]) groups[key] = []
    groups[key].push(row)
  }
  return groups
}

let snapshot
let tab = 'people'
let visible = []
let serial = 0
const titles = {
  people: '玩家明细',
  boxes: '奖品管理',
  wishes: '新年心愿',
  memories: '年度回忆',
  photos: '年度照片',
  tasks: '任务进度',
  quizzes: '答题记录',
}
const emptyStatus = () => (tab === 'boxes' ? '未抽取' : '未抽奖')
const rowState = (row) => (row.issued ? '已发放' : row.claimed ? '待发放' : emptyStatus())
const badge = (row) =>
  `<span class="status ${row.issued ? 'done' : row.claimed ? 'wait' : ''}">${rowState(row)}</span>`
const nameCell = (p) =>
  `<span class="cell"><i style="--tone:${(p.id * 43 + 180) % 360}">${p.name[0]}</i>${p.name}</span>`
const giftCell = (box, name) => `<span class="cell">${number(box)} ${name}</span>`
const dash = '<span class="muted">—</span>'
const missingSize = (row) => row.requiresSize && !row.clothingSize && !row.issued
const sizeLabel = (row) => (row.requiresSize ? row.clothingSize || (row.issued ? '未登记' : '待填写') : '')
function sizeCell(row) {
  if (!row.requiresSize) return dash
  return `<span class="status ${row.clothingSize ? 'done' : 'wait'}">${escapeHTML(sizeLabel(row))}</span>`
}
const claimedAt = (row) => (row.claimed ? formatTime(row.claimed) : dash)
function prizeCell(row) {
  if (!row.prize) return dash
  const name = escapeHTML(row.prize)
  return row.artwork ? '<span class="cell">' + art(row.artwork) + name + '</span>' : name
}
function issueButton(row) {
  if (!row.claimed) return dash
  return `<button class="inline" data-issue="${row.player || row.id}">${row.issued ? '撤销发放' : '确认发放'}</button>`
}
const columns = {
  people: [
    '玩家',
    '办公地点',
    '最近登录',
    '任务印记',
    '礼物编号',
    '奖品',
    '外套尺码',
    '抽中时间',
    '状态',
    '操作',
  ],
  boxes: ['礼盒编号', '奖品', '领取人', '办公地点', '外套尺码', '抽中时间', '状态', '操作'],
  wishes: ['玩家', '办公地点', '心愿内容', '广场展示'],
  memories: ['玩家', '办公地点', '2026 年印象最深的一件事'],
  photos: ['玩家', '办公地点', '照片故事', '相框', '展示范围', '点赞', '更新时间', '管理状态'],
  tasks: [
    '玩家',
    '办公地点',
    '时光照相馆',
    '圣诞广场',
    '心愿邮局',
    '跨年列车',
    '冰晶湖',
    '挑战次数',
    '金钥匙',
  ],
  quizzes: ['玩家', '办公地点', '轮次', '得分', '年份', '价值观', '排序', '雪团', '配对', '提交时间'],
}
const extended = () => !['people', 'boxes'].includes(tab)
function details(row) {
  const base = [row.name, row.office || '待核对']
  if (tab === 'wishes') return [...base, row.wish, row.visited.includes(2) ? '匿名展示' : '未公开']
  if (tab === 'memories') return [...base, row.memory]
  if (tab === 'photos')
    return [
      ...base,
      row.caption,
      frames[row.frame],
      labels[row.visibility],
      row.likes,
      formatTime(row.updated),
      row.hidden ? '已隐藏' : '正常',
    ]
  if (tab === 'tasks')
    return [
      ...base,
      ...[0, 1, 2, 3, 4].map((i) =>
        i === 0 && row.legacyBake ? '旧版姜饼' : row.visited.includes(i) ? '已完成' : '—',
      ),
      row.attempts.length + ' / 3',
      row.legacy ? '旧版领取' : row.claimed ? '已使用' : row.explored === 5 ? '可使用' : '未获得',
    ]
  if (tab === 'quizzes')
    return [
      ...base,
      row.attempt,
      row.score + ' / 5',
      ...JSON.parse(row.results).map((ok) => (ok ? '正确' : '错误')),
      formatTime(row.submitted),
    ]
}
function cells(row) {
  if (tab === 'photos') {
    const photo = '/api/image?key=' + row.original
    return [
      nameCell(row),
      escapeHTML(row.office || '待核对'),
      `<button class="album-preview" data-photo="${row.id}"><img src="${photo}&small" alt="预览照片"><span>${escapeHTML(row.caption) || '查看大图'}</span></button>`,
      frames[row.frame],
      labels[row.visibility],
      row.likes,
      formatTime(row.updated),
      `<div class="album-buttons"><a class="inline" download="2026-${row.name}.jpg" href="${photo}">下载</a><button class="inline" data-moderate="${row.id}">${row.hidden ? '解除隐藏' : '隐藏'}</button></div>`,
    ]
  }
  if (extended()) {
    const fields = details(row)
    return [
      nameCell(row),
      ...fields.slice(1).map((v, i) => {
        if (i >= 1 && ['tasks', 'quizzes'].includes(tab)) {
          if (['已完成', '正确', '可使用'].includes(v)) return '<span class="status done">' + v + '</span>'
          if (v === '错误') return '<span class="status wait">错误</span>'
          if (v === '—') return dash
        }
        return escapeHTML(String(v))
      }),
    ]
  }
  if (tab === 'boxes') {
    return [
      giftCell(row.id, row.name),
      prizeCell(row),
      row.owner || dash,
      row.owner ? escapeHTML(row.office || '待核对') : dash,
      sizeCell(row),
      claimedAt(row),
      badge(row),
      issueButton(row),
    ]
  }
  return [
    nameCell(row),
    escapeHTML(row.office || '待核对'),
    row.lastLogin ? formatTime(row.lastLogin) : '未登录',
    row.explored + ' / 5' + (row.legacy ? ' · 旧版领取' : ''),
    row.box ? giftCell(row.box, row.gift) : dash,
    prizeCell(row),
    sizeCell(row),
    claimedAt(row),
    badge(row),
    issueButton(row),
  ]
}
function summary() {
  const { people, boxes, wishes } = snapshot
  $('signedIn').textContent =
    '已登录过 ' + people.filter((p) => p.lastLogin).length + ' / ' + people.length + ' 人'
  const claimed = boxes.filter((b) => b.claimed).length
  const pending = boxes.filter((b) => b.claimed && !b.issued).length
  document.querySelector('.banner h2').textContent = tab === 'boxes' ? '奖品概览' : '活动概览'
  $('stats').innerHTML = (
    tab === 'boxes'
      ? [
          ['gift', '奖品总数', boxes.length, '份'],
          ['people', '已抽中', claimed, '人'],
          ['gift', '剩余库存', boxes.length - claimed, '份'],
          ['clock', '待发放', pending, '份'],
          ['mail', '已发放', claimed - pending, '份'],
        ]
      : [
          ['people', '玩家人数', people.length, '人'],
          ['gift', '已抽中', claimed, '/ ' + boxes.length + ' 份'],
          ['clock', '待发放', pending, '份'],
          ['mail', '新年心愿', wishes.length, '条'],
        ]
  )
    .map(
      ([symbol, title, n, unit]) =>
        `<div class="metric"><span>${icon(symbol, 17)}${title}</span><b>${n}</b><small>${unit}</small></div>`,
    )
    .join('')
  document
    .querySelectorAll('[data-tab]')
    .forEach((el) => (el.querySelector('span').textContent = snapshot[el.dataset.tab].length))
}
function setOptions(id, values) {
  const el = $(id),
    old = el.value
  el.replaceChildren(el.options[0], ...values.map((value) => new Option(value, value)))
  el.value = values.includes(old) ? old : ''
}
function inventory() {
  const categories = groupRows(snapshot.boxes, (b) => b.name)
  setOptions(
    'office',
    [...new Set(snapshot.people.map((p) => p.office || '待核对'))].sort((a, b) => a.localeCompare(b, 'zh')),
  )
  setOptions('category', Object.keys(categories))
  $('inventory').innerHTML = Object.entries(categories)
    .map(([title, group]) => {
      const taken = group.filter((b) => b.claimed).length,
        issued = group.filter((b) => b.issued).length
      const { artwork, prize } = group[0]
      return `<button data-gift="${title}" aria-pressed="false" title="筛选${title}">${art(artwork)}
      <span><b>${title}</b><small>${escapeHTML(prize.split('（')[0])}</small></span>
      <strong>余 ${group.length - taken} <small>/ ${group.length}</small></strong>
      <progress aria-label="${title} 已抽中" max="${group.length}" value="${taken}"></progress>
      <small>已抽 ${taken}　待发 ${taken - issued}　已发 ${issued}</small></button>`
    })
    .join('')
}
$('inventory').onclick = (e) => {
  const gift = e.target.closest('[data-gift]')?.dataset.gift
  if (!gift) return
  $('category').value = $('category').value === gift ? '' : gift
  show()
}
const byOffice = (a, b) =>
  (a.office || '待核对').localeCompare(b.office || '待核对', 'zh') ||
  a.prize.localeCompare(b.prize, 'zh') ||
  a.box - b.box
function pendingList() {
  return visible
    .filter((r) => r.claimed && !r.issued)
    .map((r) => (tab === 'people' ? r : { ...r, box: r.id, gift: r.name, name: r.owner }))
    .sort(byOffice)
}
function show() {
  if (!snapshot) return
  const query = $('query').value.trim().toLowerCase()
  const filter = $('filter').value
  visible = snapshot[tab].filter((row) => {
    if ($('office').value && (row.office || '待核对') !== $('office').value) return false
    if (!extended() && $('category').value && (tab === 'boxes' ? row.name : row.gift) !== $('category').value)
      return false
    const terms = [row.name, row.office]
    if (extended()) {
      terms.push(...details(row))
      if (tab === 'photos' && filter && filter !== photoStatus(row)) return false
      if (tab === 'tasks' && filter) {
        if (filter === '已集齐' && row.explored !== 5) return false
        if (filter === '未集齐' && row.explored === 5) return false
        if (filter === '机会用尽' && (row.attempts.length !== 3 || row.visited.includes(4))) return false
      }
      if (tab === 'quizzes' && filter && (filter === '通过') !== (row.score === 5)) return false
    } else {
      terms.push(row.owner, row.gift, row.prize, sizeLabel(row))
      const box = tab === 'boxes' ? row.id : row.box
      if (box) terms.push(number(box))
      if (filter === '尺码待填') {
        if (!missingSize(row)) return false
      } else if (filter && (filter === '已抽中' ? !row.claimed : filter !== rowState(row))) return false
    }
    return terms.join(' ').toLowerCase().includes(query)
  })
  const pending = extended() ? [] : pendingList()
  const coats = pending.filter((row) => row.requiresSize)
  const breakdown = Object.entries(groupRows(coats, sizeLabel))
    .sort(([a], [b]) => a.localeCompare(b, 'zh', { numeric: true }))
    .map(([size, items]) => size + ' × ' + items.length)
  $('shipping').disabled = !pending.length
  $('dispatch').textContent = pending.length
    ? '待寄 ' +
      pending.length +
      ' 份　·　' +
      Object.entries(groupRows(pending, (r) => r.office || '待核对'))
        .map(([office, list]) => office + ' ' + list.length)
        .join('　')
    : ''
  if (coats.length) $('dispatch').textContent += '　｜　外套备货　' + breakdown.join('　')
  document
    .querySelectorAll('[data-gift]')
    .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.gift === $('category').value)))
  $('head').innerHTML =
    '<tr>' +
    columns[tab]
      .map((name) => '<th>' + (tab === 'photos' && name === '管理状态' ? '操作' : name) + '</th>')
      .join('') +
    '</tr>'
  $('rows').innerHTML =
    visible
      .map(
        (row) =>
          '<tr>' +
          cells(row)
            .map(
              (cell, i) =>
                `<td class="${['wishes', 'memories'].includes(tab) && i === 2 ? 'wish' : ''}">${cell}</td>`,
            )
            .join('') +
          '</tr>',
      )
      .join('') || `<tr><td class="empty-row" colspan="${columns[tab].length}">没有匹配的记录</td></tr>`
  $('total').textContent = '共 ' + visible.length + ' 条记录'
  $('export').disabled = !visible.length
}
function selectTab(next) {
  tab = next
  if (new URLSearchParams(location.search).get('tab') !== tab) history.replaceState(null, '', '?tab=' + tab)
  document.body.classList.toggle('stock', tab === 'boxes')
  $('inventory').hidden = tab !== 'boxes'
  $('category').hidden = $('shipping').hidden = $('dispatch').hidden = extended()
  $('category').value = ''
  if (snapshot) summary()
  document
    .querySelectorAll('[data-tab]')
    .forEach((button) => button.classList.toggle('selected', button.dataset.tab === tab))
  $('query').value = ''
  $('query').placeholder = extended() ? '搜索姓名、地点或内容' : '搜索姓名、地点或编号'
  $('filter').hidden = ['wishes', 'memories'].includes(tab)
  const choices =
    tab === 'photos'
      ? [...Object.values(labels), '已隐藏']
      : tab === 'tasks'
        ? ['已集齐', '未集齐', '机会用尽']
        : tab === 'quizzes'
          ? ['通过', '未通过']
          : [emptyStatus(), '已抽中', '待发放', '尺码待填', '已发放']
  $('filter').innerHTML =
    '<option value="">全部状态</option>' + choices.map((v) => '<option>' + v + '</option>').join('')
  document.querySelector('.scroll').scrollLeft = 0
  show()
}
$('query').oninput = show
$('filter').onchange = $('office').onchange = $('category').onchange = show
$('tabs').onclick = (e) => {
  const node = e.target.closest('[data-tab]')
  if (node) selectTab(node.dataset.tab)
}
async function load() {
  const ticket = ++serial
  try {
    const data = await api('manage')
    if (ticket !== serial) return
    data.wishes = data.people.filter((p) => p.wish)
    data.memories = data.people.filter((p) => p.memory)
    data.tasks = data.people
    $('sync').textContent = '实时更新'
    $('sync').className = 'live'
    if (JSON.stringify(data) === JSON.stringify(snapshot)) return
    snapshot = data
    inventory()
    summary()
    show()
  } catch {
    snapshot = undefined
    $('sync').textContent = '连接中断，正在重试'
    $('sync').className = ''
  }
}
function ask(title, description, action, task, finished, extra = '') {
  modal(
    `<h2>${title}</h2><p>${description}</p>${extra}
    <div class="actions"><button class="secondary" data-dismiss>取消</button>
    <button class="primary" id="confirm">${action}</button></div>`,
    title,
  )
  $('confirm').onclick = async (e) => {
    if (await submit(e.currentTarget, task)) {
      close()
      toast(finished)
      await load()
    }
  }
}
$('rows').onclick = (e) => {
  const target = e.target.closest('button')
  if (!target || !snapshot) return
  const round = snapshot.round
  if (tab === 'photos') {
    const photo = snapshot.photos.find(
      (p) => p.id === Number(target.dataset.photo || target.dataset.moderate),
    )
    if (!photo) return
    const img = '/api/image?key=' + photo.original
    if (target.dataset.photo) {
      modal(
        `<h2>${photo.name} · 年度照片</h2><p>${photoStatus(photo)}　·　${photo.likes} 个赞</p><img class="album-big" alt="年度照片" src="${img}"><p>${escapeHTML(photo.caption)}</p><a class="primary" href="${img}" download="2026-${photo.name}.jpg">下载照片</a>`,
        '查看照片',
        'album-detail',
      )
    } else {
      const label = photo.hidden ? '解除隐藏' : '隐藏照片'
      ask(
        label,
        photo.name +
          ' · ' +
          (photo.hidden
            ? '将按玩家选择的展示范围恢复，私密照片不会上墙。'
            : '照片将从照片墙移除，玩家的印记和纪念卡会保留。'),
        label,
        () => api('moderate', { round, id: photo.id, uid: photo.uid, hidden: !photo.hidden }),
        photo.hidden ? '已解除隐藏' : '照片已隐藏',
      )
    }
    return
  }
  if (target.dataset.issue) {
    const row = snapshot.people.find((p) => p.id === Number(target.dataset.issue))
    const { id, box, claimed, issued } = row
    const title = issued ? '撤销发放' : '确认发放'
    const text =
      row.name +
      ' · ' +
      escapeHTML(row.office || '待核对') +
      ' · ' +
      number(box) +
      ' ' +
      escapeHTML(row.prize) +
      (row.requiresSize ? ' · 尺码 ' + escapeHTML(sizeLabel(row)) : '')
    ask(
      title,
      text +
        '<br>' +
        (issued
          ? '这份奖品将恢复为待发放。'
          : missingSize(row)
            ? '尺码尚未填写，请先和员工核对。确认已经发放吗？'
            : '已寄出或交给本人了吗？'),
      title,
      () => api('issue', { round, id, box, claimed, issued, clothingSize: row.clothingSize }),
      issued ? '已恢复为待发放' : '已标记为发放完成',
    )
  }
}
$('account').onclick = () => snapshot && account(snapshot.owner)
function csvField(value) {
  let field = String(value ?? '')
  if (/^\s*[=+@-]/.test(field)) field = "'" + field
  return '"' + field.replace(/"/g, '""') + '"'
}
$('export').onclick = () => {
  if (!visible.length) return
  const rows = [extended() ? columns[tab] : [...columns[tab].slice(0, -1), '发放时间']]
  for (const row of visible) {
    if (extended()) rows.push(details(row))
    else {
      const base =
        tab === 'people'
          ? [
              row.name,
              row.office,
              row.lastLogin ? formatTime(row.lastLogin) : '未登录',
              row.explored,
              row.box ? number(row.box) + ' ' + row.gift : '',
              row.prize,
            ]
          : [number(row.id) + ' ' + row.name, row.prize, row.owner, row.office]
      rows.push([
        ...base,
        sizeLabel(row),
        row.claimed ? formatTime(row.claimed) : '',
        rowState(row),
        row.issued ? formatTime(row.issued) : '',
      ])
    }
  }
  download(rows, titles[tab])
}
$('shipping').onclick = () => {
  const list = pendingList()
  if (!list.length) return
  const rows = [
    ['办公地点', '收件人', '礼物编号', '实物名称', '礼物名称', '外套尺码', '抽中时间', '发放状态'],
  ]
  for (const p of list)
    rows.push([
      p.office || '待核对',
      p.name,
      number(p.box),
      p.prize,
      p.gift,
      sizeLabel(p),
      formatTime(p.claimed),
      '待发放',
    ])
  rows.push([], ['按地点备货', '实物名称', '外套尺码', '数量'])
  for (const [office, group] of Object.entries(groupRows(list, (p) => p.office || '待核对')))
    for (const [prize, items] of Object.entries(groupRows(group, (p) => p.prize)))
      for (const [size, groupBySize] of Object.entries(groupRows(items, sizeLabel)))
        rows.push([office, prize, size, groupBySize.length])
  download(rows, '待寄清单-' + ($('office').value || '全部地点'))
}
function download(rows, title) {
  const contents = rows.map((fields) => fields.map(csvField).join(',')).join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\ufeff', contents], { type: 'text/csv;charset=utf-8' }))
  link.download = '双旦奇遇记-' + title + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
const initialTab = new URLSearchParams(location.search).get('tab')
selectTab(Object.prototype.hasOwnProperty.call(titles, initialTab) ? initialTab : 'people')
load()
setInterval(() => {
  if (!document.hidden && !$('dialog').open) load()
}, 2000)
