// Run with a locally authorized 0600 JSON credential file. Never commit it.
// This script never prints the authentication token or follows redirects.
import {readFileSync,statSync} from 'node:fs';
const [, ,file,tool,raw='{}']=process.argv;
const readTools=new Set(['designops_assistant_inbox','designops_record_alert_receipts','designops_release_status','designops_checkin_status']);
if(!file||!readTools.has(tool)&&tool!=='designops_assign_brief')throw Error('Supply a protected credential file and supported assistant tool.');
if((statSync(file).mode&0o077)!==0)throw Error('Credential file is not private.');
const auth=JSON.parse(readFileSync(file,'utf8')),origin=auth.origin;
if(origin!=='https://dojah-designops.netlify.app')throw Error('Unexpected deployment origin.');
const token=readTools.has(tool)?auth.read:auth.write;
if(typeof token!=='string'||token.length<32)throw Error('Authorization unavailable.');
const result=await fetch(origin+'/api/lead-assistant',{method:'POST',headers:{origin,authorization:'Bearer '+token,'x-designops-action':'1','content-type':'application/json'},body:JSON.stringify({tool,args:JSON.parse(raw)}),redirect:'error',signal:AbortSignal.timeout(20000)});
const out=await result.json();console.log(JSON.stringify({status:result.status,result:out}));
if(!result.ok)process.exitCode=1;
