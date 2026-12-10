import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assertGeneratedJavaScript,assertKnownRootFiles} from '../scripts/build-integrity.mjs';

test('generated upload bundles are UTF-8 JavaScript with valid syntax and expected HEIC export',()=>{
 for(const path of ['public/photo-upload.js','public/upload.js'])assertGeneratedJavaScript(path);
 const source=readFileSync('public/photo-upload.js','utf8');
 assert.match(source,/uploadPhotos/);assert.match(source,/heic2any/);
});

test('root integrity rejects unrecognized files and bundle integrity rejects binary or invalid JavaScript',()=>{
 const entries=readdirSync('.',{withFileTypes:true});assert.doesNotThrow(()=>assertKnownRootFiles(entries));
 assert.throws(()=>assertKnownRootFiles([...entries,{name:'YmFkLWJhc2U2NA==',isFile:()=>true}]),/Unexpected root files/);
 const folder=mkdtempSync(join(tmpdir(),'joshmobile-integrity-'));
 try{
  const binary=join(folder,'binary.js'),syntax=join(folder,'syntax.js');
  writeFileSync(binary,Buffer.from([0xff,0x00]));writeFileSync(syntax,'const = ;');
  assert.throws(()=>assertGeneratedJavaScript(binary),/non-text bytes/);
  assert.throws(()=>assertGeneratedJavaScript(syntax),/syntax check/);
 }finally{rmSync(folder,{recursive:true,force:true});}
});
