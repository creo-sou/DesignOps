import {netlifyApplication} from '../lib/application.js';
export const config={schedule:'0 15 * * *'};
// Netlify scheduled functions are not exposed as HTTP routes in production.
// The shared application's cron boundary additionally requires a separate secret.
export default async ()=>{
 const origin=process.env.PUBLIC_ORIGIN,secret=process.env.CRON_SECRET;
 if(!origin||!secret||secret.length<32)return new Response('Setup incomplete.',{status:503});
 const result=await netlifyApplication(new Request(origin+'/api/cron/daily',{headers:{authorization:'Bearer '+secret}}));
 try{const v=await result.clone().json();console.log(JSON.stringify({operation:'daily-checkins',status:result.status,ok:!!v.ok,eligible:Number(v.eligible||0),newAlerts:Number(v.newAlerts||0)}))}catch{console.log(JSON.stringify({operation:'daily-checkins',status:result.status,ok:false}))}
 return result;
};
