import test from 'node:test';
import assert from 'node:assert/strict';
import {SECRET,sign,unsign} from '../lib/auth.mjs';
import {memoryStore} from './memory-store.mjs';
import {useTestStore,writeJson,readJson} from '../lib/private-store.mjs';
import admin from '../api/admin.mjs';
import {allPhotos,savePhoto} from '../lib/photo-library.mjs';

process.env.NODE_ENV='test';
useTestStore(memoryStore());

const environmentKeys=['VERCEL_ENV','JM_SESSION_SECRET','BLOB_READ_WRITE_TOKEN','JM_DATA_PREFIX'];
async function withEnvironment(values,run){
 const previous=Object.fromEntries(environmentKeys.map(key=>[key,process.env[key]]));
 for(const key of environmentKeys){if(Object.hasOwn(values,key)&&values[key]!==undefined)process.env[key]=values[key];else delete process.env[key];}
 try{return await run();}finally{for(const [key,value]of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
}
async function requestAdmin(action,{method='GET',body,origin='https://joshmobileinc-pr-35.vercel.app'}={}){
 const req={method,query:{action},headers:{origin,host:'joshmobileinc-pr-35.vercel.app','content-type':'application/json'},body};
 const result={status:200,headers:{},data:null};
 const res={setHeader(key,value){result.headers[key.toLowerCase()]=value;},status(value){result.status=value;return this;},json(value){result.data=value;return result;},end(){return result;}};
 await admin(req,res);
 return result;
}

test('preview session signing derives a preview-only key from the Blob token',async()=>withEnvironment({
 VERCEL_ENV:'preview',BLOB_READ_WRITE_TOKEN:'synthetic-preview-blob-token-for-test',JM_SESSION_SECRET:undefined
},async()=>{
 const previewKey=SECRET();
 assert.equal(previewKey.length,64);
 const payload={email:'joshmobileinc@gmail.com',exp:Date.now()+60_000};
 assert.deepEqual(unsign(sign(payload)),payload);

 process.env.VERCEL_ENV='production';
 assert.equal(SECRET(),'');
 assert.throws(()=>sign(payload),/Authentication unavailable/);
 process.env.JM_SESSION_SECRET='synthetic-production-session-secret-for-test-only';
 assert.equal(SECRET(),process.env.JM_SESSION_SECRET);
 assert.notEqual(SECRET(),previewKey);
}));

test('preview login with an incorrect password returns the normal 401 response',async()=>withEnvironment({
 VERCEL_ENV:'preview',BLOB_READ_WRITE_TOKEN:'synthetic-preview-blob-token-for-test',JM_SESSION_SECRET:undefined
},async()=>{
 const response=await requestAdmin('login',{method:'POST',body:{email:'joshmobileinc@gmail.com',password:'incorrect fictional password'}});
 assert.equal(response.status,401);
 assert.equal(response.data.error,'Email or password was not accepted.');
}));

test('missing preview auth configuration has a clear, non-specific error',async()=>withEnvironment({
 VERCEL_ENV:'preview',BLOB_READ_WRITE_TOKEN:undefined,JM_SESSION_SECRET:undefined
},async()=>{
 const response=await requestAdmin('session');
 assert.equal(response.status,503);
 assert.equal(response.data.error,"Staff sign-in isn't set up on this preview yet.");
}));

test('production with no session secret stays unavailable even when a Blob token exists',async()=>withEnvironment({
 VERCEL_ENV:'production',BLOB_READ_WRITE_TOKEN:'synthetic-production-blob-token-for-test',JM_SESSION_SECRET:undefined
},async()=>{
 const response=await requestAdmin('session');
 assert.equal(response.status,503);
 assert.equal(response.data.error,'The service is temporarily unavailable. Please retry later.');
}));

test('preview storage writes are namespaced separately from production paths',async()=>withEnvironment({
 VERCEL_ENV:'preview',JM_DATA_PREFIX:undefined
},async()=>{
 const previewStore=memoryStore();useTestStore(previewStore);
 await writeJson('jobs/fictional.json',{kind:'preview'});
 assert(previewStore.data.has('preview/jobs/fictional.json'));
 assert.deepEqual((await readJson('jobs/fictional.json')).value,{kind:'preview'});
 await savePhoto({name:'Fictional preview photo',size:128});
 assert.equal((await allPhotos()).length,1,'preview list readers remove the complete preview namespace before reading records');

 process.env.VERCEL_ENV='production';
 const productionStore=memoryStore();useTestStore(productionStore);
 await writeJson('jobs/fictional.json',{kind:'production'});
 assert(productionStore.data.has('jobs/fictional.json'));
 assert.equal(productionStore.data.has('preview/jobs/fictional.json'),false);

 process.env.JM_DATA_PREFIX='preview/';
 process.env.VERCEL_ENV='preview';
 const sharedConfigPreviewStore=memoryStore();useTestStore(sharedConfigPreviewStore);
 await writeJson('jobs/fictional-shared-prefix.json',{kind:'preview'});
 assert(sharedConfigPreviewStore.data.has('preview/preview/jobs/fictional-shared-prefix.json'));
 process.env.VERCEL_ENV='production';
 const sharedConfigProductionStore=memoryStore();useTestStore(sharedConfigProductionStore);
 await writeJson('jobs/fictional-shared-prefix.json',{kind:'production'});
 assert(sharedConfigProductionStore.data.has('preview/jobs/fictional-shared-prefix.json'));
 assert.equal(sharedConfigPreviewStore.data.has('preview/jobs/fictional-shared-prefix.json'),false);
}));
