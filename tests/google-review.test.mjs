import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildReviewDeliveryLinks,buildReviewMessage,resolveGoogleReviewUrl,FALLBACK_GOOGLE_REVIEW_URL} from '../public/owner/review-links.mjs';

test('review URL accepts the configured Google URL and uses a safe fallback',()=>{
  assert.equal(resolveGoogleReviewUrl(''),FALLBACK_GOOGLE_REVIEW_URL);
  assert.equal(resolveGoogleReviewUrl('https://g.page/r/example/review'),'https://g.page/r/example/review');
  assert.equal(resolveGoogleReviewUrl('http://www.google.com/search?q=reviews'),FALLBACK_GOOGLE_REVIEW_URL);
  assert.equal(resolveGoogleReviewUrl('https://www.google.com/maps?cid=123'),'https://www.google.com/maps?cid=123');
  assert.equal(resolveGoogleReviewUrl('https://google.com/search?q=Josh+Mobile'),'https://google.com/search?q=Josh+Mobile');
});

test('review delivery helpers personalize a manual SMS/WhatsApp draft without sending',()=>{
  const url='https://www.google.com/maps?cid=123';
  const message=buildReviewMessage('Casey O\'Neil',url);
  assert.match(message,/Hi Casey O'Neil,/);
  assert(message.includes(url));
  const links=buildReviewDeliveryLinks({phone:'(954) 555-0100',name:'Casey O\'Neil'},url);
  assert.equal(links.message,message);
  assert.equal(new URL(links.whatsapp).pathname,'/9545550100');
  assert.equal(new URL(links.whatsapp).searchParams.get('text'),message);
  assert.equal(new URL(links.sms).protocol,'sms:');
  assert.equal(new URL(links.sms).searchParams.get('body'),message);
  assert.deepEqual(buildReviewDeliveryLinks({name:'No phone'}),{message:buildReviewMessage('No phone',FALLBACK_GOOGLE_REVIEW_URL),sms:'',whatsapp:''});
});

test('owner portal limits review requests to completed owner-selected jobs',()=>{
  const html=readFileSync('public/owner/index.html','utf8');
  const js=readFileSync('public/owner/dashboard.js','utf8');
  const api=readFileSync('api/admin.mjs','utf8');
  for(const id of ['review-job','review-job-sms','review-job-copy','review-job-status'])assert(html.includes(`id="${id}"`),`missing ${id}`);
  assert.match(js,/isOwner\(\)&&job\?\.status==='completed'/);
  assert.match(js,/Owner-initiated only/);
  assert.match(js,/navigator.clipboard.writeText/);
  assert.match(api,/action==='review-link'/);
  assert.match(api,/process.env.GOOGLE_REVIEW_URL/);
});
