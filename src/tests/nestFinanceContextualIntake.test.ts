import assert from 'node:assert/strict';
import {financeContextualQuestion} from '../core/routing/nestFinanceContextualIntake';
import type {ConnectMessageContentRecord} from '../core/inbox/messageContentStore';
const now=Date.parse('2026-12-17T12:00:00Z');
const scope={organizationId:'synthetic-org',conversationId:'synthetic-thread',senderRef:'synthetic-sender',recipientRef:'synthetic-official'};
function msg(id:string,body:string,age:number,extra:Partial<ConnectMessageContentRecord>={}):ConnectMessageContentRecord{
 return {schemaVersion:1,...scope,messageId:id,providerMessageId:id,channel:'whatsapp',direction:'inbound',messageType:'text',body,occurredAt:new Date(now-age).toISOString(),recordedAt:new Date(now-age).toISOString(),deliveryStatus:'received',evidenceRef:id,...extra};
}
const count=[msg('a','Contagem de dízimos e ofertas',86400000),msg('b','300 de dízimo e 200 de oferta',172800000)];
const transactions=[msg('c','Paguei 120 de energia',86400000),msg('d','Recebi 50 de doação',172800000)];
const photo=msg('x','',0,{messageType:'image',media:{id:'123'}});
const ask=(current:ConnectMessageContentRecord,history:ConnectMessageContentRecord[]=[],extra:Partial<Parameters<typeof financeContextualQuestion>[0]>={})=>financeContextualQuestion({scope,current,history,nowMs:now,locale:'pt-BR',...extra});
assert.equal(ask(photo,count)?.intent,'count');
assert.equal(ask(photo,count)?.source,'history');
assert.equal(ask(photo,transactions)?.intent,'transaction');
assert.equal(ask(photo,[...count,...transactions])?.intent,'finance');
assert.equal(ask(photo)?.intent,undefined);
assert.equal(ask(photo,[count[0],count[0]])?.intent,'finance','duplicates do not establish a habit');
assert.equal(ask(photo,count.map(m=>({...m,senderRef:'other'})))?.intent,undefined);
assert.equal(ask(photo,count.map(m=>({...m,organizationId:'other'})))?.intent,undefined);
assert.equal(ask(photo,count.map(m=>({...m,recipientRef:'other'})))?.intent,undefined);
assert.equal(ask(photo,count.map(m=>({...m,conversationId:'other'})))?.intent,undefined);
assert.equal(ask(photo,count.map(m=>({...m,occurredAt:new Date(now-91*86400000).toISOString()})))?.intent,undefined);
assert.equal(ask({...photo,body:'Comprovante de pagamento'},count)?.intent,'payment-proof');
assert.equal(ask({...photo,body:'Contagem de dízimos e ofertas'},transactions)?.intent,'count');
assert.equal(ask({...photo,messageType:'document',media:{id:'123',filename:'extrato_bancario.pdf'}},count)?.intent,'statement');
assert.equal(ask({...photo,messageType:'document',media:{id:'123',filename:'nota-fiscal.pdf'}},count)?.intent,'invoice');
assert.equal(ask(msg('x','Paguei 200 de mercado',0),count)?.intent,'expense');
assert.equal(ask(msg('x','Recebi 250',0),count)?.intent,'income');
assert.equal(ask(msg('x','Transferi 250',0),count)?.intent,'transfer');
assert.equal(ask({...photo,messageType:'audio'},count,{transcript:'Paguei 200 de mercado'})?.intent,'expense');
assert.equal(ask({...photo,body:'Comprovante da escala de louvor'},count),null);
assert.equal(ask({...photo,body:'Quero falar com atendente'},count),null);
assert.equal(ask(photo,count,{productHint:'lumevia'}),null);
assert.equal(ask({...photo,contentIssue:{code:131051}},count),null);
assert.equal(ask({...photo,occurredAt:new Date(now-86400000).toISOString()},count),null);
assert.equal(ask({...photo,senderRef:'other'},count),null);
assert.equal(ask(msg('x','sim',0),count),null,'confirmation is not a financial action');
for(const selection of ['1','2','9','12.','2)']){
 assert.equal(ask(msg('x',selection,0),count,{productHint:'nestfinance'}),null,'legacy numeric menu selection is not a finance question');
 assert.equal(ask(msg('x',selection,0),transactions,{productHint:'nestfinance'}),null,'history must not hijack numeric menu selections');
}
assert.equal(ask(msg('x','Paguei 50 reais',0),count,{productHint:'nestfinance'})?.intent,'expense');
for(const locale of ['pt-BR','en-US','es-ES'] as const){
 const reply=ask(photo,count,{locale})!;
 assert(!/300|200|synthetic-|registrado|posted|confirmado/.test(reply.text));
 assert(reply.text.endsWith('?'));
}
console.log('NestFinance contextual intake: current intent precedence, repeated scoped history, captions/filenames, no fabricated extraction, no authority and cross-contact isolation passed.');
