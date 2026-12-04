import {guard,body,assert,fail} from '../lib/auth.mjs';
import {available,rate,clientIp,mutate} from '../lib/private-store.mjs';
import {normalizeTrackEvent,emptyDaily,addDailyEvent} from '../lib/value-analytics.mjs';
const bot=/bot|crawler|spider|preview|facebookexternalhit|slurp/i;
export default async function handler(req,res){try{
 guard(req,res);assert(req.method==='POST','Method not allowed.',405);assert(available(),'Tracking is temporarily unavailable.',503);
 const ua=String(req.headers?.['user-agent']||'');if(!ua||bot.test(ua))return res.status(204).end();
 const event=normalizeTrackEvent(body(req,1024));assert(event,'Invalid tracking event.',400);await rate('analytics-ip:'+clientIp(req),90,60000);
 const day=new Date().toISOString().slice(0,10),key=`analytics/daily-${day}.json`;
 await mutate(key,value=>({day,counts:addDailyEvent(value?.counts||emptyDaily(),event.event,event.path)}));
 return res.status(204).end();
}catch(error){return fail(res,error);}}
