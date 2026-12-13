// Stateless Worker handler. D1 makes each lease acquisition a single conditional write.
const ttl = 60
const encoder = new TextEncoder()
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('')
const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
async function verifyKey(password, id) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const spec = {name:'PBKDF2', salt:encoder.encode('kubiki/v1/' + id), iterations:100000, hash:'SHA-256'}
  return hex(await crypto.subtle.deriveBits(spec, key, 256))
}

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
}
const reply = (result, status = 200) => Response.json(result, {status, headers})
const fail = (error, status = 400) => reply({error}, status)
const limited = () => fail('Слишком много попыток. Попробуй через минуту.', 429)
async function allow(db, key, max) {
  const hit = await db.prepare(`INSERT INTO limits (key, count, until_ts)
    VALUES (?, 1, unixepoch() + 60)
    ON CONFLICT(key) DO UPDATE SET
      count=CASE WHEN until_ts<=unixepoch() THEN 1 ELSE count+1 END,
      until_ts=CASE WHEN until_ts<=unixepoch() THEN unixepoch()+60 ELSE until_ts END
    RETURNING count`).bind(key).first()
  if (Math.random()<0.05) await db.prepare('DELETE FROM limits WHERE until_ts<=unixepoch()').run()
  return hit.count <= max
}
function validLayout(data) {
  if (typeof data !== 'string' || data.length !== 4096) return false
  return /^[0-9A-F]+$/.test(data)
}
export async function api(request, db) {
  if (request.method === 'OPTIONS') return new Response(null,{headers})
  if (request.method === 'GET') {
    const url = new URL(request.url)
    const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0',10) || 0)
    const query = (url.searchParams.get('q') || '').toLowerCase().slice(0,80)
    const {results} = await db.prepare(`SELECT id, name, biome, expires>unixepoch() AS busy
      FROM worlds WHERE instr(slug,?)>0 ORDER BY created DESC, id LIMIT 31 OFFSET ?`).bind(query,offset).all()
    return reply({worlds:results.slice(0,30), more:results.length>30})
  }
  if (request.method !== 'POST') return fail('Метод не поддерживается',405)
  if (+request.headers.get('Content-Length')>10000) return fail('Слишком много данных',413)
  let body
  try { body=await request.json() } catch { return fail('Проверь данные') }
  if (!body || typeof body !== 'object') return fail('Проверь данные')
  let {action, id, name, biome, password, token, layout, rev} = body
  if (action === 'create' || action === 'join') {
    if (typeof password !== 'string' || password.length<6 || password.length>80 || !password.trim())
      return fail('Пароль должен содержать от 6 до 80 символов.')
    const ip = await digest((request.headers.get('CF-Connecting-IP') || 'local') + Math.floor(Date.now()/86400000))
    if (!await allow(db,action+ip,action==='create'?8:24)) return limited()
    token = hex(crypto.getRandomValues(new Uint8Array(32)))
    const holder = await digest(token)
    if (action === 'create') {
      if (typeof name !== 'string' || !Number.isInteger(biome) || biome<0 || biome>6) return fail('Выбери мир и придумай название.')
      name = name.normalize('NFKC').replace(/\s+/gu,' ').trim()
      if (name.length<2 || name.length>28 || /[\p{Cc}\p{Cf}<>]/u.test(name))
        return fail('Дай миру имя от 2 до 28 символов без специальных знаков.')
      id = crypto.randomUUID()
      const verifier = await verifyKey(password,id)
      const world = await db.prepare(`INSERT INTO worlds (id, name, slug, biome, verifier, holder, expires)
        VALUES (?,?,?,?,?,?,unixepoch()+?) ON CONFLICT(slug) DO NOTHING
        RETURNING id, name, biome, layout, rev`).bind(id,name,name.toLowerCase(),biome,verifier,holder,ttl).first()
      if (!world) return fail('Такое название уже есть. Попробуй другое!',409)
      return reply({...world, token, ttl})
    }
    if (typeof id!=='string' || id.length!==36) return fail('Мир не найден',404)
    const row = await db.prepare('SELECT expires>unixepoch() AS busy FROM worlds WHERE id=?').bind(id).first()
    if (!row) return fail('Мир не найден',404)
    if (row.busy) return fail('В этом мире уже играют. Попробуй позже.',409)
    if (!await allow(db, 'join:'+id, 12)) return limited()
    const verifier = await verifyKey(password,id)
    const world=await db.prepare(`UPDATE worlds SET holder=?, expires=unixepoch()+?, rev=0
      WHERE id=? AND verifier=? AND expires<=unixepoch()
      RETURNING id,name,biome,layout,rev`).bind(holder,ttl,id,verifier).first()
    if (!world) {
      const current=await db.prepare('SELECT expires>unixepoch() AS busy FROM worlds WHERE id=?').bind(id).first()
      return current?.busy ? fail('В этом мире уже играют. Попробуй позже.',409) : fail('Неверный пароль. Попробуй ещё раз.',403)
    }
    return reply({...world,token,ttl})
  }
  if (!['save','tick','leave'].includes(action) || typeof token!=='string' || token.length!==64 || typeof id!=='string')
    return fail('Нужен ключ сеанса.',403)
  if (action!=='tick' && (!validLayout(layout) || !Number.isSafeInteger(rev) || rev<0)) return fail('Не удалось прочитать постройку.')
  const holder = await digest(token)
  const where = ' WHERE id=? AND holder=? AND expires>unixepoch() RETURNING rev'
  const statement=action==='tick'
    ? db.prepare('UPDATE worlds SET expires=unixepoch()+?' + where).bind(ttl,id,holder)
    : db.prepare(`UPDATE worlds SET layout=CASE WHEN rev<=? THEN ? ELSE layout END, rev=max(rev,?),
          expires=unixepoch()+?, holder=?` + where)
      .bind(rev,layout,rev,action==='leave'?0:ttl,action==='leave'?null:holder,id,holder)
  const result=await statement.first()
  if (!result) return fail('Сеанс закончился. Войди в мир заново.',410)
  return reply({ttl,rev:result.rev})
}

export default {
  async fetch(request,env) {
    try { return await api(request,env.DB) }
    catch { return fail('Сервер временно недоступен. Попробуй ещё раз.',503) }
  }
}