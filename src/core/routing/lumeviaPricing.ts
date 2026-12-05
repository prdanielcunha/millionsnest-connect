// Release catalog; exact equality with the versioned source is tested.
export const LUMEVIA_CATALOG = {
  "version": "2026-12-05.1",
  "brand": "Lumévia Studio",
  "currency": "BRL",
  "status": "referencia_de_lancamento_a_validar",
  "firstOrdersTarget": 10,
  "products": [
    {
      "id": "digital",
      "name": "Digital",
      "launchCents": 3990,
      "regularCents": 4990,
      "scope": "Arte personalizada e botões; sem filme ou revelação."
    },
    {
      "id": "magic",
      "name": "Magic",
      "launchCents": 7990,
      "regularCents": 9990,
      "scope": "Arte, efeito de revelação disponível, música e menu; sem filme."
    },
    {
      "id": "cinema",
      "name": "Cinema",
      "launchCents": 11990,
      "regularCents": 14990,
      "scope": "Modelo adaptado, até 30 s, falas, trilha, edição e MP4."
    },
    {
      "id": "cinema-experience",
      "name": "Cinema Experience",
      "launchCents": 17990,
      "regularCents": 21990,
      "scope": "Modelo adaptado, até 40 s, transição, efeito, link e menu conforme escopo."
    },
    {
      "id": "signature",
      "name": "Signature",
      "launchCents": 24990,
      "regularCents": 29990,
      "scope": "Roteiro, personagens, cenários e falas do zero; MP4; orçamento conforme complexidade."
    },
    {
      "id": "signature-experience",
      "name": "Signature Experience",
      "launchCents": 34990,
      "regularCents": 44990,
      "scope": "Filme original, interação sob medida, link, menu e minivídeo; orçamento conforme complexidade."
    }
  ],
  "extras": [
    {
      "name": "Cena adicional",
      "minCents": 3990
    },
    {
      "name": "Mascote personalizado",
      "minCents": 4990
    },
    {
      "name": "Save the date animado",
      "minCents": 2990
    },
    {
      "name": "Lembrete animado",
      "minCents": 1990
    },
    {
      "name": "Vídeo de agradecimento",
      "minCents": 4990
    },
    {
      "name": "Abertura para telão",
      "minCents": 9990,
      "maxCents": 24990
    },
    {
      "name": "Retrospectiva",
      "minCents": 9990,
      "maxCents": 29990
    },
    {
      "name": "Identidade visual",
      "minCents": 14990,
      "maxCents": 29990
    },
    {
      "name": "Experiência digital completa",
      "minCents": 39990,
      "maxCents": 69990
    },
    {
      "name": "Ajuste adicional após aprovação",
      "minCents": 1990
    },
    {
      "name": "Novo efeito exclusivo",
      "minCents": 9990
    }
  ],
  "policy": {
    "depositPercent": 50,
    "approvalBalancePercent": 50,
    "minorRevisionRounds": 2,
    "ownErrorsFree": true,
    "urgentSurchargePercent": 30,
    "finalQuoteRequired": true,
    "linkValidityByQuote": true,
    "deliveryByQuote": true,
    "publicFormats": [
      "cinema",
      "cinema-experience"
    ]
  }
} as const;
export const LUMEVIA_REFERENCE = "# Lumévia Studio — referência comercial 2026-12-05.1\n\nDossiê Mestre 2027 (pp.15–18), Especificação Vitrine v2 (p.8) e conversa de 05/12/2026. Valores iniciais propostos, sujeitos a confirmação de escopo, disponibilidade e margem. Medir três pilotos e revisar após dez encomendas. Catálogo versionado em config/lumevia-pricing.v1.json, espelhado nos dois projetos.\n\n| Produto | Lançamento | Regular sugerido | Escopo |\n|---|---:|---:|---|\n| Digital | R$ 39,90 | R$ 49,90 | Arte personalizada e botões; sem filme ou revelação. |\n| Magic | R$ 79,90 | R$ 99,90 | Arte, efeito de revelação disponível, música e menu; sem filme. |\n| Cinema | R$ 119,90 | R$ 149,90 | Modelo adaptado, até 30 s, falas, trilha, edição e MP4. |\n| Cinema Experience | R$ 179,90 | R$ 219,90 | Modelo adaptado, até 40 s, transição, efeito, link e menu conforme escopo. |\n| Signature | R$ 249,90 | A partir de R$ 299,90 | Roteiro, personagens, cenários e falas do zero; MP4; orçamento conforme complexidade. |\n| Signature Experience | R$ 349,90 | A partir de R$ 449,90 | Filme original, interação sob medida, link, menu e minivídeo; orçamento conforme complexidade. |\n\n## Adicionais\n- Cena adicional: R$ 39,90 (referência, confirmar no orçamento).\n- Mascote personalizado: R$ 49,90 (referência, confirmar no orçamento).\n- Save the date animado: R$ 29,90 (referência, confirmar no orçamento).\n- Lembrete animado: R$ 19,90 (referência, confirmar no orçamento).\n- Vídeo de agradecimento: R$ 49,90 (referência, confirmar no orçamento).\n- Abertura para telão: R$ 99,90 a R$ 249,90 (referência, confirmar no orçamento).\n- Retrospectiva: R$ 99,90 a R$ 299,90 (referência, confirmar no orçamento).\n- Identidade visual: R$ 149,90 a R$ 299,90 (referência, confirmar no orçamento).\n- Experiência digital completa: R$ 399,90 a R$ 699,90 (referência, confirmar no orçamento).\n- Ajuste adicional após aprovação: R$ 19,90 (referência, confirmar no orçamento).\n- Novo efeito exclusivo: R$ 99,90 (referência, confirmar no orçamento).\n- Urgência: +30%, se disponível.\n\n## Política comercial e estratégia\n- Premium acessível: qualidade, roteiro, consistência, edição, experiência e atendimento. Não competir por menor preço.\n- R$119,90 é vídeo avulso de modelo adaptado; R$179,90 é filme + interação, não produção inteiramente original.\n- 50% na encomenda e 50% após aprovação, antes de entregar/publicar; duas rodadas de pequenos ajustes; erros próprios sem cobrança; alterações de escopo cotadas.\n- Prazo, validade do link, cenas, duração, revisões e módulos (mapa, presentes, traje, RSVP) na proposta; não prometer recursos não validados. Lembrete pode ser cortesia se autorizado.\n- Vitrine: dois formatos principais com valores iniciais; revelação avulsa e exclusivos secundários. Não exibir preço regular riscado como se já praticado. Não alterar marca, vídeos ou interação.\n- Connect: atendimento automático transparente e humanizado; informar valores iniciais, esclarecer diferença e encaminhar à equipe. Não repetir perguntas já respondidas; não inventar descontos, parcelamento, prazo ou disponibilidade; respeitar handoff e não enviar mensagens não solicitadas.\n- Preços regulares são sugestões futuras, não preços vigentes.\n\n## Racional econômico — exemplos hipotéticos, não dados reais\nReferências de concorrentes em 01/12/2026: Blusx 1/4 cenas MP4 R$120/150, interativo R$160/220; Tali Arte superanimado R$250 e website premium a partir de R$310; escopos distintos, preços não reconsultados. A proposta anterior de R$119,90 pelo interativo foi descartada. Exemplo: 2h30 x R$40 + R$20 aquisição + R$10 outros = R$130; R$179,90 deixa R$49,90 (27,7%) e R$219,90 deixa R$89,90 (40,9%), antes de tributos/despesas não incluídos. Para margem de 30%, custo/0,70 = R$185,71. Se levar 5h, custo hipotético R$230. Metas de tempo Magic 1h, Cinema 2h, Experience 2h30, Signature 4h, Signature Experience 5h; não comprovadas. Cronometrar produção, tentativas, revisão, taxas, aquisição, tributos e hospedagem. Cenário ilustrativo 10 Magic + 10 Cinema + 20 Experience + 5 Signature + 5 Signature Experience = R$8.595 bruto (não previsão nem lucro). Não usar margem ou cálculos na conversa com clientes. Não versionar dados de clientes, custos reais ou segredos em repositórios públicos.\n\n## Governança\nAtualizar os dois espelhos e testes antes de publicar novos valores. Arquivos versionados não equivalem à gravação em Firestore; confirmar CI, deploy e atendimento real antes de declarar produção. Sem alterações em outros produtos, credenciais ou IAM.\n";
export const LUMEVIA_PRICING_VERSION = LUMEVIA_CATALOG.version;
export const LUMEVIA_PRICES = LUMEVIA_CATALOG.products;
export type LumeviaCatalog = typeof LUMEVIA_CATALOG;
export function lumeviaPrice(id: typeof LUMEVIA_PRICES[number]['id'], catalog: LumeviaCatalog = LUMEVIA_CATALOG) {
  return 'R$ ' + (catalog.products.find(p => p.id === id)!.launchCents / 100).toFixed(2).replace('.', ',');
}
