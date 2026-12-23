import test from 'node:test'
import assert from 'node:assert/strict'
import {candidates,localGroups} from '../src/utils/spatial.js'
const row=(id,longitude,createdAt=100000000)=>({id,latitude:0,longitude,createdAt})
test('recent valid locations only, including the 24h boundary',()=>{
  const rows=[row(1,0),row(2,0,13600000),row(3,0,13599999),row(4,181),row(5,null),row(6,0,100000001)]
  assert.deepEqual(candidates(rows,100000000).map(r=>r.id),[1,2])
})
test('links a chain, excludes pairs, and crosses the date line',()=>{
  const rows=[0,.004,.008,1,1.001,179.999,-179.999,180].map((x,i)=>row(i,x))
  assert.deepEqual(localGroups(rows),[[0,1,2],[5,6,7]])
})
test('repeated positions count and isolated reports stay separate',()=>{
  assert.deepEqual(localGroups([row(1,0),row(2,0),row(3,0),row(4,0.005)]),[[1,2,3]])
})
