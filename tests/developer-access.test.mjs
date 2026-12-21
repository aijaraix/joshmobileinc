import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {passwordHash,sign,digest,developerAccessEnvEnabled} from '../lib/auth.mjs';
import {useTestStore,writeJson,accountPath} from '../lib/private-store.mjs';
import {memoryStore} from './memory-store.mjs';
import admin from '../api/admin.mjs';

process.env.NODE_ENV='test';
const developerEmail='ai-dev@example.invalid';
const developerPassword=randomBytes(32).toString('base64url');
const developerHash=await passwordHash(developerPassword);
const envKeys=['VERCEL','VERCEL_ENV','JM_SESSION_SECRET','BLOB_READ_WRITE_TOKEN','JM_DATA_PREFIX','DEV_LOGIN_EMAIL','DEV_LOGIN_PASSWORD_HASH','DEV_ACCESS_ENABLED'];

async function withEnvironment(values,run){
 const previous=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
 for(const key of envKeys){if(Object.hasOwn(values,key)&&values[key]!==undefined)process.env[key]=values[key];else delete process.env[key];}
 try{return await run();}finally{for(const [key,value]of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
}
async function fixture(overrides,run){
 const values={VERCEL:'',VERCEL_ENV:'preview',JM_SESSION_SECRET:randomBytes(48).toString('hex'),BLOB_READ_WRITE_TOKEN:randomBytes(32).toString('hex'),JM_DATA_PREFIX:undefined,DEV_LOGIN_EMAIL:developerEmail,DEV_LOGIN_PASSWORD_HASH:developerHash,DEV_ACCESS_ENABLED:undefined,...overrides};
 return withEnvironment(values,async()=>{const store=memoryStore();useTestStore(store);return run(store);});
}
async function request(action,{method='GET',body,cookie='',origin}={}){
 const preview=process.env.VERCEL_ENV==='preview',host='joshmobileinc-pr-35.vercel.app';
 const req={method,url:'/api/admin?action='+encodeURIComponent(action),query:{action},headers:{origin:origin||(preview?'https://'+host:'https://joshmobileinc.com'),host:preview?host:'joshmobileinc.com','content-type':'application/json',...(cookie?{cookie}:{})},body};
 const result={status:200,headers:{},data:null};
 const res={setHeader(key,value){result.headers[key.toLowerCase()]=value;},status(value){result.status=value;return this;},json(value){result.data=value;return result;},end(value){result.data=value||result.data;return result;}};
 await admin(req,res);return result;
}
async function ownerCookie(){
 const email='joshmobileinc@gmail.com',sid=randomBytes(32).toString('hex'),exp=Date.now()+60_000,hash=randomBytes(32).toString('hex');
 await writeJson(accountPath(email),{hash});await writeJson(`sessions/${digest(sid)}.json`,{email,role:'owner',exp,version:digest(hash)});
 return `__Host-jm_admin=${sign({email,role:'owner',sid,exp})}`;
}
const cookieFromHeader=value=>String(value||'').split(';')[0];

test('developer access defaults on only in preview unless explicitly configured',async()=>{
 await withEnvironment({VERCEL_ENV:'preview',DEV_ACCESS_ENABLED:undefined},async()=>assert.equal(developerAccessEnvEnabled(),true));
 await withEnvironment({VERCEL_ENV:'production',DEV_ACCESS_ENABLED:undefined},async()=>assert.equal(developerAccessEnvEnabled(),false));
 await withEnvironment({VERCEL_ENV:'production',DEV_ACCESS_ENABLED:'true'},async()=>assert.equal(developerAccessEnvEnabled(),true));
});

test('developer login is disabled when its environment credentials are missing',async()=>fixture({DEV_LOGIN_EMAIL:undefined,DEV_LOGIN_PASSWORD_HASH:undefined},async store=>{
 const response=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}});
 assert.equal(response.status,401);assert.equal(response.data.error,'Email or credentials were not accepted.');
 assert.equal([...store.data.keys()].some(key=>key.startsWith('preview/sessions/')),false);
 assert.equal([...store.data.keys()].some(key=>key.startsWith('preview/developer-audit/')),false);
}));

test('developer login is disabled when the owner kill switch is off',async()=>fixture({DEV_ACCESS_ENABLED:'true'},async store=>{
 await writeJson('settings/developer-access.json',{enabled:false});
 const response=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}});
 assert.equal(response.status,401);assert.equal(response.data.error,'Email or password was not accepted.');
 assert.equal([...store.data.keys()].some(key=>key.startsWith('preview/sessions/')),false);
 const auditPath=[...store.data.keys()].find(key=>key.startsWith('preview/developer-audit/'));assert.ok(auditPath,'blocked sign-in is recorded');
 assert.equal(JSON.parse(store.data.get(auditPath).bytes.toString()).action,'login-failed');
}));

test('production access requires both the deployment switch and owner setting',async()=>fixture({VERCEL_ENV:'production',DEV_ACCESS_ENABLED:'true'},async store=>{
 let response=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}});
 assert.equal(response.status,401,'production owner switch defaults off');
 const owner=await ownerCookie();response=await request('developer-access',{method:'POST',cookie:owner,body:{enabled:true}});
 assert.equal(response.status,200);assert.equal(response.data.enabled,true);
 response=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}});
 assert.equal(response.status,200);assert.equal(response.data.role,'developer');
 process.env.DEV_ACCESS_ENABLED='false';const disabledSession=await request('session',{cookie:cookieFromHeader(response.headers['set-cookie'])});assert.equal(disabledSession.status,401,'the deployment switch also revokes active sessions');
}));

