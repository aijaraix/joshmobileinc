import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {passwordHash,digest,sign} from '../lib/auth.mjs';
import {memoryStore} from './memory-store.mjs';
import {useTestStore,writeJson,accountPath,putMedia} from '../lib/private-store.mjs';
import {createPendingPhoto,getPhoto,photoBlobPath} from '../lib/photo-library.mjs';
import admin from '../api/admin.mjs';
import photoUpload,{completePhotoUploadCallback} from '../api/photo-upload.mjs';
import photoImage from '../api/photo-image.mjs';

process.env.NODE_ENV='test';
const developerEmail='photo-dev@example.invalid';
const envKeys=['VERCEL','VERCEL_ENV','JM_SESSION_SECRET','BLOB_READ_WRITE_TOKEN','JM_DATA_PREFIX','DEV_LOGIN_EMAIL','DEV_LOGIN_PASSWORD_HASH','DEV_ACCESS_ENABLED'];
const developerPassword=randomBytes(32).toString('base64url');
const developerHash=await passwordHash(developerPassword);

async function withEnvironment(run){
 const old=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
 process.env.VERCEL='';process.env.VERCEL_ENV='preview';process.env.JM_SESSION_SECRET=randomBytes(48).toString('hex');
 process.env.BLOB_READ_WRITE_TOKEN=`vercel_blob_rw_${randomBytes(8).toString('hex')}_${randomBytes(32).toString('hex')}`;
 delete process.env.JM_DATA_PREFIX;process.env.DEV_LOGIN_EMAIL=developerEmail;process.env.DEV_LOGIN_PASSWORD_HASH=developerHash;process.env.DEV_ACCESS_ENABLED='true';
 try{return await run(memoryStore());}
 finally{for(const [key,value]of Object.entries(old)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
}

async function cookieFor(email,role){
 const sid=randomBytes(32).toString('hex'),exp=Date.now()+60_000,hash=role==='developer'?developerHash:randomBytes(32).toString('hex');
 if(role!=='developer')await writeJson(accountPath(email),{hash});
 await writeJson(`sessions/${digest(sid)}.json`,{email,role,exp,version:digest(hash)});
 return `__Host-jm_admin=${sign({email,role,sid,exp})}`;
}
function mockResponse(){
 const result={status:200,headers:{},data:null,bytes:[]};
 const res={setHeader(key,value){result.headers[key.toLowerCase()]=value;},status(value){result.status=value;return this;},json(value){result.data=value;return result;},write(value){result.bytes.push(Buffer.from(value));return true;},end(value){if(value)result.bytes.push(Buffer.from(value));return result;}};
 return {result,res};
}
async function adminCall(action,cookie='',body,method='POST'){
 const req={method,url:`https://joshmobileinc-pr-35.vercel.app/api/admin?action=${action}`,query:{action},headers:{origin:'https://joshmobileinc-pr-35.vercel.app',host:'joshmobileinc-pr-35.vercel.app','content-type':'application/json',...(cookie?{cookie}:{})},body};
 const {result,res}=mockResponse();await admin(req,res);return result;
}
async function uploadCall(cookie,permission){
 const req={method:'POST',url:'https://joshmobileinc-pr-35.vercel.app/api/photo-upload',query:{},headers:{origin:'https://joshmobileinc-pr-35.vercel.app',host:'joshmobileinc-pr-35.vercel.app','content-type':'application/json',...(cookie?{cookie}:{})},body:{type:'blob.generate-client-token',payload:{pathname:permission.path,clientPayload:JSON.stringify({id:permission.id,token:permission.token,size:permission.size}),multipart:false}}};
 const {result,res}=mockResponse();await photoUpload(req,res);return result;
}

test('developer photo uploads receive a Vercel Blob token and are audited',async()=>withEnvironment(async store=>{
 useTestStore(store);const developer=await cookieFor(developerEmail,'developer');
 const permissionResponse=await adminCall('photo-upload-token',developer,{files:[{name:'fictional.jpg',size:5,originalSize:9}]});
 assert.equal(permissionResponse.status,201);const permission=permissionResponse.data.uploads[0];
 const uploadResponse=await uploadCall(developer,permission);assert.equal(uploadResponse.status,200);assert.equal(uploadResponse.data.type,'blob.generate-client-token');assert.match(uploadResponse.data.clientToken,/^vercel_blob_client_/);
 const pending=await getPhoto(permission.id);assert.equal(pending.value.status,'pending');
 const owner=await cookieFor('joshmobileinc@gmail.com','owner'),audit=await adminCall('developer-audit',owner,undefined,'GET');
 assert(audit.data.entries.some(entry=>entry.action==='photo-upload-token'&&entry.who===developerEmail&&entry.status==='completed'));
}));

test('manager and anonymous photo token requests are blocked before pending records are created',async()=>withEnvironment(async store=>{
 useTestStore(store);const manager=await cookieFor('sholom@aicreates.ai','manager');
 assert.equal((await adminCall('photo-upload-token',manager,{files:[{name:'blocked.jpg',size:5,originalSize:9}]})).status,403);
 assert.equal((await adminCall('photo-upload-token','',{files:[{name:'blocked.jpg',size:5,originalSize:9}]})).status,401);
 assert.equal((await getPhoto('11111111-1111-4111-8111-111111111111')),null);
 for(const cookie of [manager,'']){
  const token=randomBytes(32).toString('hex'),pending=await createPendingPhoto({name:'refused.jpg',size:5,uploadHash:digest(token)});
  const permission={id:pending.id,token,path:photoBlobPath(pending.id),size:5};
  assert.equal((await uploadCall(cookie,permission)).status,403);assert.equal(await getPhoto(permission.id),null);
 }
}));

test('disabled developer switch blocks token minting and cleans the refused pending photo',async()=>withEnvironment(async store=>{
 useTestStore(store);const developer=await cookieFor(developerEmail,'developer');
 const created=await adminCall('photo-upload-token',developer,{files:[{name:'disabled.jpg',size:5,originalSize:9}]});assert.equal(created.status,201);
 const permission=created.data.uploads[0];assert((await getPhoto(permission.id))?.value.status==='pending');
 await writeJson('settings/developer-access.json',{enabled:false});
 assert.equal((await uploadCall(developer,permission)).status,403);assert.equal(await getPhoto(permission.id),null);
 assert.equal((await adminCall('photo-upload-token',developer,{files:[{name:'disabled-again.jpg',size:5,originalSize:9}]})).status,401);
}));

test('Blob callback and authenticated completion action verify JPEGs and are idempotent',async()=>withEnvironment(async store=>{
 useTestStore(store);const developer=await cookieFor(developerEmail,'developer');
 const callbackPhoto=await createPendingPhoto({name:'callback.jpg',size:5,uploadHash:digest(randomBytes(32).toString('hex'))});
 await putMedia(photoBlobPath(callbackPhoto.id),Buffer.from([255,216,255,0,1]),'image/jpeg');
 const callbackPayload={id:callbackPhoto.id,size:5,name:'callback.jpg'},blob={pathname:photoBlobPath(callbackPhoto.id)};
 const callbackResult=await completePhotoUploadCallback({blob,tokenPayload:JSON.stringify(callbackPayload)});
 const duplicateCallback=await completePhotoUploadCallback({blob,tokenPayload:JSON.stringify(callbackPayload)});
 assert.equal(callbackResult.status,'ready');assert.equal(duplicateCallback.updatedAt,callbackResult.updatedAt);

 const actionPhoto=await createPendingPhoto({name:'action.jpg',size:5,uploadHash:digest(randomBytes(32).toString('hex'))});
 await putMedia(photoBlobPath(actionPhoto.id),Buffer.from([255,216,255,0,2]),'image/jpeg');
 const payload={id:actionPhoto.id,size:5};
 const first=await adminCall('photo-upload-complete',developer,payload),duplicate=await adminCall('photo-upload-complete',developer,payload);
 assert.equal(first.status,200);assert.equal(first.data.photo.status,'ready');assert.equal(duplicate.status,200);assert.equal(duplicate.data.photo.updatedAt,first.data.photo.updatedAt);
 const imageReq={method:'GET',query:{id:actionPhoto.id},headers:{cookie:developer}};const {result,res}=mockResponse();await photoImage(imageReq,res);
 assert.equal(result.status,200);assert.equal(result.headers['content-type'],'image/jpeg');assert.equal(Buffer.concat(result.bytes).subarray(0,3).toString('hex'),'ffd8ff');
 const owner=await cookieFor('joshmobileinc@gmail.com','owner'),audit=await adminCall('developer-audit',owner,undefined,'GET');
 assert(audit.data.entries.some(entry=>entry.action==='photo-upload-complete'&&entry.who===developerEmail&&entry.status==='completed'));
}));

test('completion rejects size mismatches and deletes a non-JPEG pending upload',async()=>withEnvironment(async store=>{
 useTestStore(store);const pending=await createPendingPhoto({name:'invalid.bin',size:5,uploadHash:digest(randomBytes(32).toString('hex'))});
 await putMedia(photoBlobPath(pending.id),Buffer.from([0,1,2,3,4]),'image/jpeg');
 await assert.rejects(()=>completePhotoUploadCallback({blob:{pathname:photoBlobPath(pending.id)},tokenPayload:JSON.stringify({id:pending.id,size:4,name:'invalid.bin'})}),/size does not match/);
 await assert.rejects(()=>completePhotoUploadCallback({blob:{pathname:photoBlobPath(pending.id)},tokenPayload:JSON.stringify({id:pending.id,size:5,name:'invalid.bin'})}),/valid JPEG/);
 assert.equal(await getPhoto(pending.id),null);
}));
