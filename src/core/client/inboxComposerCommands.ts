import {LUMEVIA_GUIDE} from '../knowledge/lumeviaOperatorGuide';
import {SUPPORT_PRODUCTS,supportTeamName,supportResendReply,type SupportContext,type SupportLocale} from '../routing/supportIntake';
import type {SharedInboxResource} from '../knowledge/sharedInboxResources';
import type {InboxKnowledgeEntry} from '../knowledge/inboxKnowledge';
type Product=SupportContext['product'];
export type ComposerItem={id:string;label:string;detail:string;value:string;keywords:string;product?:Product};
export type ComposerToken={trigger:'@'|'/';query:string;start:number;end:number};
export type PersonalMacro={id:string;name:string;body:string};
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const names:Record<Product,string>=SUPPORT_PRODUCTS;
const resources:Partial<Record<Product,Array<[string,string,string]>>>={
 lumevia:[['site','https://lumevia.millionsnest.com','website acceso'],['portfolio','https://lumevia.millionsnest.com/#trabalhos','portfólio exemplos trabalhos modelos'],['formatos','https://lumevia.millionsnest.com/#formatos','preços formatos catálogo'],['orcamento','https://lumevia.millionsnest.com/#orcamento','orçamento proposta'],['instagram','https://www.instagram.com/lumeviastudio/','redes sociais social'],['tiktok','https://www.tiktok.com/@lumevia.studio','redes sociais social'],['youtube','https://www.youtube.com/@canallumeviastudio','redes sociais social vídeos']],
 musicscale:[['site','https://musicscale.millionsnest.com','website acesso']],
 hub:[['site','https://www.millionsnest.com/','website acesso hub']],
 nestfinance:[['site','https://nestfinance.millionsnest.com','website acesso']],
 nestjourney:[['site','https://nestjourney.millionsnest.com','website acesso']],
 nestlocal:[['site','https://nestlocal.millionsnest.com','website acesso']],
 nestaffiliate:[['site','https://nestaffiliate.millionsnest.com','website acesso']],
};
const captions:Record<string,Record<SupportLocale,string>>={
 site:{'pt-BR':'Site oficial','en-US':'Official website','es-ES':'Sitio oficial'},portfolio:{'pt-BR':'Portfólio','en-US':'Portfolio','es-ES':'Portafolio'},formatos:{'pt-BR':'Preços e formatos','en-US':'Pricing and formats','es-ES':'Precios y formatos'},orcamento:{'pt-BR':'Solicitar orçamento','en-US':'Request a quote','es-ES':'Solicitar presupuesto'},instagram:{'pt-BR':'Instagram','en-US':'Instagram','es-ES':'Instagram'},tiktok:{'pt-BR':'TikTok','en-US':'TikTok','es-ES':'TikTok'},youtube:{'pt-BR':'YouTube','en-US':'YouTube','es-ES':'YouTube'}
};
export function composerTokenAt(text:string,caret:number):ComposerToken|null{
 const end=Math.max(0,Math.min(caret,text.length)),before=text.slice(0,end);
 const match=/(?:^|\s)([@/])([\p{L}\p{N}_-]{0,40})$/u.exec(before);
 if(!match)return null;
 const start=end-match[1].length-match[2].length;
 // Editing within a command replaces the full token, not the surrounding draft.
 const suffix=/^[\p{L}\p{N}_-]*/u.exec(text.slice(end))?.[0]??'';
 return {trigger:match[1] as '@'|'/',query:match[2],start,end:end+suffix.length};
}
export function insertComposerValue(text:string,token:ComposerToken,value:string){
 const trailing=text.slice(token.end),space=trailing&&!/^\s|^[.,!?;:)]/.test(trailing)?' ':'';
 const next=text.slice(0,token.start)+value+space+trailing;
 if(next.length>4096)return null;
 return {text:next,caret:token.start+value.length+space.length};
}
export function composerReferences(product:Product|undefined,lang:SupportLocale):ComposerItem[]{
 const order:Product[]=product?[product]:[];
 const items:ComposerItem[]=order.flatMap(p=>(resources[p]??[]).map(([kind,value,keywords])=>({id:p+':'+kind,product:p,label:captions[kind][lang]+' · '+names[p],detail:value,value,keywords:kind+' '+keywords+' '+names[p]})));
 items.push({id:'team',label:lang==='pt-BR'?'Assinatura da equipe':lang==='es-ES'?'Firma del equipo':'Team signature',detail:supportTeamName(product,lang),value:supportTeamName(product,lang),keywords:'equipe assinatura team firma assinatura'});
 return items;
}
export function composerMacros(product:Product|undefined,lang:SupportLocale,personal:PersonalMacro[],knowledge:InboxKnowledgeEntry[]):ComposerItem[]{
 const data={
 'pt-BR':[['ola','Boas-vindas','Olá! Como podemos ajudar você hoje?'],['obrigado','Agradecimento','Muito obrigado pelo contato! Estamos à disposição se precisar de mais alguma informação.'],['aguarde','Aguardando retorno','Vou conferir essa informação com nossa equipe e retorno por aqui assim que tiver uma resposta.'],['detalhes','Pedir detalhes','Pode me contar um pouco mais sobre o que você precisa? Assim conseguimos ajudar melhor.']],
 'en-US':[['hello','Welcome','Hello! How can we help you today?'],['thanks','Thank you','Thank you for reaching out! Let us know if you need anything else.'],['wait','Follow-up','I will check this information with our team and get back to you here when I have an answer.'],['details','Ask for details','Could you tell me a little more about what you need so we can help?']],
 'es-ES':[['hola','Bienvenida','¡Hola! ¿Cómo podemos ayudarte hoy?'],['gracias','Agradecimiento','¡Muchas gracias por contactarnos! Estamos a tu disposición.'],['espera','Seguimiento','Consultaré esta información con nuestro equipo y te responderé por aquí cuando tenga una respuesta.'],['detalles','Pedir detalles','¿Puedes contarnos un poco más sobre lo que necesitas? Así podremos ayudarte mejor.']]
 }[lang];
 const generic=data.map(([id,label,value])=>({id:'builtin:'+id,label,detail:value,value,keywords:id+' '+label}));
 generic.push({id:'builtin:resend',label:lang==='pt-BR'?'Pedir reenvio':lang==='es-ES'?'Pedir reenvío':'Request resend',detail:supportResendReply(product,lang),value:supportResendReply(product,lang),keywords:'reenviar reenvio resend'});
 if(product==='lumevia'&&lang==='pt-BR')generic.unshift({id:'builtin:event',label:'Detalhes do evento',detail:'Qual é o tema e a data da comemoração? Você já tem alguma referência de convite que gostaria de compartilhar?',value:'Qual é o tema e a data da comemoração? Você já tem alguma referência de convite que gostaria de compartilhar?',keywords:'evento festa tema orçamento'});
 if(product==='lumevia'&&lang==='pt-BR')generic.splice(1,0,...LUMEVIA_GUIDE.map(e=>({id:'product:lumevia:'+e.id,label:e.question,detail:e.answer,value:e.answer,keywords:e.keywords+' '+e.category})));
 const productMacros:Partial<Record<Product,[string,string,string][]>>={
 musicscale:[['escala','Detalhes da escala','Você precisa consultar uma escala, confirmar sua participação ou organizar o repertório?'],['cifra','Cifras e tons','Qual é a música e o tom que você precisa consultar?']],
 nestfinance:[['conciliacao','Conciliação','Em qual etapa da conciliação você precisa de ajuda? Por segurança, mantenha valores e documentos dentro do aplicativo.'],['contagem','Contagem','Sua dúvida é sobre a contagem, a conferência ou o lançamento?']],
 nestlocal:[['servico','Solicitação de serviço','Qual serviço você deseja solicitar ou cadastrar? Conte um pouco mais sobre a necessidade.'],['orcamento','Orçamento','Sua dúvida é sobre solicitar um orçamento ou organizar os orçamentos no aplicativo?']],
 nestjourney:[['acompanhamento','Acompanhamento','Em qual etapa do acompanhamento ou acolhimento você precisa de orientação? Não envie registros pessoais por aqui.']],
 nestaffiliate:[['campanha','Campanha','Sua dúvida é sobre encontrar produtos, preparar criativos ou revisar uma campanha?']],
 hub:[['acesso','Acesso e organização','Sua dúvida é sobre acesso, organização, permissões ou assinatura? Não envie senhas nem códigos de acesso.']]
 }; 
 if(product&&lang==='pt-BR')for(const [id,label,value] of productMacros[product]??[])generic.unshift({id:'product:'+id,label,detail:value,value,keywords:id+' '+label});
 const saved=personal.map(m=>({id:'personal:'+m.id,label:m.name,detail:m.body,value:m.body,keywords:m.name}));
 const approved=knowledge.filter(e=>Date.parse(e.validUntil)>Date.now()).map(e=>({id:'knowledge:'+e.id,label:e.question,detail:e.answer,value:e.answer,keywords:e.question}));
 return [...saved,...generic,...approved];
}
export function filterComposerItems(items:ComposerItem[],query:string,favorites:readonly string[]=[],context=''){
 const q=normalize(query).replace(/[-_]/g,' ').trim();
 const terms=q.split(/\s+/).filter(Boolean);
 return items.filter(item=>terms.every(term=>normalize(item.label+' '+item.keywords).includes(term))).sort((a,b)=>Number(favorites.includes(b.id))-Number(favorites.includes(a.id))||composerRelevance(b,context)-composerRelevance(a,context)).slice(0,20);
}
export function macroStorageKey(uid:string,org:string,product:Product|undefined){return 'connect:personal-macros:v1:'+JSON.stringify([uid,org,product??'unidentified']);}
export function validPersonalMacro(name:unknown,body:unknown):boolean{
 return typeof name==='string'&&typeof body==='string'&&name.trim().length>=2&&name.trim().length<=60&&body.trim().length>=3&&body.trim().length<=1600&&!/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s().+-]*){8,}|https?:\/\//i.test(name+' '+body);
}
export function parsePersonalMacros(raw:string|null):PersonalMacro[]{
 try{const data=JSON.parse(raw??'[]');return Array.isArray(data)?data.filter(m=>m&&typeof m.id==='string'&&validPersonalMacro(m.name,m.body)).slice(0,30):[];}catch{return [];}
}

