import {randomUUID} from 'node:crypto';
import {assert,body,fail,guard} from '../lib/auth.mjs';
import {available,customerQuotePath,readJson,writeJson,partsRequestById,partsRequestPath,jobById,jobPath,withScheduleLock,touchJobs,rate} from '../lib/private-store.mjs';
import {hashQuoteToken} from '../lib/customer-quotes.mjs';

const ok=(res,data={},status=200)=>res.status(status).json({ok:true,...data});
const publicFields=quote=>({lines:{partsDescription:quote.lines.partsDescription,quantity:quote.lines.quantity,partsSubtotalCents:quote.lines.partsSubtotalCents,taxCents:quote.lines.taxCents,laborCents:quote.lines.laborCents,totalCents:quote.lines.totalCents},decision:quote.decision,sentAt:quote.sentAt,createdAt:quote.createdAt,paymentLink:quote.paymentLink||''});
const stamp=()=>new Date().toISOString();
const activity=(kind,message)=>({id:randomUUID(),at:stamp(),by:'customer',kind,text:message});

export default async function handler(req,res){
 try{
  guard(req,res);res.setHeader('Cache-Control','no-store, max-age=0');res.setHeader('X-Robots-Tag','noindex, nofollow');
  assert(available(),'Quote service is temporarily unavailable.',503);const token=String(req.query?.token||req.body?.token||'');assert(/^[A-Za-z0-9_-]{43}$/.test(token),'This quote link is invalid or expired.',404);
  const hash=hashQuoteToken(token),path=customerQuotePath(hash),row=await readJson(path);assert(row,'This quote link is invalid or expired.',404);
  if(req.method==='GET'){
   assert(row.value.sentAt,'This quote is not available yet. Contact Josh Mobile for help.',404);return ok(res,{quote:publicFields(row.value)});
  }
  assert(req.method==='POST','Method not allowed.',405);const input=body(req),decision=String(input.decision||'');assert(['approved','declined'].includes(decision),'Choose approve or decline.',400);
  const result=await withScheduleLock(async()=>{
   const current=await readJson(path);assert(current,'This quote link is invalid or expired.',404);assert(current.value.sentAt,'This quote is not available yet.',409);assert(current.value.decision==='pending','A decision has already been recorded for this quote.',409);
   const updated={...current.value,decision,decidedAt:stamp()};await writeJson(path,updated,current.etag);
   const partsRow=await partsRequestById(updated.partsRequestId);assert(partsRow,'Linked parts request is unavailable.',409);const parts={...partsRow.value,publicQuote:{...partsRow.value.publicQuote,decision,decidedAt:updated.decidedAt},version:partsRow.value.version+1,updatedAt:updated.decidedAt,timeline:[...(partsRow.value.timeline||[]),activity('customer_quote_'+decision,decision==='approved'?'Customer approved the estimate through the private quote page. No message was sent.':'Customer declined the estimate through the private quote page. No message was sent.') ]};await writeJson(partsRequestPath(parts.id),parts,partsRow.etag);
   const jobRow=await jobById(updated.jobId);assert(jobRow,'Linked job is unavailable.',409);const job={...jobRow.value,customerQuoteDecision:decision,customerQuoteDecisionAt:updated.decidedAt,version:jobRow.value.version+1,updatedAt:updated.decidedAt,timeline:[...(jobRow.value.timeline||[]),activity('customer_quote_'+decision,decision==='approved'?'Customer approved the quote. No payment or message was initiated.':'Customer declined the quote. No message was sent.') ]};await writeJson(jobPath(job.id),job,jobRow.etag);await touchJobs('customer-quote-'+decision);
   return publicFields(updated);
  });return ok(res,{quote:result});
 }catch(error){return fail(res,error);}
}
