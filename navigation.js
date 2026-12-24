import { resetDemo } from './demo-api.js'

document.querySelector('#resetDemo').onclick = () => {
  if (!confirm('清除本浏览器里的试玩进度并重新开始？')) return
  resetDemo()
  location.assign('./')
}
const profile = document.querySelector('#profile')
if (profile) profile.onclick = () => document.querySelector('#resetDemo').click()
