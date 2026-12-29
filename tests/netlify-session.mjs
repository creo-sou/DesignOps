import assert from 'node:assert/strict';
import {verifiedIdentity,sessionEndpoint} from '../netlify/lib/identity.js';
const origin='https://pilot.example';process.env.PUBLIC_ORIGIN=origin;
const jwt='eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.validSignatureExample';
const calls=[];const realFetch=globalThis.fetch;
globalThis.fetch=async(url,opts={})=>{
 calls.push([String(url),opts.method||'GET']);assert.ok(String(url).startsWith(origin+'/.netlify/identity/'));
 if(String(url).endsWith('/token?grant_type=password')){const b=JSON.parse(opts.body);if(b.password!=='test-only-password')return Response.json({}, {status:401});return Response.json({access_token:jwt,expires_in:1800})}
 if(String(url).endsWith('/user')){if(opts.headers.authorization==='Bearer invalid.token.signature')return Response.json({}, {status:401});assert.equal(opts.headers.authorization,'Bearer '+jwt);return Response.json({id:'owner-id',email:'lead@example.com',confirmed_at:'2026-01-01T00:00:00Z',user_metadata:{full_name:'Test Lead'}})}
 throw Error('unexpected URL')
};
const req=(p,opts)=>new Request(origin+p,opts);
assert.equal(await verifiedIdentity(req('/lead',{headers:{'oai-authenticated-user-email':'lead@example.com'}}),origin),null);
const loginBody={email:'lead@example.com',password:'test-only-password'};
const attempt=await sessionEndpoint(req('/identity/session',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(loginBody)}));assert.equal(attempt.status,200);const cookie=attempt.headers.get('set-cookie');assert.match(cookie,/HttpOnly; Secure; SameSite=Lax/);
assert.equal((await verifiedIdentity(req('/lead',{headers:{cookie:cookie.split(';')[0]}}),origin)).email,'lead@example.com');
assert.equal((await sessionEndpoint(req('/identity/session',{headers:{cookie:cookie.split(';')[0]}}))).status,200);
const n=calls.length;assert.equal((await sessionEndpoint(req('/identity/session',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:JSON.stringify(loginBody)}))).status,403);assert.equal(calls.length,n);
const fail=await sessionEndpoint(req('/identity/session',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({...loginBody,password:'wrong'})}));assert.equal(fail.status,401);
const oldSdkCookie='nf_jwt='+jwt;const rejectedPreferred='__Host-designops-identity=invalid.token.signature; '+oldSdkCookie;
assert.equal(await verifiedIdentity(req('/lead',{headers:{cookie:rejectedPreferred}}),origin),null);
assert.ok(attempt.headers.getSetCookie().some(v=>v.startsWith('nf_jwt=;')));
const loggedOut=await sessionEndpoint(req('/identity/session',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({action:'logout'})}));
assert.equal(loggedOut.headers.getSetCookie().length,3);
globalThis.fetch=realFetch;delete process.env.PUBLIC_ORIGIN;console.log('PASS: server-side identity login, verified provider session, HttpOnly cookie, absent/forged identity denial, wrong password, cross-origin write denial.');
