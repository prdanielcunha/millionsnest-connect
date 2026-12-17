import type {ConnectMessageContentRecord} from '../inbox/messageContentStore';
import {routeProduct} from './productRouting';
export type FinanceIntakeLocale='pt-BR'|'en-US'|'es-ES';
export type FinanceIntakeIntent='count'|'payment-proof'|'invoice'|'statement'|'expense'|'income'|'transfer'|'transaction'|'finance';
type Locale=FinanceIntakeLocale;
type Intent=FinanceIntakeIntent;
type Scope={organizationId:string;conversationId:string;senderRef:string;recipientRef:string};
const mediaTypes=new Set(['image','document','audio']);
const norm=(s:string)=>s.normalize('NFD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[_-]/g,' ').replace(/\s+/g,' ').trim();
const countWords=/\b(contagem|conferencia|conteo|count|counted|contei|contamos|conferi|conferimos)\b/;
const contributions=/\b(dizimos?|dizmos?|ofertas?|ofetas?|tithes?|offerings?|diezmos?|ofrendas?)\b/;
const money=/\b(?:\d+(?:[.,]\d+)?|cem|cento|duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos|mil|zero|centao|duzentao|trezentao)\b/;
const financialVerb=/\b(paguei|pagamos|recebi|recebemos|comprei|gastei|transferi|lancar|lancamento|registrar|despesa|receita|paid|received|spent|pague|recibi|gasto)\b/;
const supportOrStop=/\b(atendente|humano|humana|human|agent|persona|cancelar|cancele|stop|unsubscribe|senha|password|login|erro|error|suporte|support|ajuda|help|preco|price|assinatura|subscription)\b/;
function classify(text:string):Intent|null{
 const s=norm(text);
 if(!s||supportOrStop.test(s))return null;
 const count=(countWords.test(s)&&contributions.test(s))||(contributions.test(s)&&/\b(dizimos?|dizmos?|tithes?|diezmos?)\b/.test(s)&&/\b(ofertas?|ofetas?|offerings?|ofrendas?)\b/.test(s)&&money.test(s));
 const proof=/\b(comprovantes?|receipt of payment|payment proof|comprobantes?|recibos?)\b/.test(s);
 const invoice=/\b(nota fiscal|nfe|fatura|invoice|factura|boleto)\b/.test(s);
 const statement=/\b(extrato|bank statement|estado de cuenta)\b/.test(s);
 if([count,proof,invoice,statement].filter(Boolean).length>1)return 'finance';
 if(proof)return 'payment-proof';
 if(invoice)return 'invoice';
 if(statement)return 'statement';
 if(count)return 'count';
 const expense=/\b(paguei|pagamos|comprei|gastei|paid|spent|pague|gasto)\b/.test(s);
 const income=/\b(recebi|recebemos|received|recibi)\b/.test(s);
 const transfer=/\b(transferi|transferimos|transferred|traspase)\b/.test(s);
 if([expense,income,transfer].filter(Boolean).length>1)return 'finance';
 if(money.test(s)){
  if(expense)return 'expense';
  if(income)return 'income';
  if(transfer)return 'transfer';
  if(financialVerb.test(s))return 'transaction';
 }
 if(contributions.test(s)||financialVerb.test(s))return 'finance';
 return null;
}
function validScope(m:ConnectMessageContentRecord,s:Scope){
 return m.channel==='whatsapp'&&m.organizationId===s.organizationId&&m.conversationId===s.conversationId&&m.direction==='inbound'&&m.senderRef===s.senderRef&&m.recipientRef===s.recipientRef;
}
const family=(i:Intent|null)=>i==='count'?'count':i&&['transaction','expense','income','transfer','payment-proof','invoice','statement'].includes(i)?'transaction':null;
const questions:Record<Locale,Record<Intent,string>>={
 'pt-BR':{
 count:'É para conferir a contagem de dízimos e ofertas?',
 'payment-proof':'Esse comprovante é para registrar um pagamento ou um recebimento no NestFinance?',
 invoice:'Esse documento é de uma despesa já paga ou ainda por pagar?',
 expense:'É para preparar um lançamento de despesa desse valor?',
 income:'É para preparar um lançamento de receita desse valor?',
 transfer:'É para preparar uma transferência entre contas?',
 statement:'É um extrato para conciliar os movimentos da conta?',
 transaction:'É para preparar um lançamento de receita, despesa ou transferência?',
 finance:'É para conferir dízimos e ofertas ou registrar um movimento financeiro?',
 },
 'en-US':{
 count:'Is this for checking the tithes and offerings count?',
 'payment-proof':'Is this proof for a payment or a receipt to record in NestFinance?',
 invoice:'Is this an expense already paid or still due?',
 expense:'Is this to prepare an expense entry for that amount?',
 income:'Is this to prepare an income entry for that amount?',
 transfer:'Is this to prepare a transfer between accounts?',
 statement:'Is this a statement for reconciling account activity?',
 transaction:'Is this to prepare an income, expense or transfer entry?',
 finance:'Is this to check tithes and offerings or record a financial transaction?',
 },
 'es-ES':{
 count:'¿Es para verificar el conteo de diezmos y ofrendas?',
 'payment-proof':'¿Este comprobante es de un pago o un ingreso para registrar en NestFinance?',
 invoice:'¿Es un gasto ya pagado o pendiente de pago?',
 expense:'¿Es para preparar un registro de gasto de ese importe?',
 income:'¿Es para preparar un registro de ingreso de ese importe?',
 transfer:'¿Es para preparar una transferencia entre cuentas?',
 statement:'¿Es un extracto para conciliar los movimientos de la cuenta?',
 transaction:'¿Es para preparar un registro de ingreso, gasto o transferencia?',
 finance:'¿Es para verificar diezmos y ofrendas o registrar un movimiento financiero?',
 },
};
/** Context is a hypothesis only, not a grant, an extracted amount or a match
 * between documents. No new memory store, external model, identity lookup or
 * cross-conversation query. Raw historical content never appears in replies. */
export function financeContextualQuestion(input:{scope:Scope;current:ConnectMessageContentRecord;history:readonly ConnectMessageContentRecord[];nowMs:number;locale:Locale;transcript?:string;productHint?:string}):{intent:Intent;text:string;source:'current'|'history'|'context'}|null{
 const {scope,current,nowMs,locale}=input;
 if(!validScope(current,scope)||current.contentIssue||input.productHint&&input.productHint!=='nestfinance')return null;
 const at=Date.parse(current.occurredAt);
 if(!Number.isFinite(at)||at>nowMs+30000||nowMs-at>=86400000)return null;
 const isMedia=mediaTypes.has(current.messageType)&&!!current.media;
 if(current.messageType!=='text'&&!isMedia)return null;
 const currentText=[current.body??'',current.media?.filename??'',current.messageType==='audio'?input.transcript??'':''].join(' ').trim();
 // Preserve legacy numeric menu replies; a bare short number is not a financial intent.
 if(current.messageType==='text'&&/^\d{1,2}[.)]?$/.test(currentText))return null;
 if(supportOrStop.test(norm(currentText))||/\[mn-(?:origin|support):/.test(currentText))return null;
 if(currentText&&routeProduct(currentText,'nestfinance',nowMs).kind!=='route')return null;
 if(currentText&&routeProduct(currentText,'nestfinance',nowMs).product!=='nestfinance')return null;
 const intent=classify(currentText);
 if(intent&&intent!=='finance')return {intent,text:questions[locale][intent],source:'current'};
 const seen=new Set<string>();let counts=0,transactions=0;
 for(const m of input.history.slice(-40)){
  const when=Date.parse(m.occurredAt);
  if(!validScope(m,scope)||m.providerMessageId===current.providerMessageId||seen.has(m.providerMessageId)||!Number.isFinite(when)||when>=at||at-when>90*86400000||m.contentIssue)continue;
  seen.add(m.providerMessageId);
  const kind=family(classify([m.body??'',m.media?.filename??''].join(' ')));
  if(kind==='count')counts++;if(kind==='transaction')transactions++;
 }
 // Prior habits may narrow a question, never override a conflicting current
 // document, and require repeated consistent evidence rather than one message.
 if(isMedia||intent==='finance'||money.test(norm(currentText))&&input.productHint==='nestfinance'){
  const prior=counts>=2&&transactions===0?'count':transactions>=2&&counts===0?'transaction':null;
  if(prior)return {intent:prior,text:questions[locale][prior],source:'history'};
  if(intent==='finance'||input.productHint==='nestfinance'||counts>0||transactions>0)return {intent:'finance',text:questions[locale].finance,source:'context'};
 }
 return null;
}
