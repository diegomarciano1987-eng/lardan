import { createFileRoute } from "@tanstack/react-router";
import { SiteLayout } from "@/components/site/SiteLayout";
import { getHomeConfig, listPublicCategories } from "@/lib/storefront";
import { AvaliacoesGoogle } from "@/components/site/AvaliacoesGoogle";
import { RolagemSuave } from "@/components/site/home/motion";
import { HomeAbertura } from "@/components/site/home/HomeAbertura";
import { HomeFaixa } from "@/components/site/home/HomeFaixa";
import { HomeManifesto } from "@/components/site/home/HomeManifesto";
import { HomeVitrineNaPele } from "@/components/site/home/HomeVitrineNaPele";
import { HomeConsignado } from "@/components/site/home/HomeConsignado";
import { HomeHistoria } from "@/components/site/home/HomeHistoria";
import { HomeFundadores } from "@/components/site/home/HomeFundadores";
import { HomeVitrinePecas } from "@/components/site/home/HomeVitrinePecas";
import { HomeCategorias, type CenaCategoria } from "@/components/site/home/HomeCategorias";
import { HomeGarantiaValores } from "@/components/site/home/HomeGarantiaValores";
import { HomeConvite } from "@/components/site/home/HomeConvite";
import {
  canonical,
  foundersLd,
  jsonLdScript,
  organizationLd,
  pageMeta,
  webPageLd,
  webSiteLd,
} from "@/lib/seo";

/** Categorias da home (fotos aprovadas); a curadoria "categorias" decide quais e em que ordem. */
const CENAS: CenaCategoria[] = [
  {
    categoria: "aneis",
    title: "Anéis",
    imageWebp: "/img/lardan-categoria-aneis.webp",
    mobileImageWebp: "/img/lardan-mobile-aneis.webp",
    imageAlt: "Anel de semijoia Lardan sobre onda de vidro transparente",
  },
  {
    categoria: "colares",
    title: "Colares",
    imageWebp: "/img/lardan-categoria-colares.webp",
    mobileImageWebp: "/img/sessao_colares_mobile.webp",
    imageAlt: "Colar de semijoia Lardan sobre formas de vidro",
  },
  {
    categoria: "pulseiras",
    title: "Pulseiras",
    imageWebp: "/img/lardan-pulseiras-fundo-novo.webp",
    mobileImageWebp: "/img/lardan-mobile-pulseiras.webp",
    imageAlt: "Pulseiras e bracelete Lardan em ouro sobre bandeja de vidro",
  },
  {
    categoria: "brincos",
    title: "Brincos",
    imageWebp: "/img/lardan-brincos-fundo-novo.webp",
    mobileImageWebp: "/img/lardan-mobile-brincos.webp",
    imageAlt: "Brincos Lardan em ouro com brilhantes sobre onda de vidro",
  },
];

export const Route = createFileRoute("/")({
  component: HomePage,
  // A home lê a curadoria vigente; falha de leitura não derruba o design aprovado.
  loader: async () => {
    try {
      const [config, categorias] = await Promise.all([getHomeConfig(), listPublicCategories()]);
      return { config, categorias };
    } catch {
      return { config: null, categorias: [] };
    }
  },
  head: () => ({
    meta: pageMeta({
      title: "Lardan Semijoias | Elegância, Qualidade e 2 Anos de Garantia",
      description:
        "Conheça a Lardan, suas coleções de semijoias, qualidade, garantia de 2 anos e uma rede de consultoras apoiada por tecnologia, relacionamento e experiência.",
      path: "/",
    }),
    links: canonical("/"),
    scripts: [
      jsonLdScript([
        organizationLd(),
        webSiteLd(),
        webPageLd({
          path: "/",
          name: "Lardan Semijoias",
          description:
            "Semijoias Lardan: anéis, colares, pulseiras e brincos, com 2 anos de garantia e uma rede de consultoras apoiada por tecnologia.",
        }),
        ...foundersLd(),
      ]),
    ],
  }),
  // Falha de leitura não derruba a home: abertura + convite, sem depender de dados.
  errorComponent: () => (
    <SiteLayout>
      <HomeAbertura />
      <HomeConvite />
    </SiteLayout>
  ),
});

function HomePage() {
  const { config, categorias } = Route.useLoaderData();
  const bloco = (config ?? []).find((b) => b.chave === "categorias");

  // Curadoria vazia ou ausente → fallback editorial aprovado (as quatro cenas).
  let cenas = CENAS;
  if (bloco && bloco.visivel === false) {
    cenas = [];
  } else if (bloco && bloco.itens.length > 0) {
    const escolhidos = bloco.itens
      .map((id) => categorias.find((c) => c.id === id)?.slug)
      .filter((slug): slug is string => Boolean(slug));
    const ordenadas = escolhidos
      .map((slug) => CENAS.find((c) => c.categoria === slug))
      .filter((c): c is CenaCategoria => Boolean(c));
    if (ordenadas.length > 0) cenas = ordenadas;
  }

  return (
    <SiteLayout>
      <RolagemSuave />
      <HomeAbertura />
      <HomeFaixa />
      <HomeManifesto />
      <HomeVitrineNaPele />
      <HomeConsignado />
      <HomeHistoria />
      <HomeFundadores />
      <HomeVitrinePecas />
      <HomeCategorias cenas={cenas} />
      <HomeGarantiaValores />
      <AvaliacoesGoogle />
      <HomeConvite />
    </SiteLayout>
  );
}
