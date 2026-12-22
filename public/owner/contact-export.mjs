const TIME_ZONE='America/New_York';
const encoder=new TextEncoder();

const clean=value=>String(value??'').trim().replace(/\s+/g,' ');
const multiline=value=>String(value??'').replace(/\r\n?/g,'\n').split('\n').map(line=>line.trim().replace(/[\t ]+/g,' ')).join('\n').trim();
const firstValue=(source,keys)=>{
 for(const key of keys){const value=source?.[key];if(value!==undefined&&value!==null&&String(value).trim()!=='')return value;}
 return '';
};

function escapeText(value){
 return String(value??'').replace(/\r\n?|\n/g,'\n').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
}

function foldLine(line){
 const pieces=[];let current='';
 for(const character of String(line)){
  if(current&&encoder.encode(current+character).length>75){pieces.push(current);current=' '+character;}
  else current+=character;
 }
 if(current||!pieces.length)pieces.push(current);
 return pieces.join('\r\n');
}

const serialize=lines=>lines.map(foldLine).join('\r\n')+'\r\n';

function instant(value,label='Appointment date and time'){
 const parsed=new Date(value);
 if(!Number.isFinite(parsed.getTime()))throw new TypeError(label+' is required.');
 return parsed;
}

function appointmentRange(appointment={}){
 const start=instant(firstValue(appointment,['appointmentAt','startAt','start']));
 const explicitEnd=firstValue(appointment,['appointmentEndAt','endAt','scheduledEndAt','end']);
 let end=explicitEnd?new Date(explicitEnd):null;
 if(!end||!Number.isFinite(end.getTime())||end<=start){
  const supplied=Number(firstValue(appointment,['durationMinutes','duration']));
  const duration=Number.isFinite(supplied)&&supplied>0?supplied:60;
  end=new Date(start.getTime()+duration*60_000);
 }
 return {start,end};
}

function timeZoneStamp(value){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(value);
 const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
 return `${values.year}${values.month}${values.day}T${values.hour}${values.minute}${values.second}`;
}

const utcStamp=value=>value.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');

function summary(appointment={}){
 const service=clean(firstValue(appointment,['serviceName','serviceLabel','service']));
 const customer=clean(firstValue(appointment,['customerName','name']));
 if(service&&customer)return `Josh Mobile: ${service} - ${customer}`;
 if(service||customer)return `Josh Mobile: ${service||customer}`;
 return 'Josh Mobile Appointment';
}

function location(appointment={}){
 const direct=clean(appointment.location);
 if(direct)return direct;
 return [appointment.address,appointment.city,appointment.state,appointment.zip||appointment.postalCode].map(clean).filter(Boolean).join(', ');
}

const dollars=cents=>Number.isSafeInteger(cents)?'$'+(cents/100).toFixed(2):'';

function description(appointment={}){
 const lines=[];
 const phone=clean(firstValue(appointment,['customerPhone','phone']));
 const email=clean(firstValue(appointment,['customerEmail','email']));
 const vehicle=[appointment.year,appointment.make,appointment.model,appointment.trim].map(clean).filter(Boolean).join(' ');
 const identifiers=[clean(appointment.vin)&&`VIN ${clean(appointment.vin)}`,clean(appointment.licensePlate)&&`Plate ${clean(appointment.licensePlate)}`].filter(Boolean).join(' · ');
 const serviceDetails=multiline(firstValue(appointment,['serviceDetails','description']));
 const quote=[];
 const quotedParts=dollars(appointment.quotedPartsCents),quotedLabor=dollars(appointment.quotedLaborCents);
 const finalTotal=dollars(Number.isSafeInteger(appointment.finalJobTotalCents)?appointment.finalJobTotalCents:appointment.finalChargedCents);
 const amountPaid=dollars(appointment.amountPaidCents);
 if(quotedParts)quote.push(`parts ${quotedParts}`);
 if(quotedLabor)quote.push(`labor ${quotedLabor}`);
 if(finalTotal)quote.push(`total ${finalTotal}`);
 if(amountPaid)quote.push(`paid ${amountPaid}`);
 if(clean(appointment.paymentStatus)&&appointment.paymentStatus!=='not_recorded')quote.push(`payment ${clean(appointment.paymentStatus).replaceAll('_',' ')}`);
 const suppliedQuote=multiline(firstValue(appointment,['quoteInfo','priceInfo']));
 if(phone)lines.push('Phone: '+phone);
 if(email)lines.push('Email: '+email);
 if(vehicle||identifiers)lines.push('Vehicle: '+[vehicle,identifiers].filter(Boolean).join(' · '));
 if(serviceDetails)lines.push('Service details: '+serviceDetails);
 if(suppliedQuote||quote.length)lines.push('Price / quote: '+[suppliedQuote,quote.join(' · ')].filter(Boolean).join(' · '));
 const notes=multiline(firstValue(appointment,['appointmentNotes','privateNotes','notes']));
 if(notes)lines.push('Appointment notes: '+notes);
 const vehicleNotes=multiline(appointment.vehicleNotes);
 if(vehicleNotes)lines.push('Vehicle notes: '+vehicleNotes);
 const parts=multiline(appointment.partsTools);
 if(parts)lines.push('Parts / tools: '+parts);
 return lines.join('\n');
}

