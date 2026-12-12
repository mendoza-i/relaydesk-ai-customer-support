// Pure transition shared by the offline demo and the n8n Code node.
export function step({ ticket, action, message = '', classification }) {
  if (typeof message !== 'string' || message.length > 800) throw Error('Use up to 800 characters.')
  const text = message.trim()
  const t = ticket ? JSON.parse(JSON.stringify(ticket)) : {status:'new', category:'unknown', attempts:[], history:[], priority:'normal'}
  const record = (status, reply, reason = '') => {
    t.status = status
    t.reason = reason
    t.history.push({action, text, reply, at:new Date().toISOString()})
    return t
  }
  const review = reason => record('review', 'This ticket needs a person. The local review queue keeps your messages and attempted fixes together.', reason)
  if (t.status === 'resolved') throw Error('Ticket closed. Start a new ticket.')
  if (action === 'reply' && t.status === 'review' && text) return record('waiting', text)
  if (action === 'confirm' && t.status === 'waiting') return record('resolved','Thanks for confirming. Your ticket is now closed.')
  if (!['start','failed','details','human'].includes(action)) throw Error('Action unavailable.')
  if (action === 'start' && (ticket || !text)) throw Error('Enter an issue in a new ticket.')
  if (action !== 'start' && action !== 'human' && !ticket) throw Error('Start a ticket first.')
  if (t.status === 'review') throw Error('Awaiting a reviewer.')
  if (/outage|everyone|whole team|service down|site is down|hacked|compromised/i.test(text) || classification === 'urgent') {
    t.priority = 'urgent'
    t.category = 'incident'
    return review('Possible incident')
  }
  if (/refund|billing|charged|payment|invoice/i.test(text) || classification === 'billing') {
    t.category = 'billing'
    return review('Billing decision required')
  }
  if (action === 'human' || /\b(human|agent|representative|person)\b/i.test(text)) return review('Requested by customer')
  if (action === 'failed' && t.status === 'waiting') {
    if (t.history.at(-1).action === 'reply' || t.attempts.length >= 2) return review('Still unresolved')
    return record('details','What happened? Tell us if the email never arrived or the link expired. Include the exact error, device and browser if relevant. You can mention a redacted screenshot by reference. Never paste passwords, codes or reset links.')
  }
  if (action === 'details' && t.status === 'details' && text) {
    if (/expir|invalid link|too old/i.test(text)) {
      t.attempts.push('fresh-link')
      return record('waiting','Request a fresh reset email and open the newest link within three hours. Ignore older messages. Did this work?')
    }
    if (/spam|no email|inbox|never (came|arrived|received)|missing|didn.t (get|receive)/i.test(text)) {
      t.attempts.push('delivery')
      return record('waiting','Check spam and filtered mail. Verify you used the primary or backup email on your GitHub account. If you used another address, try the correct one. Did this work?')
    }
    return review('No matching second fix')
  }
  if (action !== 'start') throw Error('Provide the requested details or choose a person.')
  t.source = classification ? 'Gemini + rules' : 'rules'
  if (classification === 'fallback' || classification === 'review') return review('Uncertain classification')
  if (/already tried|already reset|tried resetting|still locked|2fa|two.factor/i.test(text)) return review('Prior attempt or additional authentication issue')
  if (/password|forgot my login/i.test(text) || classification === 'password') {
    t.category = 'password'
    t.attempts.push('reset')
    return record('waiting','1. Open the GitHub password reset page.\n2. Enter your primary or backup email and request the reset email.\n3. Open the email within three hours and follow the link to choose a new password.\n4. Try signing in. Did it work?')
  }
  return review('Outside the supported guide')
}
