import {netlifyApplication} from '../lib/application.js';
export const config={schedule:'0 15 * * *'};
// Netlify scheduled functions are not exposed as HTTP routes in production.
// The shared application's cron boundary additionally requires a separate secret.
export default async ()=>{
 const origin=process.env.PUBLIC_ORIGIN,secret=process.env.CRON_SECRET;
 if(!origin||!secret||secret.length<32)return new Response('Setup incomplete.',{status:503});
 return netlifyApplication(new Request(origin+'/api/cron/daily',{headers:{authorization:'Bearer '+secret}}));
};
