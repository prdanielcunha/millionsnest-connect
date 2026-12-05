// Espelho do catálogo versionado, verificado em supportIntake.test.ts.
export const LUMEVIA_PRICING_VERSION = "2026-12-05.1";
export const LUMEVIA_PRICES = [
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
] as const;
export function lumeviaPrice(id: typeof LUMEVIA_PRICES[number]['id']) {
  return 'R$ ' + (LUMEVIA_PRICES.find(p => p.id === id)!.launchCents / 100).toFixed(2).replace('.', ',');
}
