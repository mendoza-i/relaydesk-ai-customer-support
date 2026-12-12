// Send synthetic cases to your own published RelayDesk webhook only.
import {readFileSync} from 'node:fs'
import {step} from './engine.mjs'
import assert from 'node:assert/strict'
const url=process.env.N8N_URL
if(!url) throw Error('Set N8N_URL to your local RelayDesk v2 webhook.')
const workflow=JSON.parse(readFileSync('RelayDesk.json'))
const events=Function(workflow.nodes[1].parameters.jsCode)().map(i=>i.json.body)
async function post(event){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(event),signal:AbortSignal.timeout(15000)})
  assert.ok(res.ok,'Check the production webhook URL and local publication status.')
  return res.json()
}
for(const event of events){
  const result=await post(event)
  const expected=step(event)
  assert.ok(result.history?.at(-1).at)
  delete result.history.at(-1).at
  delete expected.history.at(-1).at
  assert.deepEqual(result,expected)
  console.log(event.action,'->',result.status,result.priority)
}
const invalid=await post({action:'start',message:' '})
assert.deepEqual(Object.keys(invalid),['error'])
console.log('Passed all 9 webhook checks.')
