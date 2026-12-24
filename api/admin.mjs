import {randomUUID,randomBytes} from 'node:crypto';
import {sendTelegramTest} from '../lib/telegram.mjs';
import {ADMINS,SECRET,text,digest,same,passwordHash,verifyPassword,sign,unsign,cookie,cookieFrom,guard,body,assert,fail,developerCredentials,developerAccessEnvEnabled} from '../lib/auth.mjs';
import {
 available,readJson,writeJson,remove,account,accountPath,rate,clientIp,jobById,jobPath,allJobs,
 customerById,customerPath,allCustomers,vehicleById,vehiclePath,allVehicles,partsRequestById,
 partsRequestPath,allPartsRequests,listAll,serviceCatalogPath,partsSettingsPath,customerQuotePath,getMedia,mediaPath,
 withScheduleLock,reserveReference,releaseReference,touchJobs,jobMarker,relativePath,blobPathFor
} from '../lib/private-store.mjs';
import {settings,validateSettings,SETTINGS_PATH,enforceConfirmedSlot,confirmedConflicts} from '../lib/availability.mjs';
import {pricingFields} from '../lib/staff-pricing.mjs';
import {
 APPOINTMENT_STATUSES,customerFields,vehicleFields,jobContactSnapshot,jobVehicleSnapshot,
 customerCandidateFromJob,matchingCustomers,matchingVehicles,normalizeJobStatus
} from '../lib/crm.mjs';
import {overlappingAppointments,appointmentOverlapWarning} from '../public/owner/crm-model.mjs';
import {
 DEFAULT_PARTS_SETTINGS,partsReadiness,partsRequestFields,supplierQuoteFields,
 validatePartsSettings,proposedEstimate,categoryForService
} from '../lib/parts-workflow.mjs';
import {notifyNewRequest} from '../lib/notifications.mjs';
import {ownerPushStatus,ownerPushRequestStatus,saveOwnerPushSubscription,removeOwnerPushSubscription,sendOwnerPushTest,retryOwnerPushRequest} from '../lib/push.mjs';
import {aggregateValue,validMonth} from '../lib/value-analytics.mjs';
import {createQuoteToken,hashQuoteToken,publicQuoteSnapshot,squarePaymentUrl} from '../lib/customer-quotes.mjs';
import {PHOTO_MAX_BATCH,PHOTO_MAX_ORIGINAL_BYTES,PHOTO_MAX_BYTES,allPhotos,allWorkPosts,createPendingPhoto,getPhoto,savePhoto,updatePhoto,completePhotoUpload,cancelPendingPhotoUpload,removePhoto,saveWorkPost,removeWorkPost,photoBlobPath} from '../lib/photo-library.mjs';
import {resolveGoogleReviewUrl} from '../public/owner/review-links.mjs';

const ok=(res,data={},status=200)=>res.status(status).json({ok:true,...data});
const now=()=>new Date().toISOString();
export const ownerEmail=()=>ADMINS[0];
const DEVELOPER_ACCESS_PATH='settings/developer-access.json';
const DEVELOPER_AUDIT_PREFIX='developer-audit/';
export const canUseOwnerWorkspace=user=>typeof user==='string'?user===ownerEmail()||user===developerCredentials()?.email:user?.role==='owner'||user?.role==='developer';
const ownerToggleDefault=()=>process.env.VERCEL_ENV==='preview';
async function ownerDeveloperAccessEnabled(){const row=await readJson(DEVELOPER_ACCESS_PATH);return typeof row?.value?.enabled==='boolean'?row.value.enabled:ownerToggleDefault();}
async function developerAccessEnabled(){return Boolean(developerCredentials())&&developerAccessEnvEnabled()&&await ownerDeveloperAccessEnabled();}
async function developerAccessState(){const credentials=developerCredentials(),ownerEnabled=await ownerDeveloperAccessEnabled(),environmentEnabled=developerAccessEnvEnabled();return {ownerEnabled,environmentEnabled,credentialsConfigured:Boolean(credentials),enabled:Boolean(credentials)&&ownerEnabled&&environmentEnabled};}
async function createAuditEntry({who,role,action,target='',status='started'}){
 const entry={id:randomUUID(),at:now(),who,role,action,what:action,target,status},path=DEVELOPER_AUDIT_PREFIX+entry.id+'.json',stored=await writeJson(path,entry);
 return {path,entry,etag:stored.etag};
}
async function finishAuditEntry(audit,status){if(!audit)return;try{await writeJson(audit.path,{...audit.entry,status,completedAt:now()},audit.etag);}catch(error){console.error('Developer audit completion failed',error.name||'Error');}}
export async function beginDeveloperAudit(user,action,target=''){
 if(user?.role!=='developer')return null;
 return createAuditEntry({who:user.email,role:'developer',action:text(action,80).replace(/[^a-zA-Z0-9_-]/g,''),target:text(target,80).replace(/[^a-zA-Z0-9_-]/g,''),status:'started'});
}
export async function finishDeveloperAudit(audit,status){return finishAuditEntry(audit,status);}
async function developerAuditEntries(){
 const files=await listAll(DEVELOPER_AUDIT_PREFIX,2000),rows=[];
 for(let i=0;i<files.length;i+=12){rows.push(...await Promise.all(files.slice(i,i+12).map(async file=>(await readJson(relativePath(file.pathname)))?.value||null)));}
 return rows.filter(Boolean).sort((a,b)=>String(b.at||'').localeCompare(String(a.at||''))).slice(0,100);
}
const developerRestrictedAction=action=>action==='archive-customer'||/(password|payout|billing)/i.test(action)||/(delete|remove|purge)[-_]customer|customer[-_](delete|remove|purge)/i.test(action);
const activeStatuses=new Set(APPOINTMENT_STATUSES);
const websiteRequest=job=>job?.source!=='manual';
const DEFAULT_SERVICE_CATALOG=Object.freeze([
 {id:'brakes',kind:'service',name:'Brake pads & rotors',active:true,costCents:null,defaultPartsCents:null,defaultLaborCents:null},
 {id:'suspension',kind:'service',name:'Suspension',active:true,costCents:null,defaultPartsCents:null,defaultLaborCents:null},
 {id:'ignition',kind:'service',name:'Spark plugs & ignition coils',active:true,costCents:null,defaultPartsCents:null,defaultLaborCents:null},
 {id:'engine-filter',kind:'service',name:'Engine air filter',active:true,costCents:null,defaultPartsCents:null,defaultLaborCents:null},
 {id:'cabin-filter',kind:'service',name:'Cabin air filter',active:true,costCents:null,defaultPartsCents:null,defaultLaborCents:null},
 {id:'inspection',kind:'service',name:'Vehicle inspection',active:true,costCents:null,defaultPartsCents:null,defaultLaborCents:null},
 {id:'other',kind:'service',name:'Not sure / something else',active:true,costCents:null,defaultPartsCents:null,defaultLaborCents:null}
]);

