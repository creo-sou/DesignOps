import core from '../../worker/core.js';
import {getIdentityConfig,admin} from '@netlify/identity';
import {equal} from '../../vercel/auth.js';
const hdr={'cache-control':'no-store, private','x-robots-tag':'noindex','x-content-type-options':'nosniff'};
const response=(data,status=200)=>Response.json(data,{status,headers:hdr});
const validSecret=s=>typeof s==='string'&&s.length>=32;
const allowRead=new Set(['designops_assistant_inbox','designops_record_alert_receipts','designops_release_status','designops_checkin_status']);
const allowWrite=new Set(['designops_assign_brief']);
const norm=s=>String(s||'').trim().toLowerCase();
function argsOk(tool,args){
 if(!args||typeof args!=='object'||Array.isArray(args))return false;
 const keys=Object.keys(args);
 if(tool==='designops_assistant_inbox')return keys.every(k=>k==='allAlerts')&&(args.allAlerts===undefined||typeof args.allAlerts==='boolean');
 if(tool==='designops_record_alert_receipts')return keys.length===1&&Array.isArray(args.keys)&&args.keys.length<=100&&args.keys.every(k=>typeof k==='string'&&k.length<=250);
 if(tool==='designops_assign_brief')return ['requestId','revision','designerId'].every(k=>Object.hasOwn(args,k))&&keys.every(k=>['requestId','revision','designerId','agreedDue','accept'].includes(k))&&typeof args.requestId==='string'&&args.requestId.length<=64&&typeof args.designerId==='string'&&args.designerId.length<=100&&Number.isInteger(args.revision)&&args.revision>=0&&(args.agreedDue===undefined||/^\d{4}-\d{2}-\d{2}$/.test(args.agreedDue))&&(args.accept===undefined||typeof args.accept==='boolean')&&(args.accept!==true||typeof args.agreedDue==='string');
 return keys.length===0;
}
// Only exact role- and token-scoped tools; no arbitrary SQL or service routing.
export async function leadAssistant(request,env,context={},secrets={}){
 if(!env?.DB||!env.OWNER_EMAIL||!validSecret(secrets.read)||!validSecret(secrets.write)||equal(secrets.read,secrets.write))return response({error:'Assistant not configured.'},503);
 let u;try{u=new URL(request.url)}catch{return response({error:'Access denied.'},403)}
 if(u.origin!==env.PUBLIC_ORIGIN||u.pathname!=='/api/lead-assistant'||request.method!=='POST'||request.headers.get('origin')!==env.PUBLIC_ORIGIN||request.headers.get('cookie')||request.headers.get('x-designops-action')!=='1'||!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'Access denied.'},403);
 const bearer=request.headers.get('authorization')||'',read=equal(bearer,'Bearer '+secrets.read),write=equal(bearer,'Bearer '+secrets.write);
 if(!read&&!write)return response({error:'Access denied.'},403);
 try{
  const raw=await request.text();if(raw.length>16000)return response({error:'Request too large.'},413);
  const data=JSON.parse(raw);if(!data||Object.keys(data).some(k=>!['tool','args'].includes(k))||!argsOk(data.tool,data.args??{})||!(read&&allowRead.has(data.tool)||write&&allowWrite.has(data.tool)))return response({error:'Tool not allowed.'},403);
  const m=await env.DB.prepare("SELECT email,user_id,active FROM members WHERE role='lead'").bind().first();
  if(m&&(!m.active||norm(m.email)!==norm(env.OWNER_EMAIL)))return response({error:'Lead account does not match the authorized workspace.'},403);
  const setupRequired=!m?.user_id;
  if(data.tool==='designops_release_status'){
   const c=await env.DB.prepare("SELECT count(*) FILTER(WHERE role='designer' AND active=1) designers,count(*) FILTER(WHERE role='designer' AND active=1 AND user_id IS NOT NULL) joined_designers FROM members").bind().first();
   const r=await env.DB.prepare("SELECT count(*) total FROM requests").bind().first();
   // Check the capability without displaying the endpoint, token or identity.
   const identity=getIdentityConfig();let identityOperatorAvailable=false;
   if(identity?.url&&identity?.token)try{await admin.listUsers({page:1,perPage:1});identityOperatorAvailable=true}catch{}
   return response({ok:true,setupRequired,activeDesigners:Number(c?.designers||0),joinedDesigners:Number(c?.joined_designers||0),requests:Number(r?.total||0),requesterDomainConfigured:!!env.REQUESTER_DOMAIN,identityOperatorAvailable,slackConfigured:env.SLACK_DM_ENABLED==='true',slackInteractive:env.SLACK_INTERACTIVITY_ENABLED==='true'});
  }
  if(data.tool==='designops_checkin_status'){
   const daily=await env.DB.prepare('SELECT work_date,ran_at,eligible,new_alerts FROM daily_checkin_runs ORDER BY work_date DESC LIMIT 1').bind().first();
   return response({ok:true,setupRequired,lastRun:daily??null,slackConfigured:env.SLACK_DM_ENABLED==='true'});
  }
  // Generate the internal trusted service request after server-side verification.
  // The inbound request's identity and service headers are never forwarded.
  return core.fetch(new Request(env.PUBLIC_ORIGIN+'/api/service/lead-assistant',{method:'POST',headers:{origin:env.PUBLIC_ORIGIN,'x-designops-action':'1','x-designops-service':'lead-assistant-v1','content-type':'application/json'},body:JSON.stringify({tool:data.tool,args:data.args??{}})}),env,context);
 }catch{return response({error:'Assistant service unavailable.'},503)}
}
