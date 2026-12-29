import {getConnectionString} from '@netlify/database';
import {getUser} from '@netlify/identity';
import pg from 'pg';
import {postgresDatabase} from './postgres.js';
import {createHandler} from '../../vercel/handler.js';
let pool;
function environment(){
 const e=process.env;
 if(!e.PUBLIC_ORIGIN||!e.OWNER_EMAIL||!e.CRON_SECRET||!e.BRIEF_TOKEN||!e.BOOTSTRAP_TOKEN||!e.SESSION_SECRET)return null;
 pool??=new pg.Pool({connectionString:getConnectionString(),max:4,connectionTimeoutMillis:8000,idleTimeoutMillis:5000});
 const DB=postgresDatabase({query:(s,a)=>pool.query(s,a),transaction:async f=>{const c=await pool.connect();try{await c.query('BEGIN');const out=await f((s,a)=>c.query(s,a));await c.query('COMMIT');return out}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}});
 return {DB,PUBLIC_ORIGIN:e.PUBLIC_ORIGIN,OWNER_EMAIL:e.OWNER_EMAIL,REQUESTER_EMAILS:e.REQUESTER_EMAILS,BRIEF_TOKEN:e.BRIEF_TOKEN,BOOTSTRAP_TOKEN:e.BOOTSTRAP_TOKEN,SESSION_SECRET:e.SESSION_SECRET,CRON_SECRET:e.CRON_SECRET};
}
const unavailable=()=>new Response('Workspace setup is incomplete.',{status:503,headers:{'cache-control':'no-store','x-robots-tag':'noindex','content-type':'text/plain; charset=utf-8'}});
export async function netlifyApplication(request){
 try{
  const env=environment();if(!env)return unavailable();
  return await createHandler(env,{provider:'netlify',resolveIdentity:async()=>{
   const user=await getUser();
   // Only verified Identity accounts are accepted. If the authoritative
   // identity service is unavailable, verified-email data is absent: fail closed.
   if(!user?.confirmedAt||!user.id||!user.email)return null;
   return {sub:user.id,email:user.email,name:user.name||''};
  }})(request);
 }catch{return unavailable()}
}
