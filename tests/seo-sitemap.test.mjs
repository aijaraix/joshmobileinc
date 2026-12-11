import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import path from 'node:path';

async function htmlFiles(dir){const entries=await readdir(dir,{withFileTypes:true}),files=[];for(const entry of entries){const file=path.join(dir,entry.name);if(entry.isDirectory()){if(entry.name==='owner')continue;files.push(...await htmlFiles(file));}else if(file.endsWith('.html'))files.push(file);}return files;}
function routeFor(file){const rel=path.relative('public',file).split(path.sep).join('/');let route='/'+rel.replace(/(?:^|\/)index\.html$/,'').replace(/\.html$/,'');if(route==='/')return '/';return route.endsWith('/')?route.slice(0,-1):route;}
function fileFor(route){if(route==='/')return 'public/index.html';if(route==='/areas')return 'public/areas/index.html';return 'public'+route+'.html';}
test('sitemap URLs map to indexable files and include every indexable page with lastmod',async()=>{
 const xml=await readFile('public/sitemap.xml','utf8');
 const urls=[...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>\s*<\/url>/g)];
 assert(urls.length>0);
 const found=new Set();
 for(const [,url,lastmod] of urls){
  assert(/^\d{4}-\d{2}-\d{2}$/.test(lastmod),'Invalid lastmod for '+url);
  const route=new URL(url).pathname,file=fileFor(route);
  assert(await stat(file).then(()=>true).catch(()=>false),'No file for '+route+' ('+file+')');
  const html=await readFile(file,'utf8');
  assert(!/<meta name="robots" content="[^"]*noindex/i.test(html),'Noindex page in sitemap: '+route);
  assert(!route.includes('/drafts/'),'Draft route in sitemap: '+route);
  assert(!found.has(route),'Duplicate sitemap URL: '+route);found.add(route);
 }
 const expected=new Set();
 for(const file of await htmlFiles('public')){
  const html=await readFile(file,'utf8');
  if(file.endsWith(path.join('public','404.html'))||/<meta name="robots" content="[^"]*noindex/i.test(html))continue;
  expected.add(routeFor(file));
 }
 assert.deepEqual([...found].sort(),[...expected].sort());
});
test('robots points to the sitemap and keeps private/API exclusions',async()=>{
 const robots=await readFile('public/robots.txt','utf8');
 assert(robots.includes('Sitemap: https://joshmobileinc.com/sitemap.xml'));
 assert(robots.includes('Sitemap: https://joshmobileinc.com/api/work-sitemap'));
 assert(robots.includes('Disallow: /owner'));
 assert(robots.includes('Disallow: /api/'));
 const quote=await readFile('public/quote.html','utf8');
 assert.match(quote,/<meta name="robots" content="noindex,nofollow">/);
});
test('unapproved article drafts have no public output or sitemap URL',async()=>{
 const xml=await readFile('public/sitemap.xml','utf8');
 const draftDir='docs/seo/drafts';
 for(const entry of await readdir(draftDir)){
  if(!entry.endsWith('.md'))continue;
  const source=await readFile(path.join(draftDir,entry),'utf8');
  const slug=source.match(/^slug:\s*([^\n]+)/m)?.[1]?.trim();
  assert(slug);
  assert(!xml.includes('/guides/'+slug),'Draft listed in sitemap: '+slug);
  assert(!(await stat('public/guides/'+slug+'.html').then(()=>true).catch(()=>false)),'Draft published: '+slug);
 }
});
