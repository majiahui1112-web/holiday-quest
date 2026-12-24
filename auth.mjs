import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { mkdirSync } from 'node:fs'

const derive = promisify(scrypt)
const settings = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
export const owner = '活动管理员'
// Keep the internal key distinct from all player names.
export const adminName = 'admin:' + owner
export function databasePath() {
  if (process.env.TOWN_DB) return process.env.TOWN_DB
  const dir = join(homedir(), '.holiday-quest')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  return join(dir, 'activity.sqlite')
}
export function accountName(value) {
  return typeof value === 'string' ? value.trim().normalize('NFC') : ''
}
export async function passwordHash(text, salt = randomBytes(16)) {
  return { salt, verifier: await derive(text, salt, 32, settings) }
}
export function schema(db) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS accounts(
   username TEXT PRIMARY KEY, player INTEGER UNIQUE REFERENCES players(id), role TEXT NOT NULL CHECK(role IN ('employee','admin')),
   salt BLOB NOT NULL,verifier BLOB NOT NULL,initial INTEGER NOT NULL, changed INTEGER,last_login INTEGER,
   CHECK((role='admin' AND player IS NULL) OR (role='employee' AND player IS NOT NULL))
 );
 CREATE TABLE IF NOT EXISTS offices(player INTEGER PRIMARY KEY REFERENCES players(id),office TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS single_owner ON accounts(role) WHERE role='admin';
 CREATE TABLE IF NOT EXISTS sessions(
   digest TEXT PRIMARY KEY,username TEXT NOT NULL REFERENCES accounts(username) ON DELETE CASCADE,expires INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS session_users ON sessions(username);
 `)
}
const digest = (token) => createHash('sha256').update(token).digest('hex')
export function authentication({ run, one, check, transaction, port }) {
  const cookie = 'town_login_' + port
  const attempts = new Map()
  const generic = '账号或密码不正确'
  const fallback = randomBytes(16)
  const windowMs = 10 * 60 * 1000
  function rate(key, max) {
    const now = Date.now()
    for (const [k, v] of attempts) if (v.end <= now) attempts.delete(k)
    const info = attempts.get(key) || { count: 0, end: now + windowMs }
    check(info.count < max, '尝试次数过多，请稍后再试', 429)
    info.count++
    attempts.set(key, info)
  }
  function sessionKey(req) {
    const value = (req.headers.cookie || '')
      .split(';')
      .map((p) => p.trim())
      .find((s) => s.startsWith(cookie + '='))
    return value ? digest(value.slice(cookie.length + 1)) : ''
  }
  function current(req) {
    const user = one(
      'SELECT a.username,a.player,a.role FROM sessions s JOIN accounts a ON a.username=s.username WHERE digest=? AND expires>?',
      sessionKey(req),
      Date.now(),
    )
    if (user?.role === 'admin' && user.username !== adminName) return
    return user
  }
  function clear(req, res) {
    run('DELETE FROM sessions WHERE digest=? OR expires<=?', sessionKey(req), Date.now())
    res.setHeader('Set-Cookie', cookie + '=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
  }
  function issue(req, res, user) {
    clear(req, res)
    const life = user.role === 'admin' ? 7200 : 43200
    const token = randomBytes(32).toString('base64url')
    run('INSERT INTO sessions VALUES(?,?,?)', digest(token), user.username, Date.now() + life * 1000)
    res.setHeader('Set-Cookie', cookie + '=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + life)
  }
  async function verify(name, value) {
    check(
      name &&
        name.length <= 80 &&
        typeof value === 'string' &&
        value.trim().length > 0 &&
        value.length <= 256,
      generic,
      401,
    )
    const bucket = 'user:' + name
    rate('all', 300)
    rate(bucket, 6)
    const row = one('SELECT * FROM accounts WHERE username=?', name)
    const { verifier } = await passwordHash(value, row?.salt || fallback)
    check(row && timingSafeEqual(verifier, row.verifier), generic, 401)
    check(
      one('SELECT 1 FROM accounts WHERE username=? AND verifier=?', name, row.verifier),
      '密码已变更，请重新登录',
      401,
    )
    attempts.delete(bucket)
    return row
  }
  async function login(req, res, data) {
    const name = accountName(data.username)
    const manager = data.role === 'admin'
    check(manager ? name === owner : data.role === 'employee' && name !== adminName, generic, 401)
    const user = await verify(manager ? adminName : name, data.password)
    check(user.role === data.role, generic, 401)
    transaction(() => {
      issue(req, res, user)
      run('UPDATE accounts SET last_login=? WHERE username=?', Date.now(), user.username)
    })
    return { role: user.role }
  }
  async function change(req, res, user, data) {
    const next = data.next
    check(
      typeof next === 'string' && next.trim().length >= 8 && next.length <= 128,
      '新密码请填写 8 至 128 个字符',
    )
    const old = await verify(user.username, data.password)
    check(data.password !== next, '新密码请与原密码区分')
    const { salt, verifier } = await passwordHash(next)
    transaction(() => {
      check(current(req)?.username === user.username, '请重新登录', 401)
      const changed = run(
        'UPDATE accounts SET salt=?,verifier=?,initial=0,changed=? WHERE username=? AND verifier=?',
        salt,
        verifier,
        Date.now(),
        user.username,
        old.verifier,
      )
      check(changed.changes, '密码已变更，请重新登录', 401)
      run('DELETE FROM sessions WHERE username=?', user.username)
      issue(req, res, user)
    })
  }
  return { current, login, change, clear }
}
