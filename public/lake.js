import { $, api, icon, modal, submit } from './common.js'
import { mascot } from './snowpal.js'

function shuffle(items) {
  const list = items.map((_, i) => i)
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}
const letter = (i) => 'ABCD'.at(i)
const names = ['成立年份', '小镇公约', '年度大事', '雪团 找不同', '地点与活动']
const headings = [
  '故事设定 · 雪夜小镇建立于哪一年？',
  '故事设定 · 哪三个词属于小镇公约？',
  '排一排 2026 年的小镇大事',
  '哪一只是原版 雪团？',
  '帮地点找到对应的活动',
]
const tips = [
  '单选 · 先读故事设定，再答前两题。雪夜小镇创建于 2021 年，居民约定诚信、互助、守时。',
  '多选 · 小镇居民约定诚信、互助、守时，请选出三项',
  '从早到晚排序，拖动卡片或点击上下箭头',
  '单选 · 仔细看看帽子、围巾和纽扣',
  '依次点击地点和活动，再点已配对的活动可取消',
]

export async function challenge(button, attempt, finish) {
  let q
  if (
    !(await submit(button, async () => {
      q = await api('questions')
    }))
  )
    return
  const ids = {
    years: shuffle(q.years),
    values: shuffle(q.values),
    momo: shuffle([0, 1, 2, 3]),
    customers: shuffle(q.customers),
    projects: shuffle(q.projects),
  }
  const answers = {
    year: null,
    values: [],
    order: shuffle(q.events),
    momo: null,
    matches: [null, null, null, null],
  }
  let current = 0,
    active = ids.customers[0]
  function options(key, field) {
    return (
      '<div class="answers ' +
      key +
      '">' +
      ids[key]
        .map((i, n) => {
          const selected = field === 'values' ? answers.values.includes(i) : answers[field] === i
          return `<button data-option="${i}" aria-pressed="${selected}">${key === 'momo' ? '<b>' + letter(n) + '</b>' + mascot(i) : q[key][i] + (key === 'years' ? ' 年' : '')}${selected ? icon('tick', 16) : ''}</button>`
        })
        .join('') +
      '</div>'
    )
  }
  function sorting() {
    return (
      '<div class="sorting">' +
      answers.order
        .map(
          (i, n) =>
            `<div class="event" data-event="${i}"><b>${n + 1}</b><span>${q.events[i]}</span><button data-shift="-1" aria-label="向上移" ${n ? '' : 'disabled'}>${icon('arrow', 16)}</button><button data-shift="1" aria-label="向下移" ${n === 4 ? 'disabled' : ''}>${icon('arrow', 16)}</button></div>`,
        )
        .join('') +
      '</div>'
    )
  }
  function match() {
    const list = answers.matches
    return `<div class="pair"><div>${ids.customers.map((i, n) => `<button data-customer="${i}" aria-pressed="${active === i}"><b>${letter(n)}</b>${q.customers[i]}${list[i] !== null ? icon('tick', 14) : ''}</button>`).join('')}</div>
 <div>${ids.projects
   .map((i) => {
     const found = list.indexOf(i)
     return `<button data-project="${i}" aria-pressed="${found !== -1 && found === active}"><b class="${found === -1 ? 'blank' : ''}">${found === -1 ? '·' : letter(ids.customers.indexOf(found))}</b>${q.projects[i]}</button>`
   })
   .join('')}</div></div>`
  }
  const pages = [
    () => options('years', 'year'),
    () => options('values', 'values'),
    sorting,
    () => options('momo', 'momo'),
    match,
  ]
  function draw() {
    $('exercise').innerHTML = pages[current]()
    document.querySelector('.error').textContent = ''
    const ready = [
      answers.year !== null,
      answers.values.length > 0,
      true,
      answers.momo !== null,
      !answers.matches.includes(null),
    ][current]
    $('next').disabled = !ready
    if (current === 2) bindSort()
  }
  function move(from, to) {
    if (to === from || to < 0 || to > 4) return
    answers.order.splice(to, 0, answers.order.splice(from, 1)[0])
    draw()
  }
  function bindSort() {
    const rows = [...document.querySelectorAll('.event')]
    rows.forEach((row, n) => {
      row.querySelectorAll('button').forEach((b) => (b.onclick = () => move(n, n + Number(b.dataset.shift))))
      row.onpointerdown = (e) => {
        if (e.target.closest('button') || e.button !== 0 || !e.isPrimary) return
        row.setPointerCapture(e.pointerId)
        const start = e.clientY
        const centers = rows.map((el) => {
          const b = el.getBoundingClientRect()
          return b.top + b.height / 2
        })
        let target = n
        row.classList.add('dragging')
        row.onpointermove = (ev) => {
          const delta = ev.clientY - start
          row.style.transform = 'translateY(' + delta + 'px)'
          target = centers.reduce(
            (best, y, j) =>
              Math.abs(y - centers[n] - delta) < Math.abs(centers[best] - centers[n] - delta) ? j : best,
            n,
          )
          rows.forEach((el, j) => el.classList.toggle('slot', target === j && j !== n))
        }
        row.onpointerup = () => (target === n ? draw() : move(n, target))
        row.onpointercancel = draw
      }
    })
  }
  function render() {
    modal(
      `<div class="lake-head"><div>冰晶湖  ·  第 ${attempt} 次挑战</div><strong>${current + 1} / 5　${names[current]}</strong><div class="ice-progress">${names.map((_, i) => '<i class="' + (i <= current ? 'lit' : '') + '"></i>').join('')}</div></div>
 <h2>${headings[current]}</h2><p>${tips[current]}</p><div id="exercise"></div>
 <div class="actions">${current ? '<button id="prev" class="secondary">上一题</button>' : ''}<button class="primary" id="next">${current === 4 ? '交卷 · 使用 1 次机会' : '下一题'}</button></div>`,
      '冰晶湖答题',
      'lake scenic',
    )
    draw()
    $('exercise').onclick = (e) => {
      const el = e.target.closest('button')
      if (!el || current === 2 || $('next').dataset.pending) return
      const i = Number(el.dataset.option)
      if (current === 0) answers.year = i
      if (current === 1)
        answers.values = answers.values.includes(i)
          ? answers.values.filter((v) => v !== i)
          : [...answers.values, i]
      if (current === 3) answers.momo = i
      if (current === 4) {
        if (el.hasAttribute('data-customer')) active = Number(el.dataset.customer)
        else {
          const project = Number(el.dataset.project),
            owner = answers.matches.indexOf(project)
          if (owner >= 0) {
            answers.matches[owner] = null
            active = owner
          } else {
            answers.matches[active] = project
            active = ids.customers.find((c) => answers.matches[c] === null) ?? active
          }
        }
      }
      draw()
    }
    if (current)
      $('prev').onclick = () => {
        current--
        render()
      }
    $('next').onclick = async (e) => {
      if (current < 4) {
        current++
        render()
        return
      }
      const btn = e.currentTarget
      btn.dataset.pending = '1'
      $('prev').disabled = true
      await finish(btn, { attempt, answers })
      delete btn.dataset.pending
      if ($('prev')) $('prev').disabled = false
    }
  }
  render()
}
