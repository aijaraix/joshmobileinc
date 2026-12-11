import test from 'node:test';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memoryStore} from './memory-store.mjs';
import {useTestStore,writeJson,readJson,jobPath,accountPath} from '../lib/private-store.mjs';
import {digest,sign} from '../lib/auth.mjs';
import admin from '../api/admin.mjs';
import {photoUploadCallbackUrl} from '../api/photo-upload.mjs';
import {PHOTO_MAX_ORIGINAL_BYTES,savePhoto,updatePhoto,saveWorkPost,publishedPosts,publicPost,removePhoto} from '../lib/photo-library.mjs';

process.env.NODE_ENV='test';
useTestStore(memoryStore());

test('draft work posts and their photos stay out of the public list',async()=>{
 const photo=await savePhoto({name:'brake-job.jpg',size:1024,alt:'Brake assembly'});
 const draft=await saveWorkPost({title:'Brake service',caption:'Photos from brake service.',service:'Brake pads & rotors',vehicle:{year:'2018',make:'Honda',model:'Civic'},photoIds:[photo.id],status:'draft'},'joshmobileinc@gmail.com');
 assert.equal(draft.status,'draft');assert.equal((await publishedPosts()).some(post=>post.id===draft.id),false);
});

test('photo captions save privately and stay out of the public post projection',async()=>{
 const photo=await savePhoto({name:'brake-job.jpg',size:1024});
 const edited=await updatePhoto(photo.id,{caption:'Private repair note.'});
 assert.equal(edited.caption,'Private repair note.');
 const post=await saveWorkPost({title:'Brake service',caption:'Public service summary.',photoIds:[photo.id],status:'published',publicApproved:true},'joshmobileinc@gmail.com');
 const safe=publicPost(post);assert.equal(safe.caption,'Public service summary.');assert.equal(JSON.stringify(safe).includes('Private repair note.'),false);
});

test('public post projection omits job, customer, and owner fields',async()=>{
 const customerId='8c996bc8-8ab2-478e-a96b-0cf457dc4f1c',jobId='ef002fe8-6b6d-4a89-a3f6-97a8776425aa';
 const photo=await savePhoto({name:'service.jpg',size:1200});
 await writeJson(jobPath(jobId),{id:jobId,customerId,name:'Private Customer Name',year:'2020',make:'Toyota',model:'Camry'});
 const post=await saveWorkPost({title:'Filter service',caption:'Service photo.',service:'Cabin filter',photoIds:[photo.id],jobId,status:'published',publicApproved:true},'joshmobileinc@gmail.com');
 const safe=publicPost((await publishedPosts()).find(item=>item.id===post.id));
 assert.equal(safe.title,'Filter service');assert.deepEqual(safe.vehicle,{year:'2020',make:'Toyota',model:'Camry'});
 for(const key of ['jobId','customerId','updatedBy','name','phone','email'])assert.equal(Object.hasOwn(safe,key),false,`public response must not include ${key}`);
 assert.equal(JSON.stringify(safe).includes(customerId),false);assert.equal(JSON.stringify(safe).includes('Private Customer Name'),false);
});

test('published photos cannot be deleted until the post is unpublished',async()=>{
 const photo=await savePhoto({name:'work.jpg',size:500});
 const post=await saveWorkPost({title:'Work',caption:'Photo caption.',photoIds:[photo.id],status:'published',publicApproved:true},'joshmobileinc@gmail.com');
 await assert.rejects(()=>removePhoto(photo.id),/Unpublish the work post/);
 await saveWorkPost({...post,status:'draft'},'joshmobileinc@gmail.com');
 await removePhoto(photo.id);
 assert.equal((await publishedPosts()).some(item=>item.id===post.id),false);
});

test('photo publication requires explicit owner approval and drafts stay private by default',async()=>{
 const photo=await savePhoto({name:'private-until-approved.jpg',size:500});
 await assert.rejects(()=>saveWorkPost({title:'Work',caption:'Caption',photoIds:[photo.id],status:'published'},'joshmobileinc@gmail.com'),/explicitly approve/);
 const draft=await saveWorkPost({title:'Work',caption:'Caption',photoIds:[photo.id],status:'draft'},'joshmobileinc@gmail.com');
 assert.equal(draft.publicApproved,false);assert.equal((await publishedPosts()).some(post=>post.id===draft.id),false);
 const published=await saveWorkPost({...draft,status:'published',publicApproved:true},'joshmobileinc@gmail.com');
 assert.equal(published.publicApproved,true);assert.equal((await publishedPosts()).some(post=>post.id===published.id),true);
 const unshared=await saveWorkPost({...published,status:'draft',publicApproved:false},'joshmobileinc@gmail.com');
 assert.equal(unshared.publicApproved,false);assert.equal((await publishedPosts()).some(post=>post.id===unshared.id),false);
});

