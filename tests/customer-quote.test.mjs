import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import admin from '../api/admin.mjs';
import customerQuote from '../api/customer-quote.mjs';
import {memoryStore} from './memory-store.mjs';
import {useTestStore,writeJson,jobPath,partsRequestPath,accountPath} from '../lib/private-store.mjs';
import {digest,sign} from '../lib/auth.mjs';

process.env.NODE_ENV='test';process.env.JM_SESSION_SECRET='customer-quote-test-session-secret-000000000000000000000000';
const owner='joshmobileinc@gmail.com';
function call(handler,{action='',body={},token='',cookie='',method='GET'}={}){
 const req={method,url:'/api/'+(handler===admin?'admin':'customer-quote'),query:{...(action?{action}:{}),...(token?{token}:{})},headers:{origin:'https://joshmobileinc.com','content-type':'application/json',...(cookie?{cookie}:{})},body};const out={status:200,headers:{},data:null};const res={setHeader(k,v){out.headers[k.toLowerCase()]=v;},status(n){out.status=n;return this;},json(value){out.data=value;return this;},end(value){out.data=value;return this;}};return Promise.resolve(handler(req,res)).then(()=>out);
}
async function ownerSession(store,email=owner){const sid=randomBytes(32).toString('hex'),exp=Date.now()+60000,hash='test-password-hash';await writeJson(accountPath(email),{hash});await writeJson(`sessions/${digest(sid)}.json`,{email,exp,version:digest(hash)});return `__Host-jm_admin=${sign({email,sid,exp})}`;}
async function fixture(){const store=memoryStore();useTestStore(store);const cookie=await ownerSession(store),jobId=randomUUID(),requestId=randomUUID(),customerId=randomUUID(),vehicleId=randomUUID();await writeJson(jobPath(jobId),{id:jobId,customerId,vehicleId,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),version:1,status:'requested',name:'Private Person',phone:'202-555-0107',email:'private@example.test',vin:'1HGCM82633A004352',address:'17 Private Lane',city:'Broward',paymentStatus:'not_recorded',quotedPartsCents:null,quotedLaborCents:null,partsChargeCents:null,laborChargeCents:null,taxCents:null,finalChargedCents:null,finalJobTotalCents:null,timeline:[]});await writeJson(partsRequestPath(requestId),{id:requestId,jobId,customerId,vehicleId,version:1,status:'approved',requestedPart:'Brake pads',partCategory:'Brakes',quantity:1,laborCents:2500,compatibilityStatus:'verified_by_josh',proposedEstimateCents:9455,selectedQuoteId:'q1',quotes:[{id:'q1',supplier:'AutoZone Pro',supplierPriceCents:5000,retailPriceCents:10000,markupPercent:30,salesTaxPercent:7,addSalesTax:true,checkedAt:new Date().toISOString()}],approval:{state:'approved_for_manual_discussion',approvedAt:new Date().toISOString(),approvedBy:owner},timeline:[]});return {store,cookie,jobId,requestId};}
async function createAndSend(f){const created=await call(admin,{action:'create-customer-quote',method:'POST',cookie:f.cookie,body:{id:f.requestId,version:1}});assert.equal(created.status,201);assert.equal(created.data.partsRequest.publicQuote.sentAt,'');const beforeSend=await (await import('../lib/private-store.mjs')).jobById(f.jobId);assert.equal(beforeSend.value.quoteSentAt,undefined);const sent=await call(admin,{action:'mark-customer-quote-sent',method:'POST',cookie:f.cookie,body:{id:f.requestId,version:created.data.partsRequest.version}});assert.equal(sent.status,200);return {created,sent,token:created.data.token};}

