# MillionsNest Connect: guia de continuidade

Retrato de 17/12/2026. Leia [README](../README.md), [AGENTS](../AGENTS.md) e [estado operacional](CURRENT_STATUS.md). Use o histórico abaixo para não tratar números de versão e testes como prova de publicação.

## Produto e arquitetura
Connect é a caixa de entrada e a camada de comunicação e orquestração da MillionsNest. A UI React/Vite e a runtime Node/Express têm dois contextos distintos: demonstração, com mocks, e operação real. Não use dados ou sucesso do modo demo como prova de funcionamento no Inbox real. O Hub governa identidade, organização e permissão; o Tool Gateway e cada aplicativo revalidam escopo. Número de telefone não é identidade do Hub. O caminho de produção usa Cloud Run e Firebase Hosting; o domínio público canônico está no README.

## Evidência e prioridades
- [PR #463](https://github.com/prdanielcunha/millionsnest-connect/pull/463) registra a evolução do layout desktop. Preserve histórico legível, rolagem e controles essenciais sem competir com o conteúdo da conversa.
- [PR #526](https://github.com/prdanielcunha/millionsnest-connect/pull/526) adiciona tratamento de avisos não suportados do WhatsApp e ajusta o desktop. Na [tentativa de release 50164218313](https://github.com/prdanielcunha/millionsnest-connect/actions/runs/50164218313), a checagem de armazenamento privado e TTL precedeu e impediu o deploy. A execução não comprova publicação; confira uma tentativa posterior antes de avançar.
- [Issue #223](https://github.com/prdanielcunha/millionsnest-connect/issues/223): verifique recebimento na tela bloqueada de um iPhone físico. Teste do navegador não prova entrega do aviso.
- Preserve a origem em encaminhamentos (site, anúncio e aplicativo) e use a marca correspondente ao produto. Não faça o cliente repetir uma mensagem se o conteúdo já estiver disponível no Inbox. Não trate aviso de provedor como fala real do cliente.

## Retomar
Localize o provider, o Inbox e os handlers em [src](../src), e rode as verificações do [package.json](../package.json) para o fluxo afetado. Para entrada real, diferencie ingestão, armazenamento, identificação de origem, resposta/handoff e push; validar um passo não certifica os outros. Não contorne gates de release, não ative envios ou cobranças como efeito colateral, e não coloque payloads ou dados reais em fixtures, docs ou logs públicos.
