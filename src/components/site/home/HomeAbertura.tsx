import { Link } from "@tanstack/react-router";
import { EMPRESA, REDE } from "@/lib/institucional";
import { FOTO_ABERTURA, FOTO_ABERTURA_DETALHE, urlFotoHome } from "@/lib/home-vitrine";
import editorialMulher from "@/assets/lardan-editorial-mulher.jpg.asset.json";
import { gsap, ocultarQuadro, useMotion } from "./motion";

/**
 * Abertura da home. A entrada é em CSS (aparece já no primeiro quadro, sem
 * esperar o JavaScript); ao rolar, a foto desce mais devagar que o texto e o
 * texto se despede, como numa página de revista que vira.
 */
export function HomeAbertura() {
  const ref = useMotion<HTMLElement>(({ el, reduz }) => {
    if (reduz) return;
    const st = { trigger: el, start: "top top", end: "bottom top", scrub: true } as const;
    gsap.to(el.querySelector("[data-abertura-copy]"), { yPercent: -18, opacity: 0, ease: "none", scrollTrigger: st });
    gsap.to(el.querySelector("[data-abertura-foto]"), { yPercent: 12, ease: "none", scrollTrigger: st });
    gsap.to(el.querySelector("[data-abertura-detalhe]"), { yPercent: -40, ease: "none", scrollTrigger: st });
  });

  return (
    <section
      ref={ref}
      aria-labelledby="home-abertura"
      className="home-abertura relative isolate overflow-hidden bg-background"
    >
      {/* luz de vidro ao fundo, discreta */}
      <div aria-hidden className="home-abertura-luz pointer-events-none absolute inset-0 -z-10" />

      <div className="mx-auto grid min-h-[100svh] max-w-[88rem] grid-cols-1 items-center gap-10 px-5 pb-14 pt-28 md:grid-cols-12 md:gap-8 md:px-10 md:pb-20 md:pt-36">
        <div data-abertura-copy className="md:col-span-7 lg:col-span-7">
          <p className="home-entra brand-eyebrow" style={{ ["--d" as string]: "0.1s" }}>
            Semijoias · {EMPRESA.fundacao.replace("Fundada em ", "desde ")}
          </p>

          <h1
            id="home-abertura"
            className="mt-7 font-display text-[clamp(2.9rem,7.4vw,7.25rem)] font-light leading-[0.94] tracking-[-0.02em] text-foreground"
          >
            <span className="home-linha">
              <span style={{ ["--d" as string]: "0.2s" }}>A beleza que</span>
            </span>
            <span className="home-linha">
              <span style={{ ["--d" as string]: "0.32s" }}>você usa.</span>
            </span>
            <span className="home-linha">
              <span className="italic text-primary" style={{ ["--d" as string]: "0.5s" }}>
                A palavra
              </span>
            </span>
            <span className="home-linha">
              <span className="italic text-primary" style={{ ["--d" as string]: "0.62s" }}>
                que cumprimos.
              </span>
            </span>
          </h1>

          <p
            className="home-entra mt-9 max-w-md text-[0.98rem] leading-relaxed text-muted-foreground md:text-base"
            style={{ ["--d" as string]: "0.9s" }}
          >
            Fabricação própria e curadoria de importação, com um banho de qualidade extrema e 2 anos
            de garantia. Por trás de cada peça, uma rede de mais de {REDE.consultoras} consultoras.
          </p>

          <div className="home-entra mt-10 flex flex-wrap items-center gap-x-8 gap-y-5" style={{ ["--d" as string]: "1.05s" }}>
            <Link to="/a-lardan" className="btn-premium">
              Conheça a Lardan
            </Link>
            <Link to="/seja-lardan" className="home-link-linha text-[0.72rem] uppercase tracking-[0.24em] text-foreground">
              Seja uma consultora
            </Link>
          </div>
        </div>

        <div className="relative md:col-span-5">
          <figure
            data-abertura-foto
            className="home-arco home-revela relative mx-auto aspect-[4/5] w-[86%] max-w-[30rem] overflow-hidden bg-secondary md:w-full"
            style={{ ["--d" as string]: "0.25s" }}
          >
            <img
              src={urlFotoHome(FOTO_ABERTURA.media)}
              alt={`${FOTO_ABERTURA.nome}, semijoia Lardan`}
              className="home-zoom-entrada h-full w-full object-cover"
              fetchPriority="high"
              decoding="async"
              width={1200}
              height={1200}
              onError={(e) => {
                e.currentTarget.src = editorialMulher.url;
              }}
            />
            <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/45 to-transparent px-6 pb-5 pt-16 text-[0.66rem] uppercase tracking-[0.24em] text-white/90">
              <span>{FOTO_ABERTURA.nome}</span>
              <span>Nº 01</span>
            </figcaption>
          </figure>

          <figure
            data-abertura-detalhe
            data-quadro
            className="home-entra absolute -bottom-8 -left-2 hidden w-40 bg-card p-2 shadow-[0_30px_60px_-30px_oklch(0.29_0.02_30/0.45)] md:block lg:-left-14 lg:w-48"
            style={{ ["--d" as string]: "1.2s" }}
          >
            <img
              src={urlFotoHome(FOTO_ABERTURA_DETALHE.media)}
              alt={`${FOTO_ABERTURA_DETALHE.nome}, semijoia Lardan`}
              className="aspect-square w-full object-cover"
              loading="lazy"
              decoding="async"
              width={1200}
              height={1200}
              onError={ocultarQuadro}
            />
            <figcaption className="px-1 pb-1 pt-2 text-[0.6rem] uppercase leading-snug tracking-[0.2em] text-muted-foreground">
              {FOTO_ABERTURA_DETALHE.nome}
            </figcaption>
          </figure>
        </div>
      </div>

      {/* Régua de fatos oficiais */}
      <div className="home-entra border-y border-foreground/10" style={{ ["--d" as string]: "1.3s" }}>
        <dl className="mx-auto grid max-w-[88rem] grid-cols-3 divide-x divide-foreground/10 px-0 text-center md:px-10">
          {[
            ["2 anos", "de garantia"],
            [`+${REDE.consultoras}`, "consultoras"],
            ["PR e SP", "presença hoje"],
          ].map(([valor, rotulo]) => (
            <div key={rotulo} className="px-2 py-5 md:py-7">
              <dt className="sr-only">{rotulo}</dt>
              <dd className="font-display text-2xl font-light text-foreground md:text-4xl">{valor}</dd>
              <dd className="mt-1 text-[0.62rem] uppercase tracking-[0.24em] text-muted-foreground">{rotulo}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
