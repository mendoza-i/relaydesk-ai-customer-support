import {classify} from './classify.mjs'
import http from 'node:http'
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {step,triage} from './engine.mjs'
const {PORT=3030, N8N_URL, GEMINI_API_KEY, GEMINI_MODEL, STORE='tickets.json'}=process.env
const db=existsSync(STORE)?JSON.parse(readFileSync(STORE)):{tickets:[],seen:[]}
let busy=false
http.createServer(async(req,res)=>{
  function send(data,status=200){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
  if(req.headers.host!=='127.0.0.1:'+PORT || (req.headers.origin && req.headers.origin!=='http://127.0.0.1:'+PORT)) return send({error:'Local only'},403)
  if(req.url==='/' && req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(readFileSync(new URL('index.html',import.meta.url)))}
  if(req.url!=='/tickets')return send({},404)
  if(req.method==='GET')return send({tickets:db.tickets,mode:(N8N_URL?'n8n':'Local')+(GEMINI_API_KEY&&GEMINI_MODEL?' + Gemini':' · Rules')})
  if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send({},400)
  if(busy)return send({error:'Busy. Retry shortly.'},409)
  busy=true
  try{
    let body=''
    req.setEncoding('utf8')
    for await(const part of req){body+=part;if(body.length>10000)throw Error('Request too long')}
    const {id,requestId,action,message='',version}=JSON.parse(body)
    if(typeof requestId!=='string'||!requestId||requestId.length>100||typeof message!=='string'||message.length>800)throw Error('Invalid input')
    const prior=db.seen.find(r=>r.requestId===requestId)
    if(prior)return send(db.tickets.find(t=>t.id===prior.id))
    const ticket=db.tickets.find(t=>t.id===id)
    if(id && (!ticket || ticket.history.length!==version))throw Error('Refresh to get the latest ticket.')
    const event={ticket,action,message}
    if(action==='start' && GEMINI_API_KEY && GEMINI_MODEL){
      const plan=triage(event)
      if(plan.branch==='reset'||plan.reason==='Outside the supported guide')event.classification=await classify(message)
    }
    let result
    if(N8N_URL){
      const response=await fetch(N8N_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(event),signal:AbortSignal.timeout(15000)})
      if(!response.ok)throw Error('Check the n8n webhook URL and publication status.')
      result=await response.json()
      if(result.error)throw Error(result.error)
      const last=result.history?.at(-1)
      if(!['waiting','review','details','resolved'].includes(result.status) ||
        result.history?.length!==(ticket?.history.length||0)+1 || last?.action!==action ||
        !last?.reply || !Array.isArray(result.attempts) || (result.status==='resolved' && action!=='confirm'))
        throw Error('Unexpected n8n result. Reimport RelayDesk.json.')
    }else result=step(event)
    result.id=ticket?.id||randomUUID()
    const next={tickets:[result,...db.tickets.filter(t=>t.id!==result.id)],seen:[...db.seen,{requestId,id:result.id}]}
    writeFileSync(STORE+'.tmp',JSON.stringify(next,null,2),{mode:0o600})
    renameSync(STORE+'.tmp',STORE)
    Object.assign(db,next)
    send(result)
  }catch(e){send({error:e.message},400)}finally{busy=false}
}).listen(Number(PORT),'127.0.0.1',()=>console.log('RelayDesk http://127.0.0.1:'+PORT))
