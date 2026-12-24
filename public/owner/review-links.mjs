export const FALLBACK_GOOGLE_REVIEW_URL='https://www.google.com/search?q=Josh+Mobile+Inc+Coral+Springs+reviews';

export function resolveGoogleReviewUrl(value=''){
 const raw=String(value??'').trim();
 if(!raw)return FALLBACK_GOOGLE_REVIEW_URL;
 try{
  const url=new URL(raw);
   if(url.protocol==='https:'&&['google.com','www.google.com','g.page','maps.google.com','maps.app.goo.gl'].includes(url.hostname))return url.href;
 }catch{}
 return FALLBACK_GOOGLE_REVIEW_URL;
}

export function buildReviewMessage(customerName,reviewUrl=FALLBACK_GOOGLE_REVIEW_URL){
 const name=String(customerName??'').trim()||'there';
 return `Hi ${name}, thanks for choosing Josh Mobile. If you were happy with the service, would you mind leaving an honest Google review? ${resolveGoogleReviewUrl(reviewUrl)}`;
}

export function buildReviewDeliveryLinks({phone,name}={},reviewUrl=FALLBACK_GOOGLE_REVIEW_URL){
 const digits=String(phone??'').replace(/\D/g,'');
 const message=buildReviewMessage(name,reviewUrl);
 const encoded=encodeURIComponent(message);
 return {message,sms:digits?`sms:+${digits}?body=${encoded}`:'',whatsapp:digits?`https://wa.me/${digits}?text=${encoded}`:''};
}
