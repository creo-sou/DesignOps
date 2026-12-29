import {netlifyEnvironment} from '../lib/application.js';
import {designerInvite} from '../lib/designer-invite.js';
export const config={path:'/api/designer-invite',method:'POST'};
export default async request=>{
 try{return await designerInvite(request,netlifyEnvironment())}catch{return Response.json({error:'Invitation unavailable.'},{status:503,headers:{'cache-control':'no-store'}})}
};
