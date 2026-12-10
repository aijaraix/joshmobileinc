import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {convertWithTimeout,HEIC_CONVERSION_TIMEOUT_MS} from '../lib/heic-conversion.mjs';

test('stuck HEIC conversion fails with a clear file-specific message',async()=>{
 assert(HEIC_CONVERSION_TIMEOUT_MS<=45_000);
 await assert.rejects(
  convertWithTimeout('phone-photo.HEIC',()=>new Promise(()=>{}),5),
  error=>error.message==='Could not convert phone-photo.HEIC. Save it as JPEG and try again.'
 );
});

test('HEIC conversion keeps the first converted JPEG result',async()=>{
 const first={type:'image/jpeg'},second={type:'image/jpeg'};
 assert.equal(await convertWithTimeout('photo.heic',()=>Promise.resolve([first,second]),100),first);
});

test('photo uploader uses the bounded HEIC converter',()=>{
 const source=readFileSync('public/photo-upload-client.js','utf8');
 assert.match(source,/convertWithTimeout\(file\.name/);
});

test('Content Security Policy allows only the blob worker needed by HEIC conversion',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 const policy=config.headers.flatMap(rule=>rule.headers||[]).find(header=>header.key==='Content-Security-Policy')?.value;
 assert(policy,'Content Security Policy header is configured.');
 const directives=Object.fromEntries(policy.split(';').map(part=>{
  const [name,...values]=part.trim().split(/\s+/);
  return [name,values];
 }));
 assert.deepEqual(directives['worker-src'],["'self'",'blob:']);
 assert.deepEqual(directives['script-src'],["'self'","'unsafe-inline'"]);
});
