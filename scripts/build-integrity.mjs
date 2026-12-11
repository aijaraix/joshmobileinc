import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const knownRootFiles=new Set(['.gitignore','LAUNCH-CHECKLIST.md','README.md','SERVER-STEPS.md','STATUS.md','package-lock.json','package.json','vercel.json']);

export function assertKnownRootFiles(entries){
 const unexpected=entries.filter(entry=>entry.isFile()&&!knownRootFiles.has(entry.name)).map(entry=>entry.name);
 assert.deepEqual(unexpected,[],`Unexpected root files: ${unexpected.join(', ')}`);
}

export function assertGeneratedJavaScript(path){
 const bytes=readFileSync(path);
 let source;
 try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw new Error(`${path} contains non-text bytes.`);}
 assert(!bytes.includes(0),`${path} contains non-text bytes.`);
 assert(source.length>0,`${path} is empty.`);
 try{execFileSync(process.execPath,['--check',path],{stdio:'pipe'});}catch(error){
  const detail=error.stderr?.toString('utf8').trim()||error.message;
  throw new Error(`${path} failed the JavaScript syntax check: ${detail}`);
 }
}
