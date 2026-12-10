import { Link } from "@tanstack/react-router";
import { REDE } from "@/lib/institucional";
import mulherCaixa from "@/assets/lardan-mulher-caixa-seja.webp.asset.json";
import vidaReal from "@/assets/lardan-consultora-vida-real.webp.asset.json";
import ferramentas from "@/assets/lardan-consultora-ferramentas.webp.asset.json";
import consultoraHero from "@/assets/lardan-consultora-hero.webp.asset.json";
import { urlFotoHome } from "@/lib/home-vitrine";
import { Contador, gsap, TituloRevela, useMotion } from "./motion";

/** Etapas do modelo, com as palavras do texto oficial da marca. */
const ETAPAS = [
  {
    n: "01",
    titulo: "A maleta",
    texto: "Através do modelo de maletas em consignação, a consultora parceira recebe a estrutura completa para construir o próprio negócio, sem um real de investimento para iniciar.",
    foto: mulherCaixa.url,
    alt: "Consultora com a caixa de semijoias Lardan",
  },
  {
    n: "02",
    titulo: "A cliente",
    texto: "Com independência, ela leva elegância, brilho e autoestima diretamente até a cliente final.",
    foto: vidaReal.url,
    alt: "Consultora Lardan apresentando peças a uma cliente",
  },
  {
    n: "03",
    titulo: "A tecnologia",
    texto: "Tecnologia de ponta para gestão de estoque e comissões, para organizar clientes, vendas e recebimentos.",
    foto: ferramentas.url,
    alt: "Consultora organizando vendas pelo celular",
  },
  {
    n: "04",
    titulo: "As pessoas",
    texto: "Atendimento humano e único para cada consultora, porque negócio de verdade se constrói com proximidade, não só com sistema.",
    foto: consultoraHero.url,
    alt: "Consultora Lardan sorrindo",
  },
  {
    n: "05",
    titulo: "A garantia",
    texto: "Cada peça sai com 2 anos de garantia, algo raro no mercado de semijoias.",
    foto: urlFotoHome("b4e76db5-bab0-4d30-b6a5-3c2fc07d4097"),
    alt: "Relógio Cicada Quartz Dourado Lardan",
  },
];

/**
 * III — O consignado Lardan. Folha escura que sobe sobre a página; no
 * computador, as etapas correm na horizontal enquanto a seção fica presa.
 */
