import test from 'node:test'
import assert from 'node:assert/strict'
import {step,triage,finish,routes} from './engine.mjs'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const start=(message,classification)=>step({action:'start',message,classification})
const next=(ticket,action,message)=>step({ticket,action,message})
const first=start('forgot password')
const failed=next(first,'failed')
test('only explicit confirmation closes a guided fix',()=>{
 assert.equal(first.status,'waiting')
 assert.equal(next(first,'confirm').status,'resolved')
 assert.throws(()=>next(failed,'confirm'))
})
for(const [message,fix] of [['No email','delivery'],['Link expired','fresh-link']]){
 test('different second fix for '+message,()=>{
 const second=next(failed,'details',message)
 assert.deepEqual(second.attempts,['reset',fix])
 const review=next(second,'failed')
 assert.equal(review.status,'review')
 assert.equal(review.history[2].text,message)
 assert.equal(review.history.length,4)
 })
}
test('unmatched evidence reaches review',()=>assert.equal(next(failed,'details','White screen').status,'review'))
test('reviewer cannot close the ticket by replying',()=>{
 const review=next(first,'human')
 const answer=next(review,'reply','Check mail filters.')
 assert.equal(answer.status,'waiting')
 assert.equal(next(answer,'failed').status,'review')
 assert.equal(next(answer,'confirm').status,'resolved')
})
test('immediate handoff and escalation during follow-up',()=>{
 assert.equal(step({action:'human'}).status,'review')
 assert.equal(next(failed,'human').status,'review')
 assert.equal(start('I need an agent for a password reset').status,'review')
})
test('billing and incidents overrule AI',()=>{
 assert.equal(start('refund password','password').category,'billing')
 assert.equal(start('outage','password').priority,'urgent')
})
test('ambiguous or previously attempted cases reach a person',()=>{
 for(const text of ['help','already tried password reset','2FA password issue']) assert.equal(start(text).status,'review')
})
test('AI fallback and classification paths',()=>{
 assert.equal(start('forgot password','fallback').status,'review')
 assert.equal(start('lost my login secret','password').category,'password')
})
test('reject invalid actions and blank messages',()=>{
 assert.throws(()=>start('  '))
 assert.throws(()=>next(failed,'details',''))
 assert.throws(()=>next(first,'reply','test'))
 assert.throws(()=>next(next(first,'confirm'),'failed'))
})
test('export uses native Switch and six distinct Edit Fields branches',()=>{
 const {nodes,connections}=JSON.parse(readFileSync('RelayDesk.json'))
 assert.equal(nodes.length,12)
 assert.ok(nodes[3].parameters.jsCode.startsWith(triage.toString()))
 assert.ok(nodes[11].parameters.jsCode.startsWith(finish.toString()))
 assert.equal(nodes[4].type,'n8n-nodes-base.switch')
 const keys=Object.keys(routes)
 assert.deepEqual(nodes[4].parameters.rules.values.map(r=>r.outputKey),keys)
 for(const [i,key] of keys.entries()){
   const target=connections[nodes[4].name].main[i][0].node
   assert.equal(target,routes[key][0])
   assert.equal(nodes[i+5].type,'n8n-nodes-base.set')
   assert.equal(connections[target].main[0][0].node,nodes[11].name)
 }
})
test('all eight demo events reach their intended branch',()=>{
 const {nodes}=JSON.parse(readFileSync('RelayDesk.json'))
 const input=Function(nodes[1].parameters.jsCode)()
 const items=Function('$input',nodes[3].parameters.jsCode)({all:()=>input})
 assert.deepEqual(items.map(x=>x.json.branch),['reset','ask','retry','retry','review','review','reply','confirm'])
 assert.equal(items[5].json.ticket.priority,'urgent')
})
test('invalid input returns a standalone error without ticket data',()=>{
 const {nodes}=JSON.parse(readFileSync('RelayDesk.json'))
 const run=(index,data)=>Function('$input',nodes[index].parameters.jsCode)({all:()=>data})
 const [result]=run(11,run(3,[{json:{body:{action:'start',message:' '}}}]))
 assert.deepEqual(Object.keys(result.json),['error'])
})
test('a non-confirmation cannot close a ticket',()=>{
 assert.throws(()=>finish({action:'reply',status:'resolved',ticket:{history:[]},reply:'done'}))
})
test('HTTP retry, stale write and disk persistence',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'relay-'))
 const file=join(dir,'tickets.json')
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,STORE:file,PORT:'39031',GEMINI_API_KEY:'',N8N_URL:''}})
 try{
 await once(child.stdout,'data')
 const post=body=>fetch('http://127.0.0.1:39031/tickets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const payload={action:'start',message:'forgot password',requestId:'a'}
 const one=await (await post(payload)).json()
 assert.ok(one.id)
 assert.equal((await (await post(payload)).json()).id,one.id)
 assert.equal((await post({id:one.id,version:0,requestId:'b',action:'confirm'})).status,400)
 const disk=JSON.parse(readFileSync(file))
 assert.equal(disk.tickets.length,1)
 assert.equal(disk.tickets[0].history.length,1)
 }finally{child.kill();rmSync(dir,{recursive:true,force:true})}
})
import {classify} from './classify.mjs'
const config={GEMINI_API_KEY:'mock',GEMINI_MODEL:'mock'}
test('malformed AI output retries once then routes to review',async()=>{
 let calls=0
 const outcome=await classify('test',config,async()=>{calls++;return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'"unapproved"'}]}}]})}})
 assert.equal(calls,2)
 assert.equal(outcome,'fallback')
})
test('transient AI failure can recover',async()=>{
 let calls=0
 assert.equal(await classify('test',config,async()=>{
 if(++calls===1)throw Error('offline')
 return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'"password"'}]}}]})}
 }),'password')
 assert.equal(calls,2)
})
