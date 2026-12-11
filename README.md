# MillionsNest Connect

**Produção canônica:** `https://connect.millionsnest.com`  
**Firebase Hosting técnico:** `https://mn-connect-555464791734.web.app` — fallback/smoke, não é a URL pública canônica.

## Visão Geral
O **MillionsNest Connect** é a camada inteligente de comunicação, atendimento, relacionamento e orquestração segura dos aplicativos do ecossistema MillionsNest. Em **LIVE_MODE**, o produto já possui superfícies reais e tenant-safe para Connect Core/Assist, experiência adaptativa por papel, Radar/Cofre/Pessoas, workspaces comerciais, Canais, Automações, Operações/Auditoria e Inbox durável com lista/timeline reais. O caminho legado de **DEMO_MODE** continua existindo apenas para demonstração e desenvolvimento isolado; ele não é a fonte de verdade da operação ao vivo.

A runtime server-side real está publicada em produção e preserva Hub/RBAC/multi-tenant/Tool Gateway como autoridades. O WhatsApp Business oficial já possui adapter, webhook, ingestão, outbox e boundary de resposta humana implementados, porém a **ativação do provider em produção permanece fail-closed até a configuração externa da Meta/GitHub Actions ser concluída**.

## Estado atual
Consulte `docs/CURRENT_STATUS.md` para o estado certificado, módulos ativos, gates restantes e a continuidade operacional.

## Stack
* **Frontend:** React 19, Vite 6
* **Servidor Core:** Node.js + Express
* **Estilização:** Tailwind CSS 4
* **Linguagem:** TypeScript
* **Runtime de Testes:** Node.js (via `tsx`)
* **Principais Dependências:** `lucide-react`, `motion`, `@google/genai`, `express`

## Estrutura do Repositório
* `/src`: Código-fonte principal da aplicação.
  * `/src/components`: Componentes visuais genéricos de layout e interface.
  * `/src/core`: Lógica central, incluindo o `ToolGateway` demonstrativo e a runtime server-side do Connect Core.
  * `/src/core/runtime`: contratos e adapters reais da primeira vertical do Core (Hub, MusicScale, auditoria e boundary HTTP).
  * `/src/server`: composição do servidor Express do Core.
  * `/src/demo`: dados simulados e simuladores de backend (`DemoPolicySimulator`) para a UI em DEMO_MODE.
  * `/src/features`: módulos funcionais isolados por domínio (inbox, menu, tools, knowledge, etc).
  * `/src/tests`: testes unitários e de domínio isolados.
  * `/src/types`: definições de tipagem TypeScript canônicas do projeto.
* `/docs`: documentações suplementares.
* `server.ts`: entrypoint server-side da runtime real do Connect Core.

## Pré-requisitos
* Node.js 22 recomendado.
* npm, com `package-lock.json` versionado para instalações reproduzíveis.

## Instalação
```bash
npm ci
```

## Desenvolvimento
Frontend DEMO_MODE:
```bash
npm run dev
```

Runtime server-side do Connect Core:
```bash
npm run dev:core
```

## Build
Frontend:
```bash
npm run build
```

Servidor Core:
```bash
npm run build:core
```

Para executar o bundle server-side já gerado:
```bash
npm run start:core
```

## Lint
```bash
npm run lint
```

## Testes
O projeto possui scripts de testes individuais e independentes. Alguns dos principais:
* `npm run test:core-http` — primeira vertical real Hub → Connect Core → MusicScale e boundary HTTP.
* `npm run test:chartdelivery`
* `npm run test:inbox-domain`
* `npm run test:inbox-mobile`
* `npm run test:zerocost`
* `npm run test:gatewayzc`
* `npm run test:gatewaytenant`
* `npm run test:authority`
* `npm run test:menu-mobile`
* `npm run test:tools-mobile`

Consulte o `package.json` para todos os comandos disponíveis.

## Variáveis de Ambiente
Crie um arquivo `.env` referenciando `.env.example`. Nunca versione valores reais de secrets.

Variáveis existentes da aplicação:
* `GEMINI_API_KEY`: chave server-side para os fluxos que usam Gemini.
* `APP_URL`: URL base do serviço quando necessária.

