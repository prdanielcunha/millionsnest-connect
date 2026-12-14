import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='http://127.0.0.1:4175';
for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await engine.launch({headless:true});
 try{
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

  for(const [width,height] of [[1024,640],[1353,580],[1440,900],[1920,1080]]){
   const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')&&!route.request().url().includes('/api/')?route.continue():route.abort());
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+'/browser-tests/chat-history.html');
   await page.getByRole('button',{name:/Contato de teste/}).first().click();
   const timeline=page.locator('[data-inbox-scroll="timeline"]');
   await timeline.getByText(/Mensagem de teste 40 ·/).waitFor();
   const dimensions=()=>page.evaluate(()=>{const el=document.querySelector('[data-inbox-scroll="timeline"]'),shell=document.querySelector('[data-inbox=true]'),sidebar=document.querySelector('.connect-desktop-sidebar'),chat=document.querySelector('.connect-active-chat');return {history:el.clientHeight,chatWidth:chat.clientWidth,sidebarWidth:sidebar.clientWidth,top:sidebar.getBoundingClientRect().top,scroll:shell.scrollHeight,viewport:innerHeight,font:parseFloat(getComputedStyle(document.querySelector('.connect-message-content')).fontSize),context:document.querySelectorAll('.connect-context-panel').length}});
   const initial=await dimensions();console.log('desktop',name,width,height,initial);
   assert.equal(initial.context,0,'context must not occupy a fixed column');
   assert.ok(initial.history>=height*.45,'desktop history must remain the main region');
   assert.ok(initial.font>=16,'message font is at least 16px');
   assert.ok(initial.top>=-1,'sidebar brand is not clipped');
   assert.ok(initial.scroll<=height+2,'outer workspace cannot scroll off screen');
   await page.getByRole('button',{name:'Recolher menu',exact:true}).click();
   const compact=await dimensions();
   assert.ok(compact.chatWidth>initial.chatWidth+50,'collapsing sidebar frees message space');
   await page.getByRole('button',{name:'Expandir menu',exact:true}).click();
   await page.locator('.connect-chat-context-trigger').click();
   const drawer=page.locator('.connect-context-overlay');
   await drawer.waitFor();
   assert.equal((await dimensions()).chatWidth,initial.chatWidth,'context overlay cannot shrink conversation');
   await drawer.locator('.connect-context-panel').getByRole('button',{name:'Fechar',exact:true}).click();
   await drawer.waitFor({state:'detached'});
   await timeline.evaluate(el=>el.scrollTop=0);
   await timeline.getByRole('button',{name:/mensagens anteriores/i}).click();
   await timeline.getByText(/Mensagem de teste -2 ·/).waitFor();
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
}