function eventUid(appointment,start){
 const seed=clean(firstValue(appointment,['id','reference']))||`appointment-${utcStamp(start)}`;
 const safe=seed.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'')||`appointment-${utcStamp(start)}`;
 return safe+'@joshmobileinc.com';
}

const timeZoneDefinition=[
 'BEGIN:VTIMEZONE',
 'TZID:America/New_York',
 'X-LIC-LOCATION:America/New_York',
 'BEGIN:DAYLIGHT',
 'TZOFFSETFROM:-0500',
 'TZOFFSETTO:-0400',
 'TZNAME:EDT',
 'DTSTART:19700308T020000',
 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
 'END:DAYLIGHT',
 'BEGIN:STANDARD',
 'TZOFFSETFROM:-0400',
 'TZOFFSETTO:-0500',
 'TZNAME:EST',
 'DTSTART:19701101T020000',
 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
 'END:STANDARD',
 'END:VTIMEZONE'
];

export function buildAppointmentIcs(appointment={}){
 const {start,end}=appointmentRange(appointment);
 const updated=firstValue(appointment,['updatedAt','createdAt']);
 const stamp=updated&&Number.isFinite(Date.parse(updated))?new Date(updated):start;
 const lines=[
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Josh Mobile Inc.//Owner Portal//EN',
  'CALSCALE:GREGORIAN',
  'METHOD:PUBLISH',
  ...timeZoneDefinition,
  'BEGIN:VEVENT',
  'UID:'+eventUid(appointment,start),
  'DTSTAMP:'+utcStamp(stamp),
  'DTSTART;TZID=America/New_York:'+timeZoneStamp(start),
  'DTEND;TZID=America/New_York:'+timeZoneStamp(end),
  'SUMMARY:'+escapeText(summary(appointment))
 ];
 const eventLocation=location(appointment),eventDescription=description(appointment);
 if(eventLocation)lines.push('LOCATION:'+escapeText(eventLocation));
 if(eventDescription)lines.push('DESCRIPTION:'+escapeText(eventDescription));
 lines.push('END:VEVENT','END:VCALENDAR');
 return serialize(lines);
}

export function buildGoogleCalendarUrl(appointment={}){
 const {start,end}=appointmentRange(appointment);
 const query=new URLSearchParams({
  action:'TEMPLATE',
  text:summary(appointment),
  dates:`${timeZoneStamp(start)}/${timeZoneStamp(end)}`,
  ctz:TIME_ZONE
 });
 const eventLocation=location(appointment),eventDescription=description(appointment);
 if(eventLocation)query.set('location',eventLocation);
 if(eventDescription)query.set('details',eventDescription);
 return 'https://calendar.google.com/calendar/render?'+query.toString();
}

function splitName(value){
 const name=clean(value)||'Josh Mobile Customer';
 if(name.includes(',')){
  const [last,...given]=name.split(',');
  return {display:name,first:clean(given.join(' ')),last:clean(last)};
 }
 const words=name.split(' ').filter(Boolean);
 if(words.length===1)return {display:name,first:words[0],last:''};
 return {display:name,first:words.slice(0,-1).join(' '),last:words.at(-1)};
}

