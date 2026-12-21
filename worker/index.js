import core, { dailyCheckinJob } from "./core.js";
const headers={"cache-control":"no-store, private","content-type":"text/plain; charset=utf-8","x-content-type-options":"nosniff","x-robots-tag":"noindex, nofollow"};
const denied=()=>new Response("Access denied. Sign in with your authorized work email.",{status:403,headers});
const invalid=()=>new Response("Workspace setup is incomplete.",{status:503,headers});
const emailOk=e=>typeof e==="string"&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const originOk=o=>{try{let u=new URL(o);return u.protocol==="https:"&&u.origin===o&&!u.username&&!u.password}catch{return false}};
function config(env){return emailOk(env.OWNER_EMAIL)&&typeof env.POLICY_AUD==="string"&&env.POLICY_AUD.length>=16&&originOk(env.PUBLIC_ORIGIN)&&typeof env.BRIEF_TOKEN==="string"&&env.BRIEF_TOKEN.length>=32&&typeof env.BOOTSTRAP_TOKEN==="string"&&env.BOOTSTRAP_TOKEN.length>=32&&env.BRIEF_TOKEN!==env.BOOTSTRAP_TOKEN&&env.DB;}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  // Fail closed: only the configured production origin and a real Access-authenticated invocation.
  if(!config(env))return invalid();
  if(url.origin!==env.PUBLIC_ORIGIN||!ctx.access||ctx.access.aud!==env.POLICY_AUD)return denied();
  let identity;try{identity=await ctx.access.getIdentity()}catch{return denied()}
  if(!emailOk(identity?.email)||!identity.user_uuid||identity.service_token_status||identity.service_token_id)return denied();
  // All legacy trusted-proxy and scheduler endpoints are closed in the standalone deployment.
  // Slack callbacks and assistant remote access stay disabled until company-approved integrations exist.
  if(url.pathname.startsWith("/api/service/")||url.pathname==="/api/slack/actions"||url.pathname==="/mcp")return denied();
  const h=new Headers(request.headers);
  for(const k of [...h.keys()])if(k.startsWith("oai-authenticated-")||k==="x-designops-service"||k==="oai-sites-authorization")h.delete(k);
  h.set("oai-authenticated-user-id","cf:"+String(identity.user_uuid));
  h.set("oai-authenticated-user-email",identity.email.toLowerCase());
  if(typeof identity.name==="string")h.set("oai-authenticated-user-full-name",encodeURIComponent(identity.name)),h.set("oai-authenticated-user-full-name-encoding","percent-encoded-utf-8");
  // Bind a requester's submitted email to their authenticated identity, without trusting a form field.
  let body=request.body;
  if(request.method==="POST"&&url.pathname==="/api/submit"){
   try {
    if(!request.headers.get("content-type")?.startsWith("application/json"))return new Response("JSON required",{status:415,headers});
    const raw=await request.text();if(raw.length>35000)return new Response("Request too large",{status:413,headers});
    const data=JSON.parse(raw);if(!data||typeof data!=="object"||Array.isArray(data))return new Response("Invalid request",{status:400,headers});
    data.email=identity.email.toLowerCase();body=JSON.stringify(data);h.delete("content-length");
   }catch{return new Response("Invalid request",{status:400,headers})}
  }
  const params={method:request.method,headers:h};
  if(!["GET","HEAD"].includes(request.method)&&body!==null){params.body=body;params.duplex="half";}
  return core.fetch(new Request(request.url,params),env,ctx);
 },
 async scheduled(controller,env,ctx){
  if(!config(env))throw Error("DesignOps configuration incomplete");
  const result=await dailyCheckinJob(env,ctx,env.PUBLIC_ORIGIN,{probe:false});
  console.log(JSON.stringify({ok:result.ok,date:result.date,eligible:result.eligible,newAlerts:result.newAlerts,externalSent:result.externalSent,skipped:result.skipped}));
 }
};
