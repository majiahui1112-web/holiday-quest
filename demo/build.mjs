import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = resolve(process.argv[2] || resolve(root, 'demo-dist'))
await mkdir(out, { recursive: false })
const pages = ['index.html', 'admin.html']
const allowed = /^(?:(?:index|admin)\.html|(?:account|admin|common|effects|game|gift-card|lake|snowpal|souvenir|studio|world)\.js|(?:admin|common|game|studio|tasks)\.css|art\/(?:blue|red|green|purple|gift-[1-6]|key|map|snowpal(?:-walk|-[0-3])?|title|town)\.webp)$/
await cp(resolve(root, 'public'), out, {
  recursive: true,
  filter: (source) => {
    const name = source.slice(root.length + 'public'.length + 1)
    return !name || name === 'art' || allowed.test(name)
  },
})
for (const name of ['quiz', 'gifts']) await cp(resolve(root, name + '.mjs'), resolve(out, name + '.js'))
for (const name of ['demo-api.js', 'navigation.js', 'demo.css']) await cp(resolve(root, 'demo', name), resolve(out, name))

async function edit(name, transform) {
  const path = resolve(out, name)
  await writeFile(path, transform(await readFile(path, 'utf8')))
}
function replace(source, before, after) {
  if (!(before instanceof RegExp ? before.test(source) : source.includes(before))) throw Error('演示构建没有匹配到预期源码：' + before)
  return source.replace(before, after)
}
for (const name of pages) {
  const admin = name === 'admin.html'
  const nav = `<nav class="demo-bar" aria-label="演示导航"><span>在线试玩 · 虚拟数据</span><a href="${admin ? './' : './admin.html'}">${admin ? '返回小镇' : '演示后台'}</a><button id="resetDemo" type="button">重新开始</button></nav>`
  await edit(name, (source) => {
    let html = replace(source, '</head>', `  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'">
    <link rel="stylesheet" href="demo.css">
  </head>`)
    html = replace(html, '<body>', (admin ? '<body class="demo-admin">' : '<body>') + nav)
    if (admin) html = replace(html, '<button id="account" class="btn">账号管理</button>', '')
    else html = replace(html, /<button id="audio"[\s\S]*?<\/button>/, '')
    return replace(html, '</body>', '<script type="module" src="navigation.js"></script>\n  </body>')
  })
}
await edit('common.js', (source) => {
  const start = source.indexOf('export async function api(')
  const end = source.indexOf('const dialog', start)
  if (start < 0 || end < 0) throw Error('未找到 API 入口')
  return "import { demoApi } from './demo-api.js'\n" + source.slice(0, start) +
    "export async function api(path, body) { return demoApi(path, body) }\n\n" + source.slice(end)
})
await edit('effects.js', (source) => {
  const end = source.indexOf('\nlet audio')
  if (end < 0) throw Error('未找到声音模块边界')
  return source.slice(0, end).replace(/^.*music\(\[.*\]\).*\n/gm, '') + '\nexport function music() {}\n'
})
await edit('game.js', (source) => source
  .replace('点击左下角头像，可以修改密码或退出登录。', '试玩进度仅保存在此浏览器。可通过顶部菜单查看演示后台或重新开始。')
  .replace('将匿名展示在圣诞广场，后台可见姓名', '请输入虚拟心愿，仅在当前浏览器内展示')
  .replace('不在广场展示，后台可查看', '请输入虚拟回忆，仅在当前浏览器内保存'))
await edit('studio.js', (source) => {
  const start = source.indexOf('    input.onchange = ')
  const end = source.indexOf("    document.querySelectorAll('[data-frame],[data-scope]')", start)
  if (start < 0 || end < 0) throw Error('未找到照片选择入口')
  const encodeStart = source.indexOf('async function encode(')
  const encodeEnd = source.indexOf('export function studio(', encodeStart)
  if (encodeStart < 0 || encodeEnd < 0) throw Error('未找到照片编码模块')
  return "import { demoImage } from './demo-api.js'\n" +
    (source.slice(0, encodeStart) + source.slice(encodeEnd, start) + source.slice(end))
      .replace(/^const url = .*$/m, 'const url = demoImage')
      .replace(/ <input type="file".*\n/, '')
      .replace("const pick = $('pick'),\n      input = $('choosePhoto'),", "const pick = $('pick'),")
      .replace("    pick.onclick = () => input.click()", "    pick.onclick = () => { upload = { photo: demoImage() }; preview() }")
      .replace('选一张喜欢的照片</b><small>JPG / PNG / WebP　·　20 MB 以内', '使用虚拟示例照片</b><small>雪夜小镇风景')
      .replace(' + \'请确认已获出镜人同意。\'', " + '内容仅保存在此浏览器。'")
})
await edit('admin.js', (source) => "import { demoImage } from './demo-api.js'\n" + source
  .replace(/'\/api\/image\?key=' \+ (?:row|photo)\.original/g, 'demoImage()')
  .replaceAll('&small', '')
  .replace(/^\$\('account'\)\.onclick.*\n/m, '')
  .replace("'实时更新'", "'虚拟演示数据'"))
await writeFile(resolve(out, '.nojekyll'), '')
