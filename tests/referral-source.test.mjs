import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRequest} from '../lib/request.mjs';
const valid={service:'brakes',year:'2020',make:'Honda',model:'Accord',vin:'1HGCM82633A004352',description:'Brake pads are worn',date:'2026-12-05',time:'Morning',city:'Coral Springs',address:'123 Example St',locationType:'Come to my location',name:'Synthetic Test',phone:'2025550142',preferredContact:'text',consent:true};
for(const referralSource of ['', 'google-search','google-maps','ai-assistant','instagram','facebook','tiktok','referral','vehicle-ad','returning','other','prefer-not'])test('accept referral source '+(referralSource||'empty'),()=>assert.equal(validateRequest({...valid,referralSource},'2026-12-02'),''));
test('reject unknown referral source',()=>assert.match(validateRequest({...valid,referralSource:'<script>'},'2026-12-02'),/referral source/));
test('reject oversized free-text referral',()=>assert.match(validateRequest({...valid,referralSource:'other',referralOther:'x'.repeat(121)},'2026-12-02'),/referral details/));
