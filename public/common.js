export const $ = (id) => document.getElementById(id)
const symbols = {
  admin: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.5 16v-3m4.5 3V8m4.5 8v-5"/>',
  sound:
    '<path d="M11 4 5.5 9H3v6h2.5l5.5 5Z" fill="currentColor"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M11 4 5.5 9H3v6h2.5l5.5 5Z" fill="currentColor"/><path d="m16 10 5 5m0-5-5 5"/>',
  help: '<path stroke-width="3.5" d="M6.8 7a5.25 4.6 0 1 1 8.6 3.5C14 11.7 12 12.2 12 14"/><circle fill="currentColor" stroke="none" cx="12" cy="19.5" r="1.9"/>',
  swap: '<path d="M3 8h17l-4-4m5 12H4l4 4"/>',
  pointer: '<path d="m4.5 3 16 7-7 2.5L11 20Z" fill="currentColor" /><path d="m13 12 6 7"/>',
  star: '<path d="M10.6 3a1.55 1.55 0 0 1 2.8 0l2.37 4.95 5.4.7a1.45 1.45 0 0 1 .8 2.5l-3.9 3.75.96 5.34a1.45 1.45 0 0 1-2.13 1.5L12 19.1l-4.9 2.64a1.45 1.45 0 0 1-2.13-1.5l.96-5.34-3.9-3.75a1.45 1.45 0 0 1 .8-2.5l5.4-.7Z" fill="currentColor" stroke="none"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  tick: '<path d="m4 13 5 5 11-12"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  reset: '<path d="M4 4v6h6"/><path d="M4 10a8.5 8.5 0 1 1 .8 7"/>',
  edit: '<path d="m4 16-1 5 5-1L21 7l-4-4Z M14 6l4 4"/>',
  people:
    '<circle cx="10" cy="7" r="4"/><path d="M3 20v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2m0-17a4 4 0 0 1 0 8m2 3c2 1 3 3 3 5"/>',
  gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8m-7-5v13m0-13C3 8 5 2 8 3c3 0 4 5 4 5s1-5 4-5c3-1 5 5-4 5Z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6l3 2"/>',
}
export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[name]}</svg>`
}
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon, el.dataset.size || 21)))
export const art = (name, cls = '') => `<img class="${cls}" alt="" src="art/${name}.webp" draggable="false">`
export function parcel(id, cls = '') {
  const index = (id - 1) % 6
  const src = ['red', 'green', 'blue', 'purple', 'red', 'purple'][index]
  return '<span class="parcel tone-' + index + ' ' + cls + '">' + art(src) + '</span>'
}
export const number = (id) => '#' + String(id).padStart(3, '0')
export function formatTime(time) {
  return new Date(time).toLocaleString('sv-SE', { hour12: false }).slice(5, 16).replace('-', '/')
}
export function escapeHTML(value) {
  const text = document.createElement('span')
  text.textContent = value
  return text.innerHTML
}

export async function api(path, body) {
  const options = body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : {}
  const response = await fetch('/api/' + path, { ...options, signal: AbortSignal.timeout(7000) })
  const result = await response.json()
  if ((response.status === 401 && path !== 'password') || response.status === 403) location.reload()
  if (!response.ok) throw new Error(result.error)
  return result
}

const dialog = $('dialog')
let busy = false
export function close() {
  if (!busy) dialog.close()
}
dialog.addEventListener('cancel', (event) => {
  if (busy) event.preventDefault()
})
dialog.addEventListener('click', (event) => {
  if (event.target.closest('[data-dismiss]') || event.target === dialog) close()
})
export function modal(content, label, mode = '') {
  dialog.className = mode
  dialog.setAttribute('aria-label', label)
  dialog.innerHTML = `<div class="panel"><button class="close" data-dismiss aria-label="关闭">${icon('close')}</button>${content}
    <div class="error" role="alert"></div></div>`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
let toastTimer
export function toast(message) {
  const el = $('toast')
  el.textContent = message
  el.classList.add('visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.remove('visible'), 3000)
}

export async function submit(button, operation) {
  if (busy) return
  busy = true
  button.disabled = true
  const previous = button.innerHTML
  button.textContent = '保存中…'
  try {
    await operation()
    return true
  } catch (err) {
    const message = err.name === 'Error' ? err.message : '连接中断，请检查本地服务后再试'
    if (dialog.open) dialog.querySelector('.error').textContent = message
    else toast(message)
    return false
  } finally {
    busy = false
    button.disabled = false
    button.innerHTML = previous
  }
}
