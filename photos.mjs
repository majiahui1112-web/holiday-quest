import { randomUUID } from 'node:crypto'

// The wall only returns opaque public photo IDs. Private image URLs never enter that feed.
export function photoStore(db, { all, one, run, check, stamp }) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS photos (
  player INTEGER PRIMARY KEY REFERENCES players, uid TEXT NOT NULL UNIQUE, original TEXT NOT NULL UNIQUE,
  photo BLOB NOT NULL, thumb BLOB NOT NULL, caption TEXT NOT NULL, frame TEXT NOT NULL,
  visibility TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
 );
 CREATE TABLE IF NOT EXISTS hearts (
  photo TEXT NOT NULL REFERENCES photos(uid) ON DELETE CASCADE, player INTEGER NOT NULL REFERENCES players,
  PRIMARY KEY(photo,player)
 );`)
  const visible = "f.hidden=0 AND f.visibility IN ('signed','anonymous')"
  const cols = 'f.uid,f.caption,f.frame,(SELECT count(*) FROM hearts WHERE photo=f.uid) AS likes'
  const privateCols = cols + ', f.original,f.updated,f.visibility,f.hidden'
  function list(id) {
    return all(
      `SELECT ${cols}, CASE WHEN f.visibility='signed' THEN p.name END AS author,
   EXISTS(SELECT 1 FROM hearts WHERE photo=f.uid AND player=?) liked
   FROM photos f JOIN players p ON p.id=f.player WHERE ${visible} ORDER BY f.updated DESC`,
      id,
    )
  }
  function mine(id) {
    return one(`SELECT ${privateCols} FROM photos f WHERE player=?`, id) || null
  }
  function admin() {
    return all(
      `SELECT p.id,p.name,p.department,${privateCols} FROM photos f JOIN players p ON p.id=f.player ORDER BY f.updated DESC`,
    )
  }
  function media(key, small, user) {
    const row = one(
      `SELECT ${small ? 'thumb' : 'photo'} bytes FROM photos f WHERE (f.original=? AND (f.player=? OR ?=1)) OR (f.uid=? AND ${visible})`,
      key,
      user.player,
      Number(user.role === 'admin'),
      key,
    )
    check(row, '照片已不可见', 404)
    return row.bytes
  }
  function save(id, data) {
    const { caption, frame, visibility, previous } = data
    check(typeof caption === 'string' && [...caption].length <= 30, '照片故事最多写 30 个字')
    check(['christmas', 'newyear', 'momo'].includes(frame), '请选择相框')
    check(['private', 'signed', 'anonymous'].includes(visibility), '请选择展示范围')
    const current = mine(id)
    check((current?.uid ?? null) === previous, '照片已更新，请重新进入照相馆', 409)
    if (data.photo !== undefined) {
      const photo = jpeg(data.photo, 2 * 1024 * 1024, 2048)
      const thumb = jpeg(data.thumb, 256 * 1024, 480)
      run('DELETE FROM photos WHERE player=?', id)
      run(
        'INSERT INTO photos VALUES(?,?,?,?,?,?,?,?,?,?)',
        id,
        randomUUID(),
        randomUUID(),
        photo,
        thumb,
        caption.trim(),
        frame,
        visibility,
        current?.hidden || 0,
        Date.now(),
      )
    } else {
      check(current, '先选一张照片吧')
      run(
        'UPDATE photos SET caption=?,frame=?,visibility=?,updated=? WHERE player=?',
        caption.trim(),
        frame,
        visibility,
        Date.now(),
        id,
      )
    }
    stamp(id, 0)
  }
  function toggle(id, { uid, liked }) {
    check(typeof uid === 'string' && typeof liked === 'boolean', '请选择照片')
    check(one(`SELECT 1 FROM photos f WHERE uid=? AND ${visible}`, uid), '照片已不可见，请刷新照片墙', 409)
    run(
      liked ? 'INSERT OR IGNORE INTO hearts VALUES (?,?)' : 'DELETE FROM hearts WHERE photo=? AND player=?',
      uid,
      id,
    )
    return { likes: one('SELECT count(*) AS n FROM hearts WHERE photo=?', uid).n, liked }
  }
  function moderate(id, { uid, hidden }) {
    check(typeof hidden === 'boolean' && typeof uid === 'string', '请选择照片')
    const r = run(
      'UPDATE photos SET hidden=? WHERE uid=? AND player=? AND hidden<>?',
      Number(hidden),
      uid,
      id,
      Number(hidden),
    )
    check(r.changes, '照片已变动，请刷新后再试', 409)
  }
  function jpeg(url, limit, size) {
    const prefix = 'data:image/jpeg;base64,'
    check(typeof url === 'string' && url.startsWith(prefix), '请重新选择照片')
    const bytes = Buffer.from(url.slice(prefix.length), 'base64')
    check(
      bytes.length <= limit &&
        bytes.length > 100 &&
        bytes.readUInt16BE(0) === 0xffd8 &&
        bytes.readUInt16BE(bytes.length - 2) === 0xffd9,
      '照片文件无效或过大',
    )
    let hasSize = false
    for (let pos = 2; pos + 9 < bytes.length; ) {
      check(bytes[pos] === 255, '照片格式有误')
      const marker = bytes[pos + 1],
        len = bytes.readUInt16BE(pos + 2)
      check(len >= 2 && pos + 2 + len < bytes.length, '照片文件不完整')
      if (marker === 192 || marker === 194) {
        const w = bytes.readUInt16BE(pos + 7),
          h = bytes.readUInt16BE(pos + 5)
        check(w > 0 && h > 0 && w <= size && h <= size, '照片尺寸不符合要求')
        hasSize = true
      }
      if (marker === 218 && hasSize) return bytes
      pos += len + 2
    }
    check(false, '无法读取照片')
  }
  return { mine, list, admin, media, save, toggle, moderate }
}
