import {writeFileSync} from 'node:fs'
import {triage, routes, finish} from './engine.mjs'
const id=n=>'da9cbb41-efaf-4899-bda1-'+String(n).padStart(12,'0')
const nodes=[],connections={}
function add(name,type,typeVersion,x,y,parameters={}) {
  nodes.push({name,id:id(nodes.length+1),type:'n8n-nodes-base.'+type,typeVersion,position:[x,y],parameters})
}
function connect(from,...to) {
  connections[nodes[from].name]={main:to.map(i=>[{node:nodes[i].name,type:'main',index:0}])}
}
add('Run demo','manualTrigger',1,0,-160)
add('Eight sample events','code',2,220,-160,{jsCode:`// Each item is independent. Fixtures represent different stages of a conversation.
const waiting={status:'waiting',category:'password',priority:'normal',source:'rules',attempts:['reset'],history:[{action:'start',text:'Forgot password',reply:'Reset sent'}]}
const details={...waiting,status:'details',history:[...waiting.history,{action:'failed',text:'',reply:'What happened?'}]}
const review={status:'review',category:'unknown',priority:'normal',source:'rules',attempts:[],history:[{action:'human',text:'Please help',reply:'Queued'}]}
return [
  {action:'start',message:'I forgot my password'},
  {ticket:waiting,action:'failed'},
  {ticket:details,action:'details',message:'No email arrived'},
  {ticket:details,action:'details',message:'Link expired'},
  {action:'start',message:'Refund please'},
  {action:'start',message:'Service outage for everyone'},
  {ticket:review,action:'reply',message:'Please check your email filters.'},
  {ticket:waiting,action:'confirm'}
].map(event=>({json:{body:event}}))`})
add('Support event','webhook',2,220,140,{httpMethod:'POST',path:'relaydesk-v2',responseMode:'lastNode',responseData:'firstEntryJson',options:{}})
nodes[2].webhookId='c91c8051-7a38-42d3-a4ef-9bd1a182793b'
add('Validate and classify','code',2,460,0,{jsCode:triage.toString()+`
return $input.all().map(({json})=>{
  try { return {json:triage(json.body)} }
  catch(e) { return {json:{branch:'invalid',error:e.message}} }
})`})
const keys=Object.keys(routes)
add('Route ticket','switch',3.2,700,-75,{
 rules:{values:keys.map((key,i)=>({
   conditions:{options:{caseSensitive:true,leftValue:'',typeValidation:'strict',version:2},conditions:[
     {id:id(50+i),leftValue:'={{ $json.branch }}',rightValue:key,operator:{type:'string',operation:'equals'}}
   ],combinator:'and'},renameOutput:true,outputKey:key
 }))},options:{fallbackOutput:'extra'}
})
for(const [i,key] of keys.entries()){
 const [name,status,copy,expired]=routes[key]
 const reply=key==='reply'?'={{ $json.text }}':key==='retry'?
   '={{ $json.fix === "fresh-link" ? '+JSON.stringify(expired)+' : '+JSON.stringify(copy)+' }}':copy
 add(name,'set',3.4,1010,(i-2.5)*176,{includeOtherFields:true,assignments:{assignments:[
   {id:id(100+i),name:'status',type:'string',value:status},
   {id:id(200+i),name:'reply',type:'string',value:reply}
 ]},options:{}})
}
add('Append history and return','code',2,1370,0,{jsCode:finish.toString()+`
return $input.all().map(({json})=>({json:finish(json)}))`})
connect(0,1)
connect(1,3)
connect(2,3)
connect(3,4)
connect(4,5,6,7,8,9,10,11)
for(let i=5;i<=10;i++)connect(i,11)
writeFileSync('RelayDesk.json',JSON.stringify({name:'RelayDesk v2 | AI Support Automation',nodes,connections,active:false,settings:{executionOrder:'v1'},pinData:{}},null,2)+'\n')