test('paired before and after IDs must be selected together',async()=>{
 const photo=await savePhoto({name:'before.jpg',size:500});
 await assert.rejects(()=>saveWorkPost({title:'Work',caption:'Caption',photoIds:[photo.id],beforePhotoId:photo.id,status:'draft'},'joshmobileinc@gmail.com'),/Choose both a before and an after/);
});


async function ownerCookie(email){const sid=randomBytes(32).toString('hex'),hash='photo-test-password-hash',exp=Date.now()+60000;if(!await readJson(accountPath(email)))await writeJson(accountPath(email),{hash});await writeJson(`sessions/${digest(sid)}.json`,{email,exp,version:digest(hash)});return '__Host-jm_admin='+sign({email,sid,exp});}
async function adminCall(action,method,cookie,body){const req={method,query:{action},headers:{origin:'https://joshmobileinc.com','content-type':'application/json',cookie},body};const result={status:200,headers:{},data:null};const res={setHeader(key,value){result.headers[key.toLowerCase()]=value;},status(value){result.status=value;return this;},json(value){result.data=value;return result;},end(){return result;}};await admin(req,res);return result;}
test('photo reads and upload permission are restricted to the Josh owner account',async()=>{process.env.JM_SESSION_SECRET=randomBytes(48).toString('hex');const owner=await ownerCookie('joshmobileinc@gmail.com'),manager=await ownerCookie('sholom@aicreates.ai');assert.equal((await adminCall('photos','GET',manager)).status,403);assert.equal((await adminCall('photo-upload-token','POST',manager,{files:[{name:'test.jpg',size:500,originalSize:800}]})).status,403);const result=await adminCall('photo-upload-token','POST',owner,{files:[{name:'test.jpg',size:500,originalSize:800}]});assert.equal(result.status,201);assert.equal(result.data.uploads.length,1);const uploaded=result.data.uploads[0],prefix=process.env.VERCEL_ENV==='preview'?'preview/':'';assert.equal(uploaded.path,prefix+'work-photo-media/'+uploaded.id+'.jpg');});

test('photo uploads allow large but bounded phone originals',async()=>{
 assert.equal(PHOTO_MAX_ORIGINAL_BYTES,50*1024*1024);
 process.env.JM_SESSION_SECRET=randomBytes(48).toString('hex');const owner=await ownerCookie('joshmobileinc@gmail.com');
 const ok=await adminCall('photo-upload-token','POST',owner,{files:[{name:'phone.jpg',size:500,originalSize:50*1024*1024}]});assert.equal(ok.status,201);
 const tooLarge=await adminCall('photo-upload-token','POST',owner,{files:[{name:'phone.jpg',size:500,originalSize:50*1024*1024+1}]});assert.equal(tooLarge.status,413);assert.match(tooLarge.data.error,/50 MB/);
});

