import * as React from "react";
import { Link } from "@tanstack/react-router";
import { EMPRESA, REDE } from "@/lib/institucional";
import { CENAS_ABERTURA, urlFotoHome } from "@/lib/home-vitrine";
import editorialMulher from "@/assets/lardan-editorial-mulher.webp.asset.json";
import { gsap, reduzMovimento, useMotion } from "./motion";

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
            </span>{" "}
            <span className="home-linha">
              <span style={{ ["--d" as string]: "0.32s" }}>começa</span>
            </span>{" "}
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

        <CenasAbertura />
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

/** Tempo de cada cena (ms). A barrinha da legenda conta esse tempo e, ao terminar, passa a cena. */
const DURACAO_CENA = 7000;
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Retrato com a peça + medalhão com a mesma peça sozinha. A troca de cena abre de baixo para cima
 * dentro do arco (cortina), com aproximação lenta da foto, um feixe de luz que atravessa e o
 * medalhão que se abre em círculo. Para no passar do mouse, com a aba escondida ou fora da tela;
 * com "reduzir movimento" fica parada na primeira cena (as linhas da legenda trocam à mão).
 */
function CenasAbertura() {
  const cenas = CENAS_ABERTURA;
  const [atual, setAtual] = React.useState(0);
  const [anterior, setAnterior] = React.useState<number | null>(null);
  const [mouse, setMouse] = React.useState(false);
  const [visivel, setVisivel] = React.useState(true);
  const caixa = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = caixa.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisivel(Boolean(e?.isIntersecting)), { threshold: 0.15 });
    io.observe(el);
    const aba = () => setVisivel(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", aba);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", aba); };
  }, []);

  const ir = React.useCallback((n: number) => {
    setAtual((a) => {
      const prox = ((n % cenas.length) + cenas.length) % cenas.length;
      if (prox !== a) setAnterior(a);
      return prox;
    });
  }, [cenas.length]);

  const cena = cenas[atual]!;
  const pausado = mouse || !visivel;
  const umaVolta = `${cena.nome} · Lardan · `;
  const textoAnel = (umaVolta.length < 34 ? umaVolta.repeat(2) : umaVolta).toUpperCase();

  return (
    <div
      ref={caixa}
      className="relative md:col-span-5"
      data-pausado={pausado ? "sim" : "nao"}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setMouse(true); }}
      onPointerLeave={() => setMouse(false)}
    >
      <figure
        data-abertura-foto
        className="home-arco home-revela relative mx-auto aspect-[4/5] w-[86%] max-w-[30rem] overflow-hidden bg-secondary md:-my-6 md:h-[min(45rem,calc(100svh-13.25rem))] md:w-auto md:max-w-none"
        style={{ ["--d" as string]: "0.25s" }}
        aria-roledescription="carrossel"
        aria-label="Semijoias Lardan na pele"
      >
        {cenas.map((c, i) => (
          <div
            key={c.retrato}
            className={`home-cena ${i === atual ? (anterior === null ? "is-ativa is-primeira" : "is-ativa") : i === anterior ? "is-saindo" : ""}`}
            aria-hidden={i !== atual}
          >
            <img
              src={urlFotoHome(c.retrato)}
              alt={i === atual ? `${c.nome}, semijoia Lardan na pele` : ""}
              className="h-full w-full object-cover"
              fetchPriority={i === 0 ? "high" : "low"}
              decoding="async"
              width={1200}
              height={1200}
              onError={(e) => { e.currentTarget.src = editorialMulher.url; }}
            />
          </div>
        ))}
        <span key={`brilho-${atual}`} aria-hidden className={`home-cena-brilho ${anterior === null ? "is-primeira" : ""}`} />

        <figcaption className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/50 via-black/15 to-transparent px-6 pb-5 pt-20 text-white/90">
          <div className="flex items-end justify-between gap-4">
            <span key={`nome-${atual}`} className="home-cena-nome block overflow-hidden text-[0.66rem] uppercase tracking-[0.24em]" aria-live="polite">
              <span className="block">{cena.nome}</span>
            </span>
            <span className="num shrink-0 text-[0.66rem] tracking-[0.24em]">
              {pad(atual + 1)} <span className="text-white/45">/ {pad(cenas.length)}</span>
            </span>
          </div>
          {cenas.length > 1 && (
            <div className="mt-3 flex gap-2" role="tablist" aria-label="Escolher a peça">
              {cenas.map((c, i) => (
                <button
                  key={c.retrato}
                  type="button"
                  role="tab"
                  aria-selected={i === atual}
                  aria-label={c.nome}
                  onClick={() => ir(i)}
                  className="relative h-5 flex-1 cursor-pointer"
                >
                  <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/30" />
                  {i === atual ? (
                    <span
                      key={`barra-${atual}`}
                      className="home-cena-barra absolute left-0 top-1/2 h-px -translate-y-1/2 bg-white"
                      style={{ ["--dur" as string]: `${DURACAO_CENA}ms` }}
                      onAnimationEnd={() => ir(atual + 1)}
                    />
                  ) : i < atual ? (
                    <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/70" />
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </figcaption>
      </figure>

      {/* Medalhão: a mesma peça sozinha, com o nome girando em volta */}
      <div
        data-abertura-detalhe
        className="home-entra home-medalhao absolute bottom-[21%] left-0 z-10 size-[5.75rem] md:bottom-[16%] md:-left-10 md:size-[9.5rem] lg:-left-16 lg:size-[11rem]"
        style={{ ["--d" as string]: "1.2s" }}
        aria-hidden
      >
        <span className="home-medalhao-vidro absolute inset-0 rounded-full" />
        <svg viewBox="0 0 200 200" className="home-medalhao-anel absolute inset-0 h-full w-full">
          <defs>
            <path id="home-anel-caminho" d="M100,100 m-86,0 a86,86 0 1,1 172,0 a86,86 0 1,1 -172,0" />
          </defs>
          <text className="fill-current text-[10px] uppercase">
            <textPath key={`anel-${atual}`} href="#home-anel-caminho" textLength={540} lengthAdjust="spacing">
              {textoAnel}
            </textPath>
          </text>
        </svg>
        <div className="home-medalhao-joia absolute inset-[17%] overflow-hidden rounded-full">
          {cenas.map((c, i) => (
            <img
              key={c.peca}
              src={urlFotoHome(c.peca)}
              alt=""
              className={`home-medalhao-peca absolute inset-0 h-full w-full object-contain p-[10%] ${i === atual ? "is-ativa" : i === anterior ? "is-saindo" : ""}`}
              loading="lazy"
              decoding="async"
              width={600}
              height={600}
              onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
            />
          ))}
          <span key={`reflexo-${atual}`} className="home-medalhao-reflexo absolute inset-0" />
        </div>
        <span className="home-estrela home-estrela-1" />
        <span className="home-estrela home-estrela-2" />
        <span className="home-estrela home-estrela-3" />
      </div>
    </div>
  );
}
