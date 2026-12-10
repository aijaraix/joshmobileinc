import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validateRequest} from '../lib/request.mjs';
import {memoryStore} from './memory-store.mjs';
import {useTestStore,jobById} from '../lib/private-store.mjs';
import booking from '../api/booking.mjs';
import {call} from './scenario.mjs';

process.env.NODE_ENV='test';
process.env.JM_BOOKING_ENABLED='true';
if(!process.env.JM_SESSION_SECRET)process.env.JM_SESSION_SECRET='test-secret-'.repeat(6);

const valid={service:'brakes',year:'2020',make:'Honda',model:'Accord',vin:'1HGCM82633A004352',description:'Brake pads are worn',date:new Date(Date.now()+3*86400000).toISOString().slice(0,10),time:'Morning',city:'Coral Springs',address:'123 Example St',locationType:'Come to my location',name:'Synthetic Test',phone:'2025550142',preferredContact:'text',consent:true};
for(const referralSource of ['', 'google-search','google-maps','ai-assistant','instagram','facebook','tiktok','referral','vehicle-ad','returning','other','prefer-not'])test('accept referral source '+(referralSource||'empty'),()=>assert.equal(validateRequest({...valid,referralSource},'2026-12-02'),''));
test('reject unknown referral source',()=>assert.match(validateRequest({...valid,referralSource:'<script>'},'2026-12-02'),/referral source/));
test('reject oversized free-text referral',()=>assert.match(validateRequest({...valid,referralSource:'other',referralOther:'x'.repeat(121)},'2026-12-02'),/referral details/));

function bookingBody(details){
  return {requestId:randomUUID(),continuationProof:randomBytes(32).toString('base64url'),details:{...valid,...details},attachments:[]};
}

test('persists optional referral source on the saved job record',async()=>{
  useTestStore(memoryStore());
  const body=bookingBody({referralSource:'google-maps'});
  const r=await call(booking,'',body);
  assert.equal(r.status,201);
  const job=(await jobById(body.requestId)).value;
  assert.equal(job.referralSource,'google-maps');
  assert.equal(job.referralOther,'');
});

test('persists other-referral details on the saved job record',async()=>{
  useTestStore(memoryStore());
  const body=bookingBody({referralSource:'other',referralOther:'Neighborhood flyer'});
  const r=await call(booking,'',body);
  assert.equal(r.status,201);
  const job=(await jobById(body.requestId)).value;
  assert.equal(job.referralSource,'other');
  assert.equal(job.referralOther,'Neighborhood flyer');
});

test('owner dossier can display the saved referral source',()=>{
  const html=readFileSync(new URL('../public/owner/index.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../public/owner/dashboard.js',import.meta.url),'utf8');
  assert.match(html,/id="detail-referral"/);
  assert.match(html,/How they heard about us/);
  assert.match(js,/detail-referral/);
  assert.match(js,/referralSources/);
  assert.match(js,/j\.referralSource/);
});
