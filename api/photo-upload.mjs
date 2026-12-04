import {handleUpload} from '@vercel/blob/client';
import {digest,same,assert,headers,fail,guard} from '../lib/auth.mjs';
import {session,ownerEmail} from './admin.mjs';
import {headMedia,getPrivateBlob,remove,rate,clientIp} from '../lib/private-store.mjs';
import {getPhoto,photoBlobPath,savePhoto,updatePhoto,PHOTO_MAX_BYTES} from '../lib/photo-library.mjs';

export function photoUploadCallbackUrl(req={}){
 const requestHost=String(req.headers?.['x-forwarded-host']||req.headers?.host||'').split(',')[0].trim().toLowerCase().replace(/:\d+$/,'');
 if(process.env.VERCEL_ENV==='production'||requestHost==='joshmobileinc.com'||requestHost==='www.joshmobileinc.com')return 'https://joshmobileinc.com/api/photo-upload';
 const previewHost=String(process.env.VERCEL_URL||'').trim().replace(/^https?:\/\//i,'').replace(/\/$/,'').toLowerCase();
 const host=/^joshmobileinc(?:-[a-z0-9-]+)?\.vercel\.app$/.test(requestHost)?requestHost:/^joshmobileinc(?:-[a-z0-9-]+)?\.vercel\.app$/.test(previewHost)?previewHost:'';
 return host?`https://${host}/api/photo-upload`:'https://joshmobileinc.com/api/photo-upload';
}

export default async function handler(req,res){try{
 headers(res);assert(req.method==='POST','Method not allowed.',405);if(req.body?.type!=='blob.upload-completed'){guard(req,res);await rate('photo-upload:'+clientIp(req),100,3600000);}
 const result=await handleUpload({request:req,body:req.body,onBeforeGenerateToken:async(pathname,clientPayload)=>{
  let payload;try{payload=JSON.parse(clientPayload||'{}');}catch{throw new Error('Invalid photo upload.');}
  const auth=await session(req);assert(auth?.email===ownerEmail(),'Owner sign-in required.',403);
  const row=await getPhoto(payload.id);assert(row&&row.value.uploadUntil>Date.now()&&same(row.value.uploadHash,digest(String(payload.token||''))),'Photo upload permission expired.',403);
  assert(pathname===photoBlobPath(payload.id),'Invalid photo destination.');assert(Number(payload.size)===Number(row.value.pendingSize||row.value.size)&&Number(payload.size)>0&&Number(payload.size)<=PHOTO_MAX_BYTES,'Photo size is not allowed.',413);
  return {access:'private',callbackUrl:photoUploadCallbackUrl(req),allowedContentTypes:['image/jpeg'],maximumSizeInBytes:PHOTO_MAX_BYTES,addRandomSuffix:false,allowOverwrite:true,validUntil:Math.min(row.value.uploadUntil,Date.now()+10*60*1000),tokenPayload:JSON.stringify({id:payload.id,size:Number(payload.size),name:row.value.name})};
 },onUploadCompleted:async({blob,tokenPayload})=>{
  const payload=JSON.parse(tokenPayload);assert(blob.pathname===photoBlobPath(payload.id),'Invalid completed photo.');const head=await headMedia(blob.pathname);assert(head.size===payload.size,'The uploaded photo size does not match.');const file=await getPrivateBlob(blob.pathname);assert(file,'Uploaded photo was not found.',404);const reader=file.stream.getReader();let bytes=Buffer.alloc(0);try{while(bytes.length<3){const part=await reader.read();if(part.done)break;bytes=Buffer.concat([bytes,Buffer.from(part.value)]);}}finally{await reader.cancel().catch(()=>{});}if(!(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)){await remove(blob.pathname);assert(false,'The upload must be a valid JPEG photo.',400);}await savePhoto({id:payload.id,name:payload.name,size:payload.size});
 }});return res.status(200).json(result);
}catch(error){return fail(res,error);}}
