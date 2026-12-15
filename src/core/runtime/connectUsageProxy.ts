import type { Request, Response } from 'express';
import { projectUsageView, type UsageSnapshot } from '../client/connectUsageViewModel';
export const CONNECT_USAGE_PROXY_PATH='/api/core/usage';
const HUB_USAGE_PATH='/api/ecosystem/connect/usage';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const origins=new Set(['https://www.millionsnest.com','https://millionsnest.com']);
/** Read-only bridge, never commercial authority. Only forward the verified
 * route selector and Firebase bearer to the official Hub, which performs
 * actual token/revocation/app/grant/lot authorization in its own transaction.
 */
export function createConnectUsageProxy(options:{hubOrigin:string;fetchImpl?:typeof fetch;now?:()=>number;allowOrganization:boolean;allowNestBalance:boolean}){
 const origin=new URL(options.hubOrigin);
 if(!origins.has(origin.origin)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)
   throw Error('USAGE_HUB_ORIGIN_INVALID');
 const endpoint=new URL(HUB_USAGE_PATH,origin.origin).toString();
 const fetchImpl=options.fetchImpl??fetch;
 const now=options.now??Date.now;
 return async(req:Request,res:Response)=>{
   res.setHeader('Cache-Control','no-store, private');
   const error=(status:number,code:string)=>res.status(status).json({success:false,code});
   const authorization=req.headers.authorization;
   if(typeof authorization!=='string'||authorization.length>16384||!/^Bearer [^\s]+$/i.test(authorization))return error(401,'AUTH_REQUIRED');
   const body:unknown=req.body;
   if(!record(body)||Object.keys(body).length!==2||!id(body.appId)||!record(body.holder)||
      Object.keys(body.holder).length!==2||!id(body.holder.ref))
      return error(400,'INVALID_USAGE_SELECTION');
   const kind=body.holder.kind;
   const organization=options.allowOrganization&&kind==='organization'&&body.appId!=='nestbalance';
   const nestBalance=options.allowNestBalance&&body.appId==='nestbalance'&&(kind==='personal'||kind==='household');
   if(!organization&&!nestBalance)return error(400,'INVALID_USAGE_SELECTION');
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),8000);
   try{
     const upstream=await fetchImpl(endpoint,{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json',Accept:'application/json','Cache-Control':'no-store'},
       body:JSON.stringify({appId:body.appId,holder:{kind,ref:body.holder.ref}}),cache:'no-store',redirect:'error',signal:controller.signal});
     if(upstream.status===401)return error(401,'AUTH_REQUIRED');
     if(upstream.status===403)return error(403,'USAGE_ACCESS_DENIED');
     if(upstream.status===404)return error(404,'USAGE_NOT_ENABLED');
     if(!upstream.ok)return error(503,'USAGE_UNAVAILABLE');
     const raw=await upstream.text();
     if(raw.length>65536)return error(503,'USAGE_UNAVAILABLE');
     const payload=JSON.parse(raw) as {success?:unknown;snapshot?:UsageSnapshot};
     const snapshot=payload.snapshot;
     if(payload.success!==true||!snapshot||snapshot.scope?.appId!==body.appId||
        projectUsageView(snapshot,snapshot.scope,now()).kind!=='ready')return error(503,'USAGE_UNAVAILABLE');
     // Return the Hub payload only. Client still must bind to independently
     // resolved scope and must not use this snapshot as dispatch permission.
     return res.status(200).json({success:true,snapshot});
   }catch{return error(503,'USAGE_UNAVAILABLE');}
   finally{clearTimeout(timer);}
 };
}
