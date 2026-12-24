import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';

const root=path.resolve('public');
const site='https://joshmobileinc.com';
const phone='+16467967322';
const phoneDisplay='(646) 796-7322';
const email='joshmobileinc@gmail.com';
const nearby=['Parkland','Coconut Creek','Margate','Tamarac'];

// These are neighboring-city landing pages, not promises of blanket coverage.
// Each request is still reviewed by exact address, safe access, vehicle and scope.
const serviceAreas=[
  {slug:'parkland',name:'Parkland',title:'Mobile Mechanic Parkland, FL | Josh Mobile',description:'Appointment-only mobile mechanic service for Parkland, FL. Josh Mobile reviews your address, vehicle and requested work before confirming a visit.',h1:'Mobile mechanic service in Parkland, FL.',lead:'Parkland customers can ask about mobile brake repair, diagnostics, starting-system concerns and maintenance. Josh reviews the exact address and work area before confirming service.',local:'Parkland neighborhoods can have gated drives, HOA rules and limited parking. Include access instructions and where the vehicle will be safely parked so Josh can review the visit realistically.',why:'Tell Josh what changed, share the vehicle VIN and describe the work you want reviewed. A request starts a conversation; it does not promise coverage or reserve a time.',faq:[['Can Josh come to my Parkland address?','Parkland addresses are reviewed individually. Josh confirms the exact location, safe access, vehicle and requested work before agreeing to a mobile appointment.'],['Do I need to provide a VIN?','A VIN is strongly helpful for fitment and vehicle-specific planning. Include the year, make, model and VIN when available.'],['Can I request a same-day visit?','You can ask, but availability, travel, weather, access and the work scope all need review before a time is confirmed.']]},
  {slug:'margate',name:'Margate',title:'Mobile Mechanic Margate, FL | Josh Mobile',description:'Request appointment-only mobile mechanic service in Margate, FL. Josh Mobile reviews symptoms, vehicle details, access and timing before scheduling.',h1:'Mobile mechanic service in Margate, FL.',lead:'Josh Mobile reviews Margate requests for brakes, batteries, alternators, starters, diagnostics, spark plugs and other confirmed mobile work.',local:'Margate locations may involve shared lots, apartment parking or property access rules. Tell Josh where the vehicle will be parked and any gate or contact requirements before a visit is discussed.',why:'Describe the symptom or maintenance need in plain language. The more specific the vehicle and location details, the easier it is to confirm whether mobile service fits.',faq:[['Does a no-start mean I need a battery in Margate?','Not necessarily. A battery, charging system, starter, connection or another vehicle system can cause a no-start. Josh reviews the symptoms before recommending scope.'],['Can apartment parking work for mobile service?','It may, if the location permits the work and provides safe access. Include parking and property rules so Josh can review them first.'],['How do I request Margate service?','Use the request form, include the exact address and vehicle details, and describe the work or symptom. Josh follows up before an appointment is confirmed.']]},
  {slug:'coconut-creek',name:'Coconut Creek',title:'Mobile Mechanic Coconut Creek, FL | Josh Mobile',description:'Appointment-only mobile mechanic service for Coconut Creek, FL. Request brakes, diagnostics, battery help or maintenance for address and vehicle review.',h1:'Mobile mechanic service in Coconut Creek.',lead:'Coconut Creek customers can request mobile service for common repair and maintenance concerns. Josh checks the address, vehicle, safe access and job scope before scheduling.',local:'Coconut Creek communities can have garages, visitor procedures and shared parking. Include where the vehicle is located and any access details that affect a safe work area.',why:'Send the vehicle year, make, model and VIN with a practical description of the concern. Josh uses that information to decide whether the requested work is suitable for a mobile visit.',faq:[['What services can I ask about in Coconut Creek?','You can ask about the eight services listed on this site, including brakes, battery/alternator/starter service, diagnostics, spark plugs, suspension, filters and a general visual check.'],['Will Josh diagnose a warning light from the form?','No. The form provides context. Testing, access and vehicle-specific review are needed before a diagnosis or repair is recommended.'],['Is there a public shop address?','No. Josh Mobile is appointment-only and reviews the exact service address before confirming a visit.']]},
  {slug:'tamarac',name:'Tamarac',title:'Mobile Mechanic Tamarac, FL | Josh Mobile',description:'Request appointment-only mobile mechanic service in Tamarac, FL. Josh Mobile reviews your vehicle, location, symptoms and requested work before scheduling.',h1:'Mobile mechanic service in Tamarac, FL.',lead:'Tamarac customers can ask Josh to review brake, starting, diagnostic, ignition and maintenance needs at a confirmed address.',local:'Tamarac service locations may have townhouse, condo or community access requirements. Add those details to the request so the work area can be reviewed before travel and scheduling.',why:'A clear description helps: what happens, when it happens, warning lights, recent work, vehicle details and the exact location. Josh confirms the scope before a visit.',faq:[['Can Josh replace brakes at a Tamarac home?','Possibly, depending on the vehicle, safe level access, weather and condition found. Josh confirms the scope and location before the appointment.'],['What should I do if the car feels unsafe?','Leave it parked and describe the concern. Do not drive an unsafe vehicle just to bring it to a shop or reproduce a symptom.'],['Are quotes confirmed before the visit?','Josh reviews the vehicle, requested work, parts, location and timing before confirming the appointment and any price discussion.']]},
  {slug:'sunrise',name:'Sunrise',title:'Mobile Mechanic Sunrise, FL | Josh Mobile',description:'Appointment-only mobile mechanic service for Sunrise, FL. Ask Josh Mobile about brakes, diagnostics, starting systems and maintenance after address review.',h1:'Mobile mechanic service in Sunrise, FL.',lead:'Sunrise requests are reviewed for mobile brake, battery, alternator, starter, diagnostic, ignition and maintenance work at a confirmed address.',local:'Sunrise addresses can include business parking, gated communities or shared driveways. Include the safest place for the vehicle and any property instructions in the request.',why:'Mobile service is planned around the vehicle and location together. Share the VIN, symptoms or maintenance need and the exact address so Josh can confirm a practical next step.',faq:[['Does Sunrise service cover every address?','No. Josh reviews each exact address, safe access, vehicle and requested work. A city page is not a blanket coverage promise.'],['Can I request a diagnostic visit for a warning light?','Yes, provide the light or message, symptoms, VIN and location. A code or warning light alone does not identify the failed part.'],['Can maintenance be combined in one visit?','Ask in the request. Josh can review fitment, parts, access and time before confirming whether services can be combined.']]},
  {slug:'plantation',name:'Plantation',title:'Mobile Mechanic Plantation, FL | Josh Mobile',description:'Request appointment-only mobile mechanic service in Plantation, FL. Josh Mobile reviews the vehicle, address, access and job scope before confirming a visit.',h1:'Mobile mechanic service in Plantation, FL.',lead:'Plantation customers can ask about mobile repairs and maintenance, including brakes, batteries, diagnostics, spark plugs and confirmed vehicle checks.',local:'Plantation locations may have office, condo or gated-property procedures. Include parking and access instructions, and identify where the vehicle can be worked on safely.',why:'Start with the service or symptom that best matches the concern. Add the vehicle VIN and exact location; Josh confirms whether the requested work fits mobile service.',faq:[['Can Josh work in a Plantation parking lot?','Only if the property permits the work and the vehicle can be accessed safely. Include the property and parking details for review.'],['Can a visual check certify a vehicle?','No. A general visual check is not a Florida state inspection, certification, emissions test or roadworthiness guarantee.'],['How quickly will Josh confirm my request?','Timing depends on availability and the completeness of the request. Submitting the form starts a conversation and does not reserve a time.']]}
];

