import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { vitrineVisita } from "@/lib/vitrine-visita.functions";
import { vitrinePublica, type VitrineItem } from "@/lib/maletas";
import { VitrineView } from "@/components/vitrine/VitrineView";
import { urlPublica } from "@/lib/pedido-publico";
import { arquivoPublico, type DesignVitrine } from "@/lib/vitrine-design";
import { seoTexts } from "@/lib/seo-texts";

const SITE = "https://www.lardan.com.br";
type Publica = Awaited<ReturnType<typeof vitrinePublica>> & { design?: Partial<DesignVitrine> | null };

export const Route = createFileRoute("/$slug")({
  loader: async ({ params }) => {
    const dados = (await vitrinePublica(params.slug)) as Publica | null;
    if (!dados) throw notFound();
    return dados;
  },
  component: VitrineConsultora,
  head: ({ loaderData, params }) => {
    // Canonical próprio: cada vitrine aponta para si mesma (sem herdar a home).
    const url = `${SITE}/${params.slug}`;
    const d = loaderData?.design;
    const nome = loaderData?.nome ?? "Vitrine";
    const tituloOriginal = d?.compartilhar?.titulo || `${nome} · Semijoias LARDAN`;
    const descricaoOriginal =
      d?.compartilhar?.descricao || loaderData?.headline || `Peças LARDAN disponíveis com ${nome}. Escolha suas peças e fale direto com a consultora.`;
    const { title: titulo, description: descricao } = seoTexts({ title: tituloOriginal, description: descricaoOriginal, path: `/${params.slug}` });
    const og = d?.compartilhar?.imagem ? `${SITE}${arquivoPublico(d.compartilhar.imagem)}` : null;
    return {
      meta: [
        { title: titulo },
        { name: "description", content: descricao },
        { property: "og:title", content: titulo },
        { property: "og:description", content: descricao },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: titulo },
        { name: "twitter:description", content: descricao },
        ...(og ? [{ property: "og:image", content: og }, { name: "twitter:image", content: og }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
});

function VitrineConsultora() {
  const dados = Route.useLoaderData();
  const { slug } = Route.useParams();
  const vitrine = useQuery({
    queryKey: ["vitrine", slug],
    queryFn: async () => (await vitrinePublica(slug)) as Publica | null,
    initialData: dados,
    refetchOnWindowFocus: true,
  });
  const v = vitrine.data ?? dados;
  // 0520: conta a visita uma vez por aba (o servidor ainda limita por visitante).
  const contarVisita = useServerFn(vitrineVisita);
  useEffect(() => {
    const chave = `lardan:visita:${slug}`;
    try {
      if (sessionStorage.getItem(chave)) return;
      sessionStorage.setItem(chave, "1");
    } catch { /* sem armazenamento: o limite do servidor resolve */ }
    void contarVisita({ data: { slug } }).catch(() => undefined);
  }, [slug, contarVisita]);
  return (
    <VitrineView
      design={v.design ?? { perfil: { nome: "", frase: v.headline ?? "", bio: v.bio ?? "" } as DesignVitrine["perfil"], contato: { whatsapp: v.whatsapp ?? "" } as DesignVitrine["contato"] }}
      nome={v.nome}
      itens={v.itens as VitrineItem[]}
      img={arquivoPublico}
      urlCompartilhar={urlPublica(`/${v.slug ?? slug}`)}
      slug={v.slug ?? slug}
    />
  );
}
