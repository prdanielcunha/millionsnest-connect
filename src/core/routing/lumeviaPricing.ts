// Release catalog; exact equality with the versioned source is tested.
export const LUMEVIA_CATALOG = {
  "version": "2026-12-11.1",
  "brand": "Lumévia Studio",
  "currency": "BRL",
  "status": "lancamento_comercial",
  "firstOrdersTarget": 20,
  "products": [
    {
      "id": "digital",
      "name": "Digital",
      "launchCents": 2990,
      "regularCents": 3490,
      "scope": "Arte personalizada e botões; sem filme ou revelação.",
      "previousLaunchCents": 3990
    },
    {
      "id": "magic",
      "name": "Magic",
      "launchCents": 4490,
      "regularCents": 5490,
      "scope": "Arte, efeito de revelação disponível, música e menu; sem filme.",
      "previousLaunchCents": 7990
    },
    {
      "id": "cinema",
      "name": "Cinema",
      "launchCents": 5990,
      "regularCents": 7990,
      "scope": "Modelo de catálogo adaptado, até 20 s, trilha, edição e MP4.",
      "previousLaunchCents": 11990,
      "previousScope": "até 30 s"
    },
    {
      "id": "cinema-experience",
      "name": "Cinema Experience",
      "launchCents": 9990,
      "regularCents": 11990,
      "scope": "Modelo de catálogo adaptado, até 30 s, transição, efeito existente, link e menu conforme escopo.",
      "previousLaunchCents": 17990,
      "previousScope": "até 40 s"
    },
    {
      "id": "signature",
      "name": "Signature",
      "launchCents": 14990,
      "regularCents": 18990,
      "scope": "Roteiro, personagens, cenários e falas do zero; MP4; orçamento conforme complexidade.",
      "previousLaunchCents": 24990
    },
    {
      "id": "signature-experience",
      "name": "Signature Experience",
      "launchCents": 18990,
      "regularCents": 24990,
      "scope": "Filme original, interação sob medida, link, menu e minivídeo; orçamento conforme complexidade.",
      "previousLaunchCents": 34990
    }
  ],
  "extras": [
    {
      "name": "Cena adicional",
      "minCents": 2990
    },
    {
      "name": "Mascote personalizado",
      "minCents": 3990
    },
    {
      "name": "Save the date animado",
      "minCents": 1990
    },
    {
      "name": "Lembrete animado",
      "minCents": 1990
    },
    {
      "name": "Vídeo de agradecimento",
      "minCents": 2990
    },
    {
      "name": "Abertura para telão",
      "minCents": 7990,
      "maxCents": 24990
    },
    {
      "name": "Retrospectiva",
      "minCents": 8990,
      "maxCents": 29990
    },
    {
      "name": "Identidade visual",
      "minCents": 11990,
      "maxCents": 29990
    },
    {
      "name": "Experiência digital completa",
      "minCents": 24990,
      "maxCents": 69990
    },
    {
      "name": "Ajuste adicional após aprovação",
      "minCents": 1990
    },
    {
      "name": "Novo efeito exclusivo",
      "minCents": 9990
    },
    {
      "name": "Lembrete digital",
      "minCents": 990
    }
  ],
  "policy": {
    "depositPercent": 50,
    "approvalBalancePercent": 50,
    "minorRevisionRounds": 1,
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
export const LUMEVIA_REFERENCE = "# Lumévia Studio — lançamento 2026-12-11.1\n\nFonte oficial: prdanielcunha/lumeviastudio/config/lumevia-pricing.v1.json. Espelho gerado para o Connect; não editar valores neste repositório. Valores iniciais, conforme escopo e disponibilidade.\n\n- Digital: R$ 29,90 — Arte personalizada e botões; sem filme ou revelação.\n- Magic: R$ 44,90 — Arte, efeito de revelação disponível, música e menu; sem filme.\n- Cinema: R$ 59,90 — Modelo de catálogo adaptado, até 20 s, trilha, edição e MP4.\n- Cinema Experience: R$ 99,90 — Modelo de catálogo adaptado, até 30 s, transição, efeito existente, link e menu conforme escopo.\n- Signature: R$ 149,90 — Roteiro, personagens, cenários e falas do zero; MP4; orçamento conforme complexidade.\n- Signature Experience: R$ 189,90 — Filme original, interação sob medida, link, menu e minivídeo; orçamento conforme complexidade.\n\n## Adicionais\n- Cena adicional: R$ 29,90\n- Mascote personalizado: R$ 39,90\n- Save the date animado: R$ 19,90\n- Lembrete animado: R$ 19,90\n- Vídeo de agradecimento: R$ 29,90\n- Abertura para telão: R$ 79,90 a R$ 249,90\n- Retrospectiva: R$ 89,90 a R$ 299,90\n- Identidade visual: R$ 119,90 a R$ 299,90\n- Experiência digital completa: R$ 249,90 a R$ 699,90\n- Ajuste adicional após aprovação: R$ 19,90\n- Novo efeito exclusivo: R$ 99,90\n- Lembrete digital: R$ 9,90\n\n50% na encomenda e 50% após aprovação. Uma rodada de pequenos ajustes; erros próprios sem cobrança. Não divulgar hipóteses futuras como preço vigente. Não alterar orçamentos aceitos.\n";
export const LUMEVIA_PRICING_VERSION = LUMEVIA_CATALOG.version;
export const LUMEVIA_PRICES = LUMEVIA_CATALOG.products;
export type LumeviaProduct={id:string;name:string;launchCents:number;scope:string;regularCents?:number;previousLaunchCents?:number;previousScope?:string};
export type LumeviaExtra={id?:string;name:string;minCents:number;maxCents?:number};
export type LumeviaCatalog={version:string;revision?:number;brand:string;currency:'BRL';status:string;firstOrdersTarget?:number;products:readonly LumeviaProduct[];extras:readonly LumeviaExtra[];policy:{depositPercent:number;approvalBalancePercent:number;minorRevisionRounds:number;ownErrorsFree:boolean;urgentSurchargePercent:number;finalQuoteRequired:boolean;linkValidityByQuote:boolean;deliveryByQuote:boolean;publicFormats:readonly string[]}};
export function lumeviaPrice(id:string,catalog:LumeviaCatalog=LUMEVIA_CATALOG){const p=catalog.products.find(x=>x.id===id);if(!p)throw Error('LUMEVIA_PRODUCT_NOT_AVAILABLE');return 'R$ '+(p.launchCents/100).toFixed(2).replace('.',',')}
