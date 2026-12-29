import {createHmac,randomUUID} from 'node:crypto';
import {validEmail} from '../../vercel/auth.js';
import {sendIdentityInvite} from './brief-access.js';
import {verifiedIdentity} from './identity.js';
const hdr={'cache-control':'no-store, private','x-robots-tag':'noindex','x-content-type-options':'nosniff'};
const response=(data,status=200)=>Response.json(data,{status,headers:hdr});
const generic={ok:true,message:'Invitation requested. If the designer already has an account, ask them to sign in or reset their password.'};
export async function designerInvite(request,env,{identity=verifiedIdentity,invite=sendIdentityInvite,now=()=>new Date()}={}){
 if(!env?.DB||!env.OWNER_EMAIL||!env.SESSION_SECRET)return response({error:'Invitation service unavailable.'},503);
 const u=new URL(request.url);
 if(u.origin!==env.PUBLIC_ORIGIN||u.pathname!=='/api/designer-invite'||request.method!=='POST'||request.headers.get('origin')!==env.PUBLIC_ORIGIN||request.headers.get('x-designops-action')!=='1'||!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'Invalid request.'},403);
 try{
  const who=await identity(request,env.PUBLIC_ORIGIN);
  if(!who||who.email!==env.OWNER_EMAIL.toLowerCase())return response({error:'Lead authorization required.'},403);
  const lead=await env.DB.prepare("SELECT id FROM members WHERE role='lead' AND active=1 AND email=? AND user_id=?").bind(who.email,'netlify:'+who.sub).first();
  if(!lead)return response({error:'Lead authorization required.'},403);
  const raw=await request.text();if(raw.length>1000)return response({error:'Invalid request.'},400);
  const b=JSON.parse(raw);if(!b||typeof b.id!=='string'||b.id.length>100||Object.keys(b).some(k=>k!=='id'))return response({error:'Invalid designer.'},400);
  const person=await env.DB.prepare("SELECT email,user_id FROM members WHERE role='designer' AND active=1 AND id=?").bind(b.id).first();
  if(!person||!validEmail(person.email))return response({error:'Designer not found or inactive.'},404);
  if(person.user_id)return response({ok:true,message:'Designer already has an active account. They can sign in or reset their password.'});
  const key=createHmac('sha256',env.SESSION_SECRET).update(person.email).digest('hex'),stamp=now(),half=new Date(stamp.getTime()-30*60000).toISOString(),day=new Date(stamp.getTime()-86400000).toISOString();
  const results=await env.DB.batch([env.DB.prepare('SELECT id FROM brief_invite_lock WHERE id=1 FOR UPDATE').bind(),env.DB.prepare('INSERT INTO brief_invite_attempts(id,email_key,attempted_at) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM brief_invite_attempts WHERE email_key=? AND attempted_at>=?) AND (SELECT count(*) FROM brief_invite_attempts WHERE attempted_at>=?)<60').bind(randomUUID(),key,stamp.toISOString(),key,half,day)]);
  if(Number(results[1]?.meta?.changes||0)===0)return response(generic,202);
  await invite(person.email,env.PUBLIC_ORIGIN);return response(generic,202);
 }catch{return response({error:'Invitation unavailable. Ask the deployment administrator to check Identity setup.'},503)}
}
