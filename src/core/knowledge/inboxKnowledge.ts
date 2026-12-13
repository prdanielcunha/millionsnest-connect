export type InboxKnowledgeEntry={id:string;question:string;answer:string;createdAt:string;validUntil:string};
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
