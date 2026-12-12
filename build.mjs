import {writeFileSync} from 'node:fs'
import {step} from './engine.mjs'
const node = (n,name,type,version,x,y,parameters) => ({
  id:'da9cbb41-efaf-4899-bda1-2132c6ac32a'+n,name,type:'n8n-nodes-base.'+type,typeVersion:version,position:[x,y],parameters
})
const demo = [
  [{action:'start',message:'I forgot my GitHub password'}, {action:'confirm'}],
  [{action:'start',message:'Forgot password'}, {action:'failed'}, {action:'details',message:'No email in my inbox on Chrome'}, {action:'failed'}],
  [{action:'start',message:'I need a refund'}],
  [{action:'start',message:'Service outage for everyone'}]
]
const nodes = [
  node(1,'Run examples','manualTrigger',1,0,0,{}),
  node(2,'Four sample conversations','code',2,240,0,{jsCode:'return '+JSON.stringify(demo,null,2)+'.map(events => ({json:{events}}))'}),
  node(3,'Support event','webhook',2,240,220,{httpMethod:'POST',path:'relaydesk-event',responseMode:'lastNode',responseData:'firstEntryJson',options:{}}),
  node(4,'Apply support rules','code',2,510,80,{jsCode:step.toString()+`

return $input.all().map(({json}) => {
  try {
    if (json.body) return {json:step(json.body)}
    let ticket
    for (const event of json.events) ticket = step({...event,ticket})
    return {json:ticket}
  } catch (error) { return {json:{error:error.message}} }
})`}),
  node(5,'Return ticket and history','noOp',1,780,80,{}),
  node(6,'How to test','stickyNote',1,-20,-190,{height:145,width:780,color:5,content:'## RelayDesk · AI Support Automation\nExecute workflow → inspect the final node for 4 tickets. Expect resolved, review, review, urgent review.\nFor interactive testing, connect the local app to the POST webhook. See README.'})
]
nodes[2].webhookId='1ac8531c-43db-4cad-bf1d-591f75ff96c1'
const connections=Object.fromEntries([[0,1],[1,3],[2,3],[3,4]].map(([a,b])=>[nodes[a].name,{main:[[{node:nodes[b].name,type:'main',index:0}]]}]))
writeFileSync('RelayDesk.json',JSON.stringify({name:'RelayDesk | AI Support Automation',nodes,connections,active:false,settings:{executionOrder:'v1'},pinData:{}},null,2)+'\n')
