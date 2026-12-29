import core,{dailyCheckinJob} from '../worker/core.js';
import {SESSION,FLOW,validEmail,random,digest,equal,seal,unseal,cookieValue,cookie,target,identityFromCookie,googleIdentity} from './auth.js';
const safeHeaders={'cache-control':'private, no-store, max-age=0','content-type':'text/plain; charset=utf-8','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow','x-frame-options':'DENY'};
const fail=(msg,status=403)=>new Response(msg,{status,headers:safeHeaders});
const redirect=(to,cookies=[])=>{const h=new Headers(safeHeaders);h.set('location',to);for(const c of cookies)h.append('set-cookie',c);return new Response(null,{status:303,headers:h})};
const secret=v=>typeof v==='string'&&v.length>=32;
const originOk=o=>{try{const u=new URL(o);return u.protocol==='https:'&&u.origin===o&&!u.username&&!u.password}catch{return false}};
const paths=new Set(['/api/submit','/api/state','/api/checkin','/api/alerts/read','/api/member','/api/request']);
function configured(e,provider){const values=[e.SESSION_SECRET,e.CRON_SECRET,e.BRIEF_TOKEN,e.BOOTSTRAP_TOKEN];return originOk(e.PUBLIC_ORIGIN)&&validEmail(e.OWNER_EMAIL)&&values.every(secret)&&new Set(values).size===values.length&&(provider==="netlify"||!!e.GOOGLE_CLIENT_ID&&!!e.GOOGLE_CLIENT_SECRET)&&e.DB}
export const requesterDomainAllowed=(email,e)=>validEmail(email)&&typeof e.REQUESTER_DOMAIN==='string'&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(e.REQUESTER_DOMAIN)&&email.toLowerCase().split('@').at(-1)===e.REQUESTER_DOMAIN.toLowerCase();
const canSubmit=(email,e)=>email===e.OWNER_EMAIL.toLowerCase()||(e.REQUESTER_EMAILS||'').split(',').map(s=>s.trim().toLowerCase()).includes(email)||requesterDomainAllowed(email,e);
// Only allow the precise authenticated bridge. Legacy Sites service and Slack
// ingress, setup fallback and unrecognized API aliases remain closed.
export function createHandler(env,{verifyIdentity=googleIdentity,job=dailyCheckinJob,provider="google",resolveIdentity,context={}}={}){
 return async req=>{
  const u=new URL(req.url),p=u.pathname,m=req.method;
  if(!configured(env,provider)||provider==="netlify"&&typeof resolveIdentity!=="function")return fail('Workspace setup is incomplete.',503);
  if(u.origin!==env.PUBLIC_ORIGIN)return fail('Access denied. Use the designated workspace address.');
  if(p==='/robots.txt')return fail('User-agent: *\nDisallow: /\n',200);
  if(p==='/favicon.ico')return new Response(null,{status:204,headers:safeHeaders});
  if(p==='/api/cron/daily'){
   if(m!=='GET'||!equal(req.headers.get('authorization'),'Bearer '+env.CRON_SECRET))return fail('Access denied.',401);
   try{const r=await job(env,{},env.PUBLIC_ORIGIN,{probe:false});return Response.json({ok:r.ok,eligible:r.eligible,newAlerts:r.newAlerts},{headers:safeHeaders})}catch{return fail('Daily check-in failed.',500)}
  }
  if(provider==='google'&&p==='/auth/login'&&m==='GET'){
   const flow={kind:'flow',exp:Date.now()+600000,state:random(),nonce:random(),verifier:random(),next:target(u.searchParams.get('next'),env.PUBLIC_ORIGIN)};
   const qs=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:env.PUBLIC_ORIGIN+'/auth/callback',response_type:'code',scope:'openid email profile',state:flow.state,nonce:flow.nonce,code_challenge:digest(flow.verifier),code_challenge_method:'S256',prompt:'select_account'});
   return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+qs,[cookie(FLOW,seal(flow,env.SESSION_SECRET),600)]);
  }
  if(provider==='google'&&p==='/auth/callback'&&m==='GET'){
   const flow=unseal(cookieValue(req,FLOW),env.SESSION_SECRET,'flow');
   if(!flow||!equal(flow.state,u.searchParams.get('state'))||!u.searchParams.get('code'))return fail('The login session expired or was interrupted. Open your workspace link again.',401);
   try{const identity=await verifyIdentity({code:u.searchParams.get('code'),flow,env});
    if(!validEmail(identity?.email)||typeof identity.sub!=='string'||!identity.sub||identity.sub.length>100)throw Error('Invalid identity');
    const session={kind:'session',exp:Date.now()+28800000,email:identity.email.toLowerCase(),sub:identity.sub,name:(identity.name||'').slice(0,180)};
    return redirect(target(flow.next,env.PUBLIC_ORIGIN),[cookie(FLOW,'',0),cookie(SESSION,seal(session,env.SESSION_SECRET),28800)]);
   }catch{return fail('Sign-in failed. Open your workspace link and sign in with your invited Google account.',401)}
  }
  if(p==='/cdn-cgi/access/logout'&&m==='GET')return provider==='netlify'?redirect('/login.html?action=switch'):redirect('/',[cookie(SESSION,'',0),cookie(FLOW,'',0)]);
  if(p.startsWith('/api/')&&!paths.has(p)||p==='/mcp'||p==='/setup'||p.startsWith('/auth/'))return fail('Access denied.');
  let who=provider==='netlify'?await resolveIdentity():identityFromCookie(req,env.SESSION_SECRET);
  if(who&&(!validEmail(who.email)||typeof who.sub!=='string'||!who.sub||who.sub.length>100))who=null;
  if(who)who={...who,email:who.email.toLowerCase(),name:String(who.name||'').slice(0,180)};
  const intake=p.startsWith('/brief/')||p==='/api/submit';
  if(!who){
    if(p.startsWith('/api/'))return fail('Sign in with your invited account.',401);
    if(m!=='GET')return fail('Access denied.');
    return redirect((provider==='netlify'?'/login.html?next=':'/auth/login?next=')+encodeURIComponent(target(p+u.search,env.PUBLIC_ORIGIN)));
  }
  if(intake&&!canSubmit(who.email,env)){
   if(provider==='netlify'&&m==='GET')return redirect('/login.html?action=switch&next='+encodeURIComponent(target(p+u.search,env.PUBLIC_ORIGIN)));
   return fail('Use your verified Dojah work email to submit a brief. Contact your design lead for help.');
  }
  if(provider==='netlify'&&p==='/'&&requesterDomainAllowed(who.email,env)&&who.email!==env.OWNER_EMAIL.toLowerCase()){
   const m=await env.DB.prepare('SELECT id FROM members WHERE email=? AND active=1').bind(who.email).first();
   if(!m)return redirect('/brief');
  }
  const h=new Headers(req.headers);for(const k of [...h.keys()])if(k.startsWith('oai-authenticated-')||k==='x-designops-service'||k==='oai-sites-authorization')h.delete(k);
  h.set('oai-authenticated-user-id',provider+':'+who.sub);h.set('oai-authenticated-user-email',who.email);
  h.set('oai-authenticated-user-full-name',encodeURIComponent(who.name));h.set('oai-authenticated-user-full-name-encoding','percent-encoded-utf-8');
  let body=req.body;
  // Browser API writes must be same-origin (in addition to core action header).
  if(!['GET','HEAD'].includes(m)&&req.headers.get('origin')!==env.PUBLIC_ORIGIN)return fail('Cross-origin requests are not allowed.');
  if(p==='/api/submit'&&m==='POST'){
   try{if(!req.headers.get('content-type')?.startsWith('application/json'))return fail('JSON required.',415);
    const raw=await req.text();if(raw.length>35000)return fail('Request too large.',413);const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))return fail('Invalid request.',400);b.email=who.email;body=JSON.stringify(b);h.delete('content-length');
   }catch{return fail('Invalid request.',400)}
  }
  const params={method:m,headers:h};if(!['GET','HEAD'].includes(m)&&body!==null){params.body=body;params.duplex='half'}
  return core.fetch(new Request(req.url,params),env,context);
 };
}
