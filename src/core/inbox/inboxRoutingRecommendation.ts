import type {ConnectThreadProjection} from './threadDomain';
import type {ConnectThreadStore} from './threadStore';
import type {ConnectInboxOperator,ConnectInboxOperatorDirectory} from './hubFirestoreInboxOperatorDirectory';
export type InboxRoutingRecommendation={scanned:number;checked:number;candidates:(ConnectInboxOperator&{openInSample:number})[]};
export async function recommendInboxOperators(input:{store:ConnectThreadStore;directory:ConnectInboxOperatorDirectory;thread:ConnectThreadProjection;actorUid:string}):Promise<InboxRoutingRecommendation>{
 const {thread,actorUid,store,directory}=input;
 const organizationId=thread.organizationId;
 const excluded=new Set([actorUid,thread.assignedTo?.type==='user'?thread.assignedTo.ref:'']);
 const seen=new Set<string>();
 const operators=(await directory.list({organizationId})).filter(o=>{if(excluded.has(o.uid)||seen.has(o.uid))return false;seen.add(o.uid);return true;}).slice(0,12);
 const verified=await Promise.allSettled(operators.map(async o=>await directory.verify({organizationId,uid:o.uid,product:thread.supportContext?.product,checkQueue:true})?o:null));
 const eligible=verified.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
 const sample=(store.listPageByOrganization?(await store.listPageByOrganization({organizationId,limit:100})).threads:await store.listByOrganization({organizationId,limit:100})).slice(0,100);
 const scoped=new Map(sample.filter(t=>t.organizationId===organizationId).map(t=>[t.conversationId,t]));
 const counts=new Map<string,number>();
 for(const t of scoped.values())if(t.status!=='resolved'&&t.status!=='archived'&&t.assignedTo?.type==='user')counts.set(t.assignedTo.ref,(counts.get(t.assignedTo.ref)??0)+1);
 return {scanned:scoped.size,checked:operators.length,candidates:eligible.map(o=>({...o,openInSample:counts.get(o.uid)??0})).sort((a,b)=>a.openInSample-b.openInSample||a.displayName.localeCompare(b.displayName,'pt-BR')||a.uid.localeCompare(b.uid))};
}
