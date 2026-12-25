import assert from 'node:assert/strict';
import { classifyCommercialQuestion,classifySelectedCommercialQuestion,composeCommercialReply } from '../core/runtime/connectCommercialDialogue';
import type { UsageSnapshot } from '../core/client/connectUsageViewModel';
for(const q of ['ql meu sado do Connect?', 'Quantas mensagens do WhatsApp ainda tenho?', 'saldo Connect','Connect balance','créditos Connect'])assert.equal(classifyCommercialQuestion(q,'unknown'),'balance',q);
for(const q of ['Qual o saldo no NestFinance?','Qual meu saldo bancário?','Comprar um convite Lumévia','Qual a próxima escala?','saldo do Lar'])assert.equal(classifyCommercialQuestion(q,'unknown'),'unrelated',q);
assert.equal(classifyCommercialQuestion('Quanto gastei?','connect_usage'),'usage');
assert.equal(classifyCommercialQuestion('recaga','connect_usage'),'topup');
assert.equal(classifyCommercialQuestion('pacotes do Connect','other'),'packages');
assert.equal(classifyCommercialQuestion('transferir saldo Connect','connect_usage'),'clarify');
const scope={walletId:'wallet-a',actorRef:'actor-a',appId:'nestbalance'};
const count={granted:300,available:186,consumed:100,reserved:10,retired:4};
const snapshot:UsageSnapshot={schemaVersion:1,scope,asOfMs:1000,validUntilMs:2000,meters:{messages:count,voiceReplies:count,sttSeconds:count,images:count,pdfPages:count}};
const base={intent:'balance' as const,locale:'pt-BR' as const,snapshot,expected:scope,nowMs:1500};
assert.match(composeCommercialReply(base)!.text,/Mensagens: 186/);
assert.equal(composeCommercialReply(base)!.dispatchAllowed,false);
assert.match(composeCommercialReply({...base,intent:'usage'})!.text,/Mensagens: 100/);
assert.ok(!composeCommercialReply({...base,nowMs:2000})!.text.includes('186'));
assert.ok(!composeCommercialReply({...base,expected:{...scope,walletId:'other'}})!.text.includes('186'));
assert.ok(!composeCommercialReply({...base,expected:null})!.text.includes('186'));
assert.match(composeCommercialReply({...base,intent:'topup'})!.text,/ainda não/);
assert.equal(composeCommercialReply({...base,intent:'unrelated'}),null);
console.log('Commercial dialogue candidate: typo handling, domain isolation, authorized snapshot and disabled purchase passed.');

assert.equal(classifySelectedCommercialQuestion('Quantas mensagens ainda tenho?','musicscale'),'balance');
assert.equal(classifySelectedCommercialQuestion('Quanto gastei?','nestfinance'),'usage');
assert.equal(classifySelectedCommercialQuestion('saldo do NestBalance','nestfinance'),'clarify');
assert.equal(classifySelectedCommercialQuestion('saldo do banco','nestfinance'),'clarify');
assert.equal(classifySelectedCommercialQuestion('saldo do Connect','unknown'),'unrelated');
assert.equal(classifySelectedCommercialQuestion('mensagens do Music Scale','nestfinance'),'clarify');


const {parseWhatsAppCreditQuestion,readWhatsAppCredits}=await import('../core/runtime/whatsappConnectCredits');
assert.deepEqual(parseWhatsAppCreditQuestion('Qual meu saldo de créditos Connect Music Scale?'),{appId:'musicscale',intent:'balance'});
assert.deepEqual(parseWhatsAppCreditQuestion('Consumo Connect NestLive'),{appId:'nestlive',intent:'usage'});
for(const question of ['saldo Connect','saldo bancário Connect NestFinance','saldo Connect MusicScale NestFinance','saldo Connect NestBalance','Comprar créditos Connect MusicScale','2','saldo NestFinance'])assert.equal(parseWhatsAppCreditQuestion(question),null,question);
{
 const selected={appId:'musicscale',holder:{kind:'organization',ref:'org-a'}},wallet={walletId:'wallet-a',actorRef:'actor-a',appId:'musicscale'};
 const snapshot={schemaVersion:1,scope:wallet,asOfMs:1000,validUntilMs:2000,meters:{messages:count,voiceReplies:count,sttSeconds:count,images:count,pdfPages:count}};
 const context={actorUid:'user-a',organizationId:'org-a',systemRole:null,globalAccess:false,organizationRole:'member',permissions:[],capabilities:[],appAccess:{musicscale:true}};
 const q={question:{appId:'musicscale' as const,intent:'balance' as const},actorUid:'user-a',organizationId:'org-a',idToken:'synthetic.token',locale:'pt-BR' as const};
 const calls:string[]=[];
 const opts={hubOrigin:'https://www.millionsnest.com',now:()=>1500,contextProvider:{async resolve(){return {status:'resolved' as const,context};}},fetchImpl:async(url:RequestInfo|URL,init?:RequestInit)=>{
  calls.push(String(url));assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer synthetic.token');assert.deepEqual(JSON.parse(String(init?.body)),selected);assert.equal(init?.redirect,'error');
  return Response.json(String(url).endsWith('-scope')?{success:true,selection:selected,scope:wallet,validUntilMs:1800}:{success:true,snapshot});
 }};
 const result=await readWhatsAppCredits(opts,q);assert.match(result!.text,/MusicScale/);assert.match(result!.text,/Mensagens: 186/);assert.equal(result!.validUntilMs,1800);
 assert.deepEqual(calls,['https://www.millionsnest.com/api/ecosystem/connect/usage-scope','https://www.millionsnest.com/api/ecosystem/connect/usage']);
 calls.length=0;assert.equal(await readWhatsAppCredits(opts,{...q,actorUid:'foreign'}),null);assert.equal(calls.length,0);
 assert.equal(await readWhatsAppCredits({...opts,hubOrigin:'https://evil.example'},q),null);assert.equal(calls.length,0);
 let denied=0;assert.equal(await readWhatsAppCredits({...opts,fetchImpl:async()=>{denied++;return new Response('',{status:403});}},q),null);assert.equal(denied,1);
 assert.equal(await readWhatsAppCredits({...opts,fetchImpl:async(url)=>Response.json(String(url).endsWith('-scope')?{success:true,selection:selected,scope:wallet,validUntilMs:1800}:{success:true,snapshot:{...snapshot,scope:{...wallet,walletId:'foreign'}}})},q),null);
}
