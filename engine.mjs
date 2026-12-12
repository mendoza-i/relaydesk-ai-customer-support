// The same functions run in the local demo and in two n8n Code nodes.
export function triage({ticket, action, message='', classification}) {
  if (typeof message !== 'string' || message.length > 800) throw Error('Use up to 800 characters.')
  const text = message.trim()
  const t = ticket ? JSON.parse(JSON.stringify(ticket)) : {
    status:'new', category:'unknown', attempts:[], history:[], priority:'normal',
    source:classification === 'fallback' ? 'AI fallback' : classification ? 'Gemini + rules' : 'rules'
  }
  if (!Array.isArray(t.history) || !Array.isArray(t.attempts) ||
      (ticket && (!t.history.length || !['waiting','review','details','resolved'].includes(t.status)))) throw Error('Invalid ticket history.')
  const route = (branch,reason='',fix='') => ({branch,ticket:t,action,text,reason,fix})
  const review = reason => route('review',reason)
  if (t.status==='resolved') throw Error('Ticket closed. Start a new ticket.')
  if (action==='reply' && t.status==='review' && text) return route('reply')
  if (action==='confirm' && t.status==='waiting') return route('confirm')
  if (!['start','failed','details','human'].includes(action)) throw Error('Action unavailable.')
  if (action==='start' && (ticket || !text)) throw Error('Enter an issue in a new ticket.')
  if (action==='failed' && t.status!=='waiting') throw Error('No answer awaiting feedback.')
  if (action==='details' && (t.status!=='details'||!text)) throw Error('Provide the requested details.')
  if (t.status==='review') throw Error('Awaiting a reviewer.')
  if (/outage|everyone|whole team|service down|site is down|hacked|compromised/i.test(text) || classification==='urgent') {
    t.priority='urgent'
    t.category='incident'
    return review('Possible incident')
  }
  if (/refund|billing|charged|payment|invoice/i.test(text) || classification==='billing') {
    t.category='billing'
    return review('Billing decision required')
  }
  if (action==='human' || /\b(human|agent|representative|person)\b/i.test(text)) return review('Requested by customer')
  if (action==='failed') {
    if (t.history.at(-1).action==='reply'||t.attempts.length>=2) return review('Still unresolved')
    return route('ask')
  }
  if (action==='details') {
    if (t.attempts.length!==1 || t.attempts[0]!=='reset') return review('Previous fixes exhausted')
    if (/expir|invalid link|too old/i.test(text)) return route('retry','','fresh-link')
    if (/spam|no email|inbox|never (came|arrived|received)|missing|didn.t (get|receive)/i.test(text)) return route('retry','','delivery')
    return review('No matching second fix')
  }
  if (classification==='fallback'||classification==='review') return review('Uncertain classification')
  if (/already tried|already reset|tried resetting|still locked|2fa|two.factor/i.test(text)) return review('Prior attempt or additional authentication issue')
  if (/password|forgot my login/i.test(text)||classification==='password') {
    t.category='password'
    return route('reset','','reset')
  }
  return review('Outside the supported guide')
}

export const routes = {
  reset:['Send reset steps','waiting','1. Open the GitHub password reset page.\n2. Enter your primary or backup email and request the reset email.\n3. Open the email within three hours and follow the link to choose a new password.\n4. Try signing in. Did it work?'],
  ask:['Ask for error details','details','What happened? Was the email missing or did the link expire? Include the error, device and browser if relevant. Never paste passwords, codes or reset links.'],
  retry:['Choose a second fix','waiting','Check spam and filtered mail. Verify you used the primary or backup email on your GitHub account. If you used another address, try the correct one. Did this work?','Request a fresh reset email and open the newest link within three hours. Ignore older messages. Did this work?'],
  review:['Queue for human review','review','This ticket needs a person. The local review queue keeps your messages and attempted fixes together.'],
  reply:['Deliver reviewer reply','waiting',null],
  confirm:['Close confirmed ticket','resolved','Thanks for confirming. Your ticket is now closed.']
}

export function finish({ticket,action,text,fix,reason,status,reply,error}) {
  if (error) return {error}
  if (!status || !reply || (status==='resolved' && action!=='confirm')) throw Error('Invalid transition.')
  if (fix) ticket.attempts.push(fix)
  ticket.status=status
  ticket.reason=reason
  ticket.history.push({action,text,reply,at:new Date().toISOString()})
  return ticket
}

export function step(event) {
  const plan=triage(event)
  const [,status,copy,expired]=routes[plan.branch]
  const reply=plan.fix==='fresh-link' ? expired : copy ?? plan.text
  return finish({...plan,status,reply})
}
