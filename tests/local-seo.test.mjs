import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const site='https://joshmobileinc.com';
const pages=[
  ['/', 'public/index.html'],
  ['/areas', 'public/areas/index.html'],
  ['/areas/coral-springs', 'public/areas/coral-springs.html'],
  ['/areas/parkland', 'public/areas/parkland.html'],
  ['/areas/margate', 'public/areas/margate.html'],
  ['/areas/coconut-creek', 'public/areas/coconut-creek.html'],
  ['/areas/tamarac', 'public/areas/tamarac.html'],
  ['/areas/sunrise', 'public/areas/sunrise.html'],
  ['/areas/plantation', 'public/areas/plantation.html'],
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
    if(route!=='/'&&route!=='/areas'){
      const faq=graph.find(node=>node['@type']==='FAQPage');
      assert(faq&&faq.mainEntity?.length>=3,route+' has no FAQPage schema');
      assert(faq.mainEntity.every(item=>item['@type']==='Question'&&item.acceptedAnswer?.['@type']==='Answer'),route+' has invalid FAQPage entries');
    }
  }
});

test('local pages expose tap-to-call and booking CTAs, social metadata and sitemap stays public-only',()=>{
  for(const [route,file] of pages.filter(([route])=>route!=='/')){
    const html=text(file);
    assert(html.includes('href="tel:+16467967322"'),route+' lacks a phone link');
    assert(html.includes('href="/#book"'),route+' lacks a booking link');
    assert(html.includes(`property="og:url" content="${site}${route}"`),route+' has a bad OpenGraph URL');
    assert(html.includes('meta name="robots" content="index,follow'),route+' has no indexable robots metadata');
  }
  const sitemap=text('public/sitemap.xml');
  for(const [route] of pages)assert(sitemap.includes(`<loc>${site}${route}</loc>`),'sitemap missing '+route);
  for(const route of ['/owner','/quote','/404'])assert(!sitemap.includes(`<loc>${site}${route}`),'sitemap exposed '+route);
});

test('each new service-area page links all eight services and the booking flow',()=>{
  const areaRoutes=['/areas/parkland','/areas/margate','/areas/coconut-creek','/areas/tamarac','/areas/sunrise','/areas/plantation'];
  const serviceRoutes=pages.filter(([route])=>route.startsWith('/services/')).map(([route])=>route);
  for(const route of areaRoutes){
    const html=text(`public${route}.html`);
    for(const service of serviceRoutes)assert(html.includes(`href="${service}"`),`${route} missing ${service}`);
    assert(html.includes('href="/#book"'),`${route} missing booking flow`);
  }
});
