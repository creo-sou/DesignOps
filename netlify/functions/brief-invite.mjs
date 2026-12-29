import {netlifyEnvironment} from '../lib/application.js';
import {briefAccess} from '../lib/brief-access.js';
export const config={path:'/identity/brief-invite',method:'POST'};
export default async request=>{
 try{return await briefAccess(request,netlifyEnvironment())}catch{return Response.json({error:'Access request unavailable.'},{status:503,headers:{'cache-control':'no-store'}})}
};
