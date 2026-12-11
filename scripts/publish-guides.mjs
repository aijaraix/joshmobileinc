import {readFile,readdir,mkdir,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';

const root=process.cwd(),draftDir=path.join(root,'docs','seo','drafts');
const publicDir=path.join(root,'public'),outputDir=path.join(publicDir,'guides'),sitemapPath=path.join(publicDir,'sitemap.xml');
const files=(await readdir(draftDir)).filter(file=>file.endsWith('.md')).sort();
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function parseDraft(source,file){
 const match=source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
 if(!match)throw new Error('Missing front matter: '+file);
 const meta={},facts=[];let inFacts=false;
 for(const line of match[1].split(/\r?\n/)){
  const field=line.match(/^([a-z-]+):\s*(.*)$/);
  if(field&&field[1]==='facts-to-confirm'){meta[field[1]]=facts;inFacts=field[2].trim()!=='[]';continue;}
  if(inFacts&&/^\s+-\s+/.test(line)){facts.push(line.replace(/^\s+-\s+/,'').replace(/^["']|["']$/g,''));continue;}
  if(field){inFacts=false;let value=field[2].trim();if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);meta[field[1]]=value;}
 }
 return {meta,body:match[2],file};
}
function inline(markdown){return escapeHtml(markdown).replace(/\[([^\]]+)\]\((\/[^)]+)\)/g,'<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');}
function render(markdown){
 const output=[],paragraph=[];let bullets=[];
 const flushParagraph=()=>{if(paragraph.length){output.push('<p>'+inline(paragraph.join(' '))+'</p>');paragraph.length=0;}};
 const flushBullets=()=>{if(bullets.length){output.push('<ul>'+bullets.map(item=>'<li>'+inline(item)+'</li>').join('')+'</ul>');bullets=[];}};
 for(const line of markdown.split(/\r?\n/)){
  if(!line.trim()){flushParagraph();flushBullets();continue;}
  const heading=line.match(/^(#{1,3})\s+(.+)$/);
  if(heading){flushParagraph();flushBullets();const level=Math.min(3,heading[1].length+1);output.push('<h'+level+'>'+inline(heading[2])+'</h'+level+'>');continue;}
  const bullet=line.match(/^-\s+(.+)$/);
  if(bullet){flushParagraph();bullets.push(bullet[1]);continue;}
  flushBullets();paragraph.push(line.trim());
 }
 flushParagraph();flushBullets();return output.join('\n');
}
const footer='<footer class="site-footer seo-footer"><div class="container"><div class="footer-top"><a href="/" class="footer-brand"><img src="/assets/josh-mobile-logo-light.svg" alt="Josh Mobile" width="230" height="53"></a><div><strong>Car care, brought to you.</strong><p>North Broward County, Florida<br>By appointment only.</p></div><div class="footer-links"><a class="footer-request" href="/#book">Start a service request ↗</a><a href="tel:+16467967322">(646) 796-7322</a></div><div class="footer-links seo-footer-list"><strong>Services</strong><a href="/services/brakes">Brake pads &amp; rotors</a><a href="/services/suspension">Suspension</a><a href="/services/spark-plugs-ignition">Spark plugs &amp; ignition coils</a><a href="/services/engine-air-filters">Engine air filters</a><a href="/services/cabin-air-filters">Cabin air filters</a><a href="/services/vehicle-inspections">Vehicle inspections</a></div><div class="footer-links seo-footer-list"><strong>Areas</strong><a href="/areas">Service areas</a><a href="/areas/coral-springs">Coral Springs</a></div></div><div class="footer-bottom"><span>© '+new Date().getUTCFullYear()+' Josh Mobile Inc.</span><div><a href="/privacy">Privacy</a></div></div></div></footer>';
let sitemap=await readFile(sitemapPath,'utf8');const additions=[];
for(const file of files){
 const {meta,body}=parseDraft(await readFile(path.join(draftDir,file),'utf8'),file);
 if(meta.status!=='approved'){
  if(meta.slug){await rm(path.join(outputDir,meta.slug+'.html'),{force:true});const url='https://joshmobileinc.com/guides/'+meta.slug;sitemap=sitemap.split('<url>').filter(block=>!block.includes('<loc>'+url+'</loc>')).join('<url>');}
  continue;
 }
 if(!/^[a-z0-9-]+$/.test(meta.slug||''))throw new Error('Approved guide has an invalid slug: '+file);
 if(!meta.title||!meta['meta-description'])throw new Error('Approved guide needs title and meta-description: '+file);
 if(meta['meta-description'].length<120||meta['meta-description'].length>155)throw new Error('Guide meta description must be 120–155 characters: '+file);
 if((meta['facts-to-confirm']||[]).length)throw new Error('Resolve facts-to-confirm before approval: '+file);
 const count=body.replace(/[#*()[\]]/g,' ').split(/\s+/).filter(Boolean).length;
 if(count<700||count>1100)throw new Error('Guide must contain 700–1,100 words: '+file+' ('+count+')');
 const url='https://joshmobileinc.com/guides/'+meta.slug,title=meta['seo-title']||meta.title+' | Josh Mobile',description=meta['meta-description'];
 if(title.length>=60)throw new Error('Guide SEO title must be under 60 characters: '+file);
 const related=meta.slug.includes('spark')?'/services/spark-plugs-ignition':meta.slug.includes('driveway')?'/services/vehicle-inspections':'/services/brakes';
 const articleBody=body.replace(/^# .+\r?\n/,'');
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0a3266"><title>'+escapeHtml(title)+'</title><meta name="description" content="'+escapeHtml(description)+'"><link rel="canonical" href="'+url+'"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="icon" href="/assets/jm-mark.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/josh-mobile-touch-icon-blue-v4.png"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/brand-refresh-v3.css"><link rel="stylesheet" href="/seo-pages.css"><meta property="og:type" content="article"><meta property="og:site_name" content="Josh Mobile"><meta property="og:title" content="'+escapeHtml(title)+'"><meta property="og:description" content="'+escapeHtml(description)+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="https://joshmobileinc.com/assets/josh-mobile-share-blue-v3.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+escapeHtml(title)+'"><meta name="twitter:description" content="'+escapeHtml(description)+'"><meta name="twitter:image" content="https://joshmobileinc.com/assets/josh-mobile-share-blue-v3.jpg"><script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem',position:1,name:'Home',item:'https://joshmobileinc.com/'},{'@type':'ListItem',position:2,name:meta.title,item:url}]})+'</script></head><body class="seo-page"><header class="site-header"><div class="nav-wrap"><a class="brand" href="/" aria-label="Josh Mobile home"><img src="/assets/josh-mobile-logo-dark.svg" alt="Josh Mobile" width="230" height="53"></a><nav class="desktop-nav" aria-label="Main navigation"><a href="/#services">Services</a><a href="/areas">Areas</a><a href="/work">Recent work</a></nav><a class="button small header-book" href="/#book">Start a service request ↗</a></div></header><main id="main" class="privacy-page"><nav class="seo-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><span>'+escapeHtml(meta.title)+'</span></nav><article><p class="eyebrow">JOSH MOBILE GUIDE</p><h1>'+escapeHtml(meta.title)+'</h1>'+render(articleBody)+'<p class="seo-area-note">Read the related <a href="'+related+'">service information</a> or <a href="/#book">start a service request</a>. Josh confirms the vehicle, scope, parts, price, location, and timing before an appointment.</p></article></main>'+footer+'<div class="mobile-bottom-bar"><a class="button small" href="/#book">Start a service request ↗</a></div></body></html>\n';
 await mkdir(outputDir,{recursive:true});await writeFile(path.join(outputDir,meta.slug+'.html'),html);
 additions.push({url,entry:'  <url><loc>'+url+'</loc><lastmod>'+new Date().toISOString().slice(0,10)+'</lastmod></url>'});
}
for(const item of additions)if(!sitemap.includes('<loc>'+item.url+'</loc>'))sitemap=sitemap.replace('</urlset>',item.entry+'\n</urlset>');
await writeFile(sitemapPath,sitemap);
console.log('Published '+additions.length+' approved guides; drafts remain outside public/.');
