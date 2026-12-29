import {createHmac,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {OAuth2Client} from 'google-auth-library';
export const SESSION='__Host-designops-session', FLOW='__Host-designops-login';
export const validEmail=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export const random=()=>randomBytes(32).toString('base64url');
export const digest=v=>createHash('sha256').update(v).digest('base64url');
export const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export function seal(value,key){const data=Buffer.from(JSON.stringify(value)).toString('base64url');return data+'.'+createHmac('sha256',key).update(data).digest('base64url')}
export function unseal(token,key,kind){
  if(typeof token!=='string'||token.length>3500)return null;
  const [data,signature,extra]=token.split('.');if(!data||!signature||extra!==undefined||!equal(signature,createHmac('sha256',key).update(data).digest('base64url')))return null;
  try{const value=JSON.parse(Buffer.from(data,'base64url').toString('utf8'));return value?.kind===kind&&Number.isInteger(value.exp)&&value.exp>Date.now()?value:null}catch{return null}
}
export function cookieValue(req,name){return req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||''}
export const cookie=(name,value,age)=>`${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
export function target(value,origin){
  if(typeof value!=='string'||!value.startsWith('/')||value.startsWith('//')||value.includes('\\')||value.length>600)return '/';
  try{const u=new URL(value,origin);if(u.origin!==origin||u.hash)return '/';if(['/', '/lead','/designer','/designer/checkin'].includes(u.pathname)||/^\/brief\/[A-Za-z0-9_-]{15,100}$/.test(u.pathname))return u.pathname+u.search;return '/'}catch{return '/'}
}
export function identityFromCookie(req,key){const v=unseal(cookieValue(req,SESSION),key,'session');return v&&validEmail(v.email)&&typeof v.sub==='string'&&v.sub.length<=100&&v.sub?{email:v.email.toLowerCase(),sub:v.sub,name:typeof v.name==='string'?v.name.slice(0,180):''}:null}
// Google validates issuer, audience, expiration and signature. Nonce ties the
// ID token to the exact login flow; state and PKCE tie the code to this browser.
export async function googleIdentity({code,flow,env}){
  const client=new OAuth2Client(env.GOOGLE_CLIENT_ID,env.GOOGLE_CLIENT_SECRET,env.PUBLIC_ORIGIN+'/auth/callback');
  const {tokens}=await client.getToken({code,codeVerifier:flow.verifier});
  if(!tokens.id_token)throw Error('Missing ID token');
  const ticket=await client.verifyIdToken({idToken:tokens.id_token,audience:env.GOOGLE_CLIENT_ID});
  const p=ticket.getPayload();
  if(!p||p.email_verified!==true||!validEmail(p.email)||typeof p.sub!=='string'||!p.sub||p.sub.length>100||!equal(p.nonce,flow.nonce))throw Error('Invalid identity');
  // For non-Gmail addresses Google may not be authoritative over current ownership.
  // Require verified Workspace identity for company email, or Gmail if explicitly invited.
  const email=p.email.toLowerCase(),domain=email.split('@').at(-1);
  if(domain!=='gmail.com'&&(!p.hd||p.hd.toLowerCase()!==domain))throw Error('Use the verified Google Workspace account');
  return {sub:p.sub,email,name:typeof p.name==='string'?p.name.slice(0,180):''};
}
