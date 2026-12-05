import assert from 'node:assert/strict';
import { FirestoreLumeviaPricingStore } from '../core/routing/firestoreLumeviaPricingStore';
import { LUMEVIA_CATALOG, LUMEVIA_REFERENCE } from '../core/routing/lumeviaPricing';
import { lumeviaSalesReply } from '../core/routing/lumeviaSales';
export async function testLumeviaPricingStore() {
 let saved:any=null, writes=0, reads=0;
 const fetchImpl:typeof fetch=async(input,init)=>{
  assert.ok(String(input).includes('/organizations/tenant-one/connectLumeviaKnowledge/pricing'));
  assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer synthetic-token');
  if(init?.method==='PATCH'){
   writes++; assert.ok(String(input).includes(saved?'currentDocument.updateTime=':'currentDocument.exists=false'));
   saved={...JSON.parse(String(init.body)),updateTime:'2026-12-05T20:00:00Z'};
   return new Response('{}');
  }
  reads++; return saved?Response.json(saved):new Response('',{status:404});
 };
 const store=new FirestoreLumeviaPricingStore('demo-connect','tenant-one',fetchImpl,{async getAccessToken(){return 'synthetic-token';}});
 assert.deepEqual(await store.initialize(),LUMEVIA_CATALOG);
 assert.equal(writes,1);assert.equal(reads,2);
 assert.deepEqual(JSON.parse(saved.fields.recordJson.stringValue),{catalog:LUMEVIA_CATALOG,referenceMarkdown:LUMEVIA_REFERENCE});
 await store.initialize();assert.equal(writes,1);
 const catalog=await store.readVerified();
 assert.ok(lumeviaSalesReply('1',{product:'lumevia',source:'whatsapp',topic:'sales'},'prices',catalog).includes('R$ 179,90'));
 saved.fields.version.stringValue='2027-01-01.1';
 await assert.rejects(store.initialize(),/NEWER_REVISION/);assert.equal(writes,1);
 await assert.rejects(store.readVerified(),/NOT_VERIFIED/);
 assert.ok(!lumeviaSalesReply('1',{product:'lumevia',source:'whatsapp',topic:'sales'},'prices',null).includes('R$'));
 saved.fields.version.stringValue='2026-12-05.0';
 await store.initialize();assert.equal(writes,2);
 saved.fields.recordJson.stringValue='{}';await assert.rejects(store.initialize(),/NOT_VERIFIED/);assert.equal(writes,2);
 console.log('Lumévia pricing Firestore: create, verify, idempotency, stale upgrade, newer revision and tamper rejection passed.');
}
