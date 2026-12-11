import assert from 'node:assert/strict';
import {HubLumeviaPricingStore,normalizeHubLumeviaCatalog} from '../core/routing/hubLumeviaPricingStore';
import {lumeviaInteractiveAction,lumeviaInteractiveReply,storedLumeviaMenu} from '../core/routing/lumeviaInteractive';
export async function testHubPricing(){
const fixture={schemaVersion:1,appId:'lumevia',currency:'BRL',version:'2026-12-11.2',revision:2,products:Array.from({length:9},(_,i)=>({id:'novo-'+i,name:'Novo serviço '+i,description:'Escopo novo',priceInCents:6990+i*100,active:true,featured:i===0,type:'service',billing:'quote',interval:'one_time'})),extras:[],policy:{depositPercent:50,approvalBalancePercent:50,minorRevisionRounds:1,ownErrorsFree:true,urgentSurchargePercent:30,finalQuoteRequired:true}};
const store=new HubLumeviaPricingStore(async()=>Response.json(fixture));const c=await store.readVerified();assert.equal(c.products[0].launchCents,6990);assert.throws(()=>normalizeHubLumeviaCatalog({...fixture,products:[{...fixture.products[0],active:false}]}));
const context={product:'lumevia',source:'whatsapp',topic:'sales'} as const;
const menu=lumeviaInteractiveReply({text:'preços',context,choice:'prices',stale:false,newQuote:false,catalog:c}).interactive!;
assert.equal(menu.menuId,'formats-r2-p0');assert.ok(menu.rows.some(r=>r.id.endsWith(':format-novo-0')));assert.ok(menu.rows.length<=10);
const active=storedLumeviaMenu('lum-menu:'+menu.menuId)!;const action=lumeviaInteractiveAction(active,'1',false,c);assert.equal(action,'format-novo-0');assert.equal(lumeviaInteractiveAction(active,'1',false,{...c,revision:3}),undefined);
const detail=lumeviaInteractiveReply({text:'1',context,choice:'prices',action,active,stale:false,newQuote:false,catalog:c});assert.match(detail.text,/R\$ 69,90/);
const next=lumeviaInteractiveAction(active,menu.rows.find(r=>r.id.endsWith(':formats-next'))!.id,true,c);const second=lumeviaInteractiveReply({text:'mais',context,choice:'prices',action:next,active,stale:false,newQuote:false,catalog:c}).interactive!;assert.equal(second.menuId,'formats-r2-p1');assert.ok(second.rows.some(r=>r.id.endsWith(':format-novo-8')));
await assert.rejects(new HubLumeviaPricingStore(async()=>new Response('unavailable',{status:503})).readVerified());
}
