
import fs from "node:fs";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/core.js";
const db=new DatabaseSync(":memory:");db.exec(fs.readFileSync(new URL("../drizzle/0000_initial.sql",import.meta.url),"utf8"));db.exec(fs.readFileSync(new URL("../drizzle/0001_checkins.sql",import.meta.url),"utf8"));
db.exec(fs.readFileSync(new URL("../drizzle/0002_assistant.sql",import.meta.url),"utf8"));
let DB={prepare(sql){return {bind(...params){return {sql,params,async first(){return db.prepare(sql).get(...params)||null},async all(){return{results:db.prepare(sql).all(...params)}},async run(){const x=db.prepare(sql).run(...params);return{meta:{changes:Number(x.changes)}}}}}}},async batch(xs){db.exec("BEGIN");try{let results=[];for(const x of xs){results.push(await x.run())}db.exec("COMMIT");return results}catch(e){db.exec("ROLLBACK");throw e}}};
if(process.env.DESIGNOPS_TEST_DB==='libsql'){
 const {createClient}=await import('@libsql/client'); const {database}=await import('../vercel/db.js');
 const client=createClient({url:'file::memory:'});
 for(const name of ['0000_initial.sql','0001_checkins.sql','0002_assistant.sql'])await client.executeMultiple(fs.readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));
 DB=database(client);
 process.on('exit',()=>client.close());
}
if(process.env.DESIGNOPS_TEST_DB==='postgres'){
 const {PGlite}=await import('@electric-sql/pglite'); const {postgresDatabase}=await import('../netlify/lib/postgres.js');
 const pg=new PGlite(); await pg.exec(fs.readFileSync(new URL('../netlify/database/migrations/0001_designops.sql',import.meta.url),'utf8'));
 DB=postgresDatabase({query:async(s,a)=>{try{return await pg.query(s,a)}catch(e){console.error("PG test:",s,e.message);throw e}},transaction:f=>pg.transaction(t=>f(async(s,a)=>{try{return await t.query(s,a)}catch(e){console.error("PG batch test:",s,e.message);throw e}}))});
}
const env={DB,OWNER_EMAIL:"lead@example.com",BOOTSTRAP_TOKEN:"test-secret-setup",BRIEF_TOKEN:"test-secret-brief"};const ctx={waitUntil(){}};
const origin="https://pilot.example";
const lead={id:"lead-user",email:"lead@example.com"};
const da={id:"designer-a-user",email:"designer.a@example.com"};
const dbUser={id:"designer-b-user",email:"designer.b@example.com"};
const stranger={id:"stranger",email:"stranger@example.com"};
async function req(path,{who=null,body,method,expect,extra={}}={}){const h={"x-designops-action":"1",origin,...extra};if(who){h["oai-authenticated-user-id"]=who.id;h["oai-authenticated-user-email"]=who.email}if(body!==undefined)h["content-type"]="application/json";const r=await worker.fetch(new Request(origin+path,{method:method||(body!==undefined?"POST":"GET"),headers:h,body:body===undefined?undefined:JSON.stringify(body)}),env,ctx);const text=await r.text();if(expect!==undefined&&r.status!==expect){console.error(path,r.status,text.slice(0,800));throw Error("Unexpected HTTP status expected "+expect)};let parsed;try{parsed=JSON.parse(text)}catch{parsed=text}return{r,data:parsed,text}}
async function st(who){return(await req("/api/state",{who,expect:200})).data}
async function action(who,id,act,payload={},expect=200,rev){let s=await st(who);let x=s.requests.find(r=>r.id===id);return req("/api/request",{who,body:{id,rev:rev??x?.rev,action:act,payload},expect})}
assert.match((await req("/lead",{expect:200})).text,/Sign in with work email/);
assert.match((await req("/designer",{expect:200})).text,/Designer sign-in/);
await req("/api/state",{expect:401});await req("/api/state",{who:stranger,expect:401});
await req("/brief/invalid",{expect:404});
const form=await req("/brief/test-secret-brief",{expect:200});assert.match(form.text,/Submit a design brief/);assert.doesNotMatch(form.text,/Team & invitations/);
const initial=await st(lead);assert.equal(initial.role,"lead");assert.equal(initial.requests.length,0);assert.equal(initial.briefLink,origin+"/brief/test-secret-brief");
assert.match((await req("/lead",{who:lead,expect:200})).text,/Design lead workspace/);
await req("/designer",{who:lead,expect:403});await req("/api/setup",{who:stranger,body:{code:"test-secret-setup"},expect:409});
for(const [email,name] of [[da.email,"Designer A"],[dbUser.email,"Designer B"]]){
 await req("/api/member",{who:lead,body:{action:"add",email,name,skill:"Design",capacity:24},expect:200});
}
const list=(await st(lead)).designers;const a=list.find(x=>x.email===da.email).id,b=list.find(x=>x.email===dbUser.email).id;
assert.equal((await st(da)).role,"designer");assert.equal((await st(dbUser)).role,"designer");assert.equal((await st(da)).designers.length,1);
await req("/lead",{who:da,expect:403});await req("/designer",{who:stranger,expect:403});await req("/api/member",{who:da,body:{action:"add",email:"evil@example.com",name:"Evil",capacity:24},expect:403});await req("/api/state",{who:{id:"duplicate-user",email:da.email},expect:401});
const requested=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
const brief={submissionId:crypto.randomUUID(),title:"Test campaign",email:"requester@example.com",requester:"Requester",brand:"Dojah",dept:"Marketing",category:"Core / strategic",objective:"Test workflow",audience:"LinkedIn",requested,approver:"Stakeholder",deliverables:[{type:"Social graphics",qty:3,spec:"1080 px"}],token:"test-secret-brief"};
await req("/api/submit",{body:{...brief,token:"invalid"},expect:404});
await req("/api/submit",{body:brief,expect:403,extra:{origin:"https://other-origin.example"}});
const submitted=(await req("/api/submit",{body:brief,expect:201})).data;const id=submitted.id;
const dedup=(await req("/api/submit",{body:brief,expect:201})).data;assert.equal(dedup.id,id);assert.equal(dedup.duplicate,true);
assert.equal((await st(lead)).requests.length,1);assert.equal((await st(da)).requests.length,0);assert.equal((await st(dbUser)).requests.length,0);
await req("/api/request",{who:da,body:{id,rev:0,action:"start"},expect:404});
await action(lead,id,"manage",{assignee:a,priority:"P1",due:requested,effort:3});await action(lead,id,"accept");
assert.equal((await st(da)).requests.length,1);assert.equal((await st(dbUser)).requests.length,0);
await action(da,id,"manage",{assignee:b,due:requested,priority:"P2",effort:2},403);
await action(da,id,"start");let project=(await st(da)).requests[0];await action(da,id,"ready",{id:project.deliverables[0].id,done:true});
await action(da,id,"review",{url:"https://example.com/design"});await action(lead,id,"stakeholder");
await action(da,id,"approve",{reason:"forged"},403);await action(lead,id,"approve",{reason:"Approved by test stakeholder"});
await action(da,id,"deliver",{url:"https://example.com/asset"});
project=(await st(lead)).requests[0];assert.equal(project.status,"Delivered");assert.equal(project.deliverables[0].done,true);assert.equal(project.firstPass,true);
assert.ok(project.delivered);assert.equal(project.finalLink,"https://example.com/asset");
await action(lead,id,"outcome",{rating:5,metric:"Clicks",actual:"10",source:"https://example.com/report"});await action(lead,id,"close");assert.equal((await st(lead)).requests[0].status,"Closed");
const next=(await req("/api/submit",{body:{...brief,submissionId:crypto.randomUUID(),title:"Open project"},expect:201})).data;await action(lead,next.id,"manage",{assignee:a,priority:"P2",due:requested,effort:2});await action(lead,next.id,"accept");
await req("/api/member",{who:lead,body:{action:"remove",id:a},expect:400});await req("/api/member",{who:lead,body:{action:"remove",id:a,replacement:b},expect:200});
await req("/api/state",{who:da,expect:401});const after=await st(lead);assert.equal(after.requests.find(x=>x.id===id).assignee,a);assert.equal(after.requests.find(x=>x.id===next.id).assignee,b);assert.match(after.requests.find(x=>x.id===next.id).events.at(-1).message,/Reassigned/);
assert.equal((await st(dbUser)).requests.length,1);
await req("/api/member",{who:lead,body:{action:"restore",id:a},expect:200});assert.equal((await st(da)).requests.length,1);
await req("/api/member",{who:lead,body:{action:"rotate_brief"},expect:200});await req("/brief/test-secret-brief",{expect:404});const newLink=(await st(lead)).briefLink;assert.notEqual(newLink,origin+"/brief/test-secret-brief");await req(new URL(newLink).pathname,{expect:200});
await req("/api/request",{who:lead,body:{id:next.id,rev:0,action:"cancel",payload:{reason:"Outdated"}},expect:409});
const practice=(await req("/api/submit",{body:{...brief,token:new URL(newLink).pathname.slice(7),submissionId:crypto.randomUUID(),title:"Practice brief",test:true},expect:201})).data;assert.equal((await st(lead)).requests.find(x=>x.id===practice.id).test,true);await action(lead,practice.id,"archive_test");assert.equal((await st(lead)).requests.find(x=>x.id===practice.id).archivedTest,true);await action(lead,id,"archive_test",{},403);assert.ok((await st(lead)).notifications.length>=8);
const designerHTML=(await req("/designer",{who:dbUser,expect:200})).text;assert.doesNotMatch(designerHTML,/lead-user|requester@example.com|test-secret-brief/);
console.log("PASS: identity bootstrap, exact-email binding, portal separation, outsider denial, secret brief link, duplicate submissions, cross-origin denial, assignment isolation, review permissions, delivery, outcome, safe offboarding, restoration, rotation, notification history, stale-write protection.");