test('customer quote stays tied to its job, reveals only approved public lines, and has no list endpoint',async()=>{
 const f=await fixture(),{created,token}=await createAndSend(f);assert.match(token,/^[A-Za-z0-9_-]{43}$/);assert.equal(created.data.partsRequest.jobId,f.jobId);
 const response=await call(customerQuote,{token});assert.equal(response.status,200);assert.deepEqual(response.data.quote.lines,{partsDescription:'Brake pads',quantity:1,partsSubtotalCents:6500,taxCents:455,laborCents:2500,totalCents:9455});assert.equal(response.data.quote.paymentLink,'');
 const serialized=JSON.stringify(response.data);for(const secret of ['Private Person','202-555-0107','private@example.test','1HGCM82633A004352','Private Lane','AutoZone Pro','supplierPriceCents','5000'])assert(!serialized.includes(secret),`Public response leaked ${secret}`);
 assert.equal((await call(customerQuote)).status,404);assert.equal((await call(customerQuote,{token:'x'.repeat(43)})).status,404);
 const page=await import('node:fs').then(fs=>fs.readFileSync(new URL('../public/quote.html',import.meta.url),'utf8'));assert.match(page,/noindex,nofollow/);assert.match(page,/Approve estimate/);assert.match(page,/Decline estimate/);
});

test('approval and decline are recorded without sending anything; Square link is opt-in and copy is explicit',async()=>{
 const f=await fixture(),{created,token}=await createAndSend(f);const approved=await call(customerQuote,{method:'POST',token,body:{decision:'approved'}});assert.equal(approved.status,200);assert.equal(approved.data.quote.decision,'approved');
 const stored=await (await import('../lib/private-store.mjs')).partsRequestById(f.requestId);assert.equal(stored.value.publicQuote.decision,'approved');assert.equal((await (await import('../lib/private-store.mjs')).jobById(f.jobId)).value.customerQuoteDecision,'approved');
 const wrong=await call(admin,{action:'attach-square-link',method:'POST',cookie:f.cookie,body:{id:f.requestId,version:stored.value.version,paymentLink:'https://example.com/pay'}});assert.equal(wrong.status,400);
 const attached=await call(admin,{action:'attach-square-link',method:'POST',cookie:f.cookie,body:{id:f.requestId,version:stored.value.version,paymentLink:'https://square.link/u/test-payment'}});assert.equal(attached.status,200);const publicAfter=await call(customerQuote,{token});assert.equal(publicAfter.data.quote.paymentLink,'https://square.link/u/test-payment');
 const copied=await call(admin,{action:'copy-estimate-to-job',method:'POST',cookie:f.cookie,body:{id:f.requestId,version:attached.data.partsRequest.version}});assert.equal(copied.status,200);assert.equal(copied.data.job.quotedPartsCents,6500);assert.equal(copied.data.job.taxCents,455);assert.equal(copied.data.job.finalJobTotalCents,9455);
 const current=(await (await import('../lib/private-store.mjs')).partsRequestById(f.requestId)).value;const overwrite=await call(admin,{action:'copy-estimate-to-job',method:'POST',cookie:f.cookie,body:{id:f.requestId,version:current.version}});assert.equal(overwrite.status,409);const confirmed=await call(admin,{action:'copy-estimate-to-job',method:'POST',cookie:f.cookie,body:{id:f.requestId,version:current.version,confirmOverwrite:true}});assert.equal(confirmed.status,200);
 assert.equal((await call(customerQuote,{method:'POST',token,body:{decision:'declined'}})).status,409);
});

test('a customer decline is recorded and manual quote preparation sends no outreach',async()=>{
 const f=await fixture(),{token}=await createAndSend(f);const declined=await call(customerQuote,{method:'POST',token,body:{decision:'declined'}});assert.equal(declined.status,200);assert.equal(declined.data.quote.decision,'declined');const job=(await (await import('../lib/private-store.mjs')).jobById(f.jobId)).value;assert.equal(job.customerQuoteDecision,'declined');assert.equal(job.notification?.state,undefined);assert.equal((await call(customerQuote,{method:'POST',token,body:{decision:'approved'}})).status,409);
});

test('quote sharing requires owner approval, sent state, and an HTTPS Square link',async()=>{
 const f=await fixture(),manager=await ownerSession(f.store,'sholom@aicreates.ai'),unauthorized=await call(admin,{action:'create-customer-quote',method:'POST',cookie:manager,body:{id:f.requestId,version:1}});assert.equal(unauthorized.status,403);const storeApi=await import('../lib/private-store.mjs'),stored=await storeApi.partsRequestById(f.requestId);await writeJson(partsRequestPath(f.requestId),{...stored.value,approval:{state:'requires_owner_approval'},version:2},stored.etag);const blocked=await call(admin,{action:'create-customer-quote',method:'POST',cookie:f.cookie,body:{id:f.requestId,version:2}});assert.equal(blocked.status,409);
});
