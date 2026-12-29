import {createHmac,randomUUID} from 'node:crypto';
import {getIdentityConfig} from '@netlify/identity';
import {equal,validEmail} from '../../vercel/auth.js';
import {requesterDomainAllowed} from '../../vercel/handler.js';
const headers={'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex'};
const response=(x,status=200)=>Response.json(x,{status,headers});
const generic={ok:true,message:'Check your Dojah inbox for an invitation. If you already have an account, sign in or use the password reset option.'};
const unavailable={error:'Unable to request access right now. Contact your design lead or try again later.'};
// Official GoTrue /invite endpoint. The operator token and its service URL
// come only from the trusted Netlify Functions runtime, never from browser input.
export async function sendIdentityInvite(email,origin){
 const cfg=getIdentityConfig();
 if(!cfg?.url||!cfg.token)throw Error('Identity service unavailable');
 const u=new URL(cfg.url);
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!(u.origin===origin||u.hostname.endsWith('.netlify.com')||u.hostname.endsWith('.netlify.app')||u.hostname==='api.netlify.com'))throw Error('Invalid Identity endpoint');
 const res=await fetch(u.href.replace(/\/$/,'')+'/invite',{method:'POST',headers:{authorization:'Bearer '+cfg.token,'content-type':'application/json'},body:JSON.stringify({email}),redirect:'error',signal:AbortSignal.timeout(12000)});
 // Accept duplicate user/invitation errors without revealing account existence.
 if(res.ok||res.status===400||res.status===409||res.status===422||res.status===429)return;
 throw Error('Invitation delivery unavailable');
}
export async function briefAccess(request,env,{invite=sendIdentityInvite,now=()=>new Date()}={}){
 if(!env?.DB||!env.REQUESTER_DOMAIN||!env.SESSION_SECRET||!env.BRIEF_TOKEN)return response(unavailable,503);
 const u=new URL(request.url);
 if(u.origin!==env.PUBLIC_ORIGIN||request.method!=='POST'||request.headers.get('origin')!==env.PUBLIC_ORIGIN||request.headers.get('x-designops-action')!=='1'||!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'Invalid request.'},403);
 try{
  const raw=await request.text();
  if(raw.length>2000)return response({error:'Invalid request.'},400);
  const b=JSON.parse(raw);
  if(!b||typeof b!=='object'||Array.isArray(b))return response({error:'Invalid request.'},400);
  const email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
  if(!validEmail(email)||!requesterDomainAllowed(email,env))return response({error:'Use your verified Dojah work email ending in @'+env.REQUESTER_DOMAIN+'.'},403);
  const current=(await env.DB.prepare("SELECT value FROM settings WHERE key='brief_token'").bind().first())?.value||env.BRIEF_TOKEN;
  if(!equal(b.token,current))return response({error:'This briefing link is unavailable. Ask your design lead for the current link.'},404);
  // Hash addresses in the throttle ledger. The global lock is held only for
  // the short reservation transaction (never across the email network call).
  const key=createHmac('sha256',env.SESSION_SECRET).update(email).digest('hex'),stamp=now(),halfHour=new Date(stamp.getTime()-30*60000).toISOString(),day=new Date(stamp.getTime()-86400000).toISOString();
  const results=await env.DB.batch([
    env.DB.prepare('SELECT id FROM brief_invite_lock WHERE id=1 FOR UPDATE').bind(),
    env.DB.prepare('INSERT INTO brief_invite_attempts(id,email_key,attempted_at) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM brief_invite_attempts WHERE email_key=? AND attempted_at>=?) AND (SELECT count(*) FROM brief_invite_attempts WHERE attempted_at>=?)<60').bind(randomUUID(),key,stamp.toISOString(),key,halfHour,day)
  ]);
  if(Number(results[1]?.meta?.changes||0)===0)return response(generic,202);
  await invite(email,env.PUBLIC_ORIGIN);
  return response(generic,202);
 }catch{return response(unavailable,503)}
}
