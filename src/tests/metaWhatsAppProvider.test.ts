import {
  MetaWhatsAppProvider,
} from '../core/channels/metaWhatsAppProvider';

let total = 0;
let passed = 0;
function equal(actual: unknown, expected: unknown, message: string) {
  total++;
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
  passed++;
}
function throws(fn: () => unknown, code: string, message: string) {
  total++;
  try {
    fn();
  } catch (error) {
    if (error instanceof Error && error.message === code) {
      passed++;
      return;
    }
    throw error;
  }
  throw new Error(`${message}: expected ${code}`);
}

console.log('--- Running Meta WhatsApp Provider Tests ---');

{
  let capturedUrl = '';
  let capturedAuthorization = '';
  let capturedBody: any = null;
  const provider = new MetaWhatsAppProvider({
    accessToken: 'server-secret-access-token',
    graphApiVersion: 'v99.0',
    fetchImpl: (async (input: any, init?: any) => {
      capturedUrl = String(input);
      capturedAuthorization = String(init?.headers?.Authorization || '');
      capturedBody = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify({
        messaging_product: 'whatsapp',
        messages: [{ id: 'wamid.provider.1' }],
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch,
  });

  const result = await provider.sendText({
    phoneNumberId: '123456789',
    recipientPhone: '+55 (43) 99999-9999',
    text: 'Resposta humana',
  });

  equal(result.providerMessageId, 'wamid.provider.1', 'provider returns Meta message id');
  equal(capturedUrl, 'https://graph.facebook.com/v99.0/123456789/messages', 'provider uses official Graph endpoint');
  equal(capturedAuthorization, 'Bearer server-secret-access-token', 'access token stays in server authorization header');
  equal(capturedBody.messaging_product, 'whatsapp', 'official WhatsApp product is explicit');
  equal(capturedBody.to, '5543999999999', 'recipient is normalized before provider dispatch');
  equal(capturedBody.text.body, 'Resposta humana', 'text body is sent only in provider request');
  await provider.sendText({phoneNumberId:'123456789',recipientPhone:'5543999999999',text:'Resposta',replyToProviderId:'wamid.original=='});
  equal(capturedBody.context.message_id,'wamid.original==','official native reply context');
  await provider.sendReaction({phoneNumberId:'123456789',recipientPhone:'5543999999999',targetProviderId:'wamid.original==',emoji:'❤️'});
  equal(capturedBody.type,'reaction','official reaction payload');
  equal(capturedBody.reaction.message_id,'wamid.original==','reaction references original provider message');

  const interactive = { menuId: 'home', body: 'Como podemos ajudar?', listButton: 'Ver opções',
    rows: [{ id: 'lum:home:prices', title: 'Preços e formatos' }] };
  await provider.sendText({ phoneNumberId: '123456789', recipientPhone: '5543999999999', text: 'Fallback', interactive });
  equal(capturedBody.type, 'interactive', 'native list is delivered without a template');
  equal(capturedBody.interactive.action.sections[0].rows[0].id, 'lum:home:prices', 'list retains stable action ID');
  equal('text' in capturedBody, false, 'fallback text is never sent with a native list');
  await provider.sendText({ phoneNumberId: '123456789', recipientPhone: '5543999999999', text: 'Fallback',
    interactive: { ...interactive, listButton: undefined } });
  equal(capturedBody.interactive.action.buttons[0].reply.id, 'lum:home:prices', 'reply button preserves the action ID');
}

{
  throws(
    () => new MetaWhatsAppProvider({
      accessToken: 'secret',
      graphApiVersion: 'latest',
    }),
    'WHATSAPP_GRAPH_VERSION_INVALID',
    'volatile Graph version must be explicit at activation time',
  );
}

{
  let outgoing:any=null;
  const provider=new MetaWhatsAppProvider({
    accessToken:'test-only-token',graphApiVersion:'v23.0',
    fetchImpl:async(_url,init)=>{
      outgoing=JSON.parse(String(init?.body||'{}'));
      return new Response(JSON.stringify({messages:[{id:'wamid.template.1'}]}),{status:200});
    },
  });
  const result=await provider.sendApprovedTemplate({
    phoneNumberId:'123456789',recipientPhone:'5543999991234',
    templateName:'welcome_first_contact',language:'pt_BR',
  });
  equal(result.providerMessageId,'wamid.template.1','official Meta accepted template ID');
  equal(outgoing.type,'template','first-contact initiates approved template, never arbitrary free text');
  equal(outgoing.template.name,'welcome_first_contact','approved template name in body');
  equal(outgoing.template.language.code,'pt_BR','approved language supplied');
  equal('text' in outgoing,false,'no ad hoc free-form text in proactive template send');
}


{
  for (const [isOnApp,platform,expected] of [[true,'CLOUD_API','active'],[false,'CLOUD_API','not_active'],[undefined,'CLOUD_API','unknown']] as const) {
    const provider=new MetaWhatsAppProvider({accessToken:'test-only-token',graphApiVersion:'v27.0',fetchImpl:async(input,init)=>{
      const url=new URL(String(input));
      equal(init?.method,'GET','Coexistence status never mutates the Meta registration');
      equal(url.searchParams.get('fields'),'is_on_biz_app,platform_type','only documented status fields requested');
      return new Response(JSON.stringify({id:'123456789',is_on_biz_app:isOnApp,platform_type:platform}),{status:200});
    }});
    equal(await provider.getCoexistenceStatus('123456789'),expected,'status distinguishes active and unknown, not eligibility');
  }
}

console.log(`✅ Passed ${passed} / ${total} tests.`);
