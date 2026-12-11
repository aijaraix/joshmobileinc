import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

function isGoogleUrl(value){try{const url=new URL(value),host=url.hostname.toLowerCase();return url.protocol==='https:'&&((host==='google.com'||host.endsWith('.google.com')||/^google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(host))||host==='g.page'||host.endsWith('.g.page')||host==='goo.gl'||host.endsWith('.goo.gl'));}catch{return false;}}
test('review data contains only attributable Google reviews',async()=>{
 const reviews=JSON.parse(await readFile('public/reviews.json','utf8'));
 assert(Array.isArray(reviews));
 for(const review of reviews){
  assert.equal(review.source,'google');
  assert(isGoogleUrl(review.sourceUrl),'Review source URL must point to Google');
  assert(typeof review.firstName==='string'&&review.firstName.trim());
  assert(typeof review.lastInitial==='string'&&review.lastInitial.trim());
  assert(Number.isInteger(review.rating)&&review.rating>=1&&review.rating<=5);
  assert(typeof review.text==='string'&&review.text.trim());
  assert.match(review.date,/^\d{4}-\d{2}-\d{2}$/);
 }
});
test('browser review facts stay synchronized and hide the prompt without a verified URL',async()=>{
 const docs=JSON.parse(await readFile('docs/seo/business-facts.json','utf8'));
 const web=JSON.parse(await readFile('public/seo/business-facts.json','utf8'));
 assert.deepEqual(web,docs);
 assert.equal(docs.hours,null);assert.equal(docs.gbpUrl,null);assert.equal(docs.reviewUrl,null);
 const script=await readFile('public/reviews.js','utf8');
 assert(script.includes('else if(reviewUrl)'));
 assert(script.includes('wall.hidden=false'));
});
