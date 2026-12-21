import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import path from 'node:path';

async function htmlFiles(dir){const entries=await readdir(dir,{withFileTypes:true}),files=[];for(const entry of entries){const file=path.join(dir,entry.name);if(entry.isDirectory()){if(entry.name==='owner')continue;files.push(...await htmlFiles(file));}else if(file.endsWith('.html'))files.push(file);}return files;}
function candidatesFor(pathname){if(pathname==='/')return ['public/index.html'];const base=path.join('public',decodeURIComponent(pathname).replace('/',''));return [base,base+'.html',path.join(base,'index.html')];}
test('all public HTML links and local resources resolve',async()=>{
 for(const file of await htmlFiles('public')){
  const html=await readFile(file,'utf8'),rel=path.relative('public',file).split(path.sep).join('/');
  let currentRoute='/'+rel.replace(/(?:^|\/)index\.html$/,'').replace(/\.html$/,'');if(currentRoute==='/index.html')currentRoute='/';
  for(const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)){
   const raw=match[1];if(!raw||raw==='#'||/^(?:https?:|mailto:|tel:|sms:|javascript:|data:)/i.test(raw))continue;
   const url=new URL(raw,'https://joshmobileinc.com'+currentRoute);
   if(url.pathname.startsWith('/api/'))continue;
   const existing=[];
   for(const candidate of candidatesFor(url.pathname))if(candidate==='public'||candidate.startsWith('public'+path.sep)&&await stat(candidate).then(()=>true).catch(()=>false))existing.push(candidate);
   assert(existing.length,raw+' in '+file+' does not resolve');
   if(url.hash&&url.hash!=='#'){
    const targetFile=existing.find(candidate=>candidate.endsWith('.html'))||existing[0],targetHtml=await readFile(targetFile,'utf8'),id=decodeURIComponent(url.hash.slice(1));
    assert(targetHtml.includes('id="'+id+'"')||targetHtml.includes("id='"+id+"'"),'Missing #'+id+' in '+targetFile);
   }
  }
 }
});
test('responsive image candidates resolve to committed files',async()=>{
 for(const file of await htmlFiles('public')){const html=await readFile(file,'utf8');for(const match of html.matchAll(/\b(?:srcset|imagesrcset)="([^"]+)"/gi)){for(const candidate of match[1].split(',')){const source=candidate.trim().split(/\s+/)[0];if(!source||/^(?:https?:|data:)/i.test(source))continue;const target=path.join('public',source.replace(/^\//,''));assert(await stat(target).then(()=>true).catch(()=>false),source+' in '+file+' does not resolve');}}}
});
test('static and generated images keep alternative text and dimensions',async()=>{
 for(const file of await htmlFiles('public')){
  const html=await readFile(file,'utf8');
  for(const match of html.matchAll(/<img\b[^>]*>/gi)){
   const tag=match[0];assert.match(tag,/\balt="[^"]*"/,'Image has no alt text in '+file);
   assert.match(tag,/\bwidth="\d+"/,'Image has no width in '+file);
   assert.match(tag,/\bheight="\d+"/,'Image has no height in '+file);
  }
 }
 const recentWork=await readFile('public/recent-work.js','utf8'),work=await readFile('public/work.js','utf8');
 assert(recentWork.includes('caption||post.title')&&recentWork.includes('width="1200" height="900"'));
 assert(work.includes('caption||post.title')&&work.includes('width="1200" height="900"'));
});
