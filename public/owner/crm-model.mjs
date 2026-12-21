export function isUpcomingAppointment(job,now=Date.now()){
 const start=Date.parse(job?.appointmentAt||'');
 return ['confirmed','scheduled'].includes(job?.status)&&Number.isFinite(start)&&start>now;
}

export function overlappingAppointments(candidate,jobs=[]){
 const start=Date.parse(candidate?.appointmentAt||''),duration=Number(candidate?.durationMinutes||60),end=start+duration*60000;
 if(!['confirmed','scheduled'].includes(candidate?.status)||!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(duration)||duration<=0)return [];
 return jobs.filter(job=>{
  if(!job||job.id===candidate.id||job.deletedAt||!['confirmed','scheduled'].includes(job.status))return false;
  const otherStart=Date.parse(job.appointmentAt||''),otherDuration=Number(job.durationMinutes||60),otherEnd=otherStart+otherDuration*60000;
  return Number.isFinite(otherStart)&&Number.isFinite(otherEnd)&&otherDuration>0&&otherStart<end&&otherEnd>start;
 }).sort((a,b)=>Date.parse(a.appointmentAt)-Date.parse(b.appointmentAt)).map(job=>({
  id:job.id,reference:job.reference||job.id,name:job.name||'',appointmentAt:job.appointmentAt,durationMinutes:Number(job.durationMinutes||60)
 }));
}

export function appointmentOverlapWarning(overlaps=[]){
 if(!overlaps.length)return '';
 const formatTime=value=>new Date(value).toLocaleString('en-US',{timeZone:'America/New_York',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
 const shown=overlaps.slice(0,3).map(job=>`${formatTime(job.appointmentAt)}${job.name?' · '+job.name:job.reference?' · '+job.reference:''}`);
 const remaining=overlaps.length-shown.length;
 return `This time overlaps ${overlaps.length} scheduled job${overlaps.length===1?'':'s'}: ${shown.join('; ')}${remaining?`; and ${remaining} more`:''}. You can still save this appointment.`;
}

export function contactKey(job){
 let phone=String(job?.normalizedPhone||job?.phone||'').replace(/\D/g,'');
 if(phone.length===11&&phone.startsWith('1'))phone=phone.slice(1);
 if(phone)return `phone:${phone}`;
 const email=String(job?.email||'').trim().toLowerCase();
 return email?`email:${email}`:`record:${job?.id||''}`;
}

export function groupContacts(jobs=[]){
 const groups=new Map();
 for(const job of jobs){const key=contactKey(job);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(job);}
 return [...groups.entries()].map(([key,records])=>({key,records:records.sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||''))})).sort((a,b)=>(b.records[0]?.updatedAt||b.records[0]?.createdAt||'').localeCompare(a.records[0]?.updatedAt||a.records[0]?.createdAt||''));
}