test('owner photo and parts entry points are visible from the dashboard home and job details',()=>{
 const html=readFileSync(new URL('../public/owner/index.html',import.meta.url),'utf8'),dashboard=readFileSync(new URL('../public/owner/dashboard.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/owner/dashboard.css',import.meta.url),'utf8');
 assert(html.includes('id="overview-photos-action"')&&html.includes('data-go-section="photos">Open Photos'));
 assert(html.includes('id="overview-parts-action"')&&html.includes('data-go-section="parts">Open parts quotes'));
 assert(html.includes('id="create-parts-request"')&&html.includes('＋ Parts quote'));
 assert(html.includes('class="workspace-grid parts-grid" id="parts-grid"'));
 assert.match(css,/@media\(max-width:600px\)\{\s*\.photo-library-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(css,/\.rightnav a,\.rightnav \.linkbtn\{white-space:nowrap/);
 assert(dashboard.includes("photosNav.hidden=!workspace")&&dashboard.includes("$('overview-photos-action').hidden=!workspace"));
});

test('phone photo picker accepts HEIC and upload errors keep an accessible retry action',()=>{
 const html=readFileSync(new URL('../public/owner/index.html',import.meta.url),'utf8'),client=readFileSync(new URL('../public/photo-upload-client.js',import.meta.url),'utf8'),photos=readFileSync(new URL('../public/owner/photos.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/owner/dashboard.css',import.meta.url),'utf8');
 assert.match(html,/id="photo-camera-input"[^>]*accept="image\/\*"[^>]*capture="environment"/);
 assert.match(html,/image\/heic.*image\/heif/);assert.match(html,/photo-upload-progress/);assert.match(html,/role="status" aria-live="polite"/);
 assert.match(client,/convertHeicInWorker/);assert.doesNotMatch(client,/heic2any/);assert.match(client,/50\*1024\*1024/);assert.match(client,/Could not confirm \$\{name\} was saved in time/);assert.match(client,/await Promise\.all\(uploads\.slice\(i\)\.map\(cancelPhotoUpload\)\)/);assert.match(client,/phase:'failed'/);assert.match(photos,/bar\.hidden=event\.phase==='failed'/);assert.match(photos,/event\.percentage/);assert.match(photos,/event\.phase==='finalizing'\?'Confirming'/);assert.match(photos,/message\.classList\.toggle\('is-error',isError\)/);assert.match(photos,/photo-upload-retry/);assert.match(photos,/processFiles\(retryFiles,retryReplaceIds\)/);assert.match(html,/id="photo-upload-retry"[^>]*hidden>Retry selected upload/);assert.match(css,/photo-upload-retry\{margin:0 8px 8px 0;min-height:44px\}/);assert.match(css,/photo-upload-status\.is-error/);
});

test('upload callbacks stay on the preview host and production uses the canonical site host',()=>{
 const oldEnv=process.env.VERCEL_ENV,oldUrl=process.env.VERCEL_URL;delete process.env.VERCEL_ENV;process.env.VERCEL_URL='joshmobileinc-git-feat-photo-library-aicreatesai.vercel.app';
 assert.equal(photoUploadCallbackUrl({headers:{host:'joshmobileinc.com'}}),'https://joshmobileinc.com/api/photo-upload');
 assert.equal(photoUploadCallbackUrl({headers:{'x-forwarded-host':'joshmobileinc-git-feat-photo-library-aicreatesai.vercel.app'}}),'https://joshmobileinc-git-feat-photo-library-aicreatesai.vercel.app/api/photo-upload');
 assert.equal(photoUploadCallbackUrl({headers:{host:'evil.example'}}),'https://joshmobileinc-git-feat-photo-library-aicreatesai.vercel.app/api/photo-upload');
 process.env.VERCEL_ENV='production';assert.equal(photoUploadCallbackUrl({headers:{'x-forwarded-host':'joshmobileinc-git-feat-photo-library-aicreatesai.vercel.app'}}),'https://joshmobileinc.com/api/photo-upload');
 if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;if(oldUrl===undefined)delete process.env.VERCEL_URL;else process.env.VERCEL_URL=oldUrl;
});

test('photo APIs use the configured owner identity and keep image routes out of search indexes',()=>{
 const upload=readFileSync(new URL('../api/photo-upload.mjs',import.meta.url),'utf8'),photoImage=readFileSync(new URL('../api/photo-image.mjs',import.meta.url),'utf8'),workImage=readFileSync(new URL('../api/work-image.mjs',import.meta.url),'utf8'),html=readFileSync(new URL('../public/work.html',import.meta.url),'utf8'),gallery=readFileSync(new URL('../public/work.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/work.css',import.meta.url),'utf8');
 assert(upload.includes('canUseOwnerWorkspace(auth)'));assert(upload.includes('cancelPendingPhotoUpload'));assert(photoImage.includes('canUseOwnerWorkspace(user)'));assert(workImage.includes("setHeader('X-Robots-Tag','noindex, nofollow')"));
 assert(html.includes('work-empty-state')===false);assert(gallery.includes('More work stories are on the way.')&&gallery.includes('href="/#book"'));
 assert(css.includes('@media(max-width:600px)')&&css.includes('@media(max-width:760px)'));
});
