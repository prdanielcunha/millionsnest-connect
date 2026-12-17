import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='http://127.0.0.1:4175';
for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await engine.launch({headless:true});
 try{
  // Isolated synthetic attachment regression in the real Inbox UI.
  {
   const page=await browser.newPage({viewport:{width:390,height:740},isMobile:true,hasTouch:true});
   await page.route('**/*',route=>{const url=route.request().url();return (url.startsWith(origin+'/')&&!url.includes('/api/'))||url.startsWith('blob:'+origin+'/')?route.continue():route.abort();});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+'/browser-tests/chat-history.html?attachments=1');
   await page.getByRole('button',{name:/Contato de teste/}).first().click();
   const timeline=page.locator('[data-inbox-scroll="timeline"]');
   await timeline.getByText('Foto de teste',{exact:true}).last().waitFor();
   await timeline.getByText('Foto de teste',{exact:true}).last().scrollIntoViewIfNeeded();
   const imageLoad=timeline.getByRole('button',{name:'foto-fixture.png',exact:true});
   if(await imageLoad.isVisible()&&await imageLoad.isEnabled())await imageLoad.click();
   const imageButton=timeline.getByRole('button',{name:'Visualizar na conversa: foto-fixture.png',exact:true});
   try{await imageButton.waitFor({timeout:10000});}catch(error){console.error(name,'attachment diagnostic',await timeline.innerText(),await timeline.locator('img').evaluateAll(nodes=>nodes.map(img=>({src:img.getAttribute('src')?.slice(0,20),complete:img.complete,width:img.naturalWidth}))),errors);throw error;}
   await imageButton.locator('img').evaluate(img=>img.decode());
   await imageButton.click();
   const image=page.getByRole('dialog',{name:'Visualizar na conversa: foto-fixture.png'});
   await image.waitFor();
   assert.equal(await image.getByRole('img').count(),1);
   assert.equal(await image.getByRole('link',{name:'Salvar arquivo'}).getAttribute('download'),'foto-fixture.png');
   await image.getByRole('button',{name:'Fechar visualização'}).click();
   await image.waitFor({state:'detached'});
   await timeline.getByRole('button',{name:'documento-fixture.pdf',exact:true}).click();
   await timeline.getByText('documento-fixture.pdf',{exact:true}).waitFor();
   await timeline.getByRole('button',{name:'Visualizar na conversa',exact:true}).last().click();
   const pdf=page.getByRole('dialog',{name:'Visualizar na conversa: documento-fixture.pdf'});
   await pdf.waitFor();
   assert.equal(await pdf.locator('iframe').getAttribute('sandbox'),'');
   assert.equal(await pdf.getByRole('link',{name:'Salvar arquivo'}).getAttribute('download'),'documento-fixture.pdf');
   await page.keyboard.press('Escape');
   await pdf.waitFor({state:'detached'});
   assert.equal(browser.contexts().flatMap(c=>c.pages()).length,1,'no new tab for previews');
   assert.deepEqual(errors,[]);
   await page.close();
  }
  for(const [width,height] of [[320,568],[390,740],[430,812]]){
   const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')&&!route.request().url().includes('/api/')?route.continue():route.abort());
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+'/browser-tests/chat-history.html');
   await page.getByRole('button',{name:/Contato de teste/}).first().click();
   const timeline=page.locator('[data-inbox-scroll="timeline"]');
   await timeline.getByText(/Mensagem de teste 40 ·/).waitFor();
   const geometry=await page.evaluate(()=>{const t=document.querySelector('[data-inbox-scroll="timeline"]'),c=document.querySelector('.connect-active-chat');return {history:t.clientHeight,chat:c.clientHeight,scroll:t.scrollHeight,header:getComputedStyle(document.querySelector('.connect-mobile-header')).display,dock:getComputedStyle(document.querySelector('.connect-native-dock')).display}});
   console.log(name,width,height,geometry);
   assert.equal(geometry.header,'none');assert.equal(geometry.dock,'none');
   assert.ok(geometry.history>=height*.60,'history must occupy >=60% of viewport');
   assert.ok(geometry.scroll>geometry.history,'history is scrollable');
   await timeline.evaluate(el=>el.scrollTop=0);
   await page.getByRole('button',{name:'Mais recentes',exact:true}).waitFor();
   await page.getByRole('button',{name:'Mais recentes',exact:true}).click();
   assert.ok(await timeline.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight)<65);
   await timeline.evaluate(el=>el.scrollTop=0);
   const older=timeline.getByRole('button',{name:/mensagens anteriores/i});
   await older.click();await timeline.getByText(/Mensagem de teste -2 ·/).waitFor();
   await timeline.evaluate(el=>el.scrollTop=0);
   assert.ok(await timeline.evaluate(el=>el.scrollTop)<5);
   await page.getByRole('button',{name:'Ferramentas do atendimento',exact:true}).click();
   assert.ok(await page.getByRole('button',{name:'Ferramentas do atendimento',exact:true}).getByText('Ferramentas',{exact:true}).isVisible());
   const sheet=page.getByRole('dialog',{name:'Ferramentas do atendimento'});
   await sheet.waitFor();await sheet.getByText('Guia de atendimento Lumévia').waitFor();
   await sheet.getByRole('button',{name:/Fechar/}).first().click();
   assert.ok(await timeline.evaluate(el=>el.clientHeight)>=height*.60);
   const format=page.getByRole('button',{name:'Formatar texto',exact:true});
   assert.ok(await format.getByText('Texto',{exact:true}).isVisible());
   await format.click();
   await page.getByRole('button',{name:'Negrito',exact:true}).waitFor();
   await format.click();
   await page.setViewportSize({width,height:380});
   assert.ok(await timeline.evaluate(el=>el.clientHeight)>=140,'short keyboard-sized viewport keeps useful history');
   await page.getByRole('button',{name:/Voltar.*conversas/i}).click();
   assert.ok(await page.locator('.connect-mobile-header').isVisible());
   assert.ok(await page.locator('.connect-native-dock').isVisible());
   await page.setViewportSize({width,height});
   await page.locator('.connect-mobile-header button[aria-controls="mobile-navigation-drawer"]').click();
   const drawer=page.locator('#mobile-navigation-drawer');
   await drawer.getByText('Acesso rápido',{exact:true}).waitFor();
   assert.ok(await drawer.locator('.connect-drawer-shortcut').count()>=2);
   await drawer.getByRole('searchbox').fill('Conversas');
   assert.equal(await drawer.locator('.connect-drawer-shortcut').count(),0);
   await drawer.getByRole('button',{name:'Conversas',exact:true}).waitFor();
   await drawer.getByRole('button',{name:'Conversas',exact:true}).click();
   await drawer.waitFor({state:'detached'});
   assert.deepEqual(errors,[]);
   await page.close();
  }
  for(const [width,height] of [[1024,640],[1280,600],[1353,580],[1440,900],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height}});
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')&&!route.request().url().includes('/api/')?route.continue():route.abort());
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+'/browser-tests/chat-history.html');
   await page.getByRole('button',{name:/Contato de teste/}).first().click();
   const timeline=page.locator('[data-inbox-scroll="timeline"]');
   await timeline.getByText(/Mensagem de teste 40 ·/).waitFor();
   const geometry=await page.evaluate(()=>{const t=document.querySelector('[data-inbox-scroll="timeline"]'),chat=document.querySelector('.connect-active-chat'),message=document.querySelector('.connect-chat-message-text');return {history:t.clientHeight,width:chat.clientWidth,timelineWidth:t.clientWidth,font:parseFloat(getComputedStyle(message).fontSize),documentWidth:document.documentElement.scrollWidth,documentHeight:document.documentElement.scrollHeight}});
   console.log('desktop',name,width,height,geometry);
   assert.ok(geometry.history>=height*.40,'desktop history must occupy at least 40% of viewport');
   assert.ok(geometry.width>=500,'conversation needs a useful reading width');
   assert.ok(geometry.font>=16,'desktop message text must be legible');
   assert.ok(geometry.documentWidth<=width+1,'no horizontal page overflow');
   assert.ok(geometry.documentHeight<=height+1,'no document scrolling that hides the application header');
   const headerFits=await page.locator('.connect-chat-header-row').evaluate(row=>{
    const boundary=row.getBoundingClientRect();
    return [...row.querySelectorAll('button')].filter(b=>b.getClientRects().length).every(b=>{const r=b.getBoundingClientRect();return r.left>=boundary.left-1&&r.right<=boundary.right+1});
   });
   assert.ok(headerFits,'all desktop header actions are inside the conversation pane');
   const context=page.getByRole('dialog',{name:'Contexto da conversa'});
   assert.equal(await context.count(),0);
   await page.locator('.connect-chat-context-trigger').click();
   await context.waitFor();
   await context.getByRole('button',{name:'Fechar',exact:true}).last().click();
   await context.waitFor({state:'detached'});
   // Compare the same elements before and after closing the panel: WebKit's
   // native scrollbar can make the timeline narrower than its chat container.
   assert.equal(await page.locator('.connect-active-chat').evaluate(e=>e.clientWidth),geometry.width);
   assert.equal(await timeline.evaluate(e=>e.clientWidth),geometry.timelineWidth);
   await page.getByRole('button',{name:'Recolher menu',exact:true}).click();
   assert.ok(await timeline.evaluate(e=>e.clientWidth)>geometry.timelineWidth+100);
   await page.getByRole('button',{name:'Expandir menu',exact:true}).click();
   assert.deepEqual(errors,[]);
   await page.close();
  }
  {
   const page=await browser.newPage({viewport:{width:1280,height:720}});
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')&&!route.request().url().includes('/api/')?route.continue():route.abort());
   await page.goto(origin+'/browser-tests/chat-history.html?unsupported=1');
   await page.getByRole('button',{name:/Contato de teste/}).first().click();
   const timeline=page.locator('[data-inbox-scroll="timeline"]');
   await timeline.getByText('Conteúdo não recebido do WhatsApp',{exact:true}).waitFor();
   const draft=timeline.getByRole('button',{name:'Preparar pedido de reenvio',exact:true});
   await draft.click();
   assert.match(await page.locator('.connect-chat-composer textarea').inputValue(),/Equipe Lumévia Studio/);
   assert.match(await page.locator('.connect-chat-composer textarea').inputValue(),/Pode reenviar/);
   await page.close();
  }
 }finally{await browser.close()}
}