Variáveis server-side da primeira runtime real do Connect Core:
* `MILLIONSNEST_HUB_ORIGIN`: origem canônica do MillionsNest Hub usada para `GET /api/ecosystem/connect/session-context`.
* `MUSICSCALE_ORIGIN`: origem canônica do MusicScale usada para a ferramenta read-only de próxima escala.
* `CONNECT_RELEASE_SHA`: SHA imutável da revisão publicada; é exposto no `/api/health` para provar qual build está realmente servindo.

Essas duas variáveis contêm **somente origins** (scheme + host), nunca credenciais. O Firebase Bearer do usuário é recebido transitoriamente por requisição e não deve ser persistido nem registrado em auditoria.

## Arquitetura Resumida, Autenticação e Integrações
A arquitetura é fundamentada em **Zero Trust Client**:
* O frontend não toma decisões finais de autorização.
* O `ToolGateway` existente continua sendo a superfície demonstrativa das ações do DEMO_MODE.
* A primeira runtime real do Core é server-side e não aceita UID, role ou capabilities vindos do navegador como autoridade.
* Para a vertical de próxima escala, o Connect consulta o contexto canônico do Hub usando o Bearer do usuário; depois o MusicScale revalida independentemente o mesmo Bearer, a organização e a capability canônica `scales.read` antes de ler dados.
* O Connect não recebe acesso direto ao Firestore do MusicScale e não duplica autenticação/RBAC do Hub.
* A auditoria inicial dessa runtime é estruturada e PII-safe; persistência durável de auditoria permanece uma etapa posterior.

### Endpoints server-side preparados
* `GET /api/health` — healthcheck da runtime do Connect Core.
* `POST /api/core/message` — boundary in-app autenticada da primeira vertical do Core.
* `GET /api/core/nestjourney/followup` — projeção mínima e autenticada de um primeiro contato pendente do NestJourney. O Hub revalida tenant, entitlement, capability, escopo, owner e consentimento antes de liberar nome/telefone para o Connect.

### NestJourney Resolve Loop V1

O Connect pode receber um deep link seguro `/journey-followup/:id` vindo do NestJourney pelo handoff canônico do Hub. O identificador na URL é opaco e não contém nome, telefone ou texto pastoral.

Nesta V1, o Connect:
* busca o contexto mínimo de forma server-authoritative no Hub;
* prepara um roteiro de primeiro contato baseado no playbook Raiz e Mesa;
* abre o composer do WhatsApp com o rascunho;
* não afirma que a mensagem foi enviada;
* não encerra a Care Promise;
* devolve o usuário ao NestJourney para registrar o outcome humano observado.

O provider oficial do WhatsApp já possui boundary server-side implementada. Enquanto a ativação externa da Meta não estiver concluída, abrir um draft manual continua não sendo evidência de entrega nem resolução; envio oficial só pode ser registrado após confirmação real do provider.

Os endpoints live do Connect Core já são servidos pela arquitetura de produção com Cloud Run/rewrite e gates de release. Novos providers e ações permanecem desativados por padrão até passarem pelos respectivos preflights, smoke tests e políticas de rollback.

## Documentação Adicional
Consulte:
* `docs/ARCHITECTURE.md`
* `docs/PRODUCT.md`
* `docs/SECURITY.md`
* `docs/TOOL_PROTOCOL.md`

## Web Push (P0 #223 — default off)

The Core can dispatch private Web Push after durable WhatsApp ingestion. Device APIs use Hub-authorized Inbox management and revalidate operator membership before dispatch. VAPID keys belong in Secret Manager, never the repository. Enable only after staging proves Firestore client denial, IAM and `expiresAt` TTL for `connectPushDevices`, `connectPushDeliveries` and `connectPushReadStates`: `CONNECT_WEB_PUSH_ENABLED` + `CONNECT_WEB_PUSH_TTL_CONFIRMED` + `CONNECT_WEB_PUSH_STORAGE_PRIVATE_CONFIRMED`. Configure `CONNECT_WEB_PUSH_PUBLIC_KEY`, `CONNECT_WEB_PUSH_PRIVATE_KEY`, `CONNECT_WEB_PUSH_SUBJECT`. See `docs/CONNECT_EXECUTION_HANDOFF.md` for physical-device gates and exact continuation. No physical push delivery or production activation is certified by these local tests.

## Single-number product routing (#224 — default off)

