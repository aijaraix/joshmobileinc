import {createHash,randomBytes} from 'node:crypto';
import {assert,text} from './auth.mjs';
import {partsQuoteBreakdown} from './parts-workflow.mjs';

export const createQuoteToken=()=>randomBytes(32).toString('base64url');
export const hashQuoteToken=token=>createHash('sha256').update(String(token)).digest('hex');
export function publicQuoteSnapshot(request,job){
 const quote=(request.quotes||[]).find(item=>item.id===request.selectedQuoteId);
 assert(quote,'Select a manually entered parts quote first.',409);
 const breakdown=partsQuoteBreakdown(quote,{},request);
 assert(breakdown&&Number.isSafeInteger(breakdown.totalCents),'Enter labor so the estimate has a final total before sharing.',409);
 const description=text(request.requestedPart||request.partCategory||'Vehicle parts and labor',160);
 return {
  jobId:job.id,partsRequestId:request.id,quoteId:quote.id,
  lines:{partsDescription:description,quantity:Number.isInteger(request.quantity)&&request.quantity>0?request.quantity:1,
   partsSubtotalCents:breakdown.markedUpPartsSubtotalCents,markupCents:breakdown.markupAmountCents,
   taxCents:breakdown.salesTaxCents,laborCents:breakdown.laborCents,totalCents:breakdown.totalCents},
  decision:'pending',createdAt:new Date().toISOString(),sentAt:'',decidedAt:'',paymentLink:''
 };
}
export function squarePaymentUrl(value){
 const raw=text(value,2048);if(!raw)return '';
 let url;try{url=new URL(raw);}catch{assert(false,'Enter a valid Square payment URL.',400);}
 assert(url.protocol==='https:'&&(
  url.hostname==='square.link'||url.hostname.endsWith('.square.link')||
  url.hostname==='squareup.com'||url.hostname.endsWith('.squareup.com')
 ),'Use an HTTPS Square payment link (square.link or squareup.com).',400);
 return url.toString();
}
