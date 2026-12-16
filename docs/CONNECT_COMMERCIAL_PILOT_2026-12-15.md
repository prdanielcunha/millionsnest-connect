# Connect — integração comercial proposta v1.1
Data: 15/12/2026. Status: proposta de homologação, não catálogo vigente ou funcionalidade certificada.

[Proposta mestre versionada no Hub](https://github.com/prdanielcunha/millionsnest/blob/a36348c921856ec8a6f35b2c730bab9aad600a06/docs/CONNECT_COMMERCIAL_PILOT_2026-12-15.md) — única referência de preços/franquias candidatas, hipóteses, simulação de custo, critérios de aceite e fontes. Ler também a [norma comercial](https://github.com/prdanielcunha/millionsnest/blob/main/docs/ECOSYSTEM_COMMERCIAL_CATALOG_STANDARD.md). Não reproduzir catálogo em código; em conflito com runtime/contrato preservar vigente e reconciliar no Hub.

## Responsabilidade deste repositório
Connect Core: integrar leitura do catálogo/cotação e wallet do Hub; nunca duplicar preços ou ledger. Medir por categoria Meta, app, titular, ator, tipo de mensagem, modalidade, tentativa/entrega, mídia, relatório e custo real; shadow mode e flags desligadas até gates. Notificações push sem quota WA, WhatsApp opt-in e contabilizado. Start elegível uma vez por titular, Mini somente contrato consolidado. Mostrar recomendações contextuais, saldo, alertas, alternativa in-app, recargas e handoff; não cobrar falhas/duplicatas. Preservar outbox, assinatura, autorização e revalidação; relatório determinístico e limites de mídia; testar retries, concorrência, isolamento, políticas de custo, cancelamento e mudança de assunto. Tarifação especial Meta IA pendente: bloquear ativação paga até confirmação.

## Entrega
- Manter Hub autoridade de catálogo, cotação, contratos, saldo/reserva/consumo, checkout e pagamentos; domínio continua fonte dos dados e da autorização. Componente Meu Connect reutilizado, mobile-first e PT/EN/ES; erros/falhas explícitos e acessíveis.
- Oferta contextual, Start inicial único, quatro tamanhos, combinação de recargas, mesma carteira apenas quando titular/contrato compatíveis. Manter preço-base e funcionalidades já contratadas. Não inventar preço/saldo nem ativar cobrança, provider, WhatsApp novo ou produção por este documento.
- Piloto 30 dias com orçamento aprovado, telemetria agregada e medição por modalidade; gates de margem, classificação Meta, fiscal, E2E, segurança e aprovação explícita antes de release comercial. Flags desligadas; testes e evidência antes de promoção.
