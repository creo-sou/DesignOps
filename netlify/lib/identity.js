import {getUser} from '@netlify/identity';
import {validEmail,cookieValue} from '../../vercel/auth.js';
const COOKIE='__Host-designops-identity';
const validToken=v=>typeof v==='string'&&v.length<8000&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
function normalize(user){
 const id=user?.id,email=user?.email,confirmed=user?.confirmedAt||user?.confirmed_at;
 if(!confirmed||!validEmail(email)||typeof id!=='string'||!id||id.length>100)return null;
 return {sub:id,email:email.toLowerCase(),name:String(user.name||user.user_metadata?.full_name||'').slice(0,180)};
}
async function identityUser(origin,token){
 if(!validToken(token))return null;
 try{const r=await fetch(origin+'/.netlify/identity/user',{headers:{authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(8000)});return r.ok?normalize(await r.json()):null}catch{return null}
}
export async function verifiedIdentity(request,origin){
 if(!origin||new URL(request.url).origin!==origin)return null;
 // Netlify's official SDK is preferred for its platform-authenticated context.
 // The verified-email lookup fallback addresses runtimes where its cookie
 // context isn't populated. Both routes validate the actual live Identity user.
 try{const u=normalize(await getUser());if(u)return u}catch{}
 for(const key of [COOKIE,'nf_jwt']){
  let token=cookieValue(request,key);try{token=decodeURIComponent(token)}catch{continue}
  const u=await identityUser(origin,token);if(u)return u;
 }
 return null;
}
const headers={'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex'};
const response=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
export async function sessionEndpoint(request){
 const origin=process.env.PUBLIC_ORIGIN;
 if(!origin||new URL(request.url).origin!==origin)return response({error:'Workspace unavailable.'},503);
 if(request.method==='GET')return response({signedIn:!!await verifiedIdentity(request,origin)});
 if(request.method!=='POST'||request.headers.get('origin')!==origin||!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'Invalid request.'},403);
 try{
  const raw=await request.text();if(raw.length>5000)return response({error:'Invalid request.'},400);
  const b=JSON.parse(raw);if(b.action==='logout')return response({ok:true},200,{'set-cookie':COOKIE+'=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax'});
  if(!validEmail(b.email)||typeof b.password!=='string'||!b.password||b.password.length>512)return response({error:'Enter your email and password.'},400);
  // GoTrue's documented password grant endpoint verifies the credentials.
  // Never log the password or token, or accept a target URL from the browser.
  const r=await fetch(origin+'/.netlify/identity/token?grant_type=password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:b.email.trim().toLowerCase(),password:b.password}),redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!r.ok)return response({error:'Check your invited email and password. If you have not activated your account, reopen the invitation.'},401);
  const token=await r.json();const u=await identityUser(origin,token.access_token);
  if(!u||u.email!==b.email.trim().toLowerCase())return response({error:'Your work email is not confirmed. Open your invitation.'},401);
  const age=Math.min(3600,Number(token.expires_in)||3600);
  return response({ok:true},200,{'set-cookie':COOKIE+'='+token.access_token+'; Max-Age='+age+'; Path=/; HttpOnly; Secure; SameSite=Lax'});
 }catch{return response({error:'Sign-in unavailable. Try again.'},503)}
}
