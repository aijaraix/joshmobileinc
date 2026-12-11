import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appointmentOverlapWarning,overlappingAppointments} from '../public/owner/crm-model.mjs';

test('owner overlap detection uses half-open duration intervals and ignores self, cancelled, and deleted jobs',()=>{
 const candidate={id:'edited',status:'scheduled',appointmentAt:'2026-12-15T16:00:00.000Z',durationMinutes:60};
 const overlaps=overlappingAppointments(candidate,[
  {id:'edited',status:'confirmed',appointmentAt:'2026-12-15T16:00:00.000Z',durationMinutes:60,name:'Self'},
  {id:'before',status:'confirmed',appointmentAt:'2026-12-15T15:00:00.000Z',durationMinutes:60,name:'Ends at start'},
  {id:'first',status:'confirmed',appointmentAt:'2026-12-15T15:30:00.000Z',durationMinutes:60,name:'First conflict'},
  {id:'second',status:'scheduled',appointmentAt:'2026-12-15T16:30:00.000Z',durationMinutes:60,name:'Second conflict'},
  {id:'after',status:'confirmed',appointmentAt:'2026-12-15T17:00:00.000Z',durationMinutes:60,name:'Starts at end'},
  {id:'cancelled',status:'cancelled',appointmentAt:'2026-12-15T16:00:00.000Z',durationMinutes:60,name:'Cancelled'},
  {id:'deleted',status:'confirmed',appointmentAt:'2026-12-15T16:00:00.000Z',durationMinutes:60,name:'Deleted',deletedAt:'2026-12-10T00:00:00.000Z'},
  {id:'completed',status:'completed',appointmentAt:'2026-12-15T16:00:00.000Z',durationMinutes:60,name:'Completed'}
 ]);
 assert.deepEqual(overlaps.map(job=>job.id),['first','second']);
 assert.deepEqual(overlaps.map(job=>job.name),['First conflict','Second conflict']);
});

test('overlap warning names conflicting customers and summarizes larger result sets',()=>{
 const jobs=Array.from({length:4},(_,index)=>({id:String(index),name:`Synthetic Customer ${index+1}`,appointmentAt:`2026-12-15T${String(16+index).padStart(2,'0')}:00:00.000Z`}));
 const warning=appointmentOverlapWarning(jobs);
 assert.match(warning,/4 scheduled jobs/);
 assert.match(warning,/Synthetic Customer 1/);
 assert.match(warning,/and 1 more/);
 assert.match(warning,/You can still save this appointment/);
});

test('owner forms expose accessible overlap warnings and save feedback uses server confirmation',()=>{
 const html=readFileSync(new URL('../public/owner/index.html',import.meta.url),'utf8');
 const dashboard=readFileSync(new URL('../public/owner/dashboard.js',import.meta.url),'utf8');
 for(const id of ['job-overlap-warning','manual-overlap-warning'])assert.match(html,new RegExp(`id="${id}"[^>]*role="status"[^>]*aria-live="polite"`));
 assert.match(html,/id="appointment-overlap-toast"[^>]*role="status"[^>]*aria-live="polite"/);
 assert.match(dashboard,/refreshEditOverlapWarning/);
 assert.match(dashboard,/refreshManualOverlapWarning/);
 assert.match(dashboard,/showAppointmentOverlapToast\(value\)/);
 assert.match(dashboard,/result\.overlapWarning\|\|'Customer, appointment, and pricing changes saved\.'/);
 assert.match(dashboard,/r\.overlapWarning\|\|'Appointment \/ job saved\.'/);
});
