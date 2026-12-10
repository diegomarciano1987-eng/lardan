import { Link } from "@tanstack/react-router";
import { EMPRESA, REDE } from "@/lib/institucional";
import { FOTO_ABERTURA, FOTO_ABERTURA_DETALHE, urlFotoHome } from "@/lib/home-vitrine";
import editorialMulher from "@/assets/lardan-editorial-mulher.webp.asset.json";
import { gsap, ocultarQuadro, reduzMovimento, useMotion } from "./motion";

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
    gsap.to(el.querySelector("[data-seda]"), { yPercent: 14, scale: 1.08, ease: "none", scrollTrigger: st });
    // luz que acompanha o cursor, suave (sem efeito no toque)
    if (reduzMovimento() || window.matchMedia("(pointer: coarse)").matches) return;
    const xTo = gsap.quickTo(el, "--luz-x", { duration: 1.6, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "--luz-y", { duration: 1.6, ease: "power3.out" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      xTo(((e.clientX - r.left) / r.width) * 100);
      yTo(((e.clientY - r.top) / r.height) * 100);
    };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  });

  return (
    <section
      ref={ref}
      aria-labelledby="home-abertura"
      className="home-abertura relative isolate overflow-hidden"
    >
      {/* Fundo "seda rosé": véus de cor que se movem devagar, o vidro da marca
          em luz suave, um brilho que atravessa e a luz que segue o cursor. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div data-seda className="home-seda absolute -inset-[12%]">
          <span className="home-veu home-veu-1" />
          <span className="home-veu home-veu-2" />
          <span className="home-veu home-veu-3" />
          <span className="home-veu home-veu-4" />
        </div>
        <img src="/img/lardan-hero-vidro.webp" alt="" className="home-seda-vidro absolute inset-0 h-full w-full object-cover" decoding="async" />
        <span className="home-seda-feixe absolute inset-0" />
        <span className="home-seda-cursor absolute inset-0" />
        <span className="home-grao absolute inset-0 opacity-[0.07]" />
        <span className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-background" />
      </div>

      <div className="mx-auto grid min-h-[100svh] max-w-[88rem] grid-cols-1 items-center gap-10 px-5 pb-14 pt-28 md:min-h-[calc(100svh-7.25rem)] md:grid-cols-12 md:gap-8 md:px-10 md:pb-[clamp(1.25rem,calc(24svh-10rem),12rem)] md:pt-[clamp(5.75rem,10svh,7.5rem)]">
        <div data-abertura-copy className="md:col-span-7 lg:col-span-7">
          <div className="home-entra mb-9 flex items-center gap-4 md:mb-[clamp(1.5rem,4svh,2.75rem)]" style={{ ["--d" as string]: "0s" }}>
            <img src="/img/lardan-diamante.webp" alt="" aria-hidden className="h-8 w-auto [filter:brightness(.78)_saturate(1.3)] md:h-9" width={621} height={424} />
            <span className="h-7 w-px bg-foreground/25" aria-hidden />
            <span className="home-logo-brilho inline-block" role="img" aria-label="Lardan">
              <img src="/img/lardan-wordmark.webp" alt="" className="h-[1.3rem] w-auto [filter:brightness(.72)_saturate(1.35)] md:h-[1.6rem]" width={650} height={210} />
            </span>
          </div>
          <p className="home-entra text-[0.8125rem] uppercase tracking-[var(--tracking-brand)] text-foreground/70 md:text-[0.6875rem]" style={{ ["--d" as string]: "0.1s" }}>
            Semijoias · {EMPRESA.fundacao.replace("Fundada em ", "desde ")}
          </p>

          <h1
            id="home-abertura"
            className="mt-7 font-display text-[clamp(2.9rem,min(7.4vw,11.5svh),7.25rem)] md:mt-[clamp(1rem,3svh,1.75rem)] font-light leading-[0.94] tracking-[-0.02em] text-foreground"
          >
            <span className="home-linha">
              <span style={{ ["--d" as string]: "0.2s" }}>Todo brilho</span>
            </span>
            <span className="home-linha">
              <span style={{ ["--d" as string]: "0.32s" }}>começa</span>
            </span>
            <span className="home-linha">
              <span className="italic text-acao" style={{ ["--d" as string]: "0.5s" }}>
                em um lar.
              </span>
            </span>
          </h1>

          <p
            className="home-entra mt-9 max-w-md text-[0.98rem] leading-relaxed text-foreground/75 md:mt-[clamp(1.25rem,3.6svh,2.25rem)] md:text-base"
            style={{ ["--d" as string]: "0.9s" }}
          >
            Fabricação própria e curadoria de importação, com um banho de qualidade extrema e 2 anos
            de garantia. Por trás de cada peça, uma rede de mais de {REDE.consultoras} consultoras.
          </p>

          <div className="home-entra mt-10 flex flex-wrap items-center gap-x-8 gap-y-5 md:mt-[clamp(1.5rem,4svh,2.5rem)]" style={{ ["--d" as string]: "1.05s" }}>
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
            className="home-arco home-revela relative mx-auto aspect-[4/5] w-[86%] max-w-[30rem] overflow-hidden bg-secondary md:-my-6 md:h-[min(45rem,calc(100svh-13.25rem))] md:w-auto md:max-w-none"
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
            className="home-entra absolute -bottom-3 -left-2 hidden w-24 bg-card p-1.5 shadow-[0_30px_60px_-30px_oklch(0.29_0.02_30/0.45)] md:block lg:-left-10 lg:w-28"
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
            <figcaption className="px-0.5 pb-0.5 pt-1.5 text-[0.5rem] uppercase leading-snug tracking-[0.14em] text-muted-foreground">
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
