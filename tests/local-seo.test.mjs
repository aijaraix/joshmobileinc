import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const site='https://joshmobileinc.com';
const pages=[
  ['/', 'public/index.html'],
  ['/areas', 'public/areas/index.html'],
  ['/areas/coral-springs', 'public/areas/coral-springs.html'],
  ['/services/mobile-brake-repair', 'public/services/mobile-brake-repair.html'],
  ['/services/battery-alternator-starter', 'public/services/battery-alternator-starter.html'],
  ['/services/mobile-diagnostics', 'public/services/mobile-diagnostics.html'],
  ['/services/spark-plug-replacement', 'public/services/spark-plug-replacement.html'],
  ['/services/suspension', 'public/services/suspension.html'],
  ['/services/engine-air-filter', 'public/services/engine-air-filter.html'],
  ['/services/cabin-air-filter', 'public/services/cabin-air-filter.html'],
  ['/services/vehicle-inspections', 'public/services/vehicle-inspections.html']
];

const text=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const tag=(html,pattern,label)=>{
  const value=html.match(pattern)?.[1];
  assert(value,`Missing ${label}`);
  return value;
};

test('local landing pages have unique titles, descriptions, canonicals and one H1',()=>{
  const titles=new Set(),descriptions=new Set();
  for(const [route,file] of pages){
    const html=text(file);
    const title=tag(html,/<title>([^<]+)<\/title>/,'title on '+route);
    const description=tag(html,/<meta name="description" content="([^"]+)">/,'description on '+route);
    const canonical=tag(html,/<link rel="canonical" href="([^"]+)">/,'canonical on '+route);
    assert.equal(canonical,site+route);
    assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,route+' must have one H1');
    assert(title.length<=65,route+' title is too long');
    assert(description.length>=110&&description.length<=165,route+' description length is weak');
    assert(!titles.has(title),'Duplicate title: '+title);
    assert(!descriptions.has(description),'Duplicate description: '+description);
    titles.add(title);descriptions.add(description);
  }
});

test('local schema is valid, consistent and does not invent storefront facts',()=>{
  for(const [route,file] of pages){
    const html=text(file);
    const schema=JSON.parse(tag(html,/<script type="application\/ld\+json">(.*?)<\/script>/s,'JSON-LD on '+route));
    const graph=schema['@graph'];
    const business=graph.find(node=>node['@type']==='AutoRepair');
    assert(business,route+' has no AutoRepair node');
    assert.equal(business.name,'Josh Mobile Inc.');
    assert.equal(business.telephone,'+1-646-796-7322');
    assert.equal(business.email,'joshmobileinc@gmail.com');
    assert(business.areaServed.some(area=>area.name==='Coral Springs, Florida'));
    for(const property of ['address','openingHours','aggregateRating','review'])assert(!Object.hasOwn(business,property),route+' contains unverified '+property);
    if(route.startsWith('/services/'))assert(graph.some(node=>node['@type']==='Service'),route+' has no Service node');
    if(route!=='/')assert(graph.some(node=>node['@type']==='BreadcrumbList'),route+' has no breadcrumb schema');
  }
});

test('service pages expose tap-to-call and booking CTAs and sitemap stays public-only',()=>{
  for(const [route,file] of pages.filter(([route])=>route!=='/')){
    const html=text(file);
    assert(html.includes('href="tel:+16467967322"'),route+' lacks a phone link');
    assert(html.includes('href="/#book"'),route+' lacks a booking link');
  }
  const sitemap=text('public/sitemap.xml');
  for(const [route] of pages)assert(sitemap.includes(`<loc>${site}${route}</loc>`),'sitemap missing '+route);
  for(const route of ['/owner','/quote','/404'])assert(!sitemap.includes(`<loc>${site}${route}`),'sitemap exposed '+route);
});