assert.ok((await st(dbUser)).alerts.some(x=>x.kind==="assignment"&&x.request===next.id));
await req("/designer/checkin",{who:lead,expect:403});
assert.match((await req("/designer/checkin",{who:dbUser,expect:200})).text,/Quick designer check-in/);
await req("/api/checkin",{who:lead,body:{request:next.id,date:(await st(lead)).checkinDate,stage:"working"},expect:403});
await req("/api/checkin",{who:da,body:{request:next.id,date:(await st(lead)).checkinDate,stage:"working"},expect:404});
const serviceHeader={"x-designops-service":"daily-checkins-v1"};
await req("/api/service/daily-checkins",{who:lead,body:{probe:true},extra:serviceHeader,expect:403});
await req("/api/service/daily-checkins",{body:{probe:true},expect:403});
const probe=(await req("/api/service/daily-checkins",{body:{probe:true},extra:serviceHeader,expect:200})).data;assert.equal(probe.probe,true);
const RealDate=Date;let fixed=new RealDate();fixed.setUTCHours(15,20,0,0);globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[fixed.getTime()]))}static now(){return fixed.getTime()}};
const workDate=(await st(lead)).checkinDate;
env.SLACK_DM_ENABLED="true";env.SLACK_BOT_TOKEN="local-test-not-a-real-token";env.SLACK_TEAM_ID="T_TEST";env.SLACK_INTERACTIVITY_ENABLED="true";env.SLACK_SIGNING_SECRET="local-test-signature";
let posts=[];const realFetch=globalThis.fetch;
globalThis.fetch=async (url,opts)=>{const p=String(url);assert.match(p,/^https:\/\/slack\.com\/api\//);if(p.endsWith("/auth.test"))return Response.json({ok:true,team_id:"T_TEST"});if(p.endsWith("/users.lookupByEmail")){const e=new URLSearchParams(opts.body).get("email");return Response.json({ok:true,user:{id:e===dbUser.email?"U_B":"U_A",team_id:"T_TEST",deleted:false}})}if(p.endsWith("/conversations.open"))return Response.json({ok:true,channel:{id:"D_TEST"}});if(p.endsWith("/chat.postMessage")){posts.push(JSON.parse(opts.body));return Response.json({ok:true,ts:"1.1",channel:"D_TEST"})}throw Error("Unexpected external call")};
const firstRun=(await req("/api/service/daily-checkins",{body:{},extra:serviceHeader,expect:200})).data;assert.equal(firstRun.newAlerts,1);assert.ok(posts.some(x=>x.text.includes("4 p.m.")));
let sCheck=await st(lead);let ch=sCheck.checkins.find(c=>c.request===next.id&&c.date===workDate);assert.equal(ch.expected,true);assert.equal(ch.response,null);
const secondRun=(await req("/api/service/daily-checkins",{body:{},extra:serviceHeader,expect:200})).data;assert.equal(secondRun.newAlerts,0);assert.equal(posts.filter(x=>x.text.includes("4 p.m.")).length,1);
const daily=posts.find(x=>x.text.includes("4 p.m."));const buttons=daily.blocks.filter(x=>x.type==="actions").flatMap(x=>x.elements);
assert.ok(buttons.some(x=>x.text.text==="On it"));assert.ok(buttons.some(x=>x.text.text==="Done with design"));
const sign=async data=>{const raw=new URLSearchParams({payload:JSON.stringify(data)}).toString(),ts=String(Math.floor(Date.now()/1000)),k=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.SLACK_SIGNING_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]),mac=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode("v0:"+ts+":"+raw)),sig="v0="+[...new Uint8Array(mac)].map(b=>b.toString(16).padStart(2,"0")).join("");return {raw,ts,sig}};
async function interact(data,expect=200,invalid=false){let {raw,ts,sig}=await sign(data);const r=await worker.fetch(new Request(origin+"/api/slack/actions",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded","x-slack-request-timestamp":ts,"x-slack-signature":invalid?"v0="+"0".repeat(64):sig},body:raw}),env,ctx);assert.equal(r.status,expect);return await r.json()}
let working=buttons.find(x=>x.text.text==="On it");
const payload={type:"block_actions",team:{id:"T_TEST"},user:{id:"U_B"},trigger_id:"test-action-1",actions:[working]};
await interact(payload,401,true);await interact({...payload,user:{id:"U_UNKNOWN"}},403);await interact({...payload,team:{id:"T_WRONG"}},403);
assert.match((await interact(payload)).text,/Recorded: On it/);
assert.match((await interact(payload)).text,/already been recorded/);
sCheck=await st(lead);ch=sCheck.checkins.find(c=>c.request===next.id&&c.date===workDate);assert.equal(ch.response,"working");assert.equal(sCheck.requests.find(x=>x.id===next.id).status,"In progress");
let ready=buttons.find(x=>x.text.text==="Done with design");assert.match((await interact({...payload,trigger_id:"test-action-2",actions:[ready]})).text,/Recorded: Done with design/);
assert.equal((await st(lead)).requests.find(x=>x.id===next.id).status,"In progress");
await req("/api/checkin",{who:dbUser,body:{request:next.id,date:workDate,stage:"ready",evidence:"https://example.com/review"},expect:200});assert.equal((await st(lead)).requests.find(x=>x.id===next.id).status,"Internal review");
assert.equal((await st(lead)).checkins.find(c=>c.request===next.id&&c.date===workDate).response,"ready");
// The lead-only dashboard surfaces non-secret settings, and the configured channel only receives minimal brief IDs.
env.SLACK_NOTIFY_CHANNEL_ID="C_TEST";
assert.equal((await st(lead)).slackIntegration.briefs,true);
assert.equal((await st(dbUser)).slackIntegration,undefined);
assert.ok(!JSON.stringify(await st(lead)).includes(env.SLACK_BOT_TOKEN));
assert.match((await req("/lead",{who:lead,expect:200})).text,/Slack integration/);
let pending=[];ctx.waitUntil=p=>pending.push(p);
const briefForSlack={...brief,token:new URL(newLink).pathname.slice(7),submissionId:crypto.randomUUID(),title:"PRIVATE TITLE FOR TEST"};
const notify=(await req("/api/submit",{body:briefForSlack,expect:201})).data;await Promise.all(pending);
assert.ok(posts.some(p=>p.channel==="C_TEST"&&p.text.includes(notify.id)&&!p.text.includes(briefForSlack.title)));
let matching=posts.length;await req("/api/submit",{body:briefForSlack,expect:201});await Promise.all(pending);assert.equal(posts.length,matching);
const originalMock=globalThis.fetch;globalThis.fetch=async(url,opts)=>String(url).endsWith("/auth.test")?Response.json({ok:true,team_id:"T_WRONG"}):originalMock(url,opts);
await req("/api/submit",{body:{...briefForSlack,submissionId:crypto.randomUUID()},expect:201});await Promise.all(pending);assert.equal(posts.length,matching);
delete env.SLACK_DM_ENABLED;delete env.SLACK_NOTIFY_CHANNEL_ID;globalThis.fetch=realFetch;globalThis.Date=RealDate;
console.log("PASS: assignment alerts, role-scoped quick check-ins, protected scheduled writer, daily dedupe, native Slack payload, signed callbacks, outsider rejection, replay protection, recorded stages and evidence-based review.");


const svc={"x-designops-service":"lead-assistant-v1"};
const getInbox=async(allAlerts=false)=>(await req("/api/service/lead-assistant",{body:{tool:"designops_assistant_inbox",args:{allAlerts}},extra:svc,expect:200})).data;
await req("/api/service/lead-assistant",{body:{tool:"designops_assistant_inbox"},expect:403});
await req("/api/service/lead-assistant",{who:dbUser,body:{tool:"designops_assistant_inbox"},extra:svc,expect:403});
const mcp=async(who,name,args={})=>(await req("/mcp",{who,body:{jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}},expect:200})).data.result;
assert.equal((await mcp(dbUser,"designops_assistant_inbox")).isError,true);assert.equal((await mcp(stranger,"designops_assistant_inbox")).isError,true);
const newBrief=(await req("/api/submit",{body:{...brief,token:new URL(newLink).pathname.slice(7),submissionId:crypto.randomUUID(),title:"New assistant test"},expect:201})).data;
let inbox=await getInbox();assert.ok(inbox.alerts.find(x=>x.requestId===newBrief.id&&x.kind==="unassigned"));assert.ok(inbox.designers.find(x=>x.id===a));assert.ok(!JSON.stringify(inbox).includes("requester@example.com"));
const alert=inbox.alerts.find(x=>x.requestId===newBrief.id);
assert.equal((await mcp(lead,"designops_assistant_inbox")).isError,undefined);
await req("/api/service/lead-assistant",{body:{tool:"designops_record_alert_receipts",args:{keys:[alert.key]}},extra:svc,expect:200});
assert.ok(!(await getInbox()).alerts.find(x=>x.key===alert.key));assert.ok((await getInbox(true)).alerts.find(x=>x.key===alert.key));
assert.equal((await mcp(da,"designops_assign_brief",{requestId:newBrief.id,revision:0,designerId:a})).isError,true);
await req("/api/service/lead-assistant",{body:{tool:"designops_assign_brief",args:{requestId:newBrief.id,revision:9,designerId:a}},extra:svc,expect:409});
const assigned=await req("/api/service/lead-assistant",{body:{tool:"designops_assign_brief",args:{requestId:newBrief.id,revision:0,designerId:a,agreedDue:requested,accept:true}},extra:svc,expect:200});
assert.equal(assigned.data.accepted,true);assert.equal((await st(da)).requests.find(x=>x.id===newBrief.id).status,"Queued");
await req("/api/service/lead-assistant",{body:{tool:"designops_assign_brief",args:{requestId:newBrief.id,revision:2,designerId:b}},extra:svc,expect:409});
assert.ok((await st(lead)).requests.find(x=>x.id===newBrief.id).events.some(x=>x.actor.includes("via Eliora")));
console.log("PASS: private assistant access, lead-only MCP, minimal inbox, receipt deduplication, explicit assignment and acceptance, stale write and reassignment rejection.");
const lateDate=(await st(lead)).checkinDate;
const expectedAt=new Date(Date.now()-3*3600000).toISOString();
await DB.prepare("INSERT INTO designer_checkins(id,request_id,member_id,work_date,expected,expected_at,created_at) VALUES(?,?,?,?,1,?,?)").bind(crypto.randomUUID(),newBrief.id,a,lateDate,expectedAt,expectedAt).run();
let late=(await getInbox()).alerts.find(x=>x.requestId===newBrief.id&&x.kind==="missed_checkin");assert.ok(late);
await req("/api/checkin",{who:da,body:{request:newBrief.id,date:lateDate,stage:"working"},expect:200});
assert.ok(!(await getInbox()).alerts.find(x=>x.key===late.key));
console.log("PASS: missed check-in after two-hour grace and resolution on response.");
