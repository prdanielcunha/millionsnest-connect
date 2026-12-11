import type {LumeviaCatalog,LumeviaProduct,LumeviaExtra} from './lumeviaPricing';
export const HUB_CATALOG_URL='https://www.millionsnest.com/api/v1/public/commercial/catalogs/lumevia';
const fail=():never=>{throw Error('LUMEVIA_HUB_CATALOG_INVALID')};
const n=(x:unknown,min:number,max:number):number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max?x:fail();
const str=(x:unknown,max:number):string=>typeof x==='string'&&x.trim()&&x.length<=max&&!/[\u0000-\u001f\u007f]/.test(x)?x:fail();
export function normalizeHubLumeviaCatalog(d:any):LumeviaCatalog{
 if(d?.schemaVersion!==1||d.appId!=='lumevia'||d.currency!=='BRL'||!/^\d{4}-\d{2}-\d{2}\.\d+$/.test(d.version)||!Array.isArray(d.products)||!Array.isArray(d.extras)||d.products.length>60||d.extras.length>60)fail();
 const revision=n(d.revision,1,100000000),ids=new Set<string>(),featured:string[]=[];
 const item=(p:any)=>{const id=str(p?.id,64);if(!/^[a-z0-9][a-z0-9-]*$/.test(id)||ids.has(id)||p.active!==true)fail();ids.add(id);return {id,name:str(p.name,90),price:n(p.priceInCents,1,100000000)}};
 const products:LumeviaProduct[]=d.products.map((p:any)=>{const x=item(p);if(p.type!=='service'||p.billing!=='quote'||p.interval!=='one_time'||typeof p.featured!=='boolean')fail();if(p.featured)featured.push(x.id);return {id:x.id,name:x.name,launchCents:x.price,scope:str(p.description,600),...(p.previousPriceInCents!==undefined?{previousLaunchCents:n(p.previousPriceInCents,x.price+1,100000000),...(p.previousScope!==undefined?{previousScope:str(p.previousScope,150)}:{})}:{})}});
 const extras:LumeviaExtra[]=d.extras.map((p:any)=>{const x=item(p);return {id:x.id,name:x.name,minCents:x.price,...(p.maxPriceInCents!==undefined?{maxCents:n(p.maxPriceInCents,x.price,100000000)}:{})}});
 const p=d.policy;if(!p||p.finalQuoteRequired!==true||typeof p.ownErrorsFree!=='boolean')fail();const depositPercent=n(p.depositPercent,0,100),approvalBalancePercent=n(p.approvalBalancePercent,0,100);if(depositPercent+approvalBalancePercent!==100)fail();
 return {version:d.version,revision,brand:'Lumévia Studio',currency:'BRL',status:'hub',products,extras,policy:{depositPercent,approvalBalancePercent,minorRevisionRounds:n(p.minorRevisionRounds,0,20),ownErrorsFree:p.ownErrorsFree,urgentSurchargePercent:n(p.urgentSurchargePercent,0,200),finalQuoteRequired:true,linkValidityByQuote:true,deliveryByQuote:true,publicFormats:featured}};
}
export class HubLumeviaPricingStore {
 constructor(private readonly fetchImpl:typeof fetch=fetch){}
 async initialize(){return this.readVerified()}
 async readVerified(){const res=await this.fetchImpl(HUB_CATALOG_URL,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});if(!res.ok)throw Error('LUMEVIA_HUB_CATALOG_UNAVAILABLE');const body=await res.text();if(body.length>150000)fail();return normalizeHubLumeviaCatalog(JSON.parse(body))}
}
