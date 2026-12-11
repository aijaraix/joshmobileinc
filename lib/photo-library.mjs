import {randomUUID} from 'node:crypto';
import {assert,text,digest,same} from './auth.mjs';
import {listAll,readJson,writeJson,remove,headMedia,getPrivateBlob,jobById,customerById,relativePath} from './private-store.mjs';

export const PHOTO_MAX_BYTES=3*1024*1024;
export const PHOTO_MAX_ORIGINAL_BYTES=50*1024*1024;
export const PHOTO_MAX_BATCH=20;
export const photoPath=id=>`work-photos/${id}.json`;
export const photoBlobPath=id=>`work-photo-media/${id}.jpg`;
export const postPath=id=>`work-posts/${id}.json`;
const uuid=value=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value||''));
const stamp=()=>new Date().toISOString();
async function all(prefix){const files=await listAll(prefix,2000),rows=[];for(const file of files){const row=await readJson(relativePath(file.pathname));if(row)rows.push(row.value);}return rows;}
export async function allPhotos(){return (await all('work-photos/')).sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)||(b.createdAt||'').localeCompare(a.createdAt||''));}
export async function allWorkPosts(){return (await all('work-posts/')).sort((a,b)=>(b.publishedAt||b.updatedAt||'').localeCompare(a.publishedAt||a.updatedAt||''));}
export async function publishedPosts(){return (await allWorkPosts()).filter(post=>post.status==='published'&&post.publicApproved===true).map(publicPost);}
export function publicPost(post){return {id:post.id,title:post.title,caption:post.caption,service:post.service||'',vehicle:post.vehicle||{},photoIds:post.photoIds||[],beforePhotoId:post.beforePhotoId||'',afterPhotoId:post.afterPhotoId||'',publishedAt:post.publishedAt||'',updatedAt:post.updatedAt||''};}
export async function savePhoto(input){
 const id=input.id||randomUUID();assert(uuid(id),'Invalid photo ID.');const prior=await readJson(photoPath(id));assert(!input.id||prior,'Photo not found.',404);const name=text(input.name||prior?.value?.name||'Photo',180);
 const next={...(prior?.value||{}),id,name,type:'image/jpeg',status:'ready',size:Number(input.size??prior?.value?.pendingSize??prior?.value?.size??0),caption:text(input.caption??prior?.value?.caption??'',500),alt:text(input.alt??prior?.value?.alt??'',240),tags:Array.isArray(input.tags)?[...new Set(input.tags.map(tag=>text(tag,40).toLowerCase()).filter(Boolean))].slice(0,12):(prior?.value?.tags||[]),sortOrder:Number.isFinite(input.sortOrder)?input.sortOrder:(prior?.value?.sortOrder??Date.now()),createdAt:prior?.value?.createdAt||stamp(),updatedAt:stamp(),uploadHash:'',uploadUntil:0};delete next.pendingSize;
 assert(next.size>0&&next.size<=PHOTO_MAX_BYTES,'Compressed photos must be 3 MB or smaller.');await writeJson(photoPath(id),next,prior?.etag);return next;
}
export async function createPendingPhoto(input){
 const id=randomUUID(),prior=await readJson(photoPath(id)),row={id,name:text(input.name||'Photo',180),type:'image/jpeg',size:Number(input.size),status:'pending',alt:'',tags:[],sortOrder:Date.now(),createdAt:stamp(),updatedAt:stamp(),uploadHash:input.uploadHash,uploadUntil:Date.now()+10*60*1000};
 assert(Number.isSafeInteger(row.size)&&row.size>0&&row.size<=PHOTO_MAX_BYTES,'Each compressed photo must be 3 MB or smaller.');await writeJson(photoPath(id),row,prior?.etag);return row;
}
export async function getPhoto(id){return uuid(id)?readJson(photoPath(id)):null;}
export async function updatePhoto(id,change){const row=await getPhoto(id);assert(row,'Photo not found.',404);const old=row.value,next={...old,...change,id,updatedAt:stamp()};await writeJson(photoPath(id),next,row.etag);return next;}
async function discardFailedUpload(row,path){
 const id=row.value.id;
 if(row.value.status==='pending')await Promise.all([remove(photoPath(id)),removeBlobIfPresent(path)]);
 else if(row.value.pendingSize){await removeBlobIfPresent(path);await updatePhoto(id,{uploadHash:'',uploadUntil:0,pendingSize:undefined});}
}
function missingBlob(error){return error?.name==='BlobNotFoundError'||Number(error?.status||error?.statusCode)===404||/\b(?:blob\s+)?(?:was\s+)?not\s+found\b|\bdoes\s+not\s+exist\b|\bno such blob\b/i.test(String(error?.message||''));}
async function removeBlobIfPresent(path){try{await remove(path);}catch(error){if(!missingBlob(error))throw error;}}
export async function cancelPendingPhotoUpload(id,token){
 const row=await getPhoto(id);if(!row||!row.value.uploadHash||!same(row.value.uploadHash,digest(String(token||''))))return false;
 const blobPath=photoBlobPath(id);
 if(row.value.status==='pending'){await Promise.all([remove(photoPath(id)),removeBlobIfPresent(blobPath)]);return true;}
 if(row.value.pendingSize){await updatePhoto(id,{uploadHash:'',uploadUntil:0,pendingSize:undefined});return true;}
 return false;
}
export async function completePhotoUpload(input={}){
 const id=text(input.id,80),row=await getPhoto(id);assert(row,'Photo not found.',404);
 const size=Number(input.size),expected=Number(row.value.pendingSize??row.value.size);
 const path=photoBlobPath(id),definitiveFailure=async(message,status)=>{await discardFailedUpload(row,path);assert(false,message,status);};
 if(!Number.isSafeInteger(size)||size<=0||size>PHOTO_MAX_BYTES)return definitiveFailure('Compressed photos must be 3 MB or smaller.',413);
 if(size!==expected)return definitiveFailure('The uploaded photo size does not match.',400);
 let head;
 try{head=await headMedia(path);}catch(error){if(missingBlob(error))return definitiveFailure('Uploaded photo was not found.',404);throw error;}
 if(!head)return definitiveFailure('Uploaded photo was not found.',404);
 if(head.size!==size)return definitiveFailure('The uploaded photo size does not match.',400);
 if(head.contentType&&String(head.contentType).toLowerCase()!=='image/jpeg')return definitiveFailure('The upload must be a valid JPEG photo.',400);
 let file;
 try{file=await getPrivateBlob(path);}catch(error){if(missingBlob(error))return definitiveFailure('Uploaded photo was not found.',404);throw error;}
 if(!file)return definitiveFailure('Uploaded photo was not found.',404);
 const reader=file.stream.getReader(),parts=[];let byteCount=0;
 try{while(byteCount<3){const part=await reader.read();if(part.done)break;const bytes=Buffer.from(part.value);parts.push(bytes);byteCount+=bytes.length;}}finally{await reader.cancel().catch(()=>{});}
 const magic=Buffer.concat(parts,byteCount);if(!(magic[0]===255&&magic[1]===216&&magic[2]===255))return definitiveFailure('The upload must be a valid JPEG photo.',400);
 if(row.value.status==='ready'&&!row.value.pendingSize&&row.value.size===size)return row.value;
 try{return await savePhoto({id,name:text(input.name||row.value.name,180),size});}
 catch(error){const latest=await getPhoto(id);if(latest?.value?.status==='ready'&&!latest.value.pendingSize&&latest.value.size===size)return latest.value;throw error;}
}
export async function removePhoto(id){const row=await getPhoto(id);assert(row,'Photo not found.',404);const posts=await allWorkPosts();assert(!posts.some(post=>post.status==='published'&&(post.photoIds||[]).includes(id)),'Unpublish the work post before deleting a public photo.',409);for(const post of posts.filter(item=>item.status==='draft'&&(item.photoIds||[]).includes(id))){const current=await readJson(postPath(post.id));if(!current)continue;const photoIds=post.photoIds.filter(photoId=>photoId!==id);await writeJson(postPath(post.id),{...post,photoIds,beforePhotoId:post.beforePhotoId===id?'':post.beforePhotoId,afterPhotoId:post.afterPhotoId===id?'':post.afterPhotoId,updatedAt:stamp()},current.etag);}await remove(photoPath(id));await remove(photoBlobPath(id));return true;}
export async function saveWorkPost(input,user){
 const id=input.id||randomUUID();assert(uuid(id),'Invalid work post ID.');const current=await readJson(postPath(id));assert(!input.id||current,'Work post not found.',404);const photoIds=Array.isArray(input.photoIds)?[...new Set(input.photoIds.filter(uuid))].slice(0,30):[];assert(photoIds.length>0,'Choose at least one photo.');
 const photoRows=await Promise.all(photoIds.map(getPhoto));assert(photoRows.every(row=>row?.value?.status==='ready'),'Every selected photo must finish uploading first.',409);
 let job=null,customerId='';if(input.jobId){assert(uuid(input.jobId),'Choose a valid job record.');const jobRow=await jobById(input.jobId);assert(jobRow,'Linked job not found.',404);job=jobRow.value;customerId=job.customerId||'';}
 if(input.customerId){assert(uuid(input.customerId),'Choose a valid customer record.');assert(await customerById(input.customerId),'Linked customer not found.',404);customerId=input.customerId;}
 const vehicle={year:text(input.vehicle?.year??job?.year??'',4),make:text(input.vehicle?.make??job?.make??'',50),model:text(input.vehicle?.model??job?.model??'',60)};
 const title=text(input.title,120),caption=text(input.caption,500),service=text(input.service,100),status=input.status==='published'?'published':'draft',beforePhotoId=text(input.beforePhotoId,80),afterPhotoId=text(input.afterPhotoId,80);
 assert(Boolean(beforePhotoId)===Boolean(afterPhotoId),'Choose both a before and an after photo, or leave both unpaired.');assert(!beforePhotoId||photoIds.includes(beforePhotoId)&&photoIds.includes(afterPhotoId),'Select both paired photos for this work post.');assert(!beforePhotoId||beforePhotoId!==afterPhotoId,'Choose two different photos for a before and after pair.');
 const savedAt=stamp(),publicApproved=status==='published'&&input.publicApproved===true,next={...(current?.value||{}),id,title,caption,service,vehicle,photoIds,beforePhotoId,afterPhotoId,jobId:job?.id||'',customerId,status,publicApproved,createdAt:current?.value?.createdAt||savedAt,updatedAt:savedAt,publishedAt:status==='published'?(current?.value?.publishedAt||savedAt):'',updatedBy:user};
 if(status==='published'){assert(title&&caption,'Add a title and caption before publishing.',400);assert(publicApproved,'Review the selected photos and text, then explicitly approve them for public display.',400);}
 await writeJson(postPath(id),next,current?.etag);return next;
}
export async function removeWorkPost(id){const row=await readJson(postPath(id));assert(row,'Work post not found.',404);await remove(postPath(id));return true;}
export async function publishedPhoto(id){const row=await getPhoto(id);if(!row||row.value.status!=='ready')return null;const posts=await publishedPosts();return posts.some(post=>post.photoIds.includes(id))?row.value:null;}
