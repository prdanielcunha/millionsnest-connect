import {SUPPORT_PRODUCTS} from '../routing/supportIntake';
import {INBOX_SALES_STAGES,validInboxSalesStage,type InboxSalesStage} from './inboxSalesStage';
import type {ConnectThreadStore} from './threadStore';
import type {ConnectThreadProjection} from './threadDomain';

export type InboxQueueMetrics={queue:string;total:number;open:number;unassigned:number;waitingTeam:number;waitingPerson:number;resolved:number;overdue:number;sales:Record<InboxSalesStage,number>};
export type InboxSupervisorSnapshot={generatedAt:string;scanned:number;coverage:'end_reached'|'bounded';queues:InboxQueueMetrics[]};
function empty(queue:string):InboxQueueMetrics{return {queue,total:0,open:0,unassigned:0,waitingTeam:0,waitingPerson:0,resolved:0,overdue:0,sales:Object.fromEntries(INBOX_SALES_STAGES.map(s=>[s,0])) as Record<InboxSalesStage,number>};}
export function summarizeInboxThreads(threads:readonly ConnectThreadProjection[],organizationId:string,now=Date.now()):InboxQueueMetrics[]{
 const queues=new Map(['general',...Object.keys(SUPPORT_PRODUCTS)].map(q=>[q,empty(q)]));
 const seen=new Set<string>();
 for(const thread of threads){
  if(thread.organizationId!==organizationId||seen.has(thread.conversationId))continue;
  seen.add(thread.conversationId);
  const row=queues.get(thread.supportContext?.product??'general');if(!row)continue;
  row.total++;
  if(thread.status==='resolved'||thread.status==='archived')row.resolved++;
  else{
   row.open++;if(thread.assignedTo?.type!=='user')row.unassigned++;
   if(thread.status==='waiting_team')row.waitingTeam++;
   if(thread.status==='waiting_person')row.waitingPerson++;
   if(thread.followUpAt&&Date.parse(thread.followUpAt)<=now)row.overdue++;
  }
  if(validInboxSalesStage(thread.salesStage))row.sales[thread.salesStage]++;
 }
 return [...queues.values()];
}
/** Deliberately bounded, on-demand, no private message reads or background scan.
 * Cursor pagination is not a transactional database snapshot; concurrent changes may shift rows.
 */
export async function getInboxSupervisorSnapshot(store:ConnectThreadStore,organizationId:string):Promise<InboxSupervisorSnapshot>{
 const started=Date.now(),threads:ConnectThreadProjection[]=[],seenCursors=new Set<string>();let cursor:string|undefined,coverage:InboxSupervisorSnapshot['coverage']='bounded';
 if(store.listPageByOrganization){
  for(let i=0;i<5;i++){
   if(i>0&&Date.now()-started>8000)break;
   const page=await store.listPageByOrganization({organizationId,limit:100,...(cursor?{cursor}:{})});
   threads.push(...page.threads.slice(0,100));
   if(!page.nextCursor){if(page.threads.length<100||i>0)coverage='end_reached';break;}
   if(seenCursors.has(page.nextCursor))break;
   seenCursors.add(page.nextCursor);cursor=page.nextCursor;
  }
 }else{const page=await store.listByOrganization({organizationId,limit:100});threads.push(...page.slice(0,100));if(page.length<100)coverage='end_reached';}
 const now=Date.now(),queues=summarizeInboxThreads(threads,organizationId,now);
 return {generatedAt:new Date(now).toISOString(),scanned:queues.reduce((n,q)=>n+q.total,0),coverage,queues};
}