const services=[
  {
    slug:'mobile-brake-repair',short:'Brake repair',name:'Mobile brake repair',title:'Mobile Brake Repair Coral Springs | Josh Mobile',
    description:'Mobile brake repair in Coral Springs for pads, rotors, noise and vibration concerns. Send your VIN and symptoms for an appointment-only review.',
    h1:'Mobile brake repair in Coral Springs.',image:'rotors',imageWidth:1050,imageHeight:1400,position:'50% 68%',
    lead:'Ask about brake pads, rotors, noise, grinding, vibration, or visible wear without driving an unsafe vehicle to a shop.',
    cards:[
      ['Describe the symptom','Tell Josh whether you hear squealing or grinding, feel vibration, or notice a change in stopping. Do not test-drive a vehicle that feels unsafe.'],
      ['Share the vehicle','Include the year, make, model, VIN, and clear photos when they can be taken safely. Fitment is confirmed before parts are discussed.'],
      ['Confirm the visit','Josh reviews the location, access, requested work, parts, price, and timing before an appointment is agreed.']
    ],
    faqs:[
      ['Can Josh replace brake pads and rotors at my location?','Mobile brake work depends on the vehicle, safe level access, weather, and the condition found. Josh confirms the scope before the appointment.'],
      ['Does brake noise identify the failed part?','No. A sound or vibration is useful information, but it does not by itself identify the part that needs service.'],
      ['Should I drive a car with grinding brakes?','If the vehicle feels unsafe, leave it parked and describe the concern in the request. Do not drive it just to reproduce the symptom.']
    ]
  },
  {
    slug:'battery-alternator-starter',short:'Battery, alternator & starter',name:'Battery, alternator and starter service',title:'Battery, Alternator & Starter Coral Springs | Josh Mobile',
    description:'Request mobile battery, alternator or starter service in Coral Springs. Josh reviews your no-start or charging symptoms before confirming a visit.',
    h1:'Battery, alternator & starter help at your location.',image:'battery-service',imageWidth:1050,imageHeight:1400,position:'50% 52%',
    lead:'A no-start can have more than one cause. Share what the vehicle does so Josh can review whether mobile testing or replacement is the right next step.',
    cards:[
      ['Tell us what happens','Note whether the engine cranks, clicks, starts slowly, shows a battery light, or loses electrical power.'],
      ['Avoid guessing at parts','A weak battery, charging concern, connection, or starter issue can produce similar symptoms. Fitment and scope are confirmed first.'],
      ['Plan a safe visit','Include the exact location, VIN, vehicle details, and whether the car is parked where the work area can be accessed safely.']
    ],
    faqs:[
      ['Does a no-start always mean the battery is bad?','No. The battery, charging system, starter circuit, connections, and other vehicle systems can all affect starting.'],
      ['Can I buy the part before the appointment?','Wait until Josh confirms the vehicle fitment and proposed scope. The website does not diagnose a failed part or authorize a purchase.'],
      ['Can an alternator or starter be replaced anywhere?','Access varies by vehicle and location. Josh reviews the vehicle, safe work area, and job scope before confirming mobile service.']
    ]
  },
  {
    slug:'mobile-diagnostics',short:'Mobile diagnostics',name:'Mobile vehicle diagnostics',title:'Mobile Diagnostics Coral Springs, FL | Josh Mobile',
    description:'Request mobile diagnostics in Coral Springs for warning lights, no-starts, rough running and other symptoms. Josh confirms the appropriate next step.',
    h1:'Mobile diagnostics in Coral Springs.',image:'engine-work',imageWidth:1000,imageHeight:1333,position:'50% 45%',
    lead:'Start with the symptom, warning light, and when it happens. A diagnostic visit is used to narrow the next step, not to promise a repair before inspection.',
    cards:[
      ['Warning lights','Name the light or message if you can do so safely. A stored code is a clue and is not automatically a parts diagnosis.'],
      ['Starting and running concerns','Describe cranking, clicking, stalling, rough running, reduced power, or when the concern first appeared.'],
      ['A practical next step','Some concerns can be reviewed at the vehicle; others may require shop equipment or further testing. Josh explains the fit before booking.']
    ],
    faqs:[
      ['Is a code scan the same as a diagnosis?','No. A trouble code identifies the system that reported a concern. Testing and context are still needed before recommending a repair.'],
      ['Can every vehicle problem be diagnosed in a driveway?','No. Access, safety, vehicle design, and the equipment required can limit a mobile visit. Josh reviews those limits first.'],
      ['What should I include with my request?','Send the VIN, year, make, model, exact location, warning-light details, recent work, and a plain-language description of what changed.']
    ]
  },
  {
    slug:'spark-plug-replacement',short:'Spark plugs & ignition',name:'Spark plug and ignition coil replacement',title:'Spark Plug Replacement Coral Springs | Josh Mobile',
    description:'Request mobile spark plug or ignition coil replacement in Coral Springs. Share maintenance history, warning lights and symptoms for Josh to review.',
    h1:'Spark plug replacement in Coral Springs.',image:'ignition-bay',imageWidth:1050,imageHeight:1400,position:'50% 53%',
    lead:'Ask about scheduled spark plug maintenance or an already-diagnosed ignition-coil concern. Rough running or a misfire still needs review before parts are chosen.',
    cards:[
      ['Maintenance details','Share the mileage and any service history you know. The correct interval and plug specification depend on the vehicle.'],
      ['Symptoms and warning lights','Describe rough running, hesitation, or a warning light without assuming a plug or coil has failed.'],
      ['Vehicle-specific fitment','Send the VIN so Josh can review engine configuration, access, parts, and the proposed scope.']
    ],
    faqs:[
      ['Can a misfire be caused by something besides a spark plug?','Yes. Ignition, fuel, air, mechanical, wiring, and control-system concerns can produce similar symptoms.'],
      ['Do all spark plugs use the same replacement interval?','No. The interval and specification vary by vehicle and plug type. Josh reviews the vehicle information first.'],
      ['Can ignition coils be replaced with spark plugs?','That depends on the confirmed concern and the vehicle. A request does not automatically mean every coil should be replaced.']
    ]
  },
  {
    slug:'suspension',short:'Suspension',name:'Mobile suspension service',title:'Mobile Suspension Service Coral Springs | Josh Mobile',
    description:'Request mobile suspension service in Coral Springs for clunks, worn components, ride or handling concerns. Josh confirms access and scope first.',
    h1:'Mobile suspension service in Coral Springs.',image:'suspension-work',imageWidth:1000,imageHeight:1333,position:'50% 50%',
    lead:'Describe clunks, uneven tire wear, ride changes, or a diagnosed component. Safe access and the vehicle-specific scope are confirmed before a visit.',
    cards:[
      ['Describe what changed','Note when the sound or movement occurs during ordinary use. Do not crawl under or lift the vehicle to investigate.'],
      ['Send the exact vehicle','Year, make, model, VIN, and any recent repair details help Josh review access and parts.'],
      ['Confirm mobile fit','Some suspension work needs equipment or conditions that are not available at every location. Josh confirms the fit first.']
    ],
    faqs:[
      ['Can suspension work be completed at my home?','It depends on the vehicle, requested component, level work area, access, and condition found.'],
      ['Does a clunk identify the worn component?','No. Location and timing help, but inspection is needed before a specific component is recommended.'],
      ['Should I send tire photos?','Photos can help when taken safely from outside the vehicle. Do not reach under a car or use unsafe lifting equipment.']
    ]
  },
  {
    slug:'engine-air-filter',short:'Engine air filter',name:'Engine air filter replacement',title:'Engine Air Filter Coral Springs | Josh Mobile',
    description:'Add engine air filter inspection or replacement to mobile service in Coral Springs. Josh confirms the correct filter and vehicle fitment first.',
    h1:'Engine air filter service at your location.',image:'engine-service',imageWidth:1050,imageHeight:1400,position:'25% 35%',
    lead:'Ask about inspecting or replacing the engine air filter during a mobile service visit. The correct part is confirmed for your vehicle.',
    cards:[
      ['Routine maintenance','Tell Josh whether this is scheduled maintenance or part of another service request.'],
      ['Correct filter fitment','Send the VIN, year, make, and model so the correct filter can be reviewed.'],
      ['Combine the visit','Filter replacement may be added to another appropriate appointment after scope and parts are confirmed.']
    ],
    faqs:[
      ['Is the engine air filter the same as the cabin filter?','No. The engine filter supplies the engine intake; the cabin filter serves the passenger-compartment ventilation system.'],
      ['Can a dirty filter diagnose an engine problem?','No. Filter condition is one maintenance item and does not by itself diagnose a performance concern.'],
      ['Can I add a filter to another service?','Ask in the request. Josh can confirm fitment, part availability, and whether it fits the planned visit.']
    ]
  },
  {
    slug:'cabin-air-filter',short:'Cabin air filter',name:'Cabin air filter replacement',title:'Cabin Air Filter Coral Springs | Josh Mobile',
    description:'Request cabin air filter replacement during mobile service in Coral Springs. Josh confirms the vehicle-specific filter and access before the visit.',
    h1:'Cabin air filter replacement in Coral Springs.',image:'cabin-filters-real-v1',imageWidth:1152,imageHeight:710,position:'50% 50%',
    lead:'A cabin filter helps keep dust and debris out of the ventilation system. Ask to add the correct filter to an appropriate service visit.',
    cards:[
      ['Name the maintenance item','Specify cabin air filter so it is not confused with the engine air filter.'],
      ['Send the VIN','Filter design and access vary by vehicle. Josh reviews fitment before agreeing to the work.'],
      ['Ask about an add-on','This service may be practical alongside another appointment after parts and access are confirmed.']
    ],
    faqs:[
      ['Will a new cabin filter repair the air conditioner?','No. A filter is a maintenance item and does not diagnose or repair an air-conditioning system concern.'],
      ['Are all cabin filters easy to access?','No. Location and access vary by vehicle, so Josh reviews the model and proposed scope first.'],
      ['Can I supply my own filter?','Ask before buying. The part number and fitment should be confirmed for the vehicle.']
    ]
  },
  {
    slug:'vehicle-inspections',short:'Visual vehicle check',name:'General visual vehicle check',title:'Mobile Vehicle Check Coral Springs | Josh Mobile',
    description:'Request a general visual vehicle check in Coral Springs to discuss visible maintenance concerns. Not a state inspection, certification or guarantee.',
    h1:'A practical visual vehicle check at your location.',image:'wheel-inspection',imageWidth:1000,imageHeight:1334,position:'50% 58%',
    lead:'Discuss visible maintenance concerns and the areas Josh can review during an appointment. This is not a Florida state inspection or roadworthiness certificate.',
    cards:[
      ['List your concerns','Share the maintenance questions, sounds, warning lights, or visible items you want to discuss.'],
      ['Set the scope','Josh confirms which areas can be reviewed safely at the location and what is outside a general visual check.'],
      ['Plan the next step','The visit may identify maintenance to discuss; it does not certify that every vehicle system is free of defects.']
    ],
    faqs:[
      ['Is this a Florida state inspection?','No. It is a general visual vehicle check and is not an emissions test, state inspection, certification, or roadworthiness guarantee.'],
      ['Can Josh inspect a used car before purchase?','Describe the vehicle, location, access, and the review you want. Josh will confirm whether the requested scope is suitable.'],
      ['Does a visual check include diagnostic testing?','Only the scope agreed before the visit. Ask separately about a warning light or diagnostic concern.']
    ]
  }
];

