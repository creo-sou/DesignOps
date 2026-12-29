/* Exercise actual delivered HTML, DOM handlers and API calls against an isolated
   PostgreSQL database. No real workspace records, emails or Slack credentials. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
import {PGlite} from '@electric-sql/pglite';
import {postgresDatabase} from '../netlify/lib/postgres.js';
import {createHandler} from '../vercel/handler.js';
import {designerInvite} from '../netlify/lib/designer-invite.js';
import {random} from '../vercel/auth.js';
const pg=new PGlite();
for(const name of ['0001_designops.sql','0002_brief_invites.sql'])await pg.exec(fs.readFileSync(new URL('../netlify/database/migrations/'+name,import.meta.url),'utf8'));
const DB=postgresDatabase({query:(s,a)=>pg.query(s,a),transaction:f=>pg.transaction(t=>f((s,a)=>t.query(s,a)))});
const origin='https://pilot.example',env={DB,IDENTITY_MODE:'netlify',PUBLIC_ORIGIN:origin,OWNER_EMAIL:'lead@dojah.io',REQUESTER_DOMAIN:'dojah.io',SESSION_SECRET:random(),BRIEF_TOKEN:random(),BOOTSTRAP_TOKEN:random(),CRON_SECRET:random()};
const lead={sub:'lead-ui',email:env.OWNER_EMAIL,name:'Lead'},designer={sub:'designer-ui',email:'designer@dojah.io',name:'Designer'},requester={sub:'requester-ui',email:'requester@dojah.io',name:'Requester'},other={sub:'other-ui',email:'other@dojah.io',name:'Other'};
const windows=[],errors=[],invitations=[];
const app=who=>createHandler(env,{provider:'netlify',resolveIdentity:async()=>who});
async function request(who,path,body){return app(who)(new Request(origin+path,body?{method:'POST',headers:{origin,'x-designops-action':'1','content-type':'application/json'},body:JSON.stringify(body)}:{}))}
const state=async who=>(await request(who,'/api/state')).json();
async function until(fn,label){for(let i=0;i<120;i++){if(await fn())return;await new Promise(r=>setTimeout(r,15))}throw Error('Timed out: '+label)}
async function mount(who,path){
 const r=await request(who,path);assert.equal(r.status,200,path);
 const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!String(e.message).includes('navigation'))errors.push(e.message)});
 const dom=new JSDOM(await r.text(),{url:origin+path,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
   Object.defineProperty(w,'crypto',{value:globalThis.crypto});w.scrollTo=()=>{};w.open=()=>{};Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async()=>{}}});
   w.URL.createObjectURL=()=> 'blob://audit';w.URL.revokeObjectURL=()=>{};
   w.fetch=async(input,init={})=>{const h=new Headers(init.headers||{});if(init.method&&init.method!=='GET')h.set('origin',origin);const req=new Request(new URL(input,origin),{method:init.method||'GET',headers:h,...(init.body!==undefined?{body:init.body}:{})});
    if(new URL(req.url).pathname==='/api/designer-invite')return designerInvite(req,env,{identity:async()=>who,invite:async email=>invitations.push(email)});
    return app(who)(req);
   };
 }});
 windows.push(dom.window);return dom.window;
}
const $=(w,s)=>{const n=w.document.querySelector(s);assert.ok(n,s);return n};
const click=(w,s)=>$(w,s).click();
const submit=(w,s)=>$(w,s).dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
const val=(w,s,v)=>{$(w,s).value=v};
const status=async id=>(await state(lead)).requests.find(x=>x.id===id)?.status;
try{
 const L=await mount(lead,'/lead');await until(()=>L.document.querySelector('[data-nav="team"]'),'lead dashboard ready');click(L,'[data-nav="team"]');
 assert.match(L.document.querySelector('#main').textContent,/request their private account activation email/);assert.doesNotMatch(L.document.querySelector('#main').textContent,/Site’s native Share/);
 click(L,'#addDesigner');val(L,'#personName','Designer');val(L,'#personEmail',designer.email);val(L,'#personSkill','Brand');click(L,'#modalConfirm');
 await until(()=>L.document.querySelector('[data-invite]')&&L.document.querySelector('#modal').hidden,'designer added through UI');
 click(L,'[data-invite]');assert.match(L.document.querySelector('#modalbox').textContent,/designer@dojah.io/);click(L,'#modalConfirm');await until(()=>invitations.length===1&&L.document.querySelector('#modal').hidden,'designer invitation');
 const person=(await state(lead)).designers[0];
 const addedOther=await(await request(lead,'/api/member',{action:'add',email:other.email,name:'Other',skill:'Motion',capacity:20})).json();
 assert.ok(addedOther.id);await state(other);await state(designer);
 click(L,'[data-nav="integrations"]');assert.match(L.document.querySelector('#main').textContent,/Slack integration/);assert.match(L.document.querySelector('#main').textContent,/Not connected/);
 const R=await mount(requester,'/brief/'+env.BRIEF_TOKEN);
 assert.equal($(R,'#email').value,requester.email);assert.equal($(R,'#email').readOnly,true);
 val(R,'#title','UI audit campaign');val(R,'#objective','Validate complete design process');val(R,'#audience','Internal');val(R,'#approver','Stakeholder');val(R,'[aria-label="Quantity"]','3');val(R,'[aria-label="Specifications"]','1080x1080');
 submit(R,'#briefForm');await until(()=>R.document.querySelector('.receipt-id'),'brief receipt');const id=$(R,'.receipt-id').textContent;assert.match(id,/^DO-/);
 assert.equal((await state(lead)).requests.find(x=>x.id===id).email,requester.email);assert.equal((await state(designer)).requests.length,0);
 click(L,'#refresh');await until(()=>L.document.querySelector('[data-nav="requests"]'),'refresh');
 click(L,'[data-nav="requests"]');await until(()=>L.document.querySelector('[data-open="'+id+'"]'),'lead received brief');click(L,'[data-open="'+id+'"]');
 await until(()=>L.document.querySelector('#manageForm'),'assignment form');val(L,'[name="assignee"]',person.id);val(L,'[name="priority"]','P1');val(L,'[name="effort"]','5');submit(L,'#manageForm');
 await until(async()=>(await state(lead)).requests.find(x=>x.id===id).assignee===person.id&&L.document.querySelector('[data-act="accept"]'),'assignment saved');click(L,'[data-act="accept"]');await until(async()=>await status(id)==='Queued','request accepted');
 const D=await mount(designer,'/designer');await until(()=>D.document.querySelector('[data-open="'+id+'"]'),'designer sees own assigned brief');assert.equal((await state(other)).requests.length,0);assert.equal(D.document.querySelector('[data-nav="team"]'),null);
 click(D,'[data-open="'+id+'"]');click(D,'[data-act="start"]');await until(async()=>await status(id)==='In progress'&&D.document.querySelector('[data-ready]'),'started');
 const Q=await mount(designer,'/designer/checkin');await until(()=>Q.document.querySelector('.update-form'),'check-in form');$(Q,'input[name="stage"][value="working"]').checked=true;val(Q,'textarea[name="note"]','Working on visuals');submit(Q,'.update-form');
 await until(()=>Q.document.querySelector('.pill.good')||Q.document.querySelector('#toast').textContent.includes('Recorded'),'checkin recorded');
 // Quick check-in changed the revision in another window; reload the detail before editing.
 const DR=await mount(designer,'/designer');await until(()=>DR.document.querySelector('[data-open="'+id+'"]'),'fresh designer state');click(DR,'[data-open="'+id+'"]');$(DR,'[data-ready]').checked=true;$(DR,'[data-ready]').dispatchEvent(new DR.Event('change',{bubbles:true}));await until(async()=>(await state(designer)).requests[0].deliverables[0].done&&DR.document.querySelector('[data-act="review"]'),'asset ready');
 click(DR,'[data-act="review"]');val(DR,'#assetLink','https://example.org/design');click(DR,'#modalConfirm');await until(async()=>await status(id)==='Internal review','internal review');
 // Open fresh role windows to mimic independent colleagues across devices.
 const L2=await mount(lead,'/lead');await until(()=>L2.document.querySelector('[data-nav="requests"]'),'lead refresh');click(L2,'[data-nav="requests"]');click(L2,'[data-open="'+id+'"]');click(L2,'[data-act="stakeholder"]');await until(async()=>await status(id)==='Stakeholder review'&&L2.document.querySelector('[data-act="approve"]'),'stakeholder review');
 click(L2,'[data-act="approve"]');val(L2,'#actReason','Approved by stakeholder for audit');click(L2,'#modalConfirm');await until(async()=>await status(id)==='Approved','approval saved');
 const D2=await mount(designer,'/designer');await until(()=>D2.document.querySelector('[data-open="'+id+'"]'),'designer sees approval');click(D2,'[data-open="'+id+'"]');click(D2,'[data-act="deliver"]');val(D2,'#assetLink','https://example.org/assets');click(D2,'#modalConfirm');await until(async()=>await status(id)==='Delivered','delivery saved');
 const L3=await mount(lead,'/lead');await until(()=>L3.document.querySelector('[data-nav="requests"]'),'lead sees completed work');click(L3,'[data-nav="requests"]');click(L3,'[data-open="'+id+'"]');assert.match(L3.document.querySelector('#main').textContent,/Open final assets/);
 val(L3,'#outcomeForm [name="metric"]','Engagement');val(L3,'#outcomeForm [name="actual"]','10');val(L3,'#outcomeForm [name="source"]','https://example.org/evidence');val(L3,'#outcomeForm [name="rating"]','5');submit(L3,'#outcomeForm');await until(async()=>(await state(lead)).requests[0].outcome?.actual==='10'&&L3.document.querySelector('[data-act="close"]'),'outcome saved');
 click(L3,'[data-act="close"]');await until(async()=>await status(id)==='Closed','closed');
 // Add an undelivered practice brief and confirm its exclusion from KPI cards.
 const practice={token:env.BRIEF_TOKEN,submissionId:crypto.randomUUID(),title:'Practice excluded',requester:'Requester',email:requester.email,brand:'Dojah',dept:'Marketing',category:'Campaign',objective:'Practice only',audience:'Internal',requested:new Date(Date.now()+3*86400000).toISOString().slice(0,10),approver:'Lead',test:true,deliverables:[{type:'Social graphics',qty:1,spec:'Practice'}]};
 assert.equal((await request(requester,'/api/submit',practice)).status,201);
 const A=await mount(lead,'/lead');await until(()=>A.document.querySelector('[data-nav="analytics"]'),'analytics available');click(A,'[data-nav="analytics"]');const report=A.document.querySelector('#main').textContent;assert.match(report,/3 approved assets/);assert.match(report,/100%/);assert.match(report,/5\.0\/5/);assert.match(report,/Practice briefs are excluded/);assert.equal(A.document.querySelector('#export')?.textContent,'Export CSV');
 assert.deepEqual(errors,[]);console.log('PASS: DOM click-through — intake, identity prefill, invite, assignment, designer isolation, quick check-in, review, approval, delivery, outcome, close, reporting and Slack panel.');
}finally{for(const w of windows)w.close();await pg.close()}