async function startSession(email,hash,res){
 const role=email===ownerEmail()?'owner':email===developerCredentials()?.email?'developer':'manager';
 const sid=randomBytes(32).toString('hex'),exp=Date.now()+43200000;
 await writeJson(`sessions/${digest(sid)}.json`,{email,role,exp,version:digest(hash)});
 res.setHeader('Set-Cookie',cookie(sign({email,role,sid,exp})));
}
export async function session(req){
 const data=unsign(cookieFrom(req));
 if(!data||!/^[a-f0-9]{64}$/.test(data.sid||''))return null;
 const stored=await readJson(`sessions/${digest(data.sid)}.json`);
 if(!stored||stored.value.email!==data.email||stored.value.exp<=Date.now())return null;
 if(data.role==='developer'){
  const credentials=developerCredentials();if(!credentials||data.email!==credentials.email||stored.value.role!=='developer'||!await developerAccessEnabled()||stored.value.version!==digest(credentials.hash))return null;
  return {...data,role:'developer'};
 }
 if(!ADMINS.includes(data.email))return null;
 const person=await account(data.email),role=data.email===ownerEmail()?'owner':'manager',tokenRole=data.role||role,storedRole=stored.value.role||role;
 return person&&tokenRole===role&&storedRole===role&&stored.value.version===digest(person.value.hash)?{...data,role}:null;
}
function publicJob(job){const {uploadHash,uploadUntil,continuationHash,intakeHash,...safe}=job;return safe;}
const activity=(who,kind,message)=>({id:randomUUID(),at:now(),by:who,kind,text:message});
const field=(source,key,max,prior='')=>Object.hasOwn(source,key)?text(source[key],max):prior;
const copyVehicle=vehicle=>vehicle?{year:vehicle.year||'',make:vehicle.make||'',model:vehicle.model||'',trim:vehicle.trim||'',engine:vehicle.engine||'',vin:vehicle.vin||'',mileage:vehicle.mileage??null,licensePlate:vehicle.licensePlate||'',vehicleNotes:vehicle.notes||''}:{};
const dateValue=value=>{const parsed=Date.parse(String(value||''));assert(Number.isFinite(parsed),'Use a valid appointment date and time.',400);return new Date(parsed).toISOString();};
const requiresAppointmentTime=status=>activeStatuses.has(status);

function normalizeCatalogItem(input={},prior={}){
 const id=text(input.id===undefined?prior.id||'':input.id,80).toLowerCase().replace(/[^a-z0-9_-]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
 assert(id,'Catalog item ID is required.',400);
 const kind=String(input.kind===undefined?prior.kind||'service':input.kind);assert(['service','part'].includes(kind),'Choose service or common part.',400);
 const name=text(input.name===undefined?prior.name||'':input.name,100);assert(name,'Enter a catalog item name.',400);
 const parse=(key,stored)=>{const raw=input[key]===undefined?(prior[stored]===null||prior[stored]===undefined?'':(prior[stored]/100).toFixed(2)):input[key];if(raw===''||raw===null)return null;assert(/^\d{1,7}(?:\.\d{1,2})?$/.test(String(raw).trim()),`${key} must be a nonnegative dollar amount with up to two decimals.`,400);return Math.round(Number(raw)*100);};
 return {id,kind,name,active:input.active===undefined?prior.active!==false:Boolean(input.active),costCents:parse('cost','costCents'),defaultPartsCents:parse('defaultParts','defaultPartsCents'),defaultLaborCents:parse('defaultLabor','defaultLaborCents')};
}
async function catalog(){const row=await readJson(serviceCatalogPath),input=Array.isArray(row?.value?.items)?row.value.items:DEFAULT_SERVICE_CATALOG;return input.map(item=>normalizeCatalogItem(item,item));}
async function saveCatalog(items,user){
 assert(Array.isArray(items)&&items.length>0&&items.length<=100,'Save between 1 and 100 catalog items.',400);
 const normalized=items.map(item=>normalizeCatalogItem(item,item));assert(new Set(normalized.map(item=>item.id)).size===normalized.length,'Each service catalog ID must be unique.',400);
 const previous=await readJson(serviceCatalogPath),value={items:normalized,updatedAt:now(),updatedBy:user};await writeJson(serviceCatalogPath,value,previous?.etag);await touchJobs('service-catalog');return value.items;
}
async function partsSettings(){const row=await readJson(partsSettingsPath),saved={...DEFAULT_PARTS_SETTINGS,...(row?.value||{})};return {...saved,...validatePartsSettings({},saved)};}
async function savePartsSettings(input,user){const row=await readJson(partsSettingsPath),next={...validatePartsSettings(input,row?.value||DEFAULT_PARTS_SETTINGS),updatedAt:now(),updatedBy:user};await writeJson(partsSettingsPath,next,row?.etag);await touchJobs('parts-pricing-settings');return next;}

async function createCustomer(input,user){
 const fields=customerFields(input),matches=matchingCustomers(await allCustomers(),fields);assert(!matches.length,'A customer with this exact phone number or email already exists. Open that customer instead of creating a duplicate.',409);
 const stamp=now(),record={id:randomUUID(),createdAt:stamp,updatedAt:stamp,version:1,...fields,timeline:[activity(user,'created','Customer record created by staff.')]};await writeJson(customerPath(record.id),record);await touchJobs('customer-created');return record;
}
async function resolveCustomer(input,user,{existingId='',fallback={}}={}){
 const requested=text(input.customerId===undefined?existingId:input.customerId,80);
 if(requested){const row=await customerById(requested);assert(row,'Customer not found.',404);assert(row.value.status!=='archived','Restore the customer before assigning new work.',409);return row.value;}
 const candidate=customerFields({
  name:input.name===undefined?fallback.name:input.name,phone:input.phone===undefined?fallback.phone:input.phone,
  email:input.email===undefined?fallback.email:input.email,address:input.address===undefined?fallback.address:input.address,
  city:input.city===undefined?fallback.city:input.city
 }),matches=matchingCustomers(await allCustomers(),candidate);
 if(matches.length===1)return matches[0];assert(matches.length===0,'More than one matching customer exists. Choose the exact customer before linking this job.',409);return createCustomer(candidate,user);
}
async function updateCustomer(input,user){
 const row=await customerById(input.id);assert(row,'Customer not found.',404);const old=row.value;assert(Number(input.version)===old.version,'This customer changed. Refresh and try again.',409);
 const fields=customerFields(input,old),matches=matchingCustomers(await allCustomers(),fields,old.id);assert(!matches.length,'Another active customer has this exact phone number or email. Review that record instead of creating a duplicate.',409);
 const changed=Object.keys(fields).filter(key=>String(fields[key]??'')!==String(old[key]??'')),next={...old,...fields,version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[]),...(changed.length?[activity(user,'edited','Updated customer profile: '+changed.join(', '))]:[])]};await writeJson(customerPath(next.id),next,row.etag);await touchJobs('customer-updated');return next;
}
async function archiveCustomer(input,user){
 const row=await customerById(input.id);assert(row,'Customer not found.',404);const old=row.value;assert(Number(input.version)===old.version,'This customer changed. Refresh and try again.',409);
 const next={...old,status:'archived',version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[]),activity(user,'archived','Customer archived; job history was retained.')]};await writeJson(customerPath(next.id),next,row.etag);await touchJobs('customer-archived');return next;
}
async function createVehicle(input,user){
 const customer=await customerById(input.customerId);assert(customer,'Customer not found.',404);assert(customer.value.status!=='archived','Restore the customer before adding a vehicle.',409);
 const fields=vehicleFields(input,{},true),matches=matchingVehicles(await allVehicles(),customer.value.id,fields);assert(!matches.length,'This customer already has a vehicle with that VIN or license plate.',409);
 const stamp=now(),record={id:randomUUID(),customerId:customer.value.id,createdAt:stamp,updatedAt:stamp,version:1,...fields,timeline:[activity(user,'created','Vehicle added by staff.')]};await writeJson(vehiclePath(record.id),record);await touchJobs('vehicle-created');return record;
}
async function updateVehicle(input,user){
 const row=await vehicleById(input.id);assert(row,'Vehicle not found.',404);const old=row.value;assert(Number(input.version)===old.version,'This vehicle changed. Refresh and try again.',409);
 const fields=vehicleFields(input,old,true),matches=matchingVehicles(await allVehicles(),old.customerId,fields).filter(item=>item.id!==old.id);assert(!matches.length,'This customer already has a vehicle with that VIN or license plate.',409);
 const changed=Object.keys(fields).filter(key=>String(fields[key]??'')!==String(old[key]??'')),next={...old,...fields,version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[]),...(changed.length?[activity(user,'edited','Updated vehicle: '+changed.join(', '))]:[])]};await writeJson(vehiclePath(next.id),next,row.etag);await touchJobs('vehicle-updated');return next;
}
async function resolveVehicle(input,user,customer,{existingId='',fallback={}}={}){
 const requested=text(input.vehicleId===undefined?existingId:input.vehicleId,80);
 if(requested){const row=await vehicleById(requested);assert(row,'Vehicle not found.',404);assert(row.value.customerId===customer.id,'This vehicle belongs to another customer.',409);return row.value;}
 const fields=vehicleFields({...fallback,...input},{},false);if(!fields.vin&&!fields.year&&!fields.make&&!fields.model&&!fields.licensePlate)return null;
 const matches=matchingVehicles(await allVehicles(),customer.id,fields);if(matches.length===1)return matches[0];assert(matches.length===0,'More than one matching vehicle exists. Choose the exact vehicle before linking this job.',409);
 const stamp=now(),record={id:randomUUID(),customerId:customer.id,createdAt:stamp,updatedAt:stamp,version:1,...vehicleFields({...fallback,...input},{},true),timeline:[activity(user,'created','Vehicle added while linking a job.')]};await writeJson(vehiclePath(record.id),record);return record;
}