function addressParts(customer={}){
 const street=clean(firstValue(customer,['street','address','streetAddress']));
 let city=clean(firstValue(customer,['locality','city']));
 let state=clean(firstValue(customer,['state','region']));
 let zip=clean(firstValue(customer,['zip','postalCode']));
 if(city&&(!state||!zip)){
  const match=city.match(/^(.*?)(?:,\s*|\s+)([A-Za-z]{2})(?:\s+(\d{5}(?:-\d{4})?))?$/);
  if(match){city=clean(match[1]);state=state||match[2].toUpperCase();zip=zip||clean(match[3]);}
 }
 const country=clean(firstValue(customer,['country','countryName']))||(street||city||state||zip?'USA':'');
 return {street,city,state,zip,country};
}

function vehicleNote(vehicle={}){
 const name=[vehicle.year,vehicle.make,vehicle.model,vehicle.trim].map(clean).filter(Boolean).join(' ');
 const identifiers=[clean(vehicle.vin)&&`VIN ${clean(vehicle.vin)}`,clean(vehicle.licensePlate)&&`Plate ${clean(vehicle.licensePlate)}`].filter(Boolean);
 const details=[clean(vehicle.engine),vehicle.mileage!==undefined&&vehicle.mileage!==null&&String(vehicle.mileage).trim()!==''?`${vehicle.mileage} mi`:'',multiline(firstValue(vehicle,['vehicleNotes','notes']))].filter(Boolean);
 return [name||identifiers.length?'Vehicle: '+[name,...identifiers].filter(Boolean).join(' · '):'',details.length?'Vehicle details: '+details.join(' · '):''].filter(Boolean).join('\n');
}

function serviceNote(record={}){
 if(typeof record==='string')return multiline(record);
 const when=firstValue(record,['appointmentAt','date','createdAt']);
 const parsed=Date.parse(when);const day=Number.isFinite(parsed)?new Date(parsed).toLocaleDateString('en-US',{timeZone:TIME_ZONE,year:'numeric',month:'short',day:'numeric'}):clean(when);
 const service=clean(firstValue(record,['serviceName','serviceLabel','service']));
 const details=multiline(firstValue(record,['serviceDetails','description']));
 const notes=multiline(firstValue(record,['appointmentNotes','privateNotes']));
 const value=[day,service,details,notes].filter(Boolean).join(' · ');
 return value?'Service: '+value:'';
}

export function buildCustomerVcard(customer={}){
 const name=splitName(firstValue(customer,['fullName','name','customerName']));
 const lines=['BEGIN:VCARD','VERSION:3.0','PRODID:-//Josh Mobile Inc.//Owner Portal//EN','FN:'+escapeText(name.display),`N:${escapeText(name.last)};${escapeText(name.first)};;;`];
 const phone=clean(firstValue(customer,['mobile','phone','normalizedPhone'])),email=clean(customer.email);
 if(phone)lines.push('TEL;TYPE=CELL:'+escapeText(phone));
 if(email)lines.push('EMAIL;TYPE=INTERNET:'+escapeText(email));
 const address=addressParts(customer);
 if(Object.values(address).some(Boolean))lines.push(`ADR;TYPE=HOME:;;${escapeText(address.street)};${escapeText(address.city)};${escapeText(address.state)};${escapeText(address.zip)};${escapeText(address.country)}`);
 const vehicles=Array.isArray(customer.vehicles)?customer.vehicles:customer.vehicle?[customer.vehicle]:[customer].filter(item=>['year','make','model','vin','licensePlate'].some(key=>clean(item[key])));
 const history=Array.isArray(customer.serviceHistory)?customer.serviceHistory:Array.isArray(customer.history)?customer.history:[];
 const noteLines=['Josh Mobile customer',...vehicles.map(vehicleNote).filter(Boolean),...history.map(serviceNote).filter(Boolean)];
 const savedNotes=[
  ['Customer notes',firstValue(customer,['customerNotes','notes'])],
  ['Preferences',customer.preferences],
  ['Communication',customer.communicationInstructions]
 ];
 for(const [label,value] of savedNotes){const text=multiline(value);if(text)noteLines.push(`${label}: ${text}`);}
 lines.push('NOTE:'+escapeText(noteLines.join('\n')),'END:VCARD');
 return serialize(lines);
}
