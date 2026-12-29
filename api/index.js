import {createClient} from '@libsql/client/web';
import {database} from '../vercel/db.js';
import {createHandler} from '../vercel/handler.js';
let client;
export default {async fetch(request){
  try{
    // Never accept a database endpoint or credential from incoming requests.
    const url=process.env.TURSO_DATABASE_URL,token=process.env.TURSO_AUTH_TOKEN;
    if(!url||!token||!/^libsql:\/\/|^https:\/\//.test(url))return new Response('Workspace database setup is incomplete.',{status:503,headers:{'cache-control':'no-store','x-robots-tag':'noindex'}});
    client??=createClient({url,authToken:token});
    // Only map required environment fields; optional Slack service credentials
    // cannot become active accidentally on the independently deployed pilot.
    const e=process.env,env={DB:database(client),PUBLIC_ORIGIN:e.PUBLIC_ORIGIN,OWNER_EMAIL:e.OWNER_EMAIL,BRIEF_TOKEN:e.BRIEF_TOKEN,BOOTSTRAP_TOKEN:e.BOOTSTRAP_TOKEN,REQUESTER_EMAILS:e.REQUESTER_EMAILS,SESSION_SECRET:e.SESSION_SECRET,CRON_SECRET:e.CRON_SECRET,GOOGLE_CLIENT_ID:e.GOOGLE_CLIENT_ID,GOOGLE_CLIENT_SECRET:e.GOOGLE_CLIENT_SECRET};
    return await createHandler(env)(request);
  }catch{return new Response('Workspace unavailable.',{status:503,headers:{'cache-control':'no-store','x-robots-tag':'noindex'}})}
}};
