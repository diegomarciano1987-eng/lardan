import { Link } from "@tanstack/react-router";
import { EMPRESA, HISTORIA_RESUMO } from "@/lib/institucional";
import casal from "@/assets/lardan-casal-oficial.webp.asset.json";
import origem from "@/assets/lardan-origem-familia.webp.asset.json";
import danielLarissa from "@/assets/lardan-daniel-larissa.webp.asset.json";
import familia from "@/assets/lardan-familia.webp.asset.json";
import { gsap, TextoAcende, TituloRevela, useMotion } from "./motion";

/** Capítulos com frases do texto oficial, na ordem em que aconteceram. */
const CAPITULOS = [
  {
    marco: "15 anos",
    rotulo: "Antes da Lardan",
    texto: HISTORIA_RESUMO.paragrafos[1].split(". ")[0] + ".",
    foto: casal.url,
    alt: "Daniel e Larissa, fundadores da Lardan",
  },
  {
    marco: "A decisão",
    rotulo: "Uma família a caminho",
    texto: HISTORIA_RESUMO.paragrafos[1].split(". ").slice(1).join(". "),
    foto: origem.url,
    alt: "Daniel e Larissa com a filha, no início da Lardan",
  },
  {
    marco: EMPRESA.anoFundacao,
    rotulo: "Ibiporã, Paraná",
    texto: HISTORIA_RESUMO.paragrafos[2],
    foto: danielLarissa.url,
    alt: "Os fundadores da Lardan com a filha",
  },
  {
    marco: "Hoje",
    rotulo: "Paraná e São Paulo",
    texto: EMPRESA.paragrafos[3],
    foto: familia.url,
    alt: "A família Lardan reunida",
  },
];

/**
 * IV — Nossa história. Linha do tempo vertical: a linha rosé desce enquanto
 * os capítulos passam; cada foto se abre de baixo para cima.
 */
export function HomeHistoria() {
  const ref = useMotion<HTMLElement>(({ el, reduz }) => {
    if (reduz) return;
    const linha = el.querySelector("[data-linha]");
    const lista = el.querySelector("[data-capitulos]");
    if (linha && lista) {
      gsap.fromTo(
        linha,
        { scaleY: 0 },
        { scaleY: 1, ease: "none", scrollTrigger: { trigger: lista, start: "top 70%", end: "bottom 60%", scrub: true } },
      );
    }
    el.querySelectorAll<HTMLElement>("[data-cap-foto]").forEach((f) => {
      gsap.fromTo(
        f,
        { clipPath: "inset(100% 0% 0% 0%)" },
        { clipPath: "inset(0% 0% 0% 0%)", duration: 1.5, ease: "expo.inOut", scrollTrigger: { trigger: f, start: "top 85%" } },
      );
      const img = f.querySelector("img");
      if (img)
        gsap.fromTo(
          img,
          { yPercent: -8, scale: 1.12 },
          { yPercent: 8, scale: 1.12, ease: "none", scrollTrigger: { trigger: f, start: "top bottom", end: "bottom top", scrub: true } },
        );
    });
    el.querySelectorAll<HTMLElement>("[data-marco]").forEach((m) => {
      gsap.fromTo(
        m,
        { opacity: 0.12 },
        { opacity: 1, ease: "none", scrollTrigger: { trigger: m, start: "top 75%", end: "top 45%", scrub: true } },
      );
    });
  });

  return (
    <section ref={ref} aria-labelledby="home-historia" className="relative bg-background">
      <div className="mx-auto max-w-[88rem] px-5 py-24 md:px-10 md:py-40">
        <header className="max-w-4xl">
          <p className="home-capitulo">
            <span>IV</span> Nossa história
          </p>
          <TituloRevela
            id="home-historia"
            text={HISTORIA_RESUMO.titulo}
            className="mt-6 font-display text-[clamp(2.6rem,5.4vw,5.25rem)] font-light leading-[0.98] text-foreground"
          />
          <p className="mt-8 max-w-xl text-base leading-relaxed text-muted-foreground">
            {HISTORIA_RESUMO.paragrafos[0]}
          </p>
        </header>

        <div data-capitulos className="relative mt-20 md:mt-32">
          <div aria-hidden className="absolute bottom-0 left-[0.4rem] top-0 w-px bg-foreground/10 md:left-[calc(33.333%-1.25rem)]">
            <div data-linha className="h-full w-px origin-top bg-primary" />
          </div>

          <ol className="space-y-24 md:space-y-40">
            {CAPITULOS.map((c, i) => (
              <li key={c.marco} className="relative grid gap-8 pl-10 md:grid-cols-12 md:gap-10 md:pl-0">
                <span
                  aria-hidden
                  className="absolute left-0 top-3 h-[0.85rem] w-[0.85rem] rotate-45 border border-primary bg-background md:left-[calc(33.333%-1.68rem)]"
                />
                <div className="md:col-span-4 md:pr-12 md:text-right">
                  <p data-marco className="font-display text-[clamp(3rem,6vw,6rem)] font-light leading-none text-foreground">
                    {c.marco}
                  </p>
                  <p className="mt-4 text-[0.66rem] uppercase tracking-[0.26em] text-muted-foreground">{c.rotulo}</p>
                </div>
                <div className={`grid gap-8 md:col-span-8 md:grid-cols-8 md:gap-10 ${i % 2 ? "" : ""}`}>
                  <figure data-cap-foto className={`overflow-hidden rounded-[1.25rem] bg-secondary md:col-span-4 ${i % 2 ? "md:order-2" : ""}`}>
                    <img src={c.foto} alt={c.alt} className="aspect-[4/5] w-full object-cover" loading="lazy" decoding="async" />
                  </figure>
                  <p className={`self-center text-lg leading-relaxed text-foreground/85 md:col-span-4 md:text-xl ${i % 2 ? "md:order-1" : ""}`}>
                    {c.texto}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="mx-auto mt-28 max-w-4xl text-center md:mt-44">
          <svg aria-hidden viewBox="0 0 20 20" className="mx-auto mb-10 h-4 w-4 text-primary">
            <path d="M10 1 19 10 10 19 1 10Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          <TextoAcende
            text={HISTORIA_RESUMO.paragrafos[3]}
            className="font-display text-[clamp(1.6rem,3vw,2.75rem)] font-light italic leading-[1.25] text-foreground"
          />
          <Link to="/a-lardan" className="btn-premium mt-14">
            {HISTORIA_RESUMO.cta}
          </Link>
        </div>
      </div>
    </section>
  );
}
