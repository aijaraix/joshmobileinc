const params=new URLSearchParams(location.search),token=params.get('token')||'';
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const line=(label,value,emphasis=false)=>{const row=document.createElement('div');row.className='line'+(emphasis?' total':'');const name=document.createElement('span');name.textContent=label;const amount=document.createElement('strong');amount.textContent=money(value);row.append(name,amount);return row;};
let quote=null;
function render(){
 const host=document.querySelector('#lines');host.replaceChildren();const data=quote.lines;
 host.append(line(data.partsDescription,data.partsSubtotalCents));
 if(data.taxCents>0)host.append(line('Sales tax',data.taxCents));
 if(data.laborCents>0)host.append(line('Labor',data.laborCents));
 host.append(line('Estimate total',data.totalCents,true));
 const actions=document.querySelector('#decision-actions'),message=document.querySelector('#message'),pay=document.querySelector('#pay');
 actions.hidden=quote.decision!=='pending';pay.hidden=!(quote.decision==='approved'&&quote.paymentLink);if(!pay.hidden)pay.href=quote.paymentLink;
 if(quote.decision==='approved')message.textContent=quote.paymentLink?'You approved this estimate. Use the Square link below when you are ready to pay. Scheduling is confirmed separately.':'You approved this estimate. Josh Mobile will coordinate payment and installation with you.';
 else if(quote.decision==='declined')message.textContent='Your decision was recorded. Josh Mobile has not been notified automatically.';
 else message.textContent='Choose approve or decline to record your decision. Josh Mobile will not receive an automatic email or text.';
}
async function decide(decision){
 const buttons=[document.querySelector('#approve'),document.querySelector('#decline')];buttons.forEach(button=>button.disabled=true);document.querySelector('#message').textContent='Recording your decision…';
 try{const response=await fetch('/api/customer-quote',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,decision}),cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error||'Your decision could not be recorded.');quote=data.quote;render();}
 catch(error){document.querySelector('#message').textContent=error.message;buttons.forEach(button=>button.disabled=false);}
}
document.querySelector('#approve').onclick=()=>decide('approved');document.querySelector('#decline').onclick=()=>decide('declined');
async function load(){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token)){document.querySelector('#message').textContent='This estimate link is invalid or expired. Contact Josh Mobile for help.';return;}
 try{const response=await fetch('/api/customer-quote?token='+encodeURIComponent(token),{cache:'no-store',referrerPolicy:'no-referrer'});const data=await response.json();if(!response.ok)throw new Error(data.error||'This estimate could not be loaded.');quote=data.quote;render();}
 catch(error){document.querySelector('#message').textContent=error.message;}
}
load();