function manualJob(input,user,customer,vehicle){
 const stamp=now(),status=input.recordKind==='completed'?'completed':normalizeJobStatus(input.status||'requested'),rawAt=String(input.appointmentAt||'').trim();
 const contact=jobContactSnapshot({...customer,...input},customer),snapshot=jobVehicleSnapshot({...copyVehicle(vehicle),...input},vehicle||{}),duration=Number(input.durationMinutes||60);assert(Number.isInteger(duration)&&duration>=30&&duration<=480,'Duration must be 30–480 minutes.',400);
 let appointmentAt=rawAt?dateValue(rawAt):'';
 if(requiresAppointmentTime(status)){assert(appointmentAt,'Choose an appointment date and time.',400);assert(text(input.address,240)||customer.address,'Address is required before scheduling an appointment.',400);assert(text(input.city,100)||customer.city,'City is required before scheduling an appointment.',400);}
 if(status==='completed')assert(!appointmentAt||Date.parse(appointmentAt)<=Date.now(),'A completed historical job must have a past appointment.',400);if(status==='requested')appointmentAt='';
 return {id:randomUUID(),createdAt:stamp,updatedAt:stamp,version:1,source:'manual',status,customerId:customer.id,vehicleId:vehicle?.id||'',...contact,...snapshot,service:text(input.service,100),description:text(input.description,1800),address:text(input.address,240)||customer.address||'',city:text(input.city,100)||customer.city||'',date:text(input.date,10),time:text(input.time,40),locationType:text(input.locationType,80)||'Come to my location',appointmentAt,durationMinutes:duration,privateNotes:text(input.privateNotes,6000),partsTools:text(input.partsTools,4000),...pricingFields(input),paymentRecordedAt:['paid','partially_paid'].includes(input.paymentStatus)?stamp:'',media:[],attachments:[],attachmentStatus:{expected:0,received:0,failed:[]},notification:{state:'manual',eventId:''},timeline:[activity(user,'created',status==='completed'?'Historical completed job entered by staff.':'Customer/job entered by staff.')],updatedBy:user};
}
function escapeICS(value){return String(value||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/[,;]/g,'\\$&').replace(/\r/g,'');}
function calendar(job){
 assert(activeStatuses.has(job.status)&&job.appointmentAt,'Only scheduled or confirmed appointments can be added to a calendar.');const stamp=value=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Josh Mobile//Appointments//EN','BEGIN:VEVENT',`UID:${job.id}@joshmobileinc.com`,`DTSTAMP:${stamp(Date.now())}`,`DTSTART:${stamp(job.appointmentAt)}`,`DTEND:${stamp(Date.parse(job.appointmentAt)+(job.durationMinutes||60)*60000)}`,`SUMMARY:${escapeICS('Josh Mobile: '+job.name+' — '+job.service)}`,`LOCATION:${escapeICS(job.address+', '+job.city)}`,`DESCRIPTION:${escapeICS([job.year,job.make,job.model,job.trim,job.engine].filter(Boolean).join(' ')+'\n'+job.description+'\nParts/tools: '+job.partsTools)}`,'BEGIN:VALARM','TRIGGER:-PT24H','ACTION:DISPLAY','DESCRIPTION:Josh Mobile appointment tomorrow','END:VALARM','BEGIN:VALARM','TRIGGER:-PT1H','ACTION:DISPLAY','DESCRIPTION:Josh Mobile appointment in one hour','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');
}
async function ensureJobRelations(row,user){
 const old=row.value,customer=await resolveCustomer({},user,{existingId:old.customerId||'',fallback:customerCandidateFromJob(old)}),vehicle=await resolveVehicle({},user,customer,{existingId:old.vehicleId||'',fallback:old});
 if(old.customerId===customer.id&&(old.vehicleId||'')===(vehicle?.id||''))return {job:old,customer,vehicle};
 const next={...old,customerId:customer.id,vehicleId:vehicle?.id||'',version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[]),activity(user,'linked','Linked this job to the customer and vehicle records.')]};await writeJson(jobPath(next.id),next,row.etag);await touchJobs('job-linked');return {job:next,customer,vehicle};
}
async function updateJob(input,user){
 const row=await jobById(input.id);assert(row,'Job not found.',404);const old=row.value;assert(!old.deletedAt,'Restore this lead from Trash before editing it.',409);assert(Number(input.version)===old.version,'This job changed in another window. Refresh before saving.',409);
 const status=normalizeJobStatus(input.status,old.status),duration=Number(input.durationMinutes===undefined?old.durationMinutes||60:input.durationMinutes);assert(Number.isInteger(duration)&&duration>=30&&duration<=480,'Duration must be 30–480 minutes.',400);
 const contact=jobContactSnapshot(input,old),vehicle=jobVehicleSnapshot(input,old),at=Object.hasOwn(input,'appointmentAt')?String(input.appointmentAt||''):old.appointmentAt||'';let appointmentAt=at?dateValue(at):'';
 const next={...old,...contact,...vehicle,status,durationMinutes:duration,service:field(input,'service',100,old.service||''),description:field(input,'description',1800,old.description||''),date:field(input,'date',10,old.date||''),time:field(input,'time',40,old.time||''),address:field(input,'address',240,old.address||''),city:field(input,'city',100,old.city||''),privateNotes:field(input,'privateNotes',6000,old.privateNotes||''),partsTools:field(input,'partsTools',4000,old.partsTools||''),...pricingFields(input,old),version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[])]};
 next.paymentRecordedAt=['paid','partially_paid'].includes(next.paymentStatus)&&next.paymentStatus!==old.paymentStatus?now():(old.paymentRecordedAt||'');
 if(requiresAppointmentTime(status)){
  assert(next.address&&next.city,'Address and city are required before scheduling an appointment.',400);assert(appointmentAt&&Date.parse(appointmentAt)<Date.now()+365*86400000,'Choose a valid appointment within one year.',400);
  const changed=!activeStatuses.has(old.status)||old.appointmentAt!==appointmentAt||old.durationMinutes!==duration;if(changed&&Date.parse(appointmentAt)>=Date.now())await enforceConfirmedSlot(appointmentAt,duration,next.id);
 }else if(status==='completed')assert(!appointmentAt||Date.parse(appointmentAt)<=Date.now(),'A completed job must have a past appointment.',400);else if(status==='requested')appointmentAt='';
 next.appointmentAt=appointmentAt;
 const customer=await resolveCustomer(input,user,{existingId:input.customerId===undefined?old.customerId||'':input.customerId,fallback:next}),linkedVehicle=await resolveVehicle(input,user,customer,{existingId:input.vehicleId===undefined?old.vehicleId||'':input.vehicleId,fallback:next});next.customerId=customer.id;next.vehicleId=linkedVehicle?.id||'';
 const changedFields=['name','phone','email','year','make','model','trim','engine','mileage','licensePlate','vin','service','description','address','city','appointmentAt','status','quotedPartsCents','quotedLaborCents','partsChargeCents','laborChargeCents','additionalFeesCents','discountCents','taxCents','finalChargedCents','amountPaidCents','paymentStatus'].filter(key=>String(old[key]??'')!==String(next[key]??''));
 if(changedFields.length)next.timeline.push(activity(user,'edited','Updated customer, vehicle, appointment or pricing: '+changedFields.join(', ')));if(old.status!==next.status||old.appointmentAt!==next.appointmentAt)next.timeline.push(activity(user,'status',`Status: ${next.status}${next.appointmentAt?' · '+next.appointmentAt:''}`));assert(next.timeline.length<=1000,'Conversation history capacity reached; contact your administrator.',409);await writeJson(jobPath(next.id),next,row.etag);await touchJobs('updated');const overlaps=overlappingAppointments(next,await allJobs());return {job:next,overlaps,overlapWarning:appointmentOverlapWarning(overlaps)};
}
async function addMessage(input,user){
 const row=await jobById(input.id);assert(row,'Job not found.',404);const old=row.value;assert(!old.deletedAt,'Restore this lead from Trash before editing it.',409);assert(Number(input.version)===old.version,'This job changed in another window. Refresh before saving.',409);const note=text(input.text,2000);assert(note,'Enter what was discussed.',400);assert(['sms','whatsapp','call','note'].includes(input.channel),'Choose a communication type.',400);
 const next={...old,version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[]),activity(user,input.channel,note)]};assert(next.timeline.length<=1000,'Conversation history capacity reached; contact your administrator.',409);await writeJson(jobPath(next.id),next,row.etag);await touchJobs('message');return next;
}
async function markQuoteSent(input,user){
 assert(canUseOwnerWorkspace(user),'Owner access required.',403);const row=await jobById(input.id);assert(row,'Job not found.',404);const old=row.value;assert(!old.deletedAt,'Restore this job before recording a quote.',409);assert(Number(input.version)===old.version,'This job changed in another window. Refresh before saving.',409);assert(Number.isSafeInteger(old.finalJobTotalCents)||Number.isSafeInteger(old.quotedTotalCents),'Record quoted parts and/or labor before marking a quote sent.',409);assert(!old.quoteSentAt,'A quote sent date is already recorded for this job.',409);const stamp=now(),next={...old,quoteSentAt:stamp,version:old.version+1,updatedAt:stamp,updatedBy:user,timeline:[...(old.timeline||[]),activity(user,'quote_sent','Owner recorded that a quote was sent. No message was sent by this action.')]};await writeJson(jobPath(next.id),next,row.etag);await touchJobs('quote-sent-recorded');return next;
}
async function createPartsRequest(input,user){
 const jobRow=await jobById(input.jobId);assert(jobRow,'Choose an existing customer job before creating a parts request.',404);const linked=await ensureJobRelations(jobRow,user);assert(linked.vehicle,'Add the customer vehicle before creating a parts request.',409);
 const readiness=partsReadiness({service:linked.job.service,vehicle:linked.vehicle}),base=partsRequestFields({...input,partCategory:input.partCategory||categoryForService(linked.job.service),compatibilityStatus:input.compatibilityStatus||readiness.compatibilityStatus},{status:'lookup_needed',quantity:1,compatibilityStatus:readiness.compatibilityStatus});assert(base.requestedPart||linked.job.service,'Describe the part or service being researched.',400);
 const stamp=now(),record={id:randomUUID(),customerId:linked.customer.id,vehicleId:linked.vehicle.id,jobId:linked.job.id,createdAt:stamp,updatedAt:stamp,version:1,...base,workflow:{...readiness,createdAt:stamp},quotes:[],selectedQuoteId:'',proposedEstimateCents:null,approval:{state:'requires_owner_approval',approvedAt:'',approvedBy:''},timeline:[activity(user,'created','Parts lookup task created. No supplier was contacted.')]};await writeJson(partsRequestPath(record.id),record);await touchJobs('parts-request-created');return record;
}
async function updatePartsRequest(input,user){
 const row=await partsRequestById(input.id);assert(row,'Parts request not found.',404);const old=row.value;assert(Number(input.version)===old.version,'This parts request changed. Refresh and try again.',409);const vehicle=await vehicleById(old.vehicleId);assert(vehicle,'The linked vehicle is no longer available.',409);const job=await jobById(old.jobId),readiness=partsReadiness({service:job?.value?.service||old.requestedPart,vehicle:vehicle.value}),fields=partsRequestFields(input,old),selected=(old.quotes||[]).find(quote=>quote.id===old.selectedQuoteId)||{};
 if(old.publicQuote?.tokenHash)await remove(customerQuotePath(old.publicQuote.tokenHash));
 const next={...old,...fields,publicQuote:{},workflow:{...readiness,updatedAt:now()},proposedEstimateCents:proposedEstimate(selected,await partsSettings(),fields),version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[]),activity(user,'edited','Updated parts lookup details. Existing customer quote link revoked.')]};await writeJson(partsRequestPath(next.id),next,row.etag);await touchJobs('parts-request-updated');return next;
}
async function addSupplierQuote(input,user){
 const row=await partsRequestById(input.id);assert(row,'Parts request not found.',404);const old=row.value;assert(Number(input.version)===old.version,'This parts request changed. Refresh and try again.',409);if(old.publicQuote?.tokenHash)await remove(customerQuotePath(old.publicQuote.tokenHash));const settings=await partsSettings(),fields=supplierQuoteFields(input),quote={id:randomUUID(),...fields,markupPercent:fields.markupPercent??settings.markupPercent,salesTaxPercent:settings.salesTaxPercent,checkedAt:now(),enteredBy:user},quotes=[...(old.quotes||[]),quote].slice(-40);
 const next={...old,quotes,selectedQuoteId:quote.id,publicQuote:{},status:['draft','lookup_needed','researching'].includes(old.status)?'quoted':old.status,proposedEstimateCents:proposedEstimate(quote,settings,old),approval:{state:'requires_owner_approval',approvedAt:'',approvedBy:''},version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[]),activity(user,'supplier_quote','Manual supplier quote recorded. Verify fitment before communicating a price. Existing customer quote link revoked.')]};await writeJson(partsRequestPath(next.id),next,row.etag);await touchJobs('supplier-quote-recorded');return next;
}
async function approvePartsEstimate(input,user){
 assert(canUseOwnerWorkspace(user),'Only the owner can approve a parts estimate for manual customer discussion.',403);const row=await partsRequestById(input.id);assert(row,'Parts request not found.',404);const old=row.value;assert(Number(input.version)===old.version,'This parts request changed. Refresh and try again.',409);assert(old.compatibilityStatus==='verified_by_josh','Verify compatibility before approving an estimate.',409);assert(Number.isSafeInteger(old.proposedEstimateCents),'Record a real supplier price and configure markup/labor before approving an estimate.',409);
 const next={...old,status:'approved',approval:{state:'approved_for_manual_discussion',approvedAt:now(),approvedBy:user},version:old.version+1,updatedAt:now(),updatedBy:user,timeline:[...(old.timeline||[]),activity(user,'approved','Owner approved this estimate for manual discussion. No message was sent.')]};await writeJson(partsRequestPath(next.id),next,row.etag);await touchJobs('parts-estimate-approved');return next;
}
async function createCustomerQuote(input,user){
 assert(canUseOwnerWorkspace(user),'Only Josh can share a customer quote.',403);
 const row=await partsRequestById(input.id);assert(row,'Parts request not found.',404);const request=row.value;
 assert(Number(input.version)===request.version,'This parts request changed. Refresh and try again.',409);
 assert(request.approval?.state==='approved_for_manual_discussion','Approve the estimate for manual discussion before creating a customer quote.',409);
 const jobRow=await jobById(request.jobId);assert(jobRow&&!jobRow.value.deletedAt,'The linked job is unavailable.',409);assert(jobRow.value.customerId===request.customerId&&jobRow.value.vehicleId===request.vehicleId,'The parts request is no longer tied to the same customer job and vehicle.',409);
 const snapshot=publicQuoteSnapshot(request,jobRow.value),token=createQuoteToken(),tokenHash=hashQuoteToken(token),stamp=now();
 const oldHash=request.publicQuote?.tokenHash;if(oldHash)await remove(customerQuotePath(oldHash));
 const quote={...snapshot,createdAt:stamp};await writeJson(customerQuotePath(tokenHash),quote);
 const next={...request,publicQuote:{tokenHash,createdAt:stamp,sentAt:'',decision:'pending'},version:request.version+1,updatedAt:stamp,updatedBy:user,timeline:[...(request.timeline||[]),activity(user,'customer_quote_drafted','Customer quote link prepared. Josh must copy and send it manually; no message was sent.')]};
 await writeJson(partsRequestPath(next.id),next,row.etag);await touchJobs('customer-quote-drafted');return {partsRequest:next,token,quoteId:tokenHash};
}
async function markCustomerQuoteSent(input,user){
 assert(canUseOwnerWorkspace(user),'Owner access required.',403);const row=await partsRequestById(input.id);assert(row,'Parts request not found.',404);const request=row.value;
 assert(Number(input.version)===request.version,'This parts request changed. Refresh and try again.',409);const hash=request.publicQuote?.tokenHash;assert(hash,'Prepare the customer quote link first.',409);
 const quoteRow=await readJson(customerQuotePath(hash));assert(quoteRow,'Customer quote link expired. Create a new link.',404);const stamp=now();
 const quote={...quoteRow.value,sentAt:quoteRow.value.sentAt||stamp};await writeJson(customerQuotePath(hash),quote,quoteRow.etag);
 const next={...request,publicQuote:{...request.publicQuote,sentAt:quote.sentAt},version:request.version+1,updatedAt:stamp,updatedBy:user,timeline:[...(request.timeline||[]),activity(user,'customer_quote_sent','Owner recorded that the quote link was shared manually. No message was sent by this action.')]};await writeJson(partsRequestPath(next.id),next,row.etag);
 const jobRow=await jobById(request.jobId);if(jobRow&&!jobRow.value.quoteSentAt){const job={...jobRow.value,quoteSentAt:stamp,version:jobRow.value.version+1,updatedAt:stamp,updatedBy:user,timeline:[...(jobRow.value.timeline||[]),activity(user,'quote_sent','Owner recorded that a customer quote link was shared manually. No message was sent by this action.')]};await writeJson(jobPath(job.id),job,jobRow.etag);}
 await touchJobs('customer-quote-sent');return next;
}
async function attachSquareLink(input,user){
 assert(canUseOwnerWorkspace(user),'Owner access required.',403);const row=await partsRequestById(input.id);assert(row,'Parts request not found.',404);const request=row.value;
 assert(Number(input.version)===request.version,'This parts request changed. Refresh and try again.',409);assert(request.publicQuote?.decision==='approved','The customer must approve the quote before adding a payment link.',409);
 const quoteRow=await readJson(customerQuotePath(request.publicQuote.tokenHash));assert(quoteRow,'Customer quote link expired. Create a new quote.',404);const link=squarePaymentUrl(input.paymentLink);assert(link,'Enter a Square payment link.',400);
 await writeJson(customerQuotePath(request.publicQuote.tokenHash),{...quoteRow.value,paymentLink:link},quoteRow.etag);const stamp=now(),next={...request,version:request.version+1,updatedAt:stamp,updatedBy:user,timeline:[...(request.timeline||[]),activity(user,'square_link_attached','Owner attached a Square payment link. No payment was initiated.')]};await writeJson(partsRequestPath(next.id),next,row.etag);await touchJobs('square-link-attached');return next;
}
async function copyEstimateToJob(input,user){
 assert(canUseOwnerWorkspace(user),'Owner access required.',403);const row=await partsRequestById(input.id);assert(row,'Parts request not found.',404);const request=row.value;
 assert(Number(input.version)===request.version,'This parts request changed. Refresh and try again.',409);assert(request.approval?.state==='approved_for_manual_discussion','Approve the estimate before copying it to the job.',409);
 const jobRow=await jobById(request.jobId);assert(jobRow&&!jobRow.value.deletedAt,'The linked job is unavailable.',409);const job=jobRow.value,quote=(request.quotes||[]).find(item=>item.id===request.selectedQuoteId),lines=publicQuoteSnapshot(request,job).lines;
 const priceKeys=['quotedPartsCents','quotedLaborCents','partsChargeCents','laborChargeCents','additionalFeesCents','discountCents','taxCents','finalChargedCents'];const hasExisting=priceKeys.some(key=>Number.isSafeInteger(job[key]));
 assert(!['paid','partially_paid'].includes(job.paymentStatus)&&!(Number.isSafeInteger(job.amountPaidCents)&&job.amountPaidCents>0),'A job with a recorded payment cannot have its quote replaced.',409);assert(!hasExisting||input.confirmOverwrite===true,'This job already has manually entered quote amounts. Confirm replacement explicitly.',409);
 const stamp=now(),nextJob={...job,quotedPartsCents:lines.partsSubtotalCents,quotedLaborCents:lines.laborCents,partsChargeCents:null,laborChargeCents:null,additionalFeesCents:null,discountCents:null,taxCents:lines.taxCents,finalChargedCents:null,quotedTotalCents:lines.partsSubtotalCents+lines.laborCents,finalJobTotalCents:lines.totalCents,version:job.version+1,updatedAt:stamp,updatedBy:user,timeline:[...(job.timeline||[]),activity(user,'estimate_copied','Owner explicitly copied approved parts estimate lines to the job quote fields.') ]};
 await writeJson(jobPath(nextJob.id),nextJob,jobRow.etag);const nextRequest={...request,version:request.version+1,updatedAt:stamp,updatedBy:user,timeline:[...(request.timeline||[]),activity(user,'estimate_copied','Approved estimate copied to the linked job quote fields by owner confirmation.')]};await writeJson(partsRequestPath(nextRequest.id),nextRequest,row.etag);await touchJobs('estimate-copied');return {job:nextJob,partsRequest:nextRequest};
}

