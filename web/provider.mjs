const base = 'https://openrouter.ai';
const authSlot = 'socrates.openrouter.auth';
const keySlot = 'socrates.openrouter.key';
export const defaultModel = 'openai/gpt-4.1-mini';
export function connected() { return !!sessionStorage.getItem(keySlot); }
export function disconnect() { sessionStorage.removeItem(keySlot); sessionStorage.removeItem(authSlot); }
const url64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export async function connect() {
  const verifier = url64(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const callback = new URL(location.pathname, location.origin);
  callback.searchParams.set('topic', new URLSearchParams(location.search).get('topic'));
  sessionStorage.setItem(authSlot,JSON.stringify({verifier, callback:callback.href, created:Date.now()}));
  const url = new URL('/auth',base);
  url.search = new URLSearchParams({callback_url:callback.href,code_challenge:url64(new Uint8Array(digest)),code_challenge_method:'S256'}).toString();
  location.assign(url.href);
}
export async function finishConnection() {
  const url = new URL(location.href);
  const code = url.searchParams.get('code');
  if (!code) return;
  url.searchParams.delete('code');
  history.replaceState(null,'',url.pathname + url.search);
  const saved = JSON.parse(sessionStorage.getItem(authSlot)||'null');
  sessionStorage.removeItem(authSlot);
  if (!saved || saved.callback !== url.href || Date.now()-saved.created > 20*60*1000) throw new Error('The connection expired. Connect again to continue.');
  const r = await fetch(base+'/api/v1/auth/keys',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(30000),body:JSON.stringify({code,code_verifier:saved.verifier,code_challenge_method:'S256'})});
  const body = r.ok && await r.json();
  if (!body || typeof body.key !== 'string' || !body.key) throw new Error('OpenRouter could not connect this tab. Please reconnect.');
  sessionStorage.setItem(keySlot,body.key);
}
export async function complete(request,signal) {
  const key = sessionStorage.getItem(keySlot);
  if (!key) throw new Error('Connect your model to start tutoring.');
  const r = await fetch(base+'/api/v1/chat/completions',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({...request,provider:{require_parameters:true}}),signal});
  if (r.status === 401) { disconnect(); throw new Error('Your model connection has expired. Reconnect and try again.'); }
  if (r.status === 402) throw new Error('OpenRouter reports insufficient credit. Check your account or choose another model.');
  if (r.status === 429) throw new Error('The model is busy or rate limited. Please try again shortly.');
  if (!r.ok) throw new Error('The model could not answer. Check the model ID, structured output support, and your connection.');
  const payload = await r.json();
  const result = payload.choices?.[0];
  if (result?.finish_reason !== 'stop' || typeof result.message?.content !== 'string') throw new Error('The model did not finish its response. Please try again.');
  try { return JSON.parse(result.message.content); }
  catch { throw new Error('The model returned an unreadable response. Please try again.'); }
}
