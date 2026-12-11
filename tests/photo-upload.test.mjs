import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {passwordHash,digest,sign} from '../lib/auth.mjs';
import {memoryStore} from './memory-store.mjs';
import {useTestStore,writeJson,accountPath,putMedia,blobPathFor} from '../lib/private-store.mjs';
import {createPendingPhoto,getPhoto,photoBlobPath} from '../lib/photo-library.mjs';
import admin from '../api/admin.mjs';
import photoUpload,{completePhotoUploadCallback} from '../api/photo-upload.mjs';
import photoImage from '../api/photo-image.mjs';

process.env.NODE_ENV='test';
const developerEmail='photo-dev@example.invalid';
const envKeys=['VERCEL','VERCEL_ENV','JM_SESSION_SECRET','BLOB_READ_WRITE_TOKEN','JM_DATA_PREFIX','DEV_LOGIN_EMAIL','DEV_LOGIN_PASSWORD_HASH','DEV_ACCESS_ENABLED'];
const developerPassword=randomBytes(32).toString('base64url');
const developerHash=await passwordHash(developerPassword);

async function withEnvironment(run,deployment='preview'){
 const old=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
 process.env.VERCEL='';process.env.VERCEL_ENV=deployment;process.env.JM_SESSION_SECRET=randomBytes(48).toString('hex');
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
 const host=process.env.VERCEL_ENV==='production'?'joshmobileinc.com':'joshmobileinc-pr-35.vercel.app';
 const req={method,url:`https://${host}/api/admin?action=${action}`,query:{action},headers:{origin:`https://${host}`,host,'content-type':'application/json',...(cookie?{cookie}:{})},body};
 const {result,res}=mockResponse();await admin(req,res);return result;
}
async function uploadCall(cookie,permission){
 const host=process.env.VERCEL_ENV==='production'?'joshmobileinc.com':'joshmobileinc-pr-35.vercel.app';
 const req={method:'POST',url:`https://${host}/api/photo-upload`,query:{},headers:{origin:`https://${host}`,host,'content-type':'application/json',...(cookie?{cookie}:{})},body:{type:'blob.generate-client-token',payload:{pathname:permission.path,clientPayload:JSON.stringify({id:permission.id,token:permission.token,size:permission.size}),multipart:false}}};
 const {result,res}=mockResponse();await photoUpload(req,res);return result;
}