export function HomeConsignado() {
  const ref = useMotion<HTMLElement>(({ el, reduz, mm }) => {
    if (reduz) return;
    mm.add("(min-width: 1024px)", () => {
      const trilho = el.querySelector<HTMLElement>("[data-trilho]");
      const palco = el.querySelector<HTMLElement>("[data-palco]");
      const barra = el.querySelector<HTMLElement>("[data-barra]");
      if (!trilho || !palco) return;
      const distancia = () => trilho.scrollWidth - window.innerWidth + 80;
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: palco,
          start: "top top",
          end: () => `+=${distancia()}`,
          pin: true,
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      });
      tl.to(trilho, { x: () => -distancia(), ease: "none" }, 0);
      if (barra) tl.fromTo(barra, { scaleX: 0 }, { scaleX: 1, ease: "none" }, 0);
      trilho.querySelectorAll<HTMLElement>("[data-foto]").forEach((f) => {
        gsap.fromTo(
          f,
          { scale: 1.18 },
          {
            scale: 1,
            ease: "none",
            scrollTrigger: { trigger: f, containerAnimation: tl, start: "left right", end: "right left", scrub: true },
          },
        );
      });
    });
  });

  return (
    <section
      ref={ref}
      aria-labelledby="home-consignado"
      className="home-folha relative z-10 -mt-10 overflow-hidden rounded-t-[2.25rem] bg-trust-background text-trust-foreground md:-mt-16 md:rounded-t-[3.5rem]"
    >
      <div aria-hidden className="home-grao pointer-events-none absolute inset-0" />

      <div className="relative mx-auto max-w-[88rem] px-5 pt-24 md:px-10 md:pt-36">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-8">
            <p className="home-capitulo home-capitulo-claro">
              <span>III</span> O consignado Lardan
            </p>
            <TituloRevela
              id="home-consignado"
              text={"Começar sem um real\nde investimento."}
              className="mt-6 font-display text-[clamp(2.6rem,5.6vw,5.5rem)] font-light leading-[0.98]"
            />
          </div>
          <p className="self-end text-base leading-relaxed text-trust-muted md:col-span-4">
            Peças em consignado, treinamento e tecnologia para organizar clientes, vendas e recebimentos.
            Um modelo pensado para quem quer vender com estrutura e por perto da marca.
          </p>
        </div>
      </div>

      {/* Etapas: palco preso + trilho horizontal (≥1024px); lista no celular */}
      <div data-palco className="relative lg:flex lg:h-[100svh] lg:items-center">
        <div className="mx-auto w-full max-w-[88rem] px-5 md:px-10 lg:hidden">
          <ol className="mt-14 space-y-14">
            {ETAPAS.map((e) => (
              <Etapa key={e.n} etapa={e} />
            ))}
          </ol>
        </div>
        <div className="hidden w-full lg:block">
          <ol data-trilho className="flex w-max gap-12 pl-[max(2.5rem,calc((100vw-88rem)/2+2.5rem))] pr-24">
            {ETAPAS.map((e) => (
              <Etapa key={e.n} etapa={e} largo />
            ))}
          </ol>
          <div className="mx-auto mt-12 max-w-[88rem] px-10">
            <div className="h-px w-full bg-trust-foreground/15">
              <div data-barra className="h-px w-full origin-left bg-rose" style={{ transform: "scaleX(0)" }} />
            </div>
          </div>
        </div>
      </div>

      {/* Números oficiais */}
      <div className="relative mx-auto max-w-[88rem] px-5 pb-24 pt-20 md:px-10 md:pb-36 lg:pt-8">
        <dl className="grid gap-px overflow-hidden rounded-2xl bg-trust-foreground/10 md:grid-cols-3">
          <div className="flex flex-col-reverse justify-end bg-trust-background p-8 md:p-10">
            <dt className="mt-3 text-sm leading-relaxed text-trust-muted">
              de Daniel no universo da venda consignada antes de fundar a Lardan
            </dt>
            <dd className="font-display text-6xl font-light md:text-7xl">
              <Contador ate={15} /> <span className="text-3xl italic text-rose md:text-4xl">anos</span>
            </dd>
          </div>
          <div className="flex flex-col-reverse justify-end bg-trust-background p-8 md:p-10">
            <dt className="mt-3 text-sm leading-relaxed text-trust-muted">consultoras na rede Lardan</dt>
            <dd className="font-display text-6xl font-light md:text-7xl">
              +<Contador ate={Number(REDE.consultoras.replace(/\D/g, ""))} />
            </dd>
          </div>
          <div className="flex flex-col-reverse justify-end bg-trust-background p-8 md:p-10">
            <dt className="mt-3 text-sm leading-relaxed text-trust-muted">em comissões já geradas pela rede</dt>
            <dd className="font-display text-6xl font-light md:text-7xl">
              <span className="text-3xl italic text-rose md:text-4xl">R$</span> 2,8{" "}
              <span className="text-3xl italic text-rose md:text-4xl">mi</span>
            </dd>
          </div>
        </dl>

        <div className="mt-16 flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <p className="max-w-xl text-sm leading-relaxed text-trust-muted">
            Cada candidatura passa por análise. Não há promessa de renda garantida: o resultado vem do
            trabalho de cada consultora.
          </p>
          <Link to="/seja-lardan" className="btn-premium shrink-0">
            Quero ser consultora
          </Link>
        </div>
      </div>
    </section>
  );
}

function Etapa({ etapa, largo = false }: { etapa: (typeof ETAPAS)[number]; largo?: boolean }) {
  return (
    <li className={largo ? "w-[34rem] shrink-0 xl:w-[38rem]" : ""}>
      <div className={`overflow-hidden rounded-[1.25rem] bg-trust-surface ${largo ? "aspect-[16/11]" : "aspect-[4/3]"}`}>
        <img
          data-foto
          src={etapa.foto}
          alt={etapa.alt}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
        />
      </div>
      <div className="mt-6 grid grid-cols-[3.5rem_1fr] gap-4">
        <span className="font-display text-xl italic text-rose">{etapa.n}</span>
        <div>
          <h3 className="font-display text-3xl font-light md:text-4xl">{etapa.titulo}</h3>
          <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-trust-muted">{etapa.texto}</p>
        </div>
      </div>
    </li>
  );
}
