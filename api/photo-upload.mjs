import {handleUpload} from '@vercel/blob/client';
import {digest,same,assert,headers,fail,guard} from '../lib/auth.mjs';
import {session,canUseOwnerWorkspace,beginDeveloperAudit,finishDeveloperAudit} from './admin.mjs';
import {rate,clientIp,blobPathFor} from '../lib/private-store.mjs';
import {getPhoto,photoBlobPath,cancelPendingPhotoUpload,completePhotoUpload,PHOTO_MAX_BYTES} from '../lib/photo-library.mjs';

export function photoUploadCallbackUrl(req={}){
 const requestHost=String(req.headers?.['x-forwarded-host']||req.headers?.host||'').split(',')[0].trim().toLowerCase().replace(/:\d+$/,'');
 if(process.env.VERCEL_ENV==='production'||requestHost==='joshmobileinc.com'||requestHost==='www.joshmobileinc.com')return 'https://joshmobileinc.com/api/photo-upload';
 const previewHost=String(process.env.VERCEL_URL||'').trim().replace(/^https?:\/\//i,'').replace(/\/$/,'').toLowerCase();
 const host=/^joshmobileinc(?:-[a-z0-9-]+)?\.vercel\.app$/.test(requestHost)?requestHost:/^joshmobileinc(?:-[a-z0-9-]+)?\.vercel\.app$/.test(previewHost)?previewHost:'';
 return host?`https://${host}/api/photo-upload`:'https://joshmobileinc.com/api/photo-upload';
}

export async function preparePhotoUpload(req,pathname,clientPayload){
 let payload;try{payload=JSON.parse(clientPayload||'{}');}catch{throw Object.assign(new Error('Invalid photo upload.'),{status:400});}
 const auth=await session(req);
 if(!canUseOwnerWorkspace(auth)){
  if(payload?.id&&payload?.token)await cancelPendingPhotoUpload(payload.id,payload.token).catch(()=>false);
  assert(false,'Owner sign-in required.',403);
 }
 const audit=await beginDeveloperAudit(auth,'photo-upload-token',payload.id);
 try{
  const row=await getPhoto(payload.id);assert(row&&row.value.uploadUntil>Date.now()&&same(row.value.uploadHash,digest(String(payload.token||''))),'Photo upload permission expired.',403);
  assert(pathname===blobPathFor(photoBlobPath(payload.id)),'Invalid photo destination.');
  const size=Number(payload.size);assert(Number.isSafeInteger(size)&&size===Number(row.value.pendingSize||row.value.size)&&size>0&&size<=PHOTO_MAX_BYTES,'Photo size is not allowed.',413);
  const options={access:'private',callbackUrl:photoUploadCallbackUrl(req),allowedContentTypes:['image/jpeg'],maximumSizeInBytes:PHOTO_MAX_BYTES,addRandomSuffix:false,allowOverwrite:true,validUntil:Math.min(row.value.uploadUntil,Date.now()+10*60*1000),tokenPayload:JSON.stringify({id:payload.id,size,name:row.value.name})};
  return {options,audit};
 }catch(error){await finishDeveloperAudit(audit,'failed');throw error;}
}

export async function completePhotoUploadCallback({blob,tokenPayload}){
 let payload;try{payload=JSON.parse(tokenPayload||'{}');}catch{throw Object.assign(new Error('Invalid completed photo.'),{status:400});}
 assert(blob?.pathname===blobPathFor(photoBlobPath(payload.id)),'Invalid completed photo.');
 return completePhotoUpload(payload);
}

async function cancelUploadFromPayload(clientPayload){
 try{const payload=JSON.parse(clientPayload||'{}');if(payload.id&&payload.token)await cancelPendingPhotoUpload(payload.id,payload.token);}catch{}
}

export default async function handler(req,res){
 let audit=null,clientPayload='';
 try{
  headers(res);assert(req.method==='POST','Method not allowed.',405);
  if(req.body?.type!=='blob.upload-completed'){
   clientPayload=String(req.body?.payload?.clientPayload||'');guard(req,res);await rate('photo-upload:'+clientIp(req),100,3600000);
  }
  const result=await handleUpload({request:req,body:req.body,onBeforeGenerateToken:async(pathname,payload)=>{
   const prepared=await preparePhotoUpload(req,pathname,payload);audit=prepared.audit;return prepared.options;
  },onUploadCompleted:completePhotoUploadCallback});
  await finishDeveloperAudit(audit,'completed');return res.status(200).json(result);
 }catch(error){if(clientPayload)await cancelUploadFromPayload(clientPayload);await finishDeveloperAudit(audit,'failed');return fail(res,error);}
}