export default async function handler(req,res){
 let responseStatus=200,auditEntry=null;const originalStatus=res.status.bind(res),originalJson=res.json.bind(res);
 res.status=function(code){responseStatus=code;return originalStatus.call(this,code);};
 res.json=async function(value){if(auditEntry){const entry=auditEntry;auditEntry=null;await finishAuditEntry(entry,responseStatus>=200&&responseStatus<400?'completed':'failed');}return originalJson.call(this,value);};
 try{
 guard(req,res);if(!available()||SECRET().length<40){const message=process.env.VERCEL_ENV==='preview'?"Staff sign-in isn't set up on this preview yet.":'The service is temporarily unavailable. Please retry later.';throw Object.assign(new Error(message),{status:503,exposePublicMessage:true});}const action=String(req.query?.action||'');
 if(req.method==='POST'&&['login','activate'].includes(action)){
  const input=body(req),email=text(input.email,180).toLowerCase();await rate('auth-ip:'+clientIp(req),30);await rate('auth-email:'+email,12);
  const credentials=developerCredentials();
  if(action==='login'&&credentials&&email===credentials.email){
   if(!await developerAccessEnabled()){await createAuditEntry({who:email,role:'developer',action:'login-failed',status:'failed'});assert(false,'Email or password was not accepted.',401);}
   if(!await verifyPassword(input.password,credentials.hash)){await createAuditEntry({who:email,role:'developer',action:'login-failed',status:'failed'});assert(false,'Email or password was not accepted.',401);}
   const audit=await createAuditEntry({who:email,role:'developer',action:'login',status:'started'});try{await startSession(email,credentials.hash,res);await finishAuditEntry(audit,'completed');}catch(error){await finishAuditEntry(audit,'failed');throw error;}return ok(res,{email,role:'developer'});
  }
  assert(ADMINS.includes(email),'Email or credentials were not accepted.',401);const person=await account(email);
  if(action==='activate'){const role=email===ADMINS[0]?'OWNER':'MANAGER',expiry=Number(process.env.JM_INVITE_EXPIRES||0);assert(!person&&expiry>Date.now()&&same(digest(text(input.token,160)),process.env[`JM_${role}_INVITE_HASH`]||''),'This activation link is invalid, expired, or already used. Sign in or contact your site administrator.',401);assert(typeof input.password==='string'&&input.password.length>=12&&input.password.length<=128,'Choose a password of 12–128 characters.',400);const hash=await passwordHash(input.password);await writeJson(accountPath(email),{hash,createdAt:now(),changedAt:now()});await startSession(email,hash,res);return ok(res,{email});}
  assert(person&&await verifyPassword(input.password,person.value.hash),'Email or password was not accepted.',401);await startSession(email,person.value.hash,res);return ok(res,{email,role:email===ownerEmail()?'owner':'manager'});
 }
 const user=await session(req);assert(user,'Sign in to view this private workspace.',401);
 if(req.method==='GET'&&action==='session')return ok(res,{email:user.email,role:user.role});
 if(req.method==='GET'&&action==='review-link'){assert(user.email===ownerEmail(),'Owner access required.',403);return ok(res,{reviewUrl:resolveGoogleReviewUrl(process.env.GOOGLE_REVIEW_URL)});}
 if(req.method==='GET'&&action==='developer-access'){assert(user.email===ownerEmail(),'Owner access required.',403);return ok(res,await developerAccessState());}
 if(req.method==='GET'&&action==='developer-audit'){assert(user.email===ownerEmail(),'Owner access required.',403);return ok(res,{entries:await developerAuditEntries()});}
 if(req.method==='GET'&&action==='jobs'){const [jobs,marker]=await Promise.all([allJobs(),jobMarker()]);return ok(res,{jobs:jobs.map(publicJob),marker});}
 if(req.method==='GET'&&action==='crm'){const [customers,vehicles,partsRequests,items,pricing]=await Promise.all([allCustomers(),allVehicles(),allPartsRequests(),catalog(),partsSettings()]);return ok(res,{customers,vehicles,partsRequests,serviceCatalog:items,partsSettings:pricing});}
 if(req.method==='GET'&&action==='value'){
  assert(canUseOwnerWorkspace(user),'Owner access required.',403);const current=new Date().toISOString().slice(0,7),start=String(req.query?.start||current),end=String(req.query?.end||current);assert(validMonth(start)&&validMonth(end)&&start<=end,'Choose a valid month range.',400);const span=(Number(end.slice(0,4))-Number(start.slice(0,4)))*12+Number(end.slice(5,7))-Number(start.slice(5,7))+1;assert(span<=36,'Choose a range of 36 months or less.',400);
  const [jobs,partsRequests,files]=await Promise.all([allJobs(),allPartsRequests(),listAll('analytics/daily-',20000)]),selectedFiles=files.filter(file=>{const day=relativePath(file.pathname).slice('analytics/daily-'.length,'analytics/daily-'.length+10),month=day.slice(0,7);return month>=start&&month<=end;});const daily=[];for(let i=0;i<selectedFiles.length;i+=12){daily.push(...await Promise.all(selectedFiles.slice(i,i+12).map(async file=>{const row=await readJson(relativePath(file.pathname));return row?.value||null;})));}return ok(res,{months:aggregateValue({start,end,jobs,partsRequests,daily:daily.filter(Boolean)})});
 }
 if(req.method==='GET'&&action==='photos'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);const [photos,workPosts]=await Promise.all([allPhotos(),allWorkPosts()]);return ok(res,{photos:photos.map(({uploadHash,uploadUntil,pendingSize,...photo})=>photo),workPosts});}
 if(req.method==='GET'&&action==='changes')return ok(res,{marker:await jobMarker()});
 if(req.method==='GET'&&action==='availability')return ok(res,{availability:await settings()});
 if(req.method==='GET'&&action==='push-status'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{push:await ownerPushStatus()});}
 if(req.method==='GET'&&action==='push-request-status'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{push:await ownerPushRequestStatus(req.query?.id)});}
 if(req.method==='GET'&&['file','calendar'].includes(action)){
  const record=await jobById(req.query?.id);assert(record,'Not found.',404);if(action==='calendar'){res.setHeader('Content-Type','text/calendar; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="josh-mobile-appointment.ics"');return res.status(200).end(calendar(record.value));}
  const index=Number(req.query?.index),media=Number.isInteger(index)&&index>=0&&index<6?record.value.media?.find(item=>item.index===index):null;assert(media,'Not found.',404);const file=await getMedia(media.path);assert(file,'Not found.',404);res.setHeader('Content-Type',media.type);res.setHeader('Content-Disposition','inline');res.status(200);for await(const chunk of file.stream)res.write(Buffer.from(chunk));return res.end();
 }
 if(user.role==='developer'&&req.method!=='GET'&&developerRestrictedAction(action)){
  auditEntry=await createAuditEntry({who:user.email,role:user.role,action:text(action,80).replace(/[^a-zA-Z0-9_-]/g,''),target:text(req.query?.id||'',80).replace(/[^a-zA-Z0-9_-]/g,''),status:'started'});
  assert(false,'Developer access cannot change owner password, payout or billing details, or delete customer records.',403);
 }
 assert(req.method==='POST','Method not allowed.',405);const input=body(req);
 if(user.role==='developer'){
  const target=text(input.id||input.jobId||input.customerId||input.vehicleId||'',80).replace(/[^a-zA-Z0-9_-]/g,'');
  auditEntry=await createAuditEntry({who:user.email,role:user.role,action:text(action,80).replace(/[^a-zA-Z0-9_-]/g,''),target,status:'started'});
  if(action==='update-customer'&&input.status==='archived'){
   const existing=await customerById(input.id);assert(existing?.value?.status==='archived','Developer access cannot delete customer records.',403);
  }
 }
 if(action==='developer-access'){
  assert(user.email===ownerEmail(),'Owner access required.',403);assert(typeof input.enabled==='boolean','Choose whether developer access is allowed.',400);
  const audit=await createAuditEntry({who:user.email,role:'owner',action:input.enabled?'developer-access-enabled':'developer-access-disabled',status:'started'});
  try{const prior=await readJson(DEVELOPER_ACCESS_PATH);await writeJson(DEVELOPER_ACCESS_PATH,{enabled:input.enabled,updatedAt:now(),updatedBy:user.email},prior?.etag);await finishAuditEntry(audit,'completed');return ok(res,{enabled:input.enabled});}
  catch(error){await finishAuditEntry(audit,'failed');throw error;}
 }
 if(action==='telegram-test'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);await rate('telegram-test:'+user.email,3,3600000);return ok(res,{telegram:await sendTelegramTest()});}
 if(action==='push-subscribe'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{push:await saveOwnerPushSubscription(input.subscription)});}
 if(action==='push-unsubscribe'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{push:await removeOwnerPushSubscription(input.subscription)});}
 if(action==='push-test'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{result:await sendOwnerPushTest()});}
 if(action==='push-retry'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{result:await retryOwnerPushRequest(input.id)});}
 if(action==='mark-quote-sent')return ok(res,{job:await markQuoteSent(input,user.email)});
 if(action==='photo-upload-token'){
  assert(canUseOwnerWorkspace(user),'Owner access required.',403);assert(Array.isArray(input.files)&&input.files.length>0&&input.files.length<=PHOTO_MAX_BATCH,'Choose between 1 and 20 photos.',400);
  const files=input.files.map(file=>{const size=Number(file.size),originalSize=Number(file.originalSize),name=text(file.name||'Photo',180);assert(Number.isSafeInteger(size)&&size>0&&size<=PHOTO_MAX_BYTES,'Compressed photos must be 3 MB or smaller.',413);assert(Number.isFinite(originalSize)&&originalSize>0&&originalSize<=PHOTO_MAX_ORIGINAL_BYTES,'Original photos must be 50 MB or smaller.',413);return {file,size,name};});
  const uploads=[];
  try{
   for(const {file,size,name} of files){let row,token=randomBytes(32).toString('hex');
    if(file.id){const prior=await getPhoto(file.id);assert(prior,'Photo not found.',404);row=await updatePhoto(file.id,{name,status:prior.value.status,uploadHash:digest(token),uploadUntil:Date.now()+10*60*1000,pendingSize:size});}
    else row=await createPendingPhoto({name,size,uploadHash:digest(token)});
    uploads.push({id:row.id,token,path:blobPathFor(photoBlobPath(row.id)),size});
   }
   return ok(res,{uploads},201);
  }catch(error){await Promise.all(uploads.map(item=>cancelPendingPhotoUpload(item.id,item.token).catch(()=>false)));throw error;}
 }
 if(action==='photo-upload-cancel'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{cancelled:await cancelPendingPhotoUpload(input.id,input.token)});}
 if(action==='photo-upload-complete'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{photo:await completePhotoUpload({id:input.id,size:input.size})});}
 if(action==='photo-edit'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);const photo=await updatePhoto(input.id,{name:text(input.name,180),caption:text(input.caption,500),alt:text(input.alt,240),tags:Array.isArray(input.tags)?input.tags:[],sortOrder:Number.isFinite(Number(input.sortOrder))?Number(input.sortOrder):Date.now()});return ok(res,{photo});}
 if(action==='photo-delete'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);await removePhoto(input.id);return ok(res,{deleted:true});}
 if(action==='work-post-save'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);return ok(res,{workPost:await saveWorkPost(input,user.email)});}
 if(action==='work-post-delete'){assert(canUseOwnerWorkspace(user),'Owner access required.',403);await removeWorkPost(input.id);return ok(res,{deleted:true});}
 if(action==='logout'){await remove(`sessions/${digest(user.sid)}.json`);res.setHeader('Set-Cookie',cookie('',0));return ok(res);}
 if(action==='change-password'){await rate('password:'+user.email,6);const person=await account(user.email);assert(await verifyPassword(input.oldPassword,person.value.hash),'Current password was not accepted.',400);assert(typeof input.newPassword==='string'&&input.newPassword.length>=12&&input.newPassword.length<=128,'Choose a password of 12–128 characters.',400);assert(input.newPassword!==input.oldPassword,'Use a different password.',400);const hash=await passwordHash(input.newPassword);await writeJson(accountPath(user.email),{...person.value,hash,changedAt:now()},person.etag);res.setHeader('Set-Cookie',cookie('',0));return ok(res,{signOut:true});}
 if(action==='availability'){const next=validateSettings(input),saved=await withScheduleLock(async()=>{const old=await readJson(SETTINGS_PATH);await writeJson(SETTINGS_PATH,next,old?.etag);return next;});return ok(res,{availability:saved,conflicts:await confirmedConflicts(saved)});}
 if(action==='create-customer')return ok(res,{customer:await withScheduleLock(()=>createCustomer(input,user.email))},201);
 if(action==='update-customer')return ok(res,{customer:await withScheduleLock(()=>updateCustomer(input,user.email))});
 if(action==='archive-customer')return ok(res,{customer:await withScheduleLock(()=>archiveCustomer(input,user.email))});
 if(action==='create-vehicle')return ok(res,{vehicle:await withScheduleLock(()=>createVehicle(input,user.email))},201);
 if(action==='update-vehicle')return ok(res,{vehicle:await withScheduleLock(()=>updateVehicle(input,user.email))});
 if(action==='catalog-save')return ok(res,{serviceCatalog:await withScheduleLock(()=>saveCatalog(input.items,user.email))});
 if(action==='parts-settings')return ok(res,{partsSettings:await withScheduleLock(()=>savePartsSettings(input,user.email))});
 if(action==='create-parts-request')return ok(res,{partsRequest:await withScheduleLock(()=>createPartsRequest(input,user.email))},201);
 if(action==='update-parts-request')return ok(res,{partsRequest:await withScheduleLock(()=>updatePartsRequest(input,user.email))});
 if(action==='add-supplier-quote')return ok(res,{partsRequest:await withScheduleLock(()=>addSupplierQuote(input,user.email))});
 if(action==='approve-parts-estimate')return ok(res,{partsRequest:await withScheduleLock(()=>approvePartsEstimate(input,user.email))});
 if(action==='create-customer-quote')return ok(res,await withScheduleLock(()=>createCustomerQuote(input,user.email)),201);
 if(action==='mark-customer-quote-sent')return ok(res,{partsRequest:await withScheduleLock(()=>markCustomerQuoteSent(input,user.email))});
 if(action==='attach-square-link')return ok(res,{partsRequest:await withScheduleLock(()=>attachSquareLink(input,user.email))});
 if(action==='copy-estimate-to-job')return ok(res,await withScheduleLock(()=>copyEstimateToJob(input,user.email)));
 if(action==='create')return await withScheduleLock(async()=>{const customer=await resolveCustomer(input,user.email,{fallback:input}),vehicle=await resolveVehicle(input,user.email,customer,{fallback:input}),job=manualJob(input,user.email,customer,vehicle),reference=await reserveReference(job.id);job.reference=reference;try{await writeJson(jobPath(job.id),job);}catch(error){await releaseReference(reference,job.id).catch(()=>{});throw error;}await touchJobs('created');const overlaps=overlappingAppointments(job,await allJobs());return ok(res,{id:job.id,reference,job:publicJob(job),overlaps,overlapWarning:appointmentOverlapWarning(overlaps)},201);});
 if(action==='retry-notification'){assert(typeof input.id==='string','Choose a request.',400);return ok(res,{notification:await notifyNewRequest(input.id)});}
 if(['trash','restore','purge'].includes(action))return await withScheduleLock(async()=>{
  assert(canUseOwnerWorkspace(user),'Owner access required.',403);assert(typeof input.id==='string'&&typeof input.confirmReference==='string','Choose a lead and confirm its reference.',400);const record=await jobById(input.id);assert(record,'Lead not found.',404);const old=record.value;assert(websiteRequest(old),'Only website service requests can be moved to Trash.',409);assert(Number(input.version)===old.version,'This lead changed. Refresh and try again.',409);assert(input.confirmReference===(old.reference||old.id),'Lead reference does not match.',400);assert(['requested','cancelled'].includes(old.status),'Only unconfirmed or cancelled leads can be deleted. Cancel a scheduled appointment first.',409);
  if(action==='trash'){assert(!old.deletedAt,'This lead is already in Trash.',409);const at=now(),job={...old,version:old.version+1,updatedAt:at,deletedAt:at,deletedBy:user.email,timeline:[...(old.timeline||[]),activity(user.email,'trash','Lead moved to Trash by staff.')]};await writeJson(jobPath(job.id),job,record.etag);await touchJobs('trash');return ok(res,{id:job.id,job:publicJob(job)});}
  assert(old.deletedAt,'Move this lead to Trash first.',409);if(action==='restore'){assert(!old.purgePendingAt,'A permanent deletion was started; this record cannot be restored.',409);const job={...old,version:old.version+1,updatedAt:now(),deletedAt:'',deletedBy:'',timeline:[...(old.timeline||[]),activity(user.email,'restore','Lead restored from Trash.')]};await writeJson(jobPath(job.id),job,record.etag);await touchJobs('restore');return ok(res,{id:job.id,job:publicJob(job)});}
  assert(input.confirmText==='DELETE','Type DELETE to confirm permanent deletion.',400);await rate('purge-lead:'+user.email,6,3600000);let job=old;if(!old.purgePendingAt){job={...old,version:old.version+1,updatedAt:now(),purgePendingAt:now(),purgeBy:user.email};await writeJson(jobPath(job.id),job,record.etag);}const paths=new Set();for(const file of [...(job.attachments||[]),...(job.media||[])])if(Number.isInteger(file.index)&&file.type)paths.add(mediaPath(job.id,file.index,file.type));for(const path of paths)await remove(path);await remove(jobPath(job.id));if(job.reference)await releaseReference(job.reference,job.id);await touchJobs('purge');return ok(res,{id:job.id,deleted:true,mediaRemoved:paths.size});
 });
 if(action==='message')return ok(res,{id:input.id,job:publicJob(await withScheduleLock(()=>addMessage(input,user.email)))});
 if(action==='update'){const saved=await withScheduleLock(()=>updateJob(input,user.email));return ok(res,{id:input.id,job:publicJob(saved.job),overlaps:saved.overlaps,overlapWarning:saved.overlapWarning});}
 assert(false,'Unknown action.',400);
}catch(error){return fail(res,error);}}
