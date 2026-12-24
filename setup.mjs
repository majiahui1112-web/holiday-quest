import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { accountName, adminName, databasePath, owner, passwordHash, schema } from './auth.mjs'

process.umask(0o077)
const args = process.argv.slice(2)
if (args.length > 1) throw Error('用法：node setup.mjs [名单.json]')
const rows = args.length ? JSON.parse(readFileSync(args[0], 'utf8')) :
  ['玩家甲', '玩家乙', '玩家丙', '玩家丁'].map((name) => ({ name, office: '示例分组' }))
if (!Array.isArray(rows) || !rows.length) throw Error('名单应为非空 JSON 数组')
const names = new Set([adminName, owner])
const players = rows.map((row) => {
  const name = accountName(row?.name)
  const office = accountName(row?.office)
  if (!name || name.length > 80 || names.has(name) || /[<>&"'\x00-\x1f]/.test(name))
    throw Error('名单存在空白、重复、保留或格式无效的账号')
  if (!office || office.length > 40 || /[<>&"'\x00-\x1f]|^[=+@-]/.test(office))
    throw Error('请提供有效的分组')
  names.add(name)
  return { name, office, password: randomBytes(18).toString('base64url') }
})
const dbPath = databasePath()
const accountsPath = dbPath + '.accounts.json'
if (existsSync(dbPath) || existsSync(accountsPath)) throw Error('活动数据库或凭据已存在')
const admin = { name: owner, password: randomBytes(18).toString('base64url') }
const db = new DatabaseSync(dbPath)
try {
  db.exec("PRAGMA foreign_keys=ON; BEGIN IMMEDIATE; CREATE TABLE players(id INTEGER PRIMARY KEY, name TEXT NOT NULL, department TEXT NOT NULL, wish TEXT NOT NULL DEFAULT '');")
  schema(db)
  const insert = db.prepare('INSERT INTO accounts(username,player,role,salt,verifier,initial) VALUES(?,?,?,?,?,0)')
  const manager = await passwordHash(admin.password)
  insert.run(adminName, null, 'admin', manager.salt, manager.verifier)
  for (const [i, player] of players.entries()) {
    const id = i + 1
    const { salt, verifier } = await passwordHash(player.password)
    db.prepare("INSERT INTO players(id,name,department) VALUES(?,?,'')").run(id, player.name)
    db.prepare('INSERT INTO offices VALUES(?,?)').run(id, player.office)
    insert.run(player.name, id, 'employee', salt, verifier)
  }
  writeFileSync(accountsPath, JSON.stringify({ admin, players }, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  db.exec('COMMIT')
} finally {
  db.close()
}
console.log('账号已初始化。初始凭据仅保存在本机：' + accountsPath)
