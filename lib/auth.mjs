import {randomBytes,createHash,createHmac,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export const ADMINS=Object.freeze(['joshmobileinc@gmail.com','sholom@aicreates.ai']);
export const digest=v=>createHash('sha256').update(String(v)).digest('hex');
export const text=(v,n=200)=>String(v??'').trim().slice(0,n);
export const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export const validVin=v=>/^[A-HJ-NPR-Z0-9]{17}$/.test(String(v||'').trim().toUpperCase());
export async function passwordHash(p,salt=randomBytes(16).toString('hex')){
 if(typeof p!=='string'||p.length<12||p.length>128)throw new Error('Use 12–128 characters for your password.');
 const key=await derive(p,Buffer.from(salt,'hex'),64,{N:131072,r:8,p:1,maxmem:256*1024*1024});
 return `scrypt17$${salt}$${key.toString('hex')}`;
}
export async function verifyPassword(p,h){
 if(typeof p!=='string'||p.length<12||p.length>128||!/^scrypt17\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(h||''))return false;
 const [,salt]=h.split('$');return same(await passwordHash(p,salt),h);
}
export function developerCredentials(){
 const email=text(process.env.DEV_LOGIN_EMAIL,180).toLowerCase(),hash=process.env.DEV_LOGIN_PASSWORD_HASH||'';
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||ADMINS.includes(email)||!/^scrypt17\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(hash))return null;
 return {email,hash};
}
export function developerAccessEnvEnabled(){
 const configured=process.env.DEV_ACCESS_ENABLED;
 if(configured===undefined||configured.trim()==='')return process.env.VERCEL_ENV==='preview';
 return configured.trim().toLowerCase()==='true';
}
export const SECRET=()=>{
 const configured=process.env.JM_SESSION_SECRET||'';
 if(configured||process.env.VERCEL_ENV!=='preview')return configured;
 const blobToken=process.env.BLOB_READ_WRITE_TOKEN||'';
 return blobToken?createHmac('sha256',blobToken).update('jm-preview-session-v1').digest('hex'):'';
};
export function sign(data){if(SECRET().length<40)throw new Error('Authentication unavailable');const b=Buffer.from(JSON.stringify(data)).toString('base64url');return `${b}.${createHmac('sha256',SECRET()).update(b).digest('base64url')}`;}
export function unsign(token){try{if(typeof token!=='string'||token.length>1800)return null;const [b,s,...extra]=token.split('.');if(extra.length||!same(s,createHmac('sha256',SECRET()).update(b).digest('base64url')))return null;const d=JSON.parse(Buffer.from(b,'base64url'));return Number.isFinite(d.exp)&&d.exp>Date.now()?d:null;}catch{return null;}}
export function cookie(token,age=43200){return `__Host-jm_admin=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;}
export function cookieFrom(req){return String(req.headers?.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-jm_admin='))?.split('=').slice(1).join('=')||'';}
export const sameOrigin=req=>{
 const origin=req.headers?.origin;
 if(['https://joshmobileinc.com','https://www.joshmobileinc.com'].includes(origin))return true;
 if(process.env.VERCEL_ENV!=='preview'||typeof origin!=='string')return false;
 let parsed;try{parsed=new URL(origin);}catch{return false;}
 if(parsed.protocol!=='https:'||parsed.origin!==origin)return false;
 const host=parsed.hostname.toLowerCase();
 if(!/^joshmobileinc(?:-[a-z0-9-]+)?\.vercel\.app$/.test(host))return false;
 const requestHost=String(req.headers?.['x-forwarded-host']||req.headers?.host||'').trim().toLowerCase();
 return requestHost===host;
};
export function headers(res){res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','application/json; charset=utf-8');}
export function body(req,max=65536){if(Number(req.headers?.['content-length']||0)>max)throw Object.assign(new Error('Request too large.'),{status:413});let b;try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{throw Object.assign(new Error('Invalid JSON.'),{status:400});}if(!b||typeof b!=='object'||Array.isArray(b)||JSON.stringify(b).length>max)throw Object.assign(new Error('Invalid request.'),{status:400});return b;}
export function guard(req,res){headers(res);if(req.method==='POST'&&(!sameOrigin(req)||!String(req.headers?.['content-type']).startsWith('application/json')))throw Object.assign(new Error('Request not allowed.'),{status:403});}
export function fail(res,e){if(process.env.JM_DATA_PREFIX?.startsWith('smoke/'))console.error('SMOKE_DIAGNOSTIC',e.name,e.message);const stale=!e.status&&/precondition|already exists|conflict/i.test(e.message||''),status=e.status||(stale?409:503);if(status===503)console.error('Workspace operation failed',e.name||'Error');const message=status===503?(e.exposePublicMessage===true?e.message:'The service is temporarily unavailable. Please retry later.'):stale?'This record changed in another window. Refresh and try again.':e.message;return res.status(status).json({error:message});}
export function assert(ok,msg,status=400){if(!ok)throw Object.assign(new Error(msg),{status});}
