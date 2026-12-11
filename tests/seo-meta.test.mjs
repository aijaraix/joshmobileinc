import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';

async function htmlFiles(dir){const entries=await readdir(dir,{withFileTypes:true}),files=[];for(const entry of entries){const file=path.join(dir,entry.name);if(entry.isDirectory()){if(entry.name==='owner')continue;files.push(...await htmlFiles(file));}else if(file.endsWith('.html'))files.push(file);}return files;}
const read=(html,pattern,label,file)=>{const value=html.match(pattern)?.[1];assert(value,'Missing '+label+' in '+file);return value;};
const pages=[],allPages=[];
for(const file of await htmlFiles('public')){const html=await readFile(file,'utf8');allPages.push({file,html});if(file.endsWith(path.join('public','404.html'))||/<meta name="robots" content="[^"]*noindex/i.test(html))continue;pages.push({file,html});}
test('every public page has a unique title and description, and at most one H1',()=>{
 const titles=new Set(),descriptions=new Set();
 for(const {file,html} of allPages){
  const title=read(html,/<title>(.*?)<\/title>/s,'title',file);
  const description=read(html,/<meta name="description" content="([^"]*)"/,'description',file);
  assert(title.length<60,'Title exceeds 59 characters: '+file);
  assert(!titles.has(title),'Duplicate title: '+title);titles.add(title);
  assert(!descriptions.has(description),'Duplicate description: '+description);descriptions.add(description);
  assert((html.match(/<h1\b/gi)||[]).length<=1,'More than one H1 in '+file);
 }
 for(const {file,html} of pages){
  const canonical=read(html,/<link rel="canonical" href="([^"]+)"/,'canonical URL',file);
  assert(canonical.startsWith('https://joshmobileinc.com/'),'Unexpected canonical host: '+file);
  assert.equal((html.match(/<h1\b/gi)||[]).length,1,'Expected exactly one H1 in '+file);
 }
});
test('home description is within 120–155 characters and matches social descriptions',async()=>{
 const html=await readFile('public/index.html','utf8');
 const description=read(html,/<meta name="description" content="([^"]*)"/,'description','public/index.html');
 assert(description.length>=120&&description.length<=155,'Home description is '+description.length+' characters');
 assert.equal(read(html,/<meta property="og:description" content="([^"]*)"/,'og:description','public/index.html'),description);
 assert.equal(read(html,/<meta name="twitter:description" content="([^"]*)"/,'twitter:description','public/index.html'),description);
});
test('each service page has a title under 60 characters and a 120–155 character description',async()=>{
 for(const slug of ['brakes','suspension','spark-plugs-ignition','engine-air-filters','cabin-air-filters','vehicle-inspections']){
  const file='public/services/'+slug+'.html',html=await readFile(file,'utf8');
  assert((html.match(/<title>(.*?)<\/title>/s)||[])[1].length<60,file+' title too long');
  const description=(html.match(/<meta name="description" content="([^"]*)"/)||[])[1];
  assert(description&&description.length>=120&&description.length<=155,file+' description length '+(description?.length||0));
 }
});
