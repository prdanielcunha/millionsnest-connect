import assert from 'node:assert/strict';
import { renderFinancialReport, type FinancialReportProjection } from '../core/runtime/universalFinancialReport';
const scope={product:'nestbalance' as const,scopeRef:'synthetic-household',actorRef:'synthetic-actor'};
const base:FinancialReportProjection={scope,locale:'pt-BR',currency:'BRL',title:'Contas a pagar',scopeLabel:'Lar de teste',periodStart:'2026-12-01',periodEnd:'2026-12-31',generatedAt:'2026-12-15T12:00:00.000Z',basis:'fact',totalCents:269310,rows:[{label:'Energia',amountCents:24870,date:'2026-12-15'},{label:'Internet',amountCents:11990,date:'2026-12-15'}]};
const original=JSON.stringify(base);
const render=(p=base)=>{const r=renderFinancialReport(p,p.scope);if(r.kind!=='rendered')throw Error('Expected report');return r;};
const a=render();
assert.equal(a.dispatchAllowed,false);
assert.deepEqual(a,render());
assert.equal(JSON.stringify(base),original);
assert.match(a.svg,/R\$ 2\.693,10/);
assert.match(a.svg,/R\$ 248,70/);
assert.match(a.accessibleText,/R\$ 2\.693,10/);
assert.ok(!a.svg.includes(scope.scopeRef)&&!a.svg.includes(scope.actorRef));
assert.equal(renderFinancialReport(base,{...scope,scopeRef:'another'}).kind,'blocked');
assert.equal(renderFinancialReport(base,{...scope,actorRef:'another'}).kind,'blocked');
assert.equal(renderFinancialReport(base,{...scope,product:'nestfinance'}).kind,'blocked');
const injection=render({...base,rows:[{label:'<script>&"',amountCents:-1,date:'2026-12-15'}]});
assert.ok(!injection.svg.includes('<script>'));
assert.match(injection.svg,/&lt;script&gt;&amp;&quot;/);
assert.match(injection.svg,/−R\$ 0,01/);
assert.ok(render({...base,locale:'en',totalCents:Number.MAX_SAFE_INTEGER}).svg.includes('R$ 90,071,992,547,409.91'));
assert.ok(render({...base,locale:'es',basis:'projection'}).svg.includes('Proyección'));
assert.ok(render({...base,rows:[]}).accessibleText.includes('Nenhum item informado'));
for(const patch of [{totalCents:1.5},{totalCents:NaN},{periodEnd:'2026-02-30'},{periodStart:'2027-01-01'},{generatedAt:'2026-12-15'},{title:'a'.repeat(37)},{scopeLabel:'abc\u202E'},{rows:Array(13).fill(base.rows[0])},{rows:[{...base.rows[0],date:'2026-12-32'}]}]) {
  const bad={...base,...patch};
  assert.equal(renderFinancialReport(bad,scope).kind,'blocked');
}
console.log('Universal financial report: deterministic amounts, scope binding, escaping, locale and bounds passed.');
