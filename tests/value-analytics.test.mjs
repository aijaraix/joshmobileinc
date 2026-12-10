import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {aggregateValue,addDailyEvent,emptyDaily,normalizeTrackEvent} from '../lib/value-analytics.mjs';
import {memoryStore} from './memory-store.mjs';
import {useTestStore,writeJson,accountPath,relativePath} from '../lib/private-store.mjs';
import {digest,sign} from '../lib/auth.mjs';
import admin from '../api/admin.mjs';
import track from '../api/track.mjs';

process.env.NODE_ENV='test';process.env.JM_SESSION_SECRET='value-analytics-test-secret-000000000000000000000000';
function cookieFor(email,store){const sid=randomBytes(32).toString('hex'),hash='fixture-password-hash',exp=Date.now()+60000;return writeJson(accountPath(email),{hash}).then(()=>writeJson(`sessions/${digest(sid)}.json`,{email,exp,version:digest(hash)})).then(()=>`__Host-jm_admin=${sign({email,sid,exp})}`);}
function call(handler,action,body,cookie='',method='GET',ua='Mozilla/5.0'){
 const req={method,url:'/api/admin?action='+action,query:{action},headers:{origin:'https://joshmobileinc.com','content-type':'application/json','user-agent':ua,'x-vercel-forwarded-for':'198.51.100.19',...(cookie?{cookie}:{})},body};const result={status:200,headers:{},data:null};const res={setHeader(k,v){result.headers[k.toLowerCase()]=v;},status(n){result.status=n;return this;},json(v){result.data=v;return this;},end(v){result.data=v||result.data;return this;}};return Promise.resolve(handler(req,res)).then(()=>result);
}

test('monthly owner-value aggregation groups sources and uses only recorded pricing signals',()=>{
 const months=aggregateValue({start:'2026-10',end:'2026-11',daily:[{day:'2026-10-03',page_view:8,call_click:2,text_click:3,booking_click:4}],jobs:[
  {source:'website',createdAt:'2026-10-04T10:00:00Z',referralSource:'google-search'},
  {source:'website',createdAt:'2026-10-05T10:00:00Z',referralSource:'other',referralOther:'Neighbor'},
  {source:'website',createdAt:'2026-10-06T10:00:00Z',referralSource:''},
  {source:'manual',createdAt:'2026-10-06T10:00:00Z',referralSource:'facebook'},
  {source:'website',quoteSentAt:'2026-10-07T10:00:00Z',customerQuoteDecision:'approved',customerQuoteDecisionAt:'2026-10-07T11:00:00Z',paymentRecordedAt:'2026-10-08T10:00:00Z',paymentStatus:'paid',finalJobTotalCents:12500},
  {source:'manual',quoteSentAt:'2026-11-01T10:00:00Z',paymentRecordedAt:'2026-11-02T10:00:00Z',paymentStatus:'partially_paid',finalJobTotalCents:25000}
 ],partsRequests:[{quantity:2,quotes:[{checkedAt:'2026-10-09T10:00:00Z',retailPriceCents:12000,supplierPriceCents:8000},{checkedAt:'2026-10-09T10:00:00Z',supplierPriceCents:3000},{checkedAt:'2026-11-09T10:00:00Z',retailPriceCents:4000,supplierPriceCents:5000}]}]});
 assert.deepEqual(months[0].bookingsBySource,{'google-search':1,other:1,unspecified:1});assert.equal(months[0].bookingRequests,3);assert.equal(months[0].siteVisits,8);assert.equal(months[0].callClicks,2);assert.equal(months[0].textClicks,3);assert.equal(months[0].bookingClicks,4);assert.equal(months[0].quotesSent,1);assert.equal(months[0].customerQuotesApproved,1);assert.equal(months[0].jobsWon,1);assert.equal(months[0].revenueCents,12500);assert.equal(months[0].partsSavingsCents,8000);assert.equal(months[1].quotesSent,1);assert.equal(months[1].partiallyPaidJobs,1);assert.equal(months[1].jobsWon,0);assert.equal(months[1].partsSavingsCents,-2000);
});

test('public collector rate-limits, drops bots and stores only daily counters',async()=>{
 const store=memoryStore();useTestStore(store);const body={event:'page_view',path:'/work'};assert.deepEqual(normalizeTrackEvent(body),{event:'page_view',path:'work'});assert.equal(normalizeTrackEvent({...body,name:'customer'}),null);assert.deepEqual(addDailyEvent(emptyDaily(),'page_view','work').page_views,{home:0,work:1,other:0});
 assert.equal((await call(track,'',body,'','POST','Googlebot/2.0')).status,204);assert.equal(store.data.size,0);
 for(let i=0;i<90;i++)assert.equal((await call(track,'',body,'','POST')).status,204);assert.equal((await call(track,'',body,'','POST')).status,429);
 const dailyEntry=[...store.data.entries()].find(([key])=>relativePath(key).startsWith('analytics/'));assert.ok(dailyEntry,'daily analytics counters are stored');const daily=dailyEntry[1].bytes.toString();assert.match(daily,/"page_view":90/);assert.match(daily,/"work":90/);assert.doesNotMatch(daily,/name|phone|email|VIN|address|198\.51\.100\.19/i);
 assert.equal((await call(track,'',{...body,phone:'2025550101'},'','POST')).status,400);
});

test('value API is owner-only, aggregates without customer fields, and quote sent is a manual no-send mark',async()=>{
 const store=memoryStore();useTestStore(store);const owner='joshmobileinc@gmail.com',manager='sholom@aicreates.ai',ownerCookie=await cookieFor(owner,store),managerCookie=await cookieFor(manager,store),jobId=randomUUID(),month=new Date().toISOString().slice(0,7);
 await writeJson(`jobs/${jobId}.json`,{id:jobId,source:'website',createdAt:month+'-01T00:00:00.000Z',updatedAt:month+'-02T00:00:00.000Z',version:1,name:'Private Test Customer',phone:'202-555-0198',email:'private@example.test',vin:'1HGCM82633A004352',referralSource:'ai-assistant',quotedTotalCents:9900,paymentStatus:'paid',finalJobTotalCents:9900});
 await writeJson('analytics/daily-'+month+'-03.json',{day:month+'-03',counts:{...addDailyEvent(emptyDaily(),'page_view','home'),call_click:2,text_click:1,booking_click:3}});
 assert.equal((await call(admin,'value',null,managerCookie)).status,403);const report=await call(admin,'value',null,ownerCookie);assert.equal(report.status,200);assert.equal(report.data.months[0].bookingRequests,1);assert.equal(report.data.months[0].jobsWon,1);assert.equal(report.data.months[0].revenueCents,9900);assert.equal(report.data.months[0].siteVisits,1);assert.doesNotMatch(JSON.stringify(report.data),/Private Test Customer|202-555-0198|private@example|1HGCM826/);
 assert.equal((await call(admin,'mark-quote-sent',{id:jobId,version:1},managerCookie,'POST')).status,403);assert.equal((await call(admin,'mark-quote-sent',{id:jobId,version:1},ownerCookie,'POST')).status,200);const after=await call(admin,'value',null,ownerCookie);assert.equal(after.data.months[0].quotesSent,1);assert.equal((await call(admin,'mark-quote-sent',{id:jobId,version:2},ownerCookie,'POST')).status,409);
});

test('public tracking call is non-blocking for the booking form',async()=>{
 const source=await import('node:fs').then(fs=>fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8'));assert.match(source,/keepalive:true,cache:'no-store'\}\)\.catch\(\(\)=>\{\}\)/);assert.match(source,/if\(names\[event\]\)/);
});