const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const social=(title,description,url)=>`<meta property="og:type" content="website"><meta property="og:site_name" content="Josh Mobile"><meta property="og:locale" content="en_US"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${site}/assets/josh-mobile-share-blue-v3.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${site}/assets/josh-mobile-share-blue-v3.jpg">`;
const businessNode={
  '@type':'AutoRepair','@id':site+'/#business',name:'Josh Mobile Inc.',url:site+'/',telephone:'+1-646-796-7322',email,
  image:site+'/assets/josh-mobile-share-blue-v3.jpg',logo:site+'/assets/jm-mark.svg',
  description:'Appointment-only mobile mechanic serving Coral Springs and confirmed North Broward locations.',
  areaServed:[{'@type':'City',name:'Coral Springs, Florida'},{'@type':'AdministrativeArea',name:'North Broward County, Florida'}],
  sameAs:['https://www.instagram.com/joshmobileinc/']
};
const header=()=>`<a class="skip-link" href="#main">Skip to content</a><header class="site-header"><div class="nav-wrap"><a class="brand" href="/" aria-label="Josh Mobile home"><img src="/assets/josh-mobile-logo-dark.svg" alt="Josh Mobile" width="230" height="53"></a><nav class="desktop-nav" aria-label="Main navigation"><a href="/services/mobile-brake-repair">Brakes</a><a href="/services/mobile-diagnostics">Diagnostics</a><a href="/areas/coral-springs">Coral Springs</a><a href="/work">Recent work</a></nav><a class="button small header-book" href="/#book">Request service →</a></div></header>`;
const areaLinks=serviceAreas.map(area=>`<a href="/areas/${area.slug}">${esc(area.name)}</a>`).join('');
const footer=()=>`<footer class="site-footer seo-footer"><div class="container"><div class="footer-top"><a href="/" class="footer-brand"><img src="/assets/josh-mobile-logo-light.svg" alt="Josh Mobile" width="230" height="53"></a><div><strong>Josh Mobile Inc.</strong><p>Coral Springs, Florida service area<br>Mobile service · By appointment only</p></div><div class="footer-links"><a class="footer-request" href="/#book">Start a service request →</a><a href="tel:${phone}">${phoneDisplay}</a><a href="mailto:${email}">${email}</a></div><div class="footer-links seo-footer-list"><strong>Top services</strong><a href="/services/mobile-brake-repair">Mobile brake repair</a><a href="/services/battery-alternator-starter">Battery, alternator &amp; starter</a><a href="/services/mobile-diagnostics">Mobile diagnostics</a><a href="/services/spark-plug-replacement">Spark plugs</a></div><div class="footer-links seo-footer-list"><strong>Service area</strong><a href="/areas">Area overview</a><a href="/areas/coral-springs">Coral Springs</a>${areaLinks}</div></div><div class="footer-bottom"><span>© 2026 Josh Mobile Inc.</span><div><a href="/privacy">Privacy</a><a href="/owner" class="staff-login">Staff sign in</a></div></div></div></footer>`;
const mobileActions=()=>`<nav class="seo-mobile-actions" aria-label="Quick contact"><a href="tel:${phone}">Call Josh</a><a href="/#book">Request service</a></nav>`;
const picture=service=>`<picture><source type="image/webp" srcset="/assets/optimized/${service.image}-480.webp 480w, /assets/optimized/${service.image}-800.webp 800w, /assets/optimized/${service.image}-1200.webp ${Math.min(1200,service.imageWidth)}w"><img src="/assets/${service.image}.webp" srcset="/assets/optimized/${service.image}-480.webp 480w, /assets/optimized/${service.image}-800.webp 800w, /assets/optimized/${service.image}-1200.webp ${Math.min(1200,service.imageWidth)}w" sizes="(max-width:700px) 100vw, 48vw" alt="${esc(service.name)} from Josh Mobile" width="${service.imageWidth}" height="${service.imageHeight}" style="object-position:${service.position}" fetchpriority="high"></picture>`;
const documentHead=(title,description,url,preload='')=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0a3266"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${url}"><meta name="robots" content="index,follow,max-image-preview:large"><meta name="geo.region" content="US-FL"><meta name="geo.placename" content="Coral Springs, Florida"><link rel="icon" href="/assets/jm-mark.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/josh-mobile-touch-icon-blue-v4.png">${preload}<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/brand-refresh-v3.css"><link rel="stylesheet" href="/seo-pages.css">${social(title,description,url)}`;
const faqSchema=items=>({'@type':'FAQPage','mainEntity':items.map(([question,answer])=>({'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:answer}}))});
const faqMarkup=items=>items.map(item=>`<details><summary>${esc(item[0])}<span aria-hidden="true">+</span></summary><p>${esc(item[1])}</p></details>`).join('');

function servicePage(service){
  const url=site+'/services/'+service.slug;
  const schema={'@context':'https://schema.org','@graph':[
    businessNode,
    {'@type':'Service','@id':url+'#service',name:service.name,serviceType:service.name,url,provider:{'@id':site+'/#business'},areaServed:{'@type':'City',name:'Coral Springs, Florida'}},
    {'@type':'BreadcrumbList','itemListElement':[
      {'@type':'ListItem',position:1,name:'Home',item:site+'/'},
      {'@type':'ListItem',position:2,name:'Services',item:site+'/#services'},
      {'@type':'ListItem',position:3,name:service.short,item:url}
    ]},
    faqSchema(service.faqs)
  ]};
  const preload=`<link rel="preload" as="image" href="/assets/optimized/${service.image}-800.webp" imagesrcset="/assets/optimized/${service.image}-480.webp 480w, /assets/optimized/${service.image}-800.webp 800w, /assets/optimized/${service.image}-1200.webp ${Math.min(1200,service.imageWidth)}w" imagesizes="(max-width:700px) 100vw, 48vw" fetchpriority="high">`;
  const related=services.filter(item=>item.slug!==service.slug).slice(0,4).map(item=>`<a class="seo-related-card" href="/services/${item.slug}"><span class="seo-card-kicker">MOBILE SERVICE</span><strong>${esc(item.short)}</strong><span>Read service details →</span></a>`).join('');
  return `${documentHead(service.title,service.description,url,preload)}<script type="application/ld+json">${JSON.stringify(schema)}</script></head><body class="seo-page">${header()}<main id="main"><div class="seo-breadcrumb container"><a href="/">Home</a><span>/</span><a href="/#services">Services</a><span>/</span><span>${esc(service.short)}</span></div><section class="seo-hero"><div class="container seo-hero-grid"><div class="seo-hero-copy seo-reveal"><p class="eyebrow">CORAL SPRINGS · MOBILE SERVICE</p><h1>${esc(service.h1)}</h1><p class="seo-lead">${esc(service.lead)}</p><div class="button-row"><a class="button" href="/#book">Start a service request →</a><a class="button border" href="tel:${phone}">Call ${phoneDisplay}</a></div><p class="seo-appointment-note">By appointment only. The vehicle, exact address, safe access, parts, price, and scope are confirmed before a visit.</p></div><figure class="seo-hero-photo seo-reveal">${picture(service)}<figcaption>Josh reviews each request before confirming mobile service.</figcaption></figure></div></section><section class="seo-content-section"><div class="container"><div class="section-heading"><div><p class="eyebrow">WHAT TO INCLUDE</p><h2>Help Josh review<br><span class="muted">the right next step.</span></h2></div><p class="heading-intro">Clear vehicle, symptom, and location details make the first conversation more useful without pretending the website can diagnose the car.</p></div><div class="seo-detail-grid">${service.cards.map((card,index)=>`<article class="seo-detail-card seo-reveal"><span class="seo-card-number">0${index+1}</span><h3>${esc(card[0])}</h3><p>${esc(card[1])}</p></article>`).join('')}</div></div></section><section class="seo-faq-section"><div class="container seo-faq-layout"><div><p class="eyebrow">SERVICE QUESTIONS</p><h2>Before you request a visit.</h2><p class="large-copy">Mobile service depends on the vehicle, location, access, weather, and the condition found. Josh confirms the fit before an appointment.</p></div><div class="seo-faq-list">${faqMarkup(service.faqs)}</div></div></section><section class="seo-related-section"><div class="container"><div class="section-heading"><div><p class="eyebrow">MORE MOBILE SERVICES</p><h2>Keep exploring.</h2></div><p class="heading-intro">Every page leads to the same private request form and address-level review.</p></div><div class="seo-related-grid">${related}</div><div class="seo-area-callout"><div><p class="eyebrow">CORAL SPRINGS SERVICE AREA</p><h3>Need service at your address?</h3><p>Read how appointment-only coverage and safe location access are confirmed.</p></div><a class="button" href="/areas/coral-springs">See Coral Springs details →</a></div></div></section></main>${footer()}${mobileActions()}</body></html>\n`;
}

const serviceCards=()=>services.map(service=>`<a class="seo-link-card" href="/services/${service.slug}"><span class="seo-card-kicker">MOBILE SERVICE</span><strong>${esc(service.short)}</strong><span>Service details →</span></a>`).join('');
function areasHub(){
  const title='Mobile Mechanic Service Area | Josh Mobile';
  const description='Josh Mobile serves confirmed Coral Springs requests by appointment and reviews nearby North Broward addresses before scheduling mobile mechanic service.';
  const url=site+'/areas';
  const schema={'@context':'https://schema.org','@graph':[businessNode,{'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem',position:1,name:'Home',item:site+'/'},{'@type':'ListItem',position:2,name:'Service area',item:url}]}]};
  return `${documentHead(title,description,url)}<script type="application/ld+json">${JSON.stringify(schema)}</script></head><body class="seo-page">${header()}<main id="main"><div class="seo-breadcrumb container"><a href="/">Home</a><span>/</span><span>Service area</span></div><section class="seo-hub-hero"><div class="container seo-hub-grid"><div class="seo-reveal"><p class="eyebrow">MOBILE MECHANIC · NORTH BROWARD</p><h1>Service comes<br><em>to your address.</em></h1><p class="seo-lead">Coral Springs is the confirmed primary service city. Every request still needs the exact address, a safe work area, and vehicle-specific review before an appointment.</p><div class="button-row"><a class="button" href="/areas/coral-springs">Coral Springs details →</a><a class="button border" href="/#book">Check your address</a></div></div><div class="seo-hub-art" aria-hidden="true"><span>CS</span></div></div></section><section class="seo-hub-cities"><div class="container"><div class="section-heading"><div><p class="eyebrow">CURRENT COVERAGE</p><h2>Confirmed first.<br><span class="muted">Scheduled second.</span></h2></div><p class="heading-intro">Josh does not publish a walk-in street address. Mobile visits are accepted only after the location and work are reviewed.</p></div><div class="seo-area-list"><a class="seo-link-card" href="/areas/coral-springs"><span class="seo-card-kicker">CONFIRMED PRIMARY CITY</span><strong>Coral Springs</strong><span>Read local service details →</span></a>${serviceAreas.map(area=>`<a class="seo-link-card" href="/areas/${area.slug}"><span class="seo-card-kicker">ADDRESS CHECK REQUIRED</span><strong>${esc(area.name)}</strong><span>Read local service details →</span></a>`).join('')}</div><div class="seo-area-note">A city mention is not a promise of coverage. Josh confirms the exact address, safe access, requested work, parts, price, and appointment time directly with you.</div></div></section><section class="section seo-related-section"><div class="container"><div class="section-heading"><div><p class="eyebrow">MOBILE MECHANIC SERVICES</p><h2>What you can request.</h2></div><p class="heading-intro">Start with the service that best matches your concern. Josh confirms the vehicle-specific scope.</p></div><div class="seo-area-list">${serviceCards()}</div></div></section></main>${footer()}${mobileActions()}</body></html>\n`;
}

function coralSpringsPage(){
  const title='Mobile Mechanic in Coral Springs, FL | Josh Mobile';
  const description='Appointment-only mobile mechanic in Coral Springs for brakes, diagnostics, batteries, alternators, starters, spark plugs and other confirmed work.';
  const url=site+'/areas/coral-springs';
  const faqs=[['Does Josh Mobile serve every Coral Springs address?','No. Josh reviews the exact address, safe access, vehicle and requested work before confirming a mobile appointment.'],['What should I include in a Coral Springs service request?','Include the address, vehicle year, make, model, VIN when available, symptoms or maintenance need, access instructions and any warning-light details.'],['Is Josh Mobile a walk-in repair shop?','No. Josh Mobile is appointment-only. Submitting the form starts a conversation and does not reserve an appointment.']];
  const schema={'@context':'https://schema.org','@graph':[businessNode,{'@type':'WebPage','@id':url+'#page',name:title,url,about:{'@id':site+'/#business'}},{'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem',position:1,name:'Home',item:site+'/'},{'@type':'ListItem',position:2,name:'Service area',item:site+'/areas'},{'@type':'ListItem',position:3,name:'Coral Springs',item:url}]},faqSchema(faqs)]};
  const preload='<link rel="preload" as="image" href="/assets/optimized/hero-outside-v3-800.webp" imagesrcset="/assets/optimized/hero-outside-v3-480.webp 480w, /assets/optimized/hero-outside-v3-800.webp 800w, /assets/optimized/hero-outside-v3-1200.webp 1200w" imagesizes="(max-width:700px) 100vw, 48vw" fetchpriority="high">';
  return `${documentHead(title,description,url,preload)}<script type="application/ld+json">${JSON.stringify(schema)}</script></head><body class="seo-page">${header()}<main id="main"><div class="seo-breadcrumb container"><a href="/">Home</a><span>/</span><a href="/areas">Service area</a><span>/</span><span>Coral Springs</span></div><section class="seo-hero seo-area-hero"><div class="container seo-hero-grid"><div class="seo-hero-copy seo-reveal"><p class="eyebrow">CORAL SPRINGS · BY APPOINTMENT</p><h1>Mobile mechanic in Coral Springs, FL.</h1><p class="seo-lead">Josh Mobile brings appointment-only car care to a confirmed Coral Springs address after reviewing the vehicle, requested work, safe access, and timing.</p><div class="button-row"><a class="button" href="/#book">Start a service request →</a><a class="button border" href="tel:${phone}">Call ${phoneDisplay}</a></div><p class="seo-appointment-note">There is no public walk-in shop address. Submitting the form starts a conversation and does not reserve an appointment.</p></div><figure class="seo-hero-photo seo-reveal"><picture><source type="image/webp" srcset="/assets/optimized/hero-outside-v3-480.webp 480w, /assets/optimized/hero-outside-v3-800.webp 800w, /assets/optimized/hero-outside-v3-1200.webp 1200w"><img src="/assets/hero-outside-v3.webp" srcset="/assets/optimized/hero-outside-v3-480.webp 480w, /assets/optimized/hero-outside-v3-800.webp 800w, /assets/optimized/hero-outside-v3-1200.webp 1200w, /assets/hero-outside-v3.webp 1672w" sizes="(max-width:700px) 100vw, 48vw" alt="Josh Mobile mechanic beside a vehicle with the engine bay open" width="1672" height="941" fetchpriority="high"></picture><figcaption>Josh reviews the location and requested work before confirming a mobile visit.</figcaption></figure></div></section><section class="seo-area-content"><div class="container seo-area-focus"><div><p class="eyebrow">HOW LOCAL SERVICE WORKS</p><h2>Your address and vehicle come first.</h2><p class="seo-area-note">Service is mobile and appointment-only. The exact location, safe access, work, parts, price, and time are confirmed before a visit.</p></div><div><p>Include your Coral Springs service address, vehicle year, make, model, VIN, and the work or symptom you want Josh to review. Mention parking rules, gate instructions, or limited access around the vehicle.</p><p>Describe what changed in plain language. A sound, warning light, or no-start symptom is useful context, but it does not prove which part needs replacement. If the vehicle feels unsafe, leave it parked rather than driving it to reproduce the concern.</p><p>Josh confirms whether the requested work is suitable for a mobile visit. Some repairs or diagnostic steps may need shop equipment or a different setting; that can be discussed before you agree to service.</p></div></div></section><section class="seo-faq-section"><div class="container seo-faq-layout"><div><p class="eyebrow">CORAL SPRINGS QUESTIONS</p><h2>Before you request a visit.</h2><p class="large-copy">A city page explains the process, while Josh confirms the actual location and scope.</p></div><div class="seo-faq-list">${faqMarkup(faqs)}</div></div></section><section class="section" id="service-options"><div class="container"><div class="section-heading"><div><p class="eyebrow">CORAL SPRINGS MOBILE SERVICES</p><h2>Start with what<br><span class="muted">your vehicle needs.</span></h2></div><p class="heading-intro">Each service page explains what to include and links directly to the private request form.</p></div><div class="seo-area-list">${serviceCards()}</div></div></section></main>${footer()}${mobileActions()}</body></html>\n`;
}

function serviceAreaPage(area){
  const title=area.title,description=area.description,url=site+'/areas/'+area.slug;
  const schema={'@context':'https://schema.org','@graph':[businessNode,{'@type':'WebPage','@id':url+'#page',name:title,url,about:{'@id':site+'/#business'}},{'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem',position:1,name:'Home',item:site+'/'},{'@type':'ListItem',position:2,name:'Service area',item:site+'/areas'},{'@type':'ListItem',position:3,name:area.name,item:url}]},faqSchema(area.faq)]};
  const related=services.map(service=>`<a class="seo-related-card" href="/services/${service.slug}"><span class="seo-card-kicker">MOBILE SERVICE</span><strong>${esc(service.short)}</strong><span>Read service details →</span></a>`).join('');
  const localCopy=esc(area.local),why=esc(area.why);
  return `${documentHead(title,description,url)}<script type="application/ld+json">${JSON.stringify(schema)}</script></head><body class="seo-page">${header()}<main id="main"><div class="seo-breadcrumb container"><a href="/">Home</a><span>/</span><a href="/areas">Service area</a><span>/</span><span>${esc(area.name)}</span></div><section class="seo-hero seo-area-hero"><div class="container seo-hero-grid"><div class="seo-hero-copy seo-reveal"><p class="eyebrow">${esc(area.name.toUpperCase())} · ADDRESS REVIEW</p><h1>${esc(area.h1)}</h1><p class="seo-lead">${esc(area.lead)}</p><div class="button-row"><a class="button" href="/#book">Request a quote →</a><a class="button border" href="tel:${phone}">Call ${phoneDisplay}</a></div><p class="seo-appointment-note">Coverage is reviewed by exact address. Submitting the form starts a conversation and does not reserve an appointment.</p></div><figure class="seo-hero-photo seo-reveal"><picture><source type="image/webp" srcset="/assets/optimized/hero-outside-v3-480.webp 480w, /assets/optimized/hero-outside-v3-800.webp 800w, /assets/optimized/hero-outside-v3-1200.webp 1200w"><img src="/assets/hero-outside-v3.webp" srcset="/assets/optimized/hero-outside-v3-480.webp 480w, /assets/optimized/hero-outside-v3-800.webp 800w, /assets/optimized/hero-outside-v3-1200.webp 1200w" sizes="(max-width:700px) 100vw, 48vw" alt="Josh Mobile mechanic serving ${esc(area.name)} by appointment" width="1672" height="941" fetchpriority="high"></picture><figcaption>Josh confirms each address and requested job before a mobile visit.</figcaption></figure></div></section><section class="seo-area-content"><div class="container seo-area-focus"><div><p class="eyebrow">LOCAL SERVICE DETAILS</p><h2>Plan the visit around<br><span class="muted">your address.</span></h2><p class="seo-area-note">${localCopy}</p></div><div><p>${why}</p><p>Include your ${esc(area.name)} address, vehicle year, make, model and VIN when available. Mention gates, parking rules, access limits, symptoms, warning lights and recent work.</p><p>Josh confirms the vehicle-specific scope, safe work area, parts, price discussion and timing before an appointment. A city page is not a promise of blanket coverage.</p></div></div></section><section class="section" id="service-options"><div class="container"><div class="section-heading"><div><p class="eyebrow">${esc(area.name.toUpperCase())} MOBILE SERVICES</p><h2>Choose the service<br><span class="muted">you want reviewed.</span></h2></div><p class="heading-intro">Open a service page for practical details, then use the request form to share your address and vehicle.</p></div><div class="seo-area-list">${related}</div><div class="seo-area-callout"><div><p class="eyebrow">REQUEST A QUOTE</p><h3>Ready to share the details?</h3><p>Josh reviews your address, vehicle and requested work before confirming mobile service.</p></div><a class="button" href="/#book">Start a service request →</a></div></div></section><section class="seo-faq-section"><div class="container seo-faq-layout"><div><p class="eyebrow">${esc(area.name.toUpperCase())} QUESTIONS</p><h2>Before you request a visit.</h2><p class="large-copy">These answers explain the process; Josh confirms the exact address and scope directly.</p></div><div class="seo-faq-list">${faqMarkup(area.faq)}</div></div></section></main>${footer()}${mobileActions()}</body></html>\n`;
}

await mkdir(path.join(root,'services'),{recursive:true});
await mkdir(path.join(root,'areas'),{recursive:true});
for(const service of services)await writeFile(path.join(root,'services',service.slug+'.html'),servicePage(service));
await writeFile(path.join(root,'areas','index.html'),areasHub());
await writeFile(path.join(root,'areas','coral-springs.html'),coralSpringsPage());
for(const area of serviceAreas)await writeFile(path.join(root,'areas',area.slug+'.html'),serviceAreaPage(area));

const routes=['/','/work','/privacy','/areas','/areas/coral-springs',...serviceAreas.map(area=>'/areas/'+area.slug),...services.map(service=>'/services/'+service.slug)];
await writeFile(path.join(root,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+routes.map(route=>'  <url><loc>'+site+route+'</loc></url>').join('\n')+'\n</urlset>\n');
await writeFile(path.join(root,'llms.txt'),'# Josh Mobile\n\nAppointment-only mobile mechanic serving confirmed Coral Springs requests and reviewing nearby North Broward addresses.\n\n## Main pages\n'+routes.map(route=>'- '+site+route).join('\n')+'\n');
console.log(`Generated ${services.length} service pages, ${serviceAreas.length+2} area pages, sitemap.xml and llms.txt.`);