`CONNECT_PRODUCT_ROUTING_ENABLED`, `CONNECT_PRODUCT_ROUTING_STORAGE_PRIVATE_CONFIRMED` and `CONNECT_PRODUCT_ROUTING_TTL_CONFIRMED` gate the durable router after official inbound ingestion. MusicScale retains its real Hub/Tool Gateway path; NestFinance/NestJourney route to human support until official domain contracts exist. See `docs/CONNECT_PRODUCT_ROUTING_CONTRACT.md` for signed-origin consumer, storage and upstream gaps. Product hints never authorize identity or tenant access.

## Internal event worker (#225 — default off)

Organization-specific support profiles now have a server-owned revisioned configuration API and an explicit manager editor, initially disabled until published Rules privacy proof. See `docs/PRODUCT_AGENT_SETTINGS.md` for activation, immutable domain permissions, audit/idempotency and human fallback. This does not activate domain event automations or physical push delivery.

The internal worker queues real Inbox notification references independently of physical push activation, uses durable leases/idempotency and an atomic 100-job daily tenant quota, exposes a Hub-authorized audit API, and accepts signed official-app operator-alert events with distinct signing keys. Without push, actionable alerts are retained for human review; no device delivery is claimed. It does not dispatch commercial WhatsApp or claim domain/member automations are live. A production read-only proof verifies existing private storage/TTL before a separate activation. Recovery scheduling and upstream app publishers remain pending. See `docs/CONNECT_INTERNAL_AUTOMATION_CONTRACT.md`.


### Existing Meta profile read-only proof

Shared storage privacy uses the single reviewed `config/connect-shared-privacy-proof.json` manifest. The protected `connect-shared-privacy-proof.yml` reads actual published Rules and existing ACTIVE TTL after reviewed metadata updates; it never publishes Rules or changes configuration. Exact-byte drift remains blocked. See [the current review](docs/CONNECT_SHARED_RULES_REVIEW_20261018.md).

The production-only diagnostic described in [CONNECT_META_READONLY_PROVIDER_PROOF.md](docs/CONNECT_META_READONLY_PROVIDER_PROOF.md) inspects the existing default Meta profile with GET-only metadata calls. It never sends or enables anything; BLOCKED/PARTIAL is an external gate, not an operational success claim.

### Humanized WhatsApp templates and owner-account proof

The [reviewed template catalog](docs/CONNECT_WHATSAPP_TEMPLATE_CATALOG.md) contains 27 PT-BR/English/Spanish metadata variants for nine app-specific situations, with explicit consent/authority gates and all delivery disabled. A separate production workflow can submit absent exact models to Meta for review; this does not approve or send them. The [owner-account diagnostic](docs/CONNECT_META_READONLY_PROVIDER_PROOF.md) verifies the supplied account/phone association and canonical organization mapping without changing customer access or history.

The separately reviewed `meta-hub-support-template-review.yml` correction is limited to our exact rejected Hub pt_BR model and its two absent locales. It submits clearer requested-support copy under the same existing name for Meta review, preserving Utility intent and all delivery/cost gates. Approved, pending or unknown definitions are never modified. Its workflow shares the submission lock and stops on ambiguous provider acceptance; see the catalog document for evidence and scope.

### Official public support intake

`GET /api/core/support/contact` prepares a manual official WhatsApp draft with product/source/subject labels, without login or automatic sends. Signed inbound messages are classified in the existing private human Inbox queue. See [the contract and release order](docs/OFFICIAL_SUPPORT_INTAKE_20261023.md).

### Consultas do MusicScale pelo WhatsApp

“Responder à escala” permite escolher uma resposta de presença. O Connect mostra
a escala e pede confirmação antes de usar o comando de resposta pessoal do
MusicScale. A permissão, as atribuições e o prazo de cinco minutos seguem as
regras do aplicativo. A organização precisa ter `musicscale.scaleResponsesV1`
ativo.

“Escalas passadas” lista as seis escalas anteriores mais recentes da organização
vinculada. Uma data na pergunta filtra o histórico. A escolha por número abre o
fluxo de cópia, que pergunta data, horário e se deve copiar a equipe. A confirmação
cria um rascunho e entrega o link de revisão. O MusicScale revalida as permissões
de liderança a cada consulta e gravação. Reentregas do mesmo evento usam a mesma
chave de idempotência. O fluxo usa a janela de atendimento existente do WhatsApp.
Publique primeiro a versão da API MusicScale que fornece os endpoints
`next-schedule/history` e `next-schedule/clone-draft`.


