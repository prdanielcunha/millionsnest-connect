import type {ConnectThreadStore} from '../inbox/threadStore';
import type {InboxPushService} from './inboxPushService';
/** Bounded pilot: only the authorized single-channel tenant, recent 100 threads,
 * reminders due within 24 hours, maximum two attempts per invocation. */
export class InboxFollowUpSweep {
 constructor(private readonly options:{organizationId:string;threads:ConnectThreadStore;push:Pick<InboxPushService,'notifyFollowUp'>;now?:()=>Date}){}
 async run(limit:number){
  const {organizationId,threads,push}=this.options;
  const now=(this.options.now??(()=>new Date()))().getTime();
  const started=Date.now();
  const recent=(threads.listPageByOrganization?(await threads.listPageByOrganization({organizationId,limit:100})).threads:await threads.listByOrganization({organizationId,limit:100})).slice(0,100);
  const due=recent.filter(t=>t.organizationId===organizationId&&t.mode==='human'&&t.assignedTo?.type==='user'&&!['resolved','archived'].includes(t.status)&&t.followUpAt&&Date.parse(t.followUpAt)<=now&&Date.parse(t.followUpAt)>=now-86400000)
   .sort((a,b)=>a.conversationId.localeCompare(b.conversationId));
  // Rotate the starting position so already-notified reminders cannot monopolize the bounded batch.
  const start=due.length?Math.floor(now/300000)%due.length:0;
  const selected=[...due.slice(start),...due.slice(0,start)].slice(0,Math.min(2,Math.max(0,limit)));
  const result={scanned:recent.length,due:due.length,attempted:0,accepted:0,failed:0};
  for(const t of selected){
   if(Date.now()-started>4000)break;
   result.attempted++;
   try{const outcome=await push.notifyFollowUp({organizationId,conversationId:t.conversationId,recipientUid:t.assignedTo!.ref,followUpAt:t.followUpAt!});result.accepted+=outcome.accepted;result.failed+=outcome.failed;}
   catch{result.failed++;}
  }
  return result;
 }
}
