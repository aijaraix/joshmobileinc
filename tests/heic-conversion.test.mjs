import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {convertWithTimeout,HEIC_CONVERSION_TIMEOUT_MS} from '../lib/heic-conversion.mjs';

const require=createRequire(import.meta.url);

test('stuck HEIC conversion fails with a clear file-specific message',async()=>{
 assert.equal(HEIC_CONVERSION_TIMEOUT_MS,40_000);
 await assert.rejects(
  convertWithTimeout('phone-photo.HEIC',()=>new Promise(()=>{}),5),
  error=>error.message==='Could not convert phone-photo.HEIC. Save it as JPEG and try again.'
 );
});

test('real HEIC fixture decodes through the bundled WebAssembly decoder in Node',async()=>{
 const bytes=readFileSync(new URL('./fixtures/test-heic-images-image1.heic',import.meta.url));
 assert(bytes.length>0&&bytes.length<=50*1024*1024);
 const {HeifDecoder}=require('libheif-js/wasm-bundle.js'),decoder=new HeifDecoder();
 const images=decoder.decode(new Uint8Array(bytes));assert.equal(images.length,1);
 const image=images[0],width=image.get_width(),height=image.get_height();assert(width>0&&height>0);
 const pixels=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('The HEIC fixture did not finish decoding.')),15_000);
  try{image.display({data:new Uint8ClampedArray(width*height*4),width,height},result=>{clearTimeout(timer);result?resolve(result):reject(new Error('The HEIC fixture had no decoded pixels.'));});}
  catch(error){clearTimeout(timer);reject(error);}
 });
 assert.equal(pixels.width,width);assert.equal(pixels.height,height);assert.equal(pixels.data.byteLength,width*height*4);
 assert(pixels.data.some(value=>value!==0));
});

test('HEIC conversion uses a local worker and does not load an eval-based decoder',()=>{
 const source=readFileSync('public/photo-upload-client.js','utf8');
 const worker=readFileSync('public/owner/photo-heic-worker.js','utf8');
 const decoder=readFileSync('public/owner/photo-heic-decoder.js','utf8');
 assert.match(source,/convertHeicInWorker/);assert.match(worker,/photo-heic-decoder\.js/);
 assert.doesNotMatch(source,/heic2any/);assert.doesNotMatch(worker,/new\s+Worker\s*\(/);
 assert.doesNotMatch(decoder,/\beval\s*\(/);assert.doesNotMatch(decoder,/new\s+Function\s*\(/);
});

test('owner CSP permits local WebAssembly while public CSP stays strict',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 const policyFor=source=>config.headers.find(rule=>rule.source===source)?.headers.find(header=>header.key==='Content-Security-Policy')?.value;
 const parse=policy=>{
  assert(policy,'Content Security Policy header is configured.');
  return Object.fromEntries(policy.split(';').map(part=>{const [name,...values]=part.trim().split(/\s+/);return [name,values];}));
 };
 const publicPolicy=parse(policyFor('/(.*)')),ownerPolicy=parse(policyFor('/owner'));
 for(const source of ['/owner','/owner/:path*'])assert.deepEqual(parse(policyFor(source)),ownerPolicy);
 assert.deepEqual(publicPolicy['script-src'],["'self'","'unsafe-inline'"]);
 assert(!publicPolicy['script-src'].includes("'wasm-unsafe-eval'"));
 assert.deepEqual(ownerPolicy['script-src'],["'self'","'unsafe-inline'","'wasm-unsafe-eval'"]);
 assert.deepEqual(ownerPolicy['worker-src'],["'self'",'blob:']);
 for(const [name,values] of Object.entries(publicPolicy))if(name!=='script-src')assert.deepEqual(ownerPolicy[name],values,`${name} stays unchanged on owner routes`);
});
