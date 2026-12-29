import {createClient} from '@libsql/client';
import {readFile,readdir} from 'node:fs/promises';
const url=process.env.TURSO_DATABASE_URL,authToken=process.env.TURSO_AUTH_TOKEN;
if(!url||!authToken||!/^libsql:\/\/|^https:\/\//.test(url))throw Error('Use a fresh authorized Turso database and credentials from the environment.');
const client=createClient({url,authToken});
try{
 await client.execute('CREATE TABLE IF NOT EXISTS designops_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
 const done=new Set((await client.execute('SELECT name FROM designops_migrations')).rows.map(r=>r.name));
 for(const name of (await readdir(new URL('../drizzle/',import.meta.url))).filter(x=>/^\d+_\w+\.sql$/.test(x)).sort()){
  if(done.has(name))continue;
  const sql=await readFile(new URL('../drizzle/'+name,import.meta.url),'utf8');
  const xs=sql.split('--> statement-breakpoint').map(x=>x.trim()).filter(Boolean).map(sql=>({sql,args:[]}));
  xs.push({sql:'INSERT INTO designops_migrations(name,applied_at) VALUES(?,?)',args:[name,new Date().toISOString()]});
  await client.batch(xs,'write');console.log('Applied '+name);
 }
}finally{client.close()}
