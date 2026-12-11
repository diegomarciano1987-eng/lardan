/**
 * Vitrines de exposição da página inicial.
 *
 * Fotografias do catálogo escolhidas a dedo para mostrar a marca, não para
 * vender: sem preço, sem botão de compra, sem link para a ficha da peça.
 * Muitas dessas peças ainda estão em rascunho, então as fotos saem por
 * /api/public/home-foto/<id>, que serve SOMENTE os ids listados aqui.
 *
 * Para trocar uma foto: troque o `media` (id em media_assets) e o nome.
 * Foto arquivada some sozinha da página (a rota devolve 404 e o quadro se oculta).
 */

export type FotoVitrine = {
  media: string;
  nome: string;
  categoria: string;
};

/** Vitrine I — "Na pele": fotografias de uso, a peça vestida. */
export const VITRINE_NA_PELE: FotoVitrine[] = [
  { media: "e48e8c1b-f74e-4bfc-a826-c1adaa08fbe5", nome: "Brinco Coração Pérola", categoria: "Brincos" },
  { media: "39668898-36ae-4c9f-bea4-4cc75f553312", nome: "Relógio Cicada Quartz Dourado", categoria: "Relógios" },
  { media: "31eb404c-1ad3-4b40-b6e5-b3fe4e1c2f53", nome: "Anel Aparador de Aliança Zircônia Canal", categoria: "Anéis" },
  { media: "7b704566-7384-41b3-aa61-521f6a9595a3", nome: "Colar Grumet", categoria: "Colares" },
  { media: "f2a4fe94-4922-4dfd-b403-f4d0fed6c142", nome: "Brinco Placa Fosca Pérola", categoria: "Brincos" },
  { media: "6b24bda9-7843-4f7a-98e9-378ad57c5c85", nome: "Pulseira Infantil Placa Lisa", categoria: "Infantil" },
  { media: "5f1d4b46-9388-4b16-b541-ee2d17d72938", nome: "Pulseira Grumet", categoria: "Pulseiras" },
];

/** Vitrine II — "Peça a peça": a peça sozinha, em fundo claro. */
export const VITRINE_PECA_A_PECA: FotoVitrine[] = [
  { media: "b4e76db5-bab0-4d30-b6a5-3c2fc07d4097", nome: "Relógio Cicada Quartz Dourado", categoria: "Relógios" },
  { media: "a8d1eebc-4068-4aa7-aa94-efe4a93836b9", nome: "Brinco Placa Fosca Pérola", categoria: "Brincos" },
  { media: "ca6c7935-c019-4cf3-b64a-bbd176c9ab41", nome: "Brinco Laço Pérola Pingente Coração", categoria: "Brincos" },
  { media: "4df55ed8-89f9-4c98-a5eb-dfc77aa48490", nome: "Brinco Argola Gota Pérola", categoria: "Brincos" },
  { media: "e6f07acb-be73-47eb-9cb8-05fee1e5bfca", nome: "Anel Aparador de Aliança Zircônia Garras", categoria: "Anéis" },
  { media: "5ba2ce43-45f4-4a14-85b8-888d38a3548a", nome: "Brinco Meia Argola Pérolas Ovais", categoria: "Brincos" },
  { media: "bcea84eb-4a44-444e-804b-76cfa163fdae", nome: "Brinco Laço Coração Pérola", categoria: "Brincos" },
  { media: "0405f36e-4dc3-40de-97cb-3e8892abc22a", nome: "Relógio Cicada Quartz Ródio", categoria: "Relógios" },
  { media: "be538878-6a9e-4948-b78d-655d91f28222", nome: "Brinco Argola Pérola Grande", categoria: "Brincos" },
  { media: "b269e7f1-6c3e-4970-a358-497fe10cebe6", nome: "Pulseira Infantil Placa Lisa", categoria: "Infantil" },
];

/** Foto de destaque da abertura (retrato com a peça). */
export const FOTO_ABERTURA: FotoVitrine = {
  media: "e48e8c1b-f74e-4bfc-a826-c1adaa08fbe5",
  nome: "Brinco Coração Pérola",
  categoria: "Brincos",
};

/** Quadro pequeno que acompanha a abertura. */
export const FOTO_ABERTURA_DETALHE: FotoVitrine = {
  media: "a8d1eebc-4068-4aa7-aa94-efe4a93836b9",
  nome: "Brinco Placa Fosca Pérola",
  categoria: "Brincos",
};

/**
 * Abertura em movimento: cada cena é a foto da peça usada (retrato) + a foto da MESMA peça sozinha
 * (medalhão). As duas fotos têm de ser do mesmo produto — nunca misturar peças entre retrato e medalhão.
 */
export type CenaAbertura = { nome: string; retrato: string; peca: string };
export const CENAS_ABERTURA: CenaAbertura[] = [
  { nome: "Brinco Coração Pérola", retrato: "e48e8c1b-f74e-4bfc-a826-c1adaa08fbe5", peca: "2450f307-1fb2-453e-a183-8aa94d97974d" },
  { nome: "Brinco Placa Fosca Pérola", retrato: "f2a4fe94-4922-4dfd-b403-f4d0fed6c142", peca: "a8d1eebc-4068-4aa7-aa94-efe4a93836b9" },
];

/** Únicos ids que a rota pública da home aceita servir. */
export const HOME_FOTOS_PERMITIDAS: ReadonlySet<string> = new Set([
  ...[...VITRINE_NA_PELE, ...VITRINE_PECA_A_PECA, FOTO_ABERTURA, FOTO_ABERTURA_DETALHE].map((f) => f.media),
  ...CENAS_ABERTURA.flatMap((c) => [c.retrato, c.peca]),
]);

export function urlFotoHome(media: string) {
  return `/api/public/home-foto/${media}`;
}
