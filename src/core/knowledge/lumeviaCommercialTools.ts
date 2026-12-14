import type {LumeviaCatalog} from '../routing/lumeviaPricing';

const origin='https://lumevia.millionsnest.com';
export const LUMEVIA_PUBLIC_VIDEOS=[
 {id:'lia',name:'Trenzinho da Lia · prévia',file:'abertura-lia.mp4',page:origin+'/'},
 {id:'casal',name:'Helena e Tomás · filme',file:'helena-e-tomas.mp4',page:origin+'/#filme-casal'},
 {id:'miguel',name:'Passagem Secreta · filme',file:'passagem-secreta-miguel-v2.mp4',page:origin+'/#passagem-secreta'}
] as const;
export const LUMEVIA_VIDEO_LIMIT=16*1024*1024;
export async function loadLumeviaPublicVideo(id:string,fetchImpl:typeof fetch=fetch,signal?:AbortSignal){
 const item=LUMEVIA_PUBLIC_VIDEOS.find(v=>v.id===id);
 if(!item)throw Error('LUMEVIA_PUBLIC_VIDEO_UNKNOWN');
 const response=await fetchImpl(origin+'/assets/vitrine/'+item.file,{credentials:'omit',redirect:'error',signal,referrerPolicy:'no-referrer'});
 if(!response.ok||response.headers.get('content-type')?.split(';')[0]?.trim()!=='video/mp4'||!response.body)throw Error('LUMEVIA_PUBLIC_VIDEO_UNAVAILABLE');
 const rawLength=response.headers.get('content-length');
 if(rawLength&&(!/^\d+$/.test(rawLength)||Number(rawLength)>LUMEVIA_VIDEO_LIMIT))throw Error('LUMEVIA_PUBLIC_VIDEO_TOO_LARGE');
 const reader=response.body.getReader();const chunks:ArrayBuffer[]=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(signal?.aborted)throw Error('LUMEVIA_PUBLIC_VIDEO_ABORTED');total+=value.byteLength;if(total>LUMEVIA_VIDEO_LIMIT)throw Error('LUMEVIA_PUBLIC_VIDEO_TOO_LARGE');const copy=new Uint8Array(value.byteLength);copy.set(value);chunks.push(copy.buffer);}}
 catch(error){await reader.cancel().catch(()=>{});throw error}finally{reader.releaseLock()}
 if(!total)throw Error('LUMEVIA_PUBLIC_VIDEO_EMPTY');
 return new File(chunks,item.file,{type:'video/mp4'});
}

export type LumeviaProposalInput={productId:string;price:string;theme:string;delivery:string;referenceId:string};
const money=(cents:number)=>'R$ '+(cents/100).toFixed(2).replace('.',',');
const clean=(value:string,max:number)=>value.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(value)?value.trim():null;
/** Draft only: an operator confirms price and availability; never initiates payment. */
export function buildLumeviaProposal(catalog:LumeviaCatalog|null,input:LumeviaProposalInput):string{
 const product=catalog?.products.find(p=>p.id===input.productId);
 if(!catalog||!product)throw Error('Formato indisponível no catálogo vigente.');
 if(!/^\d{1,7}(?:[,.]\d{1,2})?$/.test(input.price.trim()))throw Error('Informe o valor final em reais, sem símbolo.');
 const cents=Math.round(Number(input.price.replace(',','.'))*100);
 if(!Number.isSafeInteger(cents)||cents<product.launchCents)throw Error('O valor deve respeitar o mínimo vigente do formato.');
 const theme=clean(input.theme,100),delivery=clean(input.delivery,100);
 if(theme===null||!delivery)throw Error('Informe um prazo confirmado e confira o tema.');
 const reference=input.referenceId?LUMEVIA_PUBLIC_VIDEOS.find(x=>x.id===input.referenceId):undefined;
 if(input.referenceId&&!reference)throw Error('Referência não disponível.');
 const p=catalog.policy;
 return ['*Sua proposta Lumévia Studio*','Vamos transformar sua celebração em uma história especial.',theme?'*Tema:* '+theme:'','*Formato:* '+product.name,product.scope,'*Investimento:* '+money(cents),'*Entrega combinada:* '+delivery,
 '*Condições:* '+p.depositPercent+'% na encomenda e '+p.approvalBalancePercent+'% após aprovação. '+p.minorRevisionRounds+' rodada(s) de pequenos ajustes. '+(p.ownErrorsFree?'Correções de erros nossos sem custo. ':'')+'Forma de pagamento, validade do link (se aplicável) e demais detalhes a confirmar na contratação.',
 reference?'*Inspiração (demonstração):* '+reference.page:'',
 'Se estiver de acordo com a proposta, me avise por aqui para confirmarmos os próximos passos.'].filter(Boolean).join('\n\n');
}
