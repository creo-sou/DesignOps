import {netlifyEnvironment} from '../lib/application.js';
import {leadAssistant} from '../lib/lead-assistant.js';
export const config={path:'/api/lead-assistant',method:'POST'};
export default async (request,context)=>{
 try{return await leadAssistant(request,netlifyEnvironment(),context,{read:process.env.LEAD_ASSISTANT_READ_TOKEN,write:process.env.LEAD_ASSISTANT_WRITE_TOKEN})}catch{return Response.json({error:'Service unavailable.'},{status:503,headers:{'cache-control':'no-store'}})}
};