/** Only the current product's public directory is supplied to AI. */
export function composerAiReferences(product:Product|undefined,lang:SupportLocale){
 return composerReferences(product,lang).filter(item=>product&&item.product===product).map(({label,value})=>({label,url:value}));
}
/** Linkify literal HTTP(S) text without HTML injection or automatic fetching. */
export function splitInboxLinks(text:string):Array<{text:string;url?:string}>{
 const result:Array<{text:string;url?:string}>=[];let offset=0;
 for(const match of text.matchAll(/https?:\/\/[^\s<>"']+/gi)){
  const index=match.index??0,raw=match[0],candidate=raw.replace(/[.,!?;:)\]}]+$/,'');
  if(index>offset)result.push({text:text.slice(offset,index)});
  let url:string|undefined;
  try{const parsed=new URL(candidate);if(['http:','https:'].includes(parsed.protocol)&&parsed.hostname&&!parsed.username&&!parsed.password)url=parsed.href;}catch{}
  result.push(url?{text:candidate,url}:{text:candidate});
  if(candidate.length<raw.length)result.push({text:raw.slice(candidate.length)});
  offset=index+raw.length;
 }
 if(offset<text.length)result.push({text:text.slice(offset)});
 return result;
}

/** Only shortcut identifiers are persisted, never the customer's messages. */
export function parseComposerFavorites(raw:string|null):string[]{
 try{const values=JSON.parse(raw??'[]');return Array.isArray(values)?[...new Set(values.filter((x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=180&&/^[a-zA-Z0-9:_-]+$/.test(x)))].slice(0,60):[];}catch{return [];}
}

export function sharedComposerItems(resources:readonly SharedInboxResource[],trigger:'@'|'/'):ComposerItem[]{return resources.filter(r=>r.kind===(trigger==='@'?'link':'macro')).map(r=>({id:'shared:'+r.id,label:r.label,detail:r.value,value:r.value,keywords:r.label}));}

/** Small local relevance heuristic: never stores or sends customer text. */
export function composerRelevance(item:ComposerItem,context:string):number{
 const stop=new Set(['para','como','sobre','quero','gostaria','mais','isso','essa','esse','vocês','voces','pode','what','with','about','this','that','want','como','quiero','puede']);
 const words=(value:string)=>new Set(normalize(value.slice(0,3000)).split(/[^a-z0-9]+/).filter(w=>w.length>=4&&!stop.has(w)));
 const tokens=words(context),labels=words(item.label+' '+item.keywords);let score=0;
 for(const token of tokens)if(labels.has(token))score+=1;
 return score;
}
