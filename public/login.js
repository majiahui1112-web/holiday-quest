const el = (id) => document.getElementById(id)
const manager = ['/admin', '/admin.html'].includes(location.pathname)
if (manager) {
  document.title = '管理员登录 · 双旦奇遇记'
  el('heading').textContent = '活动管理后台'
  el('explain').textContent = '仅限活动负责人，请使用独立管理密码'
  el('nameLabel').textContent = '管理员账号'
  el('name').placeholder = '请输入管理员账号'
  el('password').placeholder = '请输入管理密码'
  el('enter').textContent = '登录管理后台'
  el('foot').innerHTML = '<a href="/">返回玩家入口</a>'
}
el('see').onclick = () => {
  const show = el('password').type === 'password'
  el('password').type = show ? 'text' : 'password'
  el('see').setAttribute('aria-pressed', String(show))
  el('see').setAttribute('aria-label', show ? '隐藏密码' : '显示密码')
}
el('login').onsubmit = async (e) => {
  e.preventDefault()
  const button = el('enter'),
    error = document.querySelector('.error')
  if (button.disabled) return
  const label = button.textContent
  button.disabled = true
  button.textContent = '登录中…'
  error.textContent = ''
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: el('name').value.trim(),
        password: el('password').value,
        role: manager ? 'admin' : 'employee',
      }),
    })
    const result = await res.json()
    if (!res.ok) {
      error.textContent = result.error
      el('password').select()
      return
    }
    el('password').value = ''
    try {
      localStorage.setItem('town-session-event', String(Date.now()))
    } catch {}
    location.replace((manager ? '/admin' : '/') + location.search)
  } catch {
    error.textContent = '连接失败，请稍后重试'
  } finally {
    button.disabled = false
    button.textContent = label
  }
}
