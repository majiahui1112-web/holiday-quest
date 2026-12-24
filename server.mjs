import { randomInt } from 'node:crypto'
import { gifts, scene } from './gifts.mjs'
import { authentication, databasePath, schema, owner, adminName } from './auth.mjs'
import { existsSync } from 'node:fs'
import { photoStore } from './photos.mjs'
import { grade, questions } from './quiz.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { spawn } from 'node:child_process'
import { join } from 'node:path'

const port = Number(process.env.TOWN_PORT || 4177)
const home = 'http://127.0.0.1:' + port
process.umask(0o077)
const path = databasePath()
if (!existsSync(path)) throw Error('请先运行 node setup.mjs 初始化活动账号')
const db = new DatabaseSync(path)
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='accounts' AND type='table'").get())
  throw Error('需要独立的员工活动数据库')
schema(db)
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 3000;
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, department TEXT NOT NULL, wish TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS boxes (id INTEGER PRIMARY KEY, name TEXT NOT NULL, prize TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS visits (
    player INTEGER REFERENCES players, place INTEGER NOT NULL, visited INTEGER NOT NULL,
    PRIMARY KEY(player, place)
  );
  CREATE TABLE IF NOT EXISTS claims (
    player INTEGER PRIMARY KEY REFERENCES players, box INTEGER NOT NULL UNIQUE REFERENCES boxes,
    claimed INTEGER NOT NULL, issued INTEGER
  );
  CREATE TABLE IF NOT EXISTS stamps (
    player INTEGER NOT NULL REFERENCES players, place INTEGER NOT NULL CHECK(place BETWEEN 0 AND 4),
    earned INTEGER NOT NULL, detail TEXT NOT NULL DEFAULT '', PRIMARY KEY(player,place)
  );
  CREATE TABLE IF NOT EXISTS attempts (
    player INTEGER NOT NULL REFERENCES players, attempt INTEGER NOT NULL CHECK(attempt BETWEEN 1 AND 3),
    submitted INTEGER NOT NULL, score INTEGER NOT NULL, answers TEXT NOT NULL, results TEXT NOT NULL,
    PRIMARY KEY(player,attempt)
  );
  CREATE TABLE IF NOT EXISTS demo (round INTEGER PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS legacy_claims (player INTEGER PRIMARY KEY REFERENCES players);
  INSERT OR IGNORE INTO legacy_claims SELECT player FROM claims WHERE player NOT IN (SELECT player FROM stamps WHERE place=4);
`)
const all = (sql, ...params) => db.prepare(sql).all(...params)
const one = (sql, ...params) => db.prepare(sql).get(...params)
const run = (sql, ...params) => db.prepare(sql).run(...params)

function transaction(change) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = change()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

const clothingPrizes = new Set(['灰外套'])
function includeSizing(row) {
  if (row) row.requiresSize = !!row.claimed && clothingPrizes.has(row.prize)
  return row
}
function initialize() {
  if (!one("SELECT 1 FROM pragma_table_info('claims') WHERE name='clothingSize'"))
    db.exec('ALTER TABLE claims ADD COLUMN clothingSize TEXT')

  if (!one("SELECT 1 FROM accounts WHERE role='admin' AND username=?", adminName))
    throw Error('请先运行 node setup.mjs 初始化管理员账号')
  if (one("SELECT 1 FROM pragma_table_info('boxes') WHERE name='blessing'")) return
  if (one('SELECT 1 FROM claims') || ![0, 8].includes(one('SELECT count(*) n FROM boxes').n))
    throw Error('旧奖池有领取记录或自定义库存，已保留，请先核对')
  db.exec(`DELETE FROM boxes;
    ALTER TABLE boxes ADD COLUMN blessing TEXT;
    ALTER TABLE boxes ADD COLUMN artwork TEXT;
    ALTER TABLE claims ADD COLUMN entrance INTEGER;
    DELETE FROM demo;`)
  run('INSERT INTO demo VALUES (?)', Date.now())
  gifts.forEach(({ name, prize, blessing, artwork }, i) =>
    run('INSERT INTO boxes VALUES (?,?,?,?,?)', i + 1, name, prize, blessing, artwork),
  )
}
function stamp(id, place, detail = '', time = Date.now()) {
  run(
    'INSERT INTO stamps VALUES (?,?,?,?) ON CONFLICT(player,place) DO UPDATE SET detail=excluded.detail',
    id,
    place,
    time,
    detail,
  )
}
function summary(stamps, attempts) {
  const visited = stamps.map((s) => s.place)
  const detail = (i) => stamps.find((s) => s.place === i)?.detail || ''
  return { visited, memory: detail(3), legacyBake: !!detail(0), attempts }
}
function progress(id) {
  return summary(
    all('SELECT place,detail FROM stamps WHERE player=? ORDER BY place', id),
    all('SELECT attempt,score,submitted FROM attempts WHERE player=? ORDER BY attempt', id),
  )
}
function plaza() {
  return {
    claimed: one('SELECT count(*) n FROM claims').n,
    wishes: all('SELECT wish FROM players JOIN stamps ON player=id AND place=2 ORDER BY earned DESC').map(
      (p) => p.wish,
    ),
  }
}
const album = photoStore(db, { all, one, run, check, stamp })
transaction(initialize)

const round = () => one('SELECT * FROM demo').round
function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}
function playerInfo(id) {
  check(Number.isInteger(id), '请选择一位玩家')
  const player = one('SELECT * FROM players WHERE id = ?', id)
  check(player, '请选择一位玩家')
  return player
}
function town(id) {
  const player = playerInfo(id)
  const remaining = one('SELECT count(*) n FROM boxes WHERE id NOT IN (SELECT box FROM claims)').n
  const boxes = scene.slice(0, remaining)
  const reward = one(
    `SELECT c.*, b.name, b.prize,b.artwork,b.blessing FROM claims c JOIN boxes b ON b.id = c.box WHERE player = ?`,
    id,
  )

  return {
    round: round(),
    player,
    boxes,
    reward: includeSizing(reward),
    photo: album.mine(id),
    ...progress(id),
    ...plaza(),
  }
}
function dashboard() {
  const people =
    all(`SELECT p.*, o.office, b.artwork, (SELECT last_login FROM accounts WHERE player=p.id) lastLogin, (SELECT changed FROM accounts WHERE player=p.id) changed, EXISTS(SELECT 1 FROM legacy_claims WHERE player=p.id) AS legacy, c.box, b.name AS gift, b.prize, c.clothingSize, c.claimed, c.issued,
    (SELECT count(*) FROM stamps WHERE player=p.id) AS explored
    FROM players p LEFT JOIN offices o ON o.player=p.id LEFT JOIN claims c ON c.player=p.id LEFT JOIN boxes b ON b.id=c.box
    ORDER BY c.claimed DESC, p.id`)
  const boxes = all(`SELECT b.*, c.player, c.clothingSize, c.claimed, c.issued, p.name AS owner, o.office
    FROM boxes b LEFT JOIN claims c ON b.id=c.box LEFT JOIN players p ON p.id=c.player LEFT JOIN offices o ON o.player=c.player ORDER BY b.id`)
  const stamps = Object.groupBy(all('SELECT player,place,detail FROM stamps ORDER BY place'), (s) => s.player)
  const attempts = Object.groupBy(
    all('SELECT player,attempt,score,submitted FROM attempts ORDER BY attempt'),
    (a) => a.player,
  )
  people.forEach((p) => Object.assign(p, summary(stamps[p.id] || [], attempts[p.id] || [])))
  const quizzes = all(
    'SELECT a.player AS id,p.name,p.department,a.attempt,a.score,a.submitted,a.results FROM attempts a JOIN players p ON p.id=a.player ORDER BY submitted DESC',
  )

  const offices = new Map(people.map((p) => [p.id, p.office]))
  const withOffice = (row) => ({ ...row, office: offices.get(row.id) })
  return {
    round: round(),
    owner,
    people: people.map(includeSizing),
    boxes: boxes.map(includeSizing),
    quizzes: quizzes.map(withOffice),
    photos: album.admin().map(withOffice),
  }
}

function update(path, data) {
  check(data && data.round === round(), '活动信息已变更，请刷新后再试', 409)

  const { id, box } = data
  playerInfo(id)
  switch (path) {
    case '/api/claim': {
      check(Number.isInteger(box) && box >= 1 && box <= scene.length, '礼盒不存在')
      const existing = one('SELECT entrance FROM claims WHERE player=?', id)
      if (existing?.entrance === box) return
      check(!existing, '你已经领取过礼物啦', 409)
      check(progress(id).visited.length === 5, '集齐五枚印记后才能使用金钥匙', 409)
      const pool = all('SELECT id FROM boxes WHERE id NOT IN (SELECT box FROM claims)')
      check(pool.length, '礼物已经全部领完了', 409)
      const serial = pool[randomInt(pool.length)].id
      run('INSERT INTO claims(player,box,claimed,entrance) VALUES (?,?,?,?)', id, serial, Date.now(), box)
      return
    }
    case '/api/plaza':
      stamp(id, 1)
      return
    case '/api/photo':
      return album.save(id, data)
    case '/api/heart':
      return album.toggle(id, data)
    case '/api/moderate':
      return album.moderate(id, data)
    case '/api/memory': {
      const memory = data.memory?.trim()
      check(memory && memory.length <= 200, '请写下 1 至 200 个字的回忆')
      stamp(id, 3, memory)
      return
    }
    case '/api/quiz': {
      const { attempts, visited } = progress(id)
      check(!visited.includes(4), '已经通过挑战啦', 409)
      check(attempts.length < 3, '挑战机会已用完', 409)
      check(data.attempt === attempts.length + 1, '本轮已经提交，请重新进入冰晶湖', 409)
      const results = grade(data.answers)
      check(results, '请完整回答五道题')
      const score = results.filter(Boolean).length
      run(
        'INSERT INTO attempts VALUES (?,?,?,?,?,?)',
        id,
        data.attempt,
        Date.now(),
        score,
        JSON.stringify(data.answers),
        JSON.stringify(results),
      )
      if (score === 5) stamp(id, 4)
      return { score }
    }
    case '/api/wish': {
      const wish = data.wish?.trim()
      check(wish && wish.length <= 100, '请写下 1 至 100 个字的心愿')
      run('UPDATE players SET wish=? WHERE id=?', wish, id)
      stamp(id, 2)
      return
    }
    case '/api/size': {
      const claim = one('SELECT c.*, b.prize FROM claims c JOIN boxes b ON b.id=c.box WHERE c.player=?', id)
      check(
        claim && claim.box === box && clothingPrizes.has(claim.prize),
        '只有抽中外套的员工可以登记尺码',
        409,
      )
      check(!claim.issued, '外套已发放，无法修改尺码', 409)
      const value = typeof data.size === 'string' ? data.size.normalize('NFKC').trim() : ''
      check(
        value.length <= 20 && /^[A-Za-z0-9\p{Script=Han}][A-Za-z0-9\p{Script=Han} ./()×+-]*$/u.test(value),
        '请填写 1 至 20 个字符的尺码，例如 XL 或 175/96A',
      )
      const size = value.replace(/ +/g, ' ').toUpperCase()
      check(
        claim.clothingSize === data.previous || claim.clothingSize === size,
        '尺码已变动，请重新打开「我的礼物」查看',
        409,
      )
      run('UPDATE claims SET clothingSize=? WHERE player=? AND box=?', size, id, box)
      return
    }
    case '/api/issue': {
      const result = run(
        `UPDATE claims SET issued=? WHERE player=? AND box=? AND claimed=? AND issued IS ? AND clothingSize IS ?`,
        data.issued ? null : Date.now(),
        id,
        box,
        data.claimed,
        data.issued,
        data.clothingSize ?? null,
      )
      check(result.changes, '尺码或发放状态已变化，请查看最新记录', 409)
      return
    }
    default:
      check(false, '没有这个操作', 404)
  }
}

const auth = authentication({ one, check, transaction, run, port })
const adminWrites = new Set(['/api/issue', '/api/moderate'])
const staffWrites = new Set([
  '/api/wish',
  '/api/memory',
  '/api/photo',
  '/api/quiz',
  '/api/plaza',
  '/api/heart',
  '/api/claim',
  '/api/size',
])
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  webp: 'image/webp',
  png: 'image/png',
}
const server = createServer(async (req, res) => {
  function json(value, status = 200) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(value))
  }
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'",
  )
  try {
    const { pathname, searchParams } = new URL(req.url, home)
    const host = req.headers.host
    check([new URL(home).host, 'localhost:' + port].includes(host), '仅限本机访问', 403)
    if (pathname === '/api/health') return json({ site: 'employee-town' })
    if (req.method === 'POST') {
      check(!req.headers.origin || req.headers.origin === 'http://' + host, '仅限本机访问', 403)
      check(req.headers['content-type'] === 'application/json', '请使用 JSON')
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        check(body.length <= (pathname === '/api/photo' ? 3300000 : 4096), '内容过长')
      }
      const data = JSON.parse(body)
      check(data && typeof data === 'object' && !Array.isArray(data), '请求格式有误')
      if (pathname === '/api/login') return json(await auth.login(req, res, data))
      if (pathname === '/api/logout') {
        auth.clear(req, res)
        return json({ ok: true })
      }
      const user = auth.current(req)
      check(user, '请先登录', 401)
      if (pathname === '/api/password') {
        await auth.change(req, res, user, data)
        return json({ ok: true })
      }
      if (adminWrites.has(pathname)) check(user.role === 'admin', '需要管理员权限', 403)
      else {
        check(staffWrites.has(pathname), '没有这个操作', 404)
        check(
          user.role === 'employee' && (data.id === undefined || data.id === user.player),
          '请使用本人账号',
          403,
        )
        data.id = user.player
      }
      const result = transaction(() => update(pathname, data))
      return json({ ok: true, ...result })
    }
    check(req.method === 'GET', '不支持此请求', 405)
    const user = auth.current(req)
    if (pathname.startsWith('/api/')) {
      check(user, '请先登录', 401)
      if (pathname === '/api/session')
        return json({ username: user.role === 'admin' ? owner : user.username, role: user.role })
      if (pathname === '/api/manage') {
        check(user.role === 'admin', '需要管理员权限', 403)
        return json(dashboard())
      }
      if (pathname === '/api/image') {
        const bytes = album.media(searchParams.get('key'), searchParams.has('small'), user)
        res.writeHead(200, {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'no-store',
          'Cross-Origin-Resource-Policy': 'same-origin',
        })
        return res.end(bytes)
      }
      check(user.role === 'employee', '需要员工账号', 403)
      check(!searchParams.has('id') || Number(searchParams.get('id')) === user.player, '请使用本人账号', 403)
      if (pathname === '/api/town') return json(town(user.player))
      if (pathname === '/api/wall') return json(album.list(user.player))
      if (pathname === '/api/questions') return json(questions)
      if (pathname === '/api/plaza') return json(plaza())
      return json({ error: '未找到内容' }, 404)
    }
    let file = pathname.slice(1)
    const adminPage = ['admin', 'admin.html'].includes(file)
    if (adminPage || ['', 'index.html', 'demo.html', 'login', 'login.html'].includes(file)) {
      const role = adminPage ? 'admin' : 'employee'
      file = user?.role === role ? (adminPage ? 'admin.html' : 'index.html') : 'login.html'
    } else check(/^(art\/)?[a-z0-9-]+\.(js|css|webp|png)$/.test(file), '未找到页面', 404)
    const bytes = await readFile(join(import.meta.dirname, 'public', file))
    res.writeHead(200, {
      'Content-Type': types[file.split('.').pop()],
      'Cache-Control': file.endsWith('.html') ? 'no-store' : 'no-cache',
    })
    res.end(bytes)
  } catch (error) {
    if (error.code === 'ENOENT') return json({ error: '未找到文件' }, 404)
    if (error instanceof TypeError || error instanceof SyntaxError)
      return json({ error: '请求格式有误' }, 400)
    if (!error.status) console.error(error)
    json({ error: error.status ? error.message : '暂时无法保存，请重试' }, error.status || 500)
  }
})
function openTown() {
  if (process.argv.includes('--open')) spawn('open', [home], { stdio: 'ignore' })
}
server.on('error', async (error) => {
  if (error.code === 'EADDRINUSE') {
    const running = await fetch(home + '/api/health')
      .then((r) => r.json())
      .catch(() => null)
    if (running?.site === 'employee-town') return openTown()
  }
  console.error('小镇启动失败', error.message)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => {
  console.log('双旦奇遇记  ' + home + '\n游戏运行时请保留这个窗口，按 Control+C 关闭。')
  openTown()
})
