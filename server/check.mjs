// Run with Node 22+ against a fresh local test database.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
const base = 'http://127.0.0.1:8794/api/worlds'
const send = async data => {
  const res=await fetch(base,{method:'POST',body:JSON.stringify(data)})
  return {status:res.status,...await res.json()}
}
const password=randomBytes(12).toString('hex')
const name='Тест '+randomBytes(5).toString('hex')
const created=await send({action:'create',name,biome:6,password})
assert.equal(created.status,200)
const {id,token}=created
const join={action:'join',id,password}
assert.equal((await send(join)).status,409)
assert.equal((await send({action:'create',name:name.toUpperCase(),biome:0,password})).status,409)
let list=await (await fetch(base+'?q='+encodeURIComponent(name.toLowerCase()))).json()
assert.deepEqual(list.worlds,[{id,name,biome:6,busy:1}])
const layout='1F'+'0'.repeat(4094)
assert.equal((await send({action:'save',id,token,layout,rev:1})).status,200)
assert.equal((await send({action:'tick',id,token})).status,200)
assert.equal((await send({action:'leave',id,token,layout:'0'.repeat(4096),rev:0})).status,200)
assert.equal((await send({...join,password:'wrong password'})).status,403)
const race=await Promise.all([send(join),send(join)])
assert.deepEqual(race.map(r=>r.status).sort(),[200,409])
const winner=race.find(r=>r.status===200)
assert.equal(winner.layout,layout)
assert.equal((await send({action:'save',id,token,layout,rev:2})).status,410)
assert.equal((await send({action:'leave',id,token:winner.token,layout,rev:0})).status,200)
console.log('OK: catalog, password check, exclusive join, conflict, save ordering, stale key, release, persistence')