test('developer sign-in uses a separate env account and the hardened session cookie',async()=>fixture({},async store=>{
 const response=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}});
 assert.equal(response.status,200);assert.equal(response.data.role,'developer');assert.equal(response.data.email,developerEmail);
 const setCookie=response.headers['set-cookie'];assert.match(setCookie,/__Host-jm_admin=/);assert.match(setCookie,/HttpOnly/);assert.match(setCookie,/Secure/);assert.match(setCookie,/SameSite=Strict/);
 const cookie=cookieFromHeader(setCookie),session=await request('session',{cookie});
 assert.equal(session.status,200);assert.equal(session.data.role,'developer');
 assert.equal([...store.data.keys()].some(key=>key.startsWith('accounts/')),false,'developer credentials are never copied into the account store');
 assert.equal((await request('developer-audit',{cookie})).status,403,'developers cannot view the owner audit page');
}));

test('developer preview login works with the preview-derived session key',async()=>fixture({JM_SESSION_SECRET:undefined},async()=>{
 const login=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}});assert.equal(login.status,200);
 const session=await request('session',{cookie:cookieFromHeader(login.headers['set-cookie'])});assert.equal(session.status,200);assert.equal(session.data.role,'developer');
}));

test('developer credentials cannot reuse an existing staff account email',async()=>fixture({DEV_LOGIN_EMAIL:'joshmobileinc@gmail.com'},async store=>{
 const response=await request('login',{method:'POST',body:{email:'joshmobileinc@gmail.com',password:developerPassword}});
 assert.equal(response.status,401);assert.equal([...store.data.keys()].some(key=>key.startsWith('preview/sessions/')),false);
}));

test('developer logins and writes appear in the owner audit log without payload data',async()=>fixture({},async store=>{
 const login=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}}),developerCookie=cookieFromHeader(login.headers['set-cookie']);
 assert.equal(login.status,200);
 const write=await request('catalog-save',{method:'POST',cookie:developerCookie,body:{items:[{id:'brakes',kind:'service',name:'Fictional brake service',active:true,cost:'',defaultParts:'',defaultLabor:''}]}});
 assert.equal(write.status,200);
 const owner=await ownerCookie(),audit=await request('developer-audit',{cookie:owner});assert.equal(audit.status,200);
 assert.deepEqual(audit.data.entries.map(entry=>entry.action).sort(),['catalog-save','login']);
 const action=audit.data.entries.find(entry=>entry.action==='catalog-save');assert.equal(action.who,developerEmail);assert.equal(action.role,'developer');assert.equal(action.status,'completed');assert.ok(action.at);
 assert.equal(JSON.stringify(audit.data).includes(developerPassword),false);assert.equal(JSON.stringify(audit.data).includes(developerHash),false);
}));

test('developer sessions are revoked as soon as Josh turns access off',async()=>fixture({},async store=>{
 const login=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}}),developerCookie=cookieFromHeader(login.headers['set-cookie']);assert.equal(login.status,200);
 const owner=await ownerCookie(),disabled=await request('developer-access',{method:'POST',cookie:owner,body:{enabled:false}});assert.equal(disabled.status,200);
 const session=await request('session',{cookie:developerCookie});assert.equal(session.status,401);
}));

test('developer requests cannot change passwords, payout, billing, or delete customer records',async()=>fixture({},async()=>{
 const login=await request('login',{method:'POST',body:{email:developerEmail,password:developerPassword}}),cookie=cookieFromHeader(login.headers['set-cookie']);assert.equal(login.status,200);
 for(const action of ['change-password','update-payout-details','update-billing-details','archive-customer','delete-customer','purge-customer']){
  const response=await request(action,{method:'POST',cookie,body:{id:randomBytes(12).toString('hex'),status:'archived'}});
  assert.equal(response.status,403,`${action} must be forbidden for developers`);
 }
 assert.equal((await request('delete-customer',{method:'DELETE',cookie})).status,403,'alternate delete methods stay forbidden');
 const update=await request('update-customer',{method:'POST',cookie,body:{id:randomBytes(12).toString('hex'),status:'archived'}});
 assert.equal(update.status,403,'developers cannot archive customers through the update endpoint');
}));

test('developer login shares the owner email lockout limit',async()=>fixture({},async()=>{
 for(let attempt=0;attempt<12;attempt++)assert.equal((await request('login',{method:'POST',body:{email:developerEmail,password:'short'}})).status,401);
 const locked=await request('login',{method:'POST',body:{email:developerEmail,password:'short'}});assert.equal(locked.status,429);
}));

test('login banner, owner kill switch, and audit panel are present in the admin workspace',()=>{
 const html=readFileSync('public/owner/index.html','utf8'),script=readFileSync('public/owner/dashboard.js','utf8');
 assert.match(html,/id="developer-banner"[^>]*hidden/);assert.match(html,/Developer access: AICreatesAI/);
 assert.match(html,/id="developer-access-enabled"/);assert.match(html,/Allow AICreatesAI developer access/);
 assert.match(html,/id="developer-audit-list"/);assert.match(script,/function showDashboard\(email,role\)/);assert.match(script,/\$\('developer-banner'\)\.hidden=!isDeveloper\(\)/);
});
