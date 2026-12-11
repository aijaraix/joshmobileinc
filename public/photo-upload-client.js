import {upload} from '@vercel/blob/client';
import {convertHeicInWorker,convertWithTimeout} from '../lib/heic-conversion.mjs';

const api=async(action,body,signal)=>{
 const response=await fetch(`/api/admin?action=${encodeURIComponent(action)}`,{
  method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',...(signal?{signal}:{})
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'Photo request failed.');
 return data;
};
const progressMessage=error=>String(error?.message||'Upload did not finish.').replace(/[\r\n]+/g,' ').slice(0,180);

function decode(file){
 return new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(file),image=new Image();
  image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
  image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Choose a valid JPEG, PNG, or WebP photo.'));};
  image.src=url;
 });
}

async function compress(file){
 const heic=/^image\/(heic|heif)(?:-sequence)?$/i.test(file.type)||/\.(heic|heif)$/i.test(file.name);
 if(file.size>50*1024*1024)throw new Error(`${file.name} is larger than the 50 MB original photo limit.`);
 if(!heic&&!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPEG, PNG, WebP, or HEIC/HEIF photo.');
 let source=file;
 if(heic)source=await convertWithTimeout(file.name,signal=>convertHeicInWorker(file,signal));
 const image=source instanceof Blob?await decode(source):source;
 const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
 const scale=Math.min(1,2048/Math.max(width,height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
 const context=canvas.getContext('2d',{alpha:false});if(!context)throw new Error(`Could not resize ${file.name}.`);
 context.drawImage(image,0,0,canvas.width,canvas.height);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.82));
 if(!blob)throw new Error(`Could not resize ${file.name}.`);
 if(blob.size>3*1024*1024)throw new Error(`${file.name} is still over 3 MB after resizing. Try a smaller image.`);
 return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg',lastModified:Date.now()});
}

async function confirmPhotoUpload(permission,name){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15_000);
 try{return await api('photo-upload-complete',{id:permission.id,size:permission.size},controller.signal);}
 catch(error){
  if(controller.signal.aborted)throw new Error(`Could not confirm ${name} was saved in time. Check the Photos library before uploading it again.`);
  throw error;
 }finally{clearTimeout(timeout);}
}

async function cancelPhotoUpload(permission){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5_000);
 try{await api('photo-upload-cancel',{id:permission.id,token:permission.token},controller.signal);}
 catch{}
 finally{clearTimeout(timeout);}
}

export async function uploadPhotos(files,onProgress,{replaceIds=[]}={}){
 if(!files.length||files.length>20)throw new Error('Choose between 1 and 20 photos.');
 const prepared=[];
 for(let i=0;i<files.length;i++){
  const source=files[i];onProgress?.({index:i,total:files.length,name:source.name,phase:'preparing',percentage:0});
  try{prepared.push({file:await compress(source),originalSize:source.size,name:source.name,id:replaceIds[i]||''});}
  catch(error){onProgress?.({index:i,total:files.length,name:source.name,phase:'failed',percentage:0,reason:progressMessage(error)});throw error;}
 }
 const {uploads}=await api('photo-upload-token',{files:prepared.map(item=>({name:item.name,size:item.file.size,originalSize:item.originalSize,...(item.id?{id:item.id}:{})}))});
 if(!Array.isArray(uploads)||uploads.length!==prepared.length)throw new Error('The photo upload permission was incomplete. Refresh the Photos library before continuing.');
 const results=[];
 for(let i=0;i<prepared.length;i++){
  const entry=prepared[i],permission=uploads[i],controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),90_000);
  try{
   await upload(permission.path,entry.file,{access:'private',handleUploadUrl:'/api/photo-upload',clientPayload:JSON.stringify({id:permission.id,token:permission.token,size:permission.size}),contentType:'image/jpeg',abortSignal:controller.signal,onUploadProgress:event=>onProgress?.({index:i,total:prepared.length,name:entry.name,phase:'uploading',percentage:Math.round(event.percentage||0)})});
   onProgress?.({index:i,total:prepared.length,name:entry.name,phase:'finalizing',percentage:100});
   await confirmPhotoUpload(permission,entry.name);
   results.push(permission.id);onProgress?.({index:i,total:prepared.length,name:entry.name,phase:'complete',percentage:100});
  }catch(error){await Promise.all(uploads.slice(i).map(cancelPhotoUpload));onProgress?.({index:i,total:prepared.length,name:entry.name,phase:'failed',percentage:0,reason:progressMessage(error)});throw error;}
  finally{clearTimeout(timeout);}
 }
 return results;
}