O Assist entende consultas pessoais à próxima escala, por dia ou por data. Um
pedido aberto como “qual é a escala?” oferece três respostas por número. O mesmo
fluxo consulta repertório, tom e presença. Para cifras e letras cadastradas,
envia um link autenticado para a escala no MusicScale. A leitura por data exige
que o MusicScale suporte e confirme o cabeçalho `X-Connect-Schedule-Scope`.

Quando o roteamento de produtos está ativo com armazenamento privado e TTL
verificados, o Assist confirma qual consulta entendeu antes de acessar os dados.
Um “sim” libera a consulta pendente. Um “não” ou uma frase ambígua oferece opções
numeradas. O estado expira em 15 minutos e é gravado no armazenamento privado
existente do roteador, com idempotência por evento de WhatsApp.

A transcrição local opcional usa o download oficial da Meta e requer uma conta
vinculada. Ela aceita áudios de voz Ogg de até 30 segundos e processa um por vez
por instância. O texto interpretado passa pela mesma confirmação e as respostas
continuam em texto. Ative somente em uma instância com FFmpeg, `whisper-cli` e
modelo multilíngue disponíveis pelos caminhos absolutos em `.env.example`.
Nenhum provedor de transcrição pago é chamado. O áudio temporário é removido
e a transcrição bruta não é copiada ao Inbox. A imagem de produção padrão
ainda precisa ser provisionada com esses recursos para ativação, respeitando a
franquia de processamento já disponível.

No primeiro atendimento de dados privados, a pessoa confirma sua conta e escolhe
a organização no fluxo existente de vinculação. “Trocar igreja” abre o mesmo
fluxo. O Hub autoriza cada consulta, o MusicScale revalida o acesso e o primeiro
nome do perfil canônico só é usado após uma consulta autorizada. A posse do
WhatsApp e um nome ou e-mail digitado no chat não concedem associação.

O Assist usa interpretação local e reserva no Firestore, de forma atômica com a
idempotência de envio, até 900 tentativas em 32 dias de calendário UTC para cada
número na sua conexão. O limite conservador deixa espaço na franquia da Meta e
abrange textos do roteador e da vinculação. Atendimento humano e outros
remetentes no mesmo número têm consumo próprio. Para manter custo zero no
número, a conta de mensagens deve permanecer sem forma de pagamento, ou com
bloqueio de cobrança verificado no Billing Hub.

### Imagem opcional para mensagens de voz

A imagem de voz usa `Dockerfile.voice` e recebe em `CONNECT_BASE_IMAGE` o digest
imutável da versão do Connect já validada. A imagem inclui FFmpeg, Whisper CPU
e o modelo multilíngue quantizado com checksum verificado. A configuração
`CONNECT_WHATSAPP_LOCAL_AUDIO_ENABLED=true` é separada da construção da imagem,
para que aprovação da publicação por texto não habilite processamento de áudio.

A transcrição admite até 60 áudios por número comercial em 32 dias, incluindo
falhas de processamento, com reserva idempotente antes do download. O limite
mantém o consumo adicional previsível. A conta Cloud precisa ter margem para a
imagem e processamento dentro da franquia antes do piloto no Cloud Run.

## Autoridade comercial MillionsNest — leitura obrigatória

Antes de modificar preços, produtos, serviços, planos, promoções, vitrine, orçamento, checkout ou atendimento comercial, leia a [norma comercial permanente do Hub](https://github.com/prdanielcunha/millionsnest/blob/main/docs/ECOSYSTEM_COMMERCIAL_CATALOG_STANDARD.md). O Connect é consumidor, nunca autoridade comercial. Para Lumévia, use `GET https://www.millionsnest.com/api/v1/public/commercial/catalogs/lumevia` via `src/core/routing/hubLumeviaPricingStore.ts`. Alterar valores exclusivamente no painel do Hub. Não editar o JSON histórico, textos/respostas manuais ou `lumeviaPricing.ts` para mudar preços vigentes. Preserve menus dinâmicos, paginação e revisão; falha da API encaminha à equipe sem preço antigo. Ver [docs/LUMEVIA_PRICING_STORAGE.md](docs/LUMEVIA_PRICING_STORAGE.md). Outros apps devem consultar a autoridade comercial apropriada do Hub; não afirmar integração ainda não certificada.

Não crie tabelas comerciais paralelas. Preserve contratos existentes, regras de segurança e release deste repositório; valide a fonte vigente e a paridade dos canais. Esta diretriz não autoriza novas cobranças ou mudanças de infraestrutura.
