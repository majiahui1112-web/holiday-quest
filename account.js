import { $, api, close, modal, escapeHTML, submit, toast, art } from './common.js'
function announce() {
  try {
    localStorage.setItem('town-session-event', String(Date.now()))
  } catch {}
}
addEventListener('storage', (e) => {
  if (e.key === 'town-session-event') location.reload()
})
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
export function account(name) {
  modal(
    `${art('snowpal', 'account-cat')}<h2>${escapeHTML(name)}</h2><p>当前登录账号</p><button class="primary" id="editPassword">修改密码</button>
 <button class="secondary" id="logout">退出登录</button>`,
    '账号管理',
  )
  $('logout').onclick = async (e) => {
    if (await submit(e.currentTarget, () => api('logout', {}))) {
      announce()
      location.reload()
    }
  }
  $('editPassword').onclick = () => {
    modal(
      `<h2>修改密码</h2><p>修改后请使用新密码登录，其他设备需重新登录。</p>
 <form id="changeForm" method="post"><input autocomplete="username" type="hidden" id="changeName">
 <input type="password" autocomplete="current-password" required id="current" placeholder="当前密码" aria-label="当前密码" maxlength="256">
 <input type="password" autocomplete="new-password" required id="newPassword" placeholder="新密码，至少 8 个字符" aria-label="新密码" minlength="8" maxlength="128">
 <input type="password" autocomplete="new-password" required id="repeat" placeholder="再次输入新密码" aria-label="再次输入新密码" minlength="8" maxlength="128">
 <button type="submit" id="change" class="primary">保存新密码</button></form>`,
      '修改密码',
    )
    $('changeName').value = name
    $('changeForm').onsubmit = async (e) => {
      e.preventDefault()
      const next = $('newPassword').value
      if (next !== $('repeat').value) {
        document.querySelector('#dialog .error').textContent = '两次输入的新密码不一致'
        return
      }
      if (await submit($('change'), () => api('password', { password: $('current').value, next }))) {
        announce()
        close()
        toast('密码已修改')
      }
    }
  }
}
