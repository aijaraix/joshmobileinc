import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildAppointmentIcs,buildGoogleCalendarUrl,buildCustomerVcard} from '../public/owner/contact-export.mjs';

const unfold=value=>value.replace(/\r\n[ \t]/g,'');
const assertFoldedLines=value=>{
 assert(value.endsWith('\r\n'),'serialized contact/calendar files end with CRLF');
 assert(!/(^|[^\r])\n/.test(value),'serialized files use CRLF line endings');
 for(const line of value.split('\r\n'))assert(Buffer.byteLength(line,'utf8')<=75,`RFC line exceeds 75 octets: ${line}`);
};

test('buildAppointmentIcs creates a folded RFC 5545 event in America/New_York with rich escaped details',()=>{
 const ics=buildAppointmentIcs({
  id:'job-123',updatedAt:'2026-07-14T13:00:00.000Z',appointmentAt:'2026-07-15T14:30:00.000Z',durationMinutes:90,
  serviceName:'Brake, pads; rotors',name:'Casey O,Neil',phone:'954-555-0100',email:'casey@example.test',
  year:'2020',make:'Honda',model:'Civic',vin:'1HGCM82633A004352',address:'12 Main, Apt 4',city:'Coral Springs, FL 33065',
  description:'Inspect pads,\nreplace; if worn\\damaged',quotedPartsCents:12550,quotedLaborCents:8000,privateNotes:'Call, then text;\nGate code 2',vehicleNotes:'Blue; driveway'
 });
 const flat=unfold(ics);
 assert.match(flat,/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
 assert.match(flat,/BEGIN:VTIMEZONE\r\nTZID:America\/New_York\r\n/);
 assert.match(flat,/DTSTART;TZID=America\/New_York:20260715T103000\r\n/);
 assert.match(flat,/DTEND;TZID=America\/New_York:20260715T120000\r\n/);
 assert.match(flat,/SUMMARY:Josh Mobile: Brake\\, pads\\; rotors - Casey O\\,Neil\r\n/);
 assert.match(flat,/LOCATION:12 Main\\, Apt 4\\, Coral Springs\\, FL 33065\r\n/);
 assert(flat.includes('Service details: Inspect pads\\,\\nreplace\\; if worn\\\\damaged'));
 assert(flat.includes('Price / quote: parts $125.50 · labor $80.00'));
 assert(flat.includes('Appointment notes: Call\\, then text\\;\\nGate code 2'));
 assert.match(flat,/END:VEVENT\r\nEND:VCALENDAR\r\n$/);
 assertFoldedLines(ics);
});

test('calendar helpers use a clean fallback, a 60-minute default, and reject a missing start',()=>{
 const ics=unfold(buildAppointmentIcs({appointmentAt:'2026-12-20T15:00:00.000Z'}));
 assert(ics.includes('SUMMARY:Josh Mobile Appointment\r\n'));
 assert(ics.includes('DTSTART;TZID=America/New_York:20261220T100000\r\n'));
 assert(ics.includes('DTEND;TZID=America/New_York:20261220T110000\r\n'));
 assert(!/undefined|null/.test(ics));
 assert.throws(()=>buildAppointmentIcs({name:'No date'}),/Appointment date and time is required/);
 assert.throws(()=>buildGoogleCalendarUrl({}),/Appointment date and time is required/);
});

test('buildGoogleCalendarUrl produces a one-tap template with Eastern time and appointment fields',()=>{
 const url=new URL(buildGoogleCalendarUrl({
  appointmentAt:'2026-01-05T18:00:00.000Z',endAt:'2026-01-05T19:30:00.000Z',serviceName:'Diagnostics',name:'Jordan Lee',
  address:'20 Sample Street',city:'Coral Springs, FL',phone:'954-555-0102',description:'No start, then clicks; twice'
 }));
 assert.equal(url.origin,'https://calendar.google.com');
 assert.equal(url.pathname,'/calendar/render');
 assert.equal(url.searchParams.get('action'),'TEMPLATE');
 assert.equal(url.searchParams.get('text'),'Josh Mobile: Diagnostics - Jordan Lee');
 assert.equal(url.searchParams.get('dates'),'20260105T130000/20260105T143000');
 assert.equal(url.searchParams.get('ctz'),'America/New_York');
 assert.equal(url.searchParams.get('location'),'20 Sample Street, Coral Springs, FL');
 assert.match(url.searchParams.get('details'),/Phone: 954-555-0102\nService details: No start, then clicks; twice/);
});

test('buildCustomerVcard creates vCard 3.0 with structured name, address, vehicles, history, and escaped text',()=>{
 const vcard=buildCustomerVcard({
  id:'customer-1',name:'Ada Byron Lovelace',phone:'+1 (954) 555-0103',email:'ada@example.test',address:'12 Main, Apt 4',city:'Coral Springs, FL 33065',
  notes:'Text, then call;\nUse side gate',preferences:'Friday; mornings',communicationInstructions:'SMS, please',
  vehicles:[{year:'2019',make:'Toyota',model:'Camry',vin:'4T1BF1FK5KU123456',licensePlate:'ABC123',notes:'Blue, clean;\nparked outside'}],
  serviceHistory:[{appointmentAt:'2026-06-01T14:00:00.000Z',serviceName:'Brakes, front',description:'Pads; rotors\ninspection'}]
 });
 const flat=unfold(vcard);
 assert.match(flat,/^BEGIN:VCARD\r\nVERSION:3\.0\r\n/);
 assert(flat.includes('FN:Ada Byron Lovelace\r\n'));
 assert(flat.includes('N:Lovelace;Ada Byron;;;\r\n'));
 assert(flat.includes('TEL;TYPE=CELL:+1 (954) 555-0103\r\n'));
 assert(flat.includes('EMAIL;TYPE=INTERNET:ada@example.test\r\n'));
 assert(flat.includes('ADR;TYPE=HOME:;;12 Main\\, Apt 4;Coral Springs;FL;33065;USA\r\n'));
 assert(flat.includes('NOTE:Josh Mobile customer\\nVehicle: 2019 Toyota Camry · VIN 4T1BF1FK5KU123456 · Plate ABC123'));
 assert(flat.includes('Blue\\, clean\\;\\nparked outside'));
 assert(flat.includes('Brakes\\, front · Pads\\; rotors\\ninspection'));
 assert(flat.includes('Customer notes: Text\\, then call\\;\\nUse side gate'));
 assertFoldedLines(vcard);
});

test('buildCustomerVcard handles missing optional fields without invalid placeholders',()=>{
 const vcard=unfold(buildCustomerVcard({}));
 assert(vcard.includes('FN:Josh Mobile Customer\r\n'));
 assert(vcard.includes('N:Customer;Josh Mobile;;;\r\n'));
 assert(vcard.includes('NOTE:Josh Mobile customer\r\n'));
 assert(!vcard.includes('TEL;TYPE=CELL:'));
 assert(!vcard.includes('EMAIL;TYPE=INTERNET:'));
 assert(!vcard.includes('ADR;TYPE=HOME:'));
 assert(!/undefined|null/.test(vcard));
});

test('owner portal wires touch-safe calendar and contact exports into cards, details, profiles, and the offline shell',()=>{
 const html=readFileSync('public/owner/index.html','utf8'),js=readFileSync('public/owner/dashboard.js','utf8'),css=readFileSync('public/owner/dashboard.css','utf8'),worker=readFileSync('public/owner/service-worker.js','utf8');
 for(const id of ['calendar-job','google-calendar-job','contact-job','customer-profile-contact','post-save-calendar','post-save-google-calendar','post-save-contact','dialog-add-contact'])assert(html.includes(`id="${id}"`),`missing ${id}`);
 for(const helper of ['buildAppointmentIcs','buildGoogleCalendarUrl','buildCustomerVcard'])assert(js.includes(helper),`dashboard does not use ${helper}`);
 assert(js.includes("'text/calendar;charset=utf-8'")&&js.includes("'text/vcard;charset=utf-8'"));
 assert(css.includes('.one-tap-action,.google-calendar-link')&&css.includes('min-height:48px'));
 assert(worker.includes("const CACHE='jm-owner-shell-v13'")&&worker.includes("'/owner/contact-export.mjs'")&&worker.includes("'/owner/review-links.mjs'"));
});