test('developer photo uploads receive a Vercel Blob token and are audited',async()=>withEnvironment(async store=>{
 useTestStore(store);const developer=await cookieFor(developerEmail,'developer');
 const permissionResponse=await adminCall('photo-upload-token',developer,{files:[{name:'fictional.jpg',size:5,originalSize:9}]});
 assert.equal(permissionResponse.status,201);const permission=permissionResponse.data.uploads[0];
 assert.equal(permission.path,blobPathFor(photoBlobPath(permission.id)));assert.match(permission.path,/^preview\//);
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

test('authenticated cancellation removes a pending photo and its prefixed blob',async()=>withEnvironment(async store=>{
 useTestStore(store);const developer=await cookieFor(developerEmail,'developer'),permission=(await adminCall('photo-upload-token',developer,{files:[{name:'cancelled.jpg',size:5,originalSize:9}]})).data.uploads[0];
 await putMedia(photoBlobPath(permission.id),Buffer.from([255,216,255,0,5]),'image/jpeg');assert(store.data.has(permission.path));
 const result=await adminCall('photo-upload-cancel',developer,{id:permission.id,token:permission.token});assert.equal(result.status,200);assert.equal(result.data.cancelled,true);assert.equal(await getPhoto(permission.id),null);assert(!store.data.has(permission.path));
}));

test('preview callback and authenticated completion verify prefixed JPEGs and are idempotent',async()=>withEnvironment(async store=>{
 useTestStore(store);const developer=await cookieFor(developerEmail,'developer');
 const callbackPermission=(await adminCall('photo-upload-token',developer,{files:[{name:'callback.jpg',size:5,originalSize:9}]})).data.uploads[0];
 assert.equal(callbackPermission.path,`preview/${photoBlobPath(callbackPermission.id)}`);
 assert.equal((await uploadCall(developer,callbackPermission)).status,200);
 const callbackPhoto=await getPhoto(callbackPermission.id);
 await putMedia(photoBlobPath(callbackPhoto.value.id),Buffer.from([255,216,255,0,1]),'image/jpeg');
 assert(store.data.has(callbackPermission.path));
 const callbackPayload={id:callbackPhoto.value.id,size:5,name:'callback.jpg'},blob={pathname:callbackPermission.path};
 const callbackResult=await completePhotoUploadCallback({blob,tokenPayload:JSON.stringify(callbackPayload)});
 const duplicateCallback=await completePhotoUploadCallback({blob,tokenPayload:JSON.stringify(callbackPayload)});
 assert.equal(callbackResult.status,'ready');assert.equal(duplicateCallback.updatedAt,callbackResult.updatedAt);

 const actionPermission=(await adminCall('photo-upload-token',developer,{files:[{name:'action.jpg',size:5,originalSize:9}]})).data.uploads[0];
 assert.equal((await uploadCall(developer,actionPermission)).status,200);
 const actionPhoto=await getPhoto(actionPermission.id);
 await putMedia(photoBlobPath(actionPhoto.value.id),Buffer.from([255,216,255,0,2]),'image/jpeg');
 assert(store.data.has(actionPermission.path));
 const payload={id:actionPhoto.value.id,size:5};
 const first=await adminCall('photo-upload-complete',developer,payload),duplicate=await adminCall('photo-upload-complete',developer,payload);
 assert.equal(first.status,200);assert.equal(first.data.photo.status,'ready');assert.equal(duplicate.status,200);assert.equal(duplicate.data.photo.updatedAt,first.data.photo.updatedAt);
 const imageReq={method:'GET',query:{id:actionPhoto.value.id},headers:{cookie:developer}};const {result,res}=mockResponse();await photoImage(imageReq,res);
 assert.equal(result.status,200);assert.equal(result.headers['content-type'],'image/jpeg');assert.equal(Buffer.concat(result.bytes).subarray(0,3).toString('hex'),'ffd8ff');
 const owner=await cookieFor('joshmobileinc@gmail.com','owner'),audit=await adminCall('developer-audit',owner,undefined,'GET');
 assert(audit.data.entries.some(entry=>entry.action==='photo-upload-token'&&entry.who===developerEmail&&entry.status==='completed'));
 assert(audit.data.entries.some(entry=>entry.action==='photo-upload-complete'&&entry.who===developerEmail&&entry.status==='completed'));
}));

test('production uploads keep the original blob path and both completion paths are idempotent',async()=>withEnvironment(async store=>{
 useTestStore(store);const owner=await cookieFor('joshmobileinc@gmail.com','owner');
 const permission=(await adminCall('photo-upload-token',owner,{files:[{name:'production.jpg',size:5,originalSize:9}]})).data.uploads[0];
 assert.equal(permission.path,photoBlobPath(permission.id));assert(!permission.path.startsWith('preview/'));
 assert.equal((await uploadCall(owner,permission)).status,200);
 await putMedia(photoBlobPath(permission.id),Buffer.from([255,216,255,0,3]),'image/jpeg');assert(store.data.has(photoBlobPath(permission.id)));
 const blob={pathname:permission.path},tokenPayload=JSON.stringify({id:permission.id,size:5,name:'production.jpg'});
 const callback=await completePhotoUploadCallback({blob,tokenPayload}),duplicateCallback=await completePhotoUploadCallback({blob,tokenPayload});
 const first=await adminCall('photo-upload-complete',owner,{id:permission.id,size:5}),duplicate=await adminCall('photo-upload-complete',owner,{id:permission.id,size:5});
 assert.equal(callback.status,'ready');assert.equal(duplicateCallback.updatedAt,callback.updatedAt);assert.equal(first.status,200);assert.equal(duplicate.data.photo.updatedAt,callback.updatedAt);
},'production'));

test('missing preview blobs map to 404 and remove the pending record',async()=>withEnvironment(async store=>{
 useTestStore(store);store.head=async()=>{const error=new Error('The requested blob could not be found.');error.name='BlobNotFoundError';error.status=404;throw error;};
 const developer=await cookieFor(developerEmail,'developer'),permission=(await adminCall('photo-upload-token',developer,{files:[{name:'missing.jpg',size:5,originalSize:9}]})).data.uploads[0];
 const del=store.del.bind(store);store.del=async pathname=>{if(pathname===permission.path){const error=new Error('BlobNotFoundError');error.name='BlobNotFoundError';throw error;}return del(pathname);};
 assert.equal(permission.path,`preview/${photoBlobPath(permission.id)}`);assert.equal((await uploadCall(developer,permission)).status,200);
 const result=await adminCall('photo-upload-complete',developer,{id:permission.id,size:5});
 assert.equal(result.status,404);assert.equal(result.data.error,'Uploaded photo was not found.');assert.equal(await getPhoto(permission.id),null);assert(!store.data.has(permission.path));
}));

test('wrong size and invalid JPEG completion remove pending rows and blobs',async()=>withEnvironment(async store=>{
 useTestStore(store);
 const wrongSize=(await adminCall('photo-upload-token',await cookieFor(developerEmail,'developer'),{files:[{name:'wrong-size.jpg',size:5,originalSize:9}]})).data.uploads[0];
 await putMedia(photoBlobPath(wrongSize.id),Buffer.from([255,216,255,0,4]),'image/jpeg');
 const mismatch=await adminCall('photo-upload-complete',await cookieFor(developerEmail,'developer'),{id:wrongSize.id,size:4});
 assert.equal(mismatch.status,400);assert.equal(await getPhoto(wrongSize.id),null);assert(!store.data.has(wrongSize.path));
 const invalid=(await adminCall('photo-upload-token',await cookieFor(developerEmail,'developer'),{files:[{name:'invalid.jpg',size:5,originalSize:9}]})).data.uploads[0];
 await putMedia(photoBlobPath(invalid.id),Buffer.from([0,1,2,3,4]),'image/jpeg');
 const rejected=await adminCall('photo-upload-complete',await cookieFor(developerEmail,'developer'),{id:invalid.id,size:5});
 assert.equal(rejected.status,400);assert.equal(rejected.data.error,'The upload must be a valid JPEG photo.');assert.equal(await getPhoto(invalid.id),null);assert(!store.data.has(invalid.path));
}));
