import core from '../../worker/core.js';
import {netlifyEnvironment} from '../lib/application.js';
export const config={path:'/api/slack/actions',method:'POST'};
export default async (request,context)=>{
 try{
  const env=netlifyEnvironment();
  const url=new URL(request.url);
  if(!env||url.origin!==env.PUBLIC_ORIGIN||url.pathname!=='/api/slack/actions'||request.method!=='POST'||env.SLACK_INTERACTIVITY_ENABLED!=='true')return new Response('Access denied.',{status:403});
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded'))return new Response('Invalid content type.',{status:415});
  const length=Number(request.headers.get('content-length')||0);
  if(length>100000)return new Response('Payload too large.',{status:413});
  // Slack callbacks do not have browser sessions. The core verifies exact raw-body
  // HMAC and timestamp, workspace, assigned user, active role and replay key.
  return core.fetch(request,env,context);
 }catch{return new Response('Request unavailable.',{status:503});}
};
