export type InboxKnowledgeEntry={id:string;question:string;answer:string;createdAt:string;validUntil:string;autoReply?:boolean};
export function knowledgeText(value:unknown,max:number):string {
  if(typeof value!=='string')return '';
  const text=value.trim();
  // Guard obvious identifiers. This is not a substitute for human privacy review.
  if(!text||text.length>max||/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s().+-]*){8,}|https?:\/\//i.test(text))return '';
  return text;
}
const stop=new Set('a o e de da do das dos um uma para por com que qual quais como voce voces eu nos isso esse essa tem ter faz fazer pode podem meu minha os as no na em se me the is are to of for and you can what how el la los las un una que para con'.split(' '));
function words(s:string){return new Set(s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>=3&&!stop.has(w)));}
export function relevantInboxKnowledge(entries:readonly InboxKnowledgeEntry[],query:string,now=Date.now()):InboxKnowledgeEntry[]{
  const tokens=words(query);
  if(!tokens.size)return [];
  return entries.filter(e=>Date.parse(e.validUntil)>now).map(e=>{
    const q=words(e.question), a=words(e.answer);
    let score=0;for(const w of tokens)score+=q.has(w)?3:a.has(w)?1:0;
    return {e,score};
  }).filter(x=>x.score>=3).sort((a,b)=>b.score-a.score||b.e.createdAt.localeCompare(a.e.createdAt)).slice(0,4).map(x=>x.e);
}

export type InboxKnowledgeCandidate={sourceId:string;question:string;answer:string};
/** Local, unsaved candidates from loaded messages. Never infer private facts or approve automatically. */
export function findInboxKnowledgeCandidates(messages:readonly import('../client/liveInboxClient').LiveInboxMessage[]):InboxKnowledgeCandidate[]{
 const result:InboxKnowledgeCandidate[]=[];
 const seen=new Set<string>();
 for(let i=messages.length-1;i>=0&&result.length<8;i--){
   const m=messages[i];
   if(m.channel!=='whatsapp'||m.direction!=='outbound'||m.messageType!=='text'||m.contentIssue||!['sent','delivered','read'].includes(m.deliveryStatus))continue;
   const previous=m.replyToMessageId?messages.slice(0,i).find(x=>x.messageId===m.replyToMessageId):messages[i-1];
   if(!previous||previous.channel!=='whatsapp'||previous.direction!=='inbound'||previous.messageType!=='text'||previous.contentIssue)continue;
   const question=knowledgeText(previous.body,500),answer=knowledgeText(m.body,2000);
   if(!question||!answer||question.length<12||answer.length<30||!question.includes('?'))continue;
   const key=question.toLowerCase()+'\n'+answer.toLowerCase();
   if(seen.has(key))continue;seen.add(key);result.push({sourceId:m.messageId,question,answer});
 }
 return result;
}

/** Exact, conservative reuse only. Previously approved suggestions never become automatic. */
export function inboxKnowledgeQuestionKey(value:string){
 return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[?!.,;:]+/g,' ').replace(/\s+/g,' ').trim();
}
export function safeAutomaticKnowledge(question:string,answer:string){
 const q=knowledgeText(question,500),a=knowledgeText(answer,800);
 if(!q||!a||q.length<12||a.length<20||!q.includes('?'))return false;
 const combined=inboxKnowledgeQuestionKey(q+' '+a);
 return !/[0-9@$€£]|\b(?:precos?|valores?|valor|custa|custos?|orcamento|desconto|promocao|pagamento|pagar|pix|cartao|parcelas?|prazos?|urgente|datas?|garantia|reembolso|cancel\w*|pedido|encomenda|conta|senha|login|token|codigo|cpf|rg|endereco|telefone|email|meu|minha|atendente|human[oa]|pare|parar|price|cost|quote|refund|payment|discount|deadline|password|account|order|my|human|stop|precio|pago|cuenta|contrasena|plazo|mi)\b/i.test(combined);
}
export function exactAutomaticKnowledge(entries:readonly InboxKnowledgeEntry[],question:string,now=Date.now()):InboxKnowledgeEntry|null{
 const key=inboxKnowledgeQuestionKey(question);
 if(!key||!safeAutomaticKnowledge(question,'Resposta pública de referência.'))return null;
 const matches=entries.filter(e=>e.autoReply===true&&Date.parse(e.validUntil)>now&&inboxKnowledgeQuestionKey(e.question)===key&&safeAutomaticKnowledge(e.question,e.answer));
 return matches.length===1?matches[0]:null;
}
