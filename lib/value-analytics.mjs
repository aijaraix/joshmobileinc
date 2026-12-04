const EVENTS=Object.freeze(['page_view','call_click','text_click','booking_click']);
const SOURCES=Object.freeze(['google-search','google-maps','ai-assistant','instagram','facebook','tiktok','referral','vehicle-ad','returning','other','prefer-not']);
const monthOf=value=>/^\d{4}-\d{2}/.test(String(value||''))?String(value).slice(0,7):'';
const inRange=(month,start,end)=>month&&month>=start&&month<=end;
const blank=month=>({month,siteVisits:0,callClicks:0,textClicks:0,bookingClicks:0,bookingRequests:0,bookingsBySource:{},quotesSent:0,customerQuotesApproved:0,jobsWon:0,partiallyPaidJobs:0,partsSavingsCents:0,revenueCents:0});

export function validMonth(value){return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value||''));}
export function normalizeTrackEvent(body={}){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['event','path'].includes(key)))return null;
 if(!EVENTS.includes(body.event))return null;
 const path=body.event==='page_view'?({ '/':'home','/work':'work' }[body.path]||'other'):'';
 return {event:body.event,path};
}
export function emptyDaily(){return {page_view:0,page_views:{home:0,work:0,other:0},call_click:0,text_click:0,booking_click:0};}
export function addDailyEvent(current,event,path=''){const next={...emptyDaily(),...(current||{}),page_views:{...emptyDaily().page_views,...(current?.page_views||{})}};if(!Object.hasOwn(next,event))return next;next[event]=Number(next[event]||0)+1;if(event==='page_view'){const group=['home','work','other'].includes(path)?path:'other';next.page_views[group]++;}return next;}

export function aggregateValue({start,end,jobs=[],partsRequests=[],daily=[]}){
 if(!validMonth(start)||!validMonth(end)||start>end)throw new Error('Choose a valid month range.');
 const months=[];for(let y=Number(start.slice(0,4)),m=Number(start.slice(5,7));;){const key=`${y}-${String(m).padStart(2,'0')}`;months.push(blank(key));if(key===end)break;if(++m>12){m=1;y++;}}
 const byMonth=new Map(months.map(row=>[row.month,row]));
 for(const entry of daily){const row=byMonth.get(monthOf(entry.day));if(!row)continue;const counts=entry.counts||entry;row.siteVisits+=Number(counts.page_view||0);row.callClicks+=Number(counts.call_click||0);row.textClicks+=Number(counts.text_click||0);row.bookingClicks+=Number(counts.booking_click||0);}
 for(const job of jobs){if(job.deletedAt||job.source==='manual')continue;const row=byMonth.get(monthOf(job.createdAt));if(!row)continue;row.bookingRequests++;let source=String(job.referralSource||'').trim();if(!source)source='unspecified';else if(source==='other'||job.referralOther)source='other';else if(!SOURCES.includes(source))source='other';row.bookingsBySource[source]=(row.bookingsBySource[source]||0)+1;}
 for(const job of jobs){if(job.quoteSentAt){const quoteMonth=byMonth.get(monthOf(job.quoteSentAt));if(quoteMonth)quoteMonth.quotesSent++;}if(job.customerQuoteDecision==='approved'&&job.customerQuoteDecisionAt){const approvedMonth=byMonth.get(monthOf(job.customerQuoteDecisionAt));if(approvedMonth)approvedMonth.customerQuotesApproved++;}const paidAt=job.paymentRecordedAt||job.appointmentAt||job.createdAt,row=byMonth.get(monthOf(paidAt));if(!row)continue;
  const total=Number.isSafeInteger(job.finalJobTotalCents)?job.finalJobTotalCents:job.finalChargedCents;
  if(job.paymentStatus==='paid'&&Number.isSafeInteger(total)){row.jobsWon++;row.revenueCents+=total;}
  else if(job.paymentStatus==='partially_paid'&&Number.isSafeInteger(job.finalJobTotalCents))row.partiallyPaidJobs++;
 }
 for(const request of partsRequests){for(const quote of request.quotes||[]){const row=byMonth.get(monthOf(quote.checkedAt));if(!row||!Number.isSafeInteger(quote.retailPriceCents)||!Number.isSafeInteger(quote.supplierPriceCents))continue;row.partsSavingsCents+=(quote.retailPriceCents-quote.supplierPriceCents)*(Number.isInteger(request.quantity)&&request.quantity>0?request.quantity:1);}}
 return months;
}

export {EVENTS as TRACK_EVENTS};
