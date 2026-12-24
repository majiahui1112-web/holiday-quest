import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

test('小镇活动规则与数据同步', async (t) => {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
  const dir = mkdtempSync(join(tmpdir(), 'town-auth-'))
  const database = join(dir, 'test.sqlite')
  execFileSync(process.execPath, [join(import.meta.dirname, 'setup.mjs')], {
    env: { ...process.env, TOWN_DB: database },
  })
  const { admin, players: rows } = JSON.parse(readFileSync(database + '.accounts.json', 'utf8'))
  const child = spawn(process.execPath, [fileURLToPath(new URL('server.mjs', import.meta.url))], {
    env: { ...process.env, TOWN_PORT: port, TOWN_DB: database },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(() => {
    child.kill()
    rmSync(dir, { recursive: true, force: true })
  })
  await once(child.stdout, 'data')
  let round
  const root = 'http://127.0.0.1:' + port + '/api/'
  const sessions = new Map()
  async function as(user, path, body) {
    const res = await fetch(root + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Cookie: sessions.get(user) || '' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const cookie = res.headers.get('set-cookie')
    if (cookie) sessions.set(user, cookie.split(';')[0])
    const value = await res.json()
    return Array.isArray(value) ? value : { status: res.status, ...value }
  }
  const login = (n, password) =>
    as(n, 'login', {
      username: n === 0 ? admin.name : rows[n - 1].name,
      password,
      role: n === 0 ? 'admin' : 'employee',
    })
  const request = (path, id, extra = {}) => {
    const admin = ['manage', 'moderate'].includes(path)
    return as(
      admin ? 0 : id || Number(path.split('=')[1]) || 1,
      path,
      id ? { id, round, ...extra } : undefined,
    )
  }
  await t.test('员工登录、后台隔离和自愿改密', async () => {
    assert.equal((await as(1, 'town')).status, 401)
    assert.equal((await as(0, 'manage')).status, 401)
    for (const [i, pwd] of [admin.password, ...rows.map((row) => row.password)].entries())
      assert.equal((await login(i, pwd)).status, 200)
    assert.equal((await as(1, 'manage')).status, 403)
    assert.equal((await as(1, 'town?id=2')).status, 403)
    assert.equal((await as(1, 'wish', { id: 2, wish: 'test' })).status, 403)
    assert.equal((await as(1, 'issue', {})).status, 403)
    assert.equal((await as(3, 'manage')).status, 403)
    assert.equal(
      (await as(3, 'login', { username: admin.name, password: rows[2].password, role: 'admin' })).status,
      401,
    )
    for (const username of ['不存在的账号', rows[1].name, 'admin:' + admin.name]) {
      assert.equal((await as(3, 'login', { username, password: admin.password, role: 'admin' })).status, 401)
    }
    assert.equal((await as(3, 'town')).player.office, undefined)
    const roster = await as(0, 'manage')
    assert.equal(roster.people[0].office, '示例分组')
    assert.equal(roster.boxes.length, 80)
    assert.deepEqual(
      Object.values(Object.groupBy(roster.boxes, (b) => b.name)).map((a) => a.length),
      [15, 10, 10, 35, 5, 5],
    )
    assert.equal(new Set(roster.boxes.map((b) => b.blessing)).size, 80)
    assert.equal((await as(1, 'town')).boxes.length, 24)
    assert.equal((await as(0, 'town')).status, 403)
    assert.equal((await as(1, 'town')).players, undefined)
    assert.equal((await as(0, 'manage')).people.length, 4)
    assert.equal((await as(2, 'password', { password: rows[1].password, next: 'DEMO-new-123' })).status, 200)
    assert.equal((await as(2, 'town')).player.name, rows[1].name)
    assert.equal((await as(2, 'logout', {})).status, 200)
    assert.equal((await as(2, 'town')).status, 401)
    assert.equal((await login(2, rows[1].password)).status, 401)
    assert.equal((await login(2, 'DEMO-new-123')).status, 200)
  })
  round = (await request('manage')).round
  const state = (id) => request('town?id=' + id)
  const jpeg = (file) =>
    'data:image/jpeg;base64,' +
    readFileSync(new URL('./samples/' + file + '.jpg', import.meta.url)).toString('base64')
  const pic = {
    photo: jpeg('studio'),
    thumb: jpeg('studio-small'),
    visibility: 'private',
    frame: 'momo',
    caption: '我的照片',
    previous: null,
  }
  const media = async (key, viewer = 1) =>
    (await fetch(root + 'image?key=' + key, { headers: { Cookie: sessions.get(viewer) } })).status
  const correct = { year: 1, values: [2, 1, 4], order: [2, 3, 1, 4, 0], momo: 2, matches: [2, 3, 1, 0] }
  const q = await request('questions')
  assert.deepEqual(
    correct.values.map((i) => q.values[i]),
    ['诚信', '互助', '守时'],
  )
  const quiz = (id, attempt, changes = {}) =>
    request('quiz', id, { attempt, answers: { ...correct, ...changes } })
  await t.test('未完成不能领取，重复任务去重，私密回忆不进入弹幕', async () => {
    assert.equal((await request('claim', 1, { box: 1 })).status, 409)
    assert.equal((await request('visit', 1, { place: 4 })).status, 404)
    assert.equal((await request('wish', 1, { wish: '  ' })).status, 400)
    assert.equal((await request('bake', 1, { recipe: '120' })).status, 404)
    assert.equal((await request('photo', 1, { ...pic, photo: 'broken' })).status, 400)
    assert.equal((await request('photo', 1, { ...pic, caption: '太'.repeat(31) })).status, 400)
    assert.deepEqual((await state(1)).visited, [])
    assert.equal((await request('memory', 1, { memory: '' })).status, 400)
    for (const id of [1, 2, 4]) {
      for (const wish of ['第一封信', '第二封信' + id]) assert.ok((await request('wish', id, { wish })).ok)
      assert.ok((await request('photo', id, pic)).ok)
      await request('plaza', id)
      await request('memory', id, { memory: '回忆仅后台查看' })
      assert.deepEqual((await state(id)).visited, [0, 1, 2, 3])
      assert.equal((await request('claim', id, { box: 1 })).status, 409)
    }
    const { wishes } = await request('plaza')
    assert.ok(wishes.includes('第二封信2'))
    assert.ok(!wishes.includes('第一封信') && !wishes.includes('回忆仅后台查看'))
  })
  await t.test('私密、匿名、署名、点赞、隐藏、换图和旧链接', async () => {
    const { photo } = await state(1)
    const uid = photo.uid
    const wall = async () => (await request('wall?id=2')).find((p) => p.uid === uid)
    assert.equal(await wall(), undefined)
    assert.equal(await media(uid), 404)
    assert.equal(await media(photo.original), 200)
    assert.equal(await media(photo.original, 2), 404)
    assert.equal(await media(photo.original, 0), 200)
    const edit = { previous: uid, visibility: 'anonymous', frame: 'newyear', caption: '只显示故事' }
    assert.ok((await request('photo', 1, edit)).ok)
    assert.equal((await wall()).author, null)
    assert.equal((await wall()).original, undefined)
    assert.equal(await media(uid), 200)
    for (let i = 0; i < 2; i++) assert.equal((await request('heart', 2, { uid, liked: true })).likes, 1)
    assert.equal((await request('heart', 2, { uid, liked: false })).likes, 0)
    await request('heart', 2, { uid, liked: true })
    await request('photo', 1, { ...edit, visibility: 'signed' })
    assert.equal((await wall()).author, rows[0].name)
    assert.equal((await wall()).likes, 1)
    await request('moderate', 1, { uid, hidden: true })
    assert.equal(await wall(), undefined)
    assert.equal(await media(uid), 404)
    assert.equal((await request('heart', 2, { uid, liked: true })).status, 409)
    assert.equal((await request('photo', 1, pic)).status, 409)
    await request('photo', 1, { ...pic, ...edit })
    const next = (await state(1)).photo
    assert.notEqual(next.uid, uid)
    assert.equal(await media(photo.original), 404)
    assert.equal(next.likes, 0)
    assert.equal(next.hidden, 1)
    await request('moderate', 1, { uid: next.uid, hidden: false })
    assert.equal(await media(next.uid), 200)
    await request('photo', 1, { ...edit, visibility: 'private', previous: next.uid })
    assert.equal(await media(next.uid), 404)
  })
  await t.test('无效交卷不扣次，重复交卷只判一次，第三次失败后锁定', async () => {
    assert.equal((await quiz(4, 1, { matches: [2, 2, 1, 0] })).status, 400)
    const race = await Promise.all([quiz(4, 1, { values: [1, 4] }), quiz(4, 1, { values: [1, 4] })])
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409])
    assert.equal(race.find((r) => r.ok).score, 4)
    assert.equal((await quiz(4, 2, { values: [1, 2, 3, 4], year: 0 })).score, 3)
    assert.equal((await quiz(4, 3, { order: [0, 1, 2, 3, 4], momo: 1, matches: [1, 2, 3, 0] })).score, 2)
    assert.equal((await quiz(4, 4)).status, 409)
    assert.equal((await state(4)).attempts.length, 3)
    assert.equal((await request('claim', 4, { box: 1 })).status, 409)
  })
  await t.test('通过后停止扣次，金钥匙一人一把，一份礼物只能被一人领取', async () => {
    for (const id of [1, 2]) {
      assert.equal((await quiz(id, 1)).score, 5)
      assert.equal((await quiz(id, 2)).status, 409)
      assert.equal((await state(id)).visited.length, 5)
    }
    const races = await Promise.all([1, 2].map((id) => request('claim', id, { box: 1 })))
    assert.deepEqual(
      races.map((r) => r.status),
      [200, 200],
    )
    const winner = 1
    const gift = (await state(1)).reward
    assert.notEqual(gift.box, (await state(2)).reward.box)
    assert.ok(gift.blessing && gift.artwork)
    assert.ok((await request('claim', winner, { box: 1 })).ok)
    assert.equal((await request('claim', winner, { box: 3 })).status, 409)
    assert.equal((await request('plaza')).claimed, 2)
    const data = await request('manage')
    assert.equal(data.boxes.find((b) => b.id === gift.box).office, '示例分组')
    assert.equal(data.people.find((p) => p.id === winner).memory, '回忆仅后台查看')
    assert.equal(data.quizzes.filter((p) => p.id === 4).length, 3)
    assert.equal((await as(0, 'reset', { round })).status, 404)
    const issue = { round, id: winner, box: gift.box, claimed: gift.claimed, issued: null }
    assert.ok((await as(0, 'issue', issue)).ok)
    assert.equal((await as(0, 'issue', issue)).status, 409)
    const issued = (await state(1)).reward.issued
    assert.ok(issued)
    assert.ok((await as(0, 'issue', { ...issue, issued })).ok)
    assert.deepEqual((await state(1)).reward, gift)
  })

  await t.test('外套仅限中奖本人登记，发放后锁定，撤销后保留尺码', async () => {
    const fixture = new DatabaseSync(database)
    const free = (prize) =>
      fixture
        .prepare('SELECT id FROM boxes WHERE prize=? AND id NOT IN (SELECT box FROM claims) LIMIT 1')
        .get(prize).id
    const coat = free('灰外套'),
      cup = free('马克杯')
    const add = fixture.prepare('INSERT INTO claims(player,box,claimed,entrance) VALUES(?,?,?,1)')
    add.run(3, coat, Date.now())
    add.run(4, cup, Date.now())
    fixture.close()
    const gift = (await state(3)).reward
    assert.equal(gift.requiresSize, true)
    assert.equal(gift.clothingSize, null)
    assert.equal((await state(4)).reward.requiresSize, false)
    const size = (value, previous = null) => request('size', 3, { size: value, box: coat, previous })
    assert.equal((await as(4, 'size', { round, id: 3, box: coat, size: 'S', previous: null })).status, 403)
    assert.equal((await request('size', 4, { box: cup, size: 'S', previous: null })).status, 409)
    for (const v of ['  ', '=1+1', '<script>', 'X'.repeat(21), null])
      assert.equal((await size(v)).status, 400)
    assert.ok((await size(' xl ')).ok)
    assert.equal((await state(3)).reward.clothingSize, 'XL')
    assert.equal((await size('M')).status, 409)
    assert.ok((await size('175/96A', 'XL')).ok)
    const data = await request('manage')
    assert.equal(data.people.find((p) => p.id === 3).clothingSize, '175/96A')
    assert.equal(data.boxes.find((p) => p.id === coat).clothingSize, '175/96A')
    assert.equal((await state(4)).reward.clothingSize, null)
    const issue = { round, id: 3, box: coat, claimed: gift.claimed, issued: null, clothingSize: '175/96A' }
    assert.equal((await as(0, 'issue', { ...issue, clothingSize: 'XL' })).status, 409)
    assert.ok((await as(0, 'issue', issue)).ok)
    assert.equal((await size('S', '175/96A')).status, 409)
    const issued = (await state(3)).reward.issued
    assert.ok((await as(0, 'issue', { ...issue, issued })).ok)
    assert.equal((await state(3)).reward.clothingSize, '175/96A')
    assert.ok((await size('大码', '175/96A')).ok)
    assert.equal((await state(3)).reward.box, coat)
  })
})
