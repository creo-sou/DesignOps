import {netlifyApplication} from '../lib/application.js';
// Native paths preserve the browser's original URL; do not use a proxy header
// or a user-provided query parameter to recover the authenticated route.
export const config={path:['/','/lead','/designer','/designer/checkin','/brief','/brief/:token','/api/submit','/api/state','/api/checkin','/api/member','/api/request','/api/alerts/read','/auth/:action','/cdn-cgi/access/logout','/robots.txt','/favicon.ico']};
export default async (request,context)=>netlifyApplication(request,context);
