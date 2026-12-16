import assert from 'node:assert/strict';
import {validateHistory,loadConnectUsageHistory} from '../core/client/connectUsageHistory';
import {createConnectUsageProxy} from '../core/runtime/connectUsageProxy';
const now=Date.now(),scope={walletId:'wallet-a',actorRef:'actor-a',appId:'nestfinance'},selection={appId:'nestfinance',holder:{kind:'organization' as const,ref:'org-a'}};
const m={granted:10,available:4,reserved:1,consumed:5,retired:0};
const history={schemaVersion:1,scope,asOfMs:now-1,validUntilMs:now+30000,kind:'credit_lots',rows:[{kind:'extra',status:'active',startsAtMs:now-1000,expiresAtMs:now+60000,meters:Object.fromEntries(['messages','voiceReplies','sttSeconds','images','pdfPages','reports'].map(k=>[k,m]))}],nextCursor:null};
assert.equal(validateHistory(history,scope,now,5).rows.length,1);
for(const bad of [{...history,scope:{...scope,walletId:'foreign'}},{...history,validUntilMs:now},{...history,rows:[{...history.rows[0],text:'private'}]},{...history,rows:[{...history.rows[0],status:'expired'}]},{...history,rows:[{...history.rows[0],meters:{...history.rows[0].meters,messages:{...m,available:5}}}]}])assert.throws(()=>validateHistory(bad,scope,now,5));
const fetchFn:typeof fetch=async(url,init)=>{
 assert.equal(init?.redirect,'error');assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer synthetic-token');
 return Response.json(String(url).endsWith('-scope')?{success:true,selection,scope,validUntilMs:now+20000}:{success:true,history});
};
async function main(){
 const input={selection,getIdToken:async()=> 'synthetic-token',fetchFn,cursor:null};
 const h=await loadConnectUsageHistory(input,new AbortController().signal,()=>now);
 assert.equal(h.validUntilMs,now+20000);
 const abort=new AbortController();abort.abort();await assert.rejects(()=>loadConnectUsageHistory(input,abort.signal,()=>now));
 await assert.rejects(()=>loadConnectUsageHistory({...input,fetchFn:async(url)=>Response.json(String(url).endsWith('-scope')?{success:true,selection,scope,validUntilMs:now+20000}:{success:true,history:{...history,scope:{...scope,actorRef:'other'}}})},new AbortController().signal,()=>now));
 const proxy=createConnectUsageProxy({hubOrigin:'https://www.millionsnest.com',allowOrganization:true,allowNestBalance:false,mode:'history',fetchImpl:fetchFn,now:()=>now});
 let status=0,result:any;const res={setHeader(){},status(n:number){status=n;return res;},json(v:unknown){result=v;return v;}};
 await proxy({headers:{authorization:'Bearer synthetic-token'},body:{selection,cursor:null,limit:5}} as any,res as any);
 assert.equal(status,200);assert.deepEqual(result.history,history);
 await proxy({headers:{authorization:'Bearer synthetic-token'},body:{selection,cursor:null,limit:21}} as any,res as any);assert.equal(status,400);
 console.log('Shared credit history: scope, conservation, expiry, page validation and proxy passed');
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
