import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';

async function htmlFiles(dir){const entries=await readdir(dir,{withFileTypes:true}),files=[];for(const entry of entries){const file=path.join(dir,entry.name);if(entry.isDirectory()){if(entry.name==='owner')continue;files.push(...await htmlFiles(file));}else if(file.endsWith('.html'))files.push(file);}return files;}
test('every public page JSON-LD block parses and avoids review markup',async()=>{
 for(const file of await htmlFiles('public')){
  const html=await readFile(file,'utf8');
  for(const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
   assert(match.index<html.indexOf('</head>'),'JSON-LD must be in the document head: '+file);
   const data=JSON.parse(match[1]),serialized=JSON.stringify(data);
   assert(!serialized.includes('aggregateRating'),'Aggregate rating markup in '+file);
   assert(!serialized.includes('"@type":"Review"'),'Review markup in '+file);
  }
 }
});
test('home AutoRepair schema uses confirmed areas and no street address or invented hours',async()=>{
 const html=await readFile('public/index.html','utf8');
 const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 const business=graph['@graph'].find(item=>item['@type']==='AutoRepair');
 assert(business);
 for(const field of ['name','url','telephone','areaServed','sameAs','hasOfferCatalog'])assert(business[field],field+' is required');
 assert(Array.isArray(business.areaServed));
 const configured=JSON.parse(await readFile('docs/seo/service-areas.json','utf8')).areas.filter(area=>area.confirmed).map(area=>area.name+', Florida');
 assert.deepEqual(business.areaServed.filter(item=>item['@type']==='City').map(item=>item.name),configured);
 assert(business.areaServed.some(item=>item['@type']==='City'&&/Coral Springs/.test(item.name)));
 assert(business.areaServed.some(item=>item['@type']==='AdministrativeArea'&&/North Broward County/.test(item.name)));
 assert(business.sameAs.includes('https://www.instagram.com/joshmobileinc/'));
 assert(!business.address&&!business.openingHoursSpecification&&!business.aggregateRating);
});
test('every service page has Service provider and BreadcrumbList JSON-LD',async()=>{
 for(const slug of ['brakes','suspension','spark-plugs-ignition','engine-air-filters','cabin-air-filters','vehicle-inspections']){
  const file='public/services/'+slug+'.html',html=await readFile(file,'utf8');
  const blocks=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));
  const data=blocks.flatMap(block=>block['@graph']||[block]);
  const service=data.find(item=>item['@type']==='Service');
  assert(service,'Missing Service schema in '+file);
  assert.equal(service.provider?.['@id'],'https://joshmobileinc.com/#business');
  assert(data.some(item=>item['@type']==='BreadcrumbList'),'Missing breadcrumb schema in '+file);
 }
});
test('work gallery creates ImageGallery JSON-LD from published captions',async()=>{
 const script=await readFile('public/work.js','utf8');
 assert(script.includes("'@type':'ImageGallery'"));
 assert(script.includes("'caption':post.caption||post.title"));
 assert(script.includes('alt="'+String.fromCharCode(36)+'{caption}"'));
});
