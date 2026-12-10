import { Link } from "@tanstack/react-router";
import mulherCaixa from "@/assets/lardan-sessao2-mulher-caixa-final.webp.asset.json";
import { gsap, TituloRevela, useMotion } from "./motion";

/**
 * Convite final (Seja Lardan). A folha escura nasce de um recorte arredondado
 * e se abre até as bordas; a foto ao fundo respira devagar.
 */
export function HomeConvite() {
  const ref = useMotion<HTMLElement>(({ el, reduz }) => {
    if (reduz) return;
    gsap.fromTo(
      el.querySelector("[data-cortina]"),
      { clipPath: "inset(6% 4% 0% 4% round 40px)" },
      {
        clipPath: "inset(0% 0% 0% 0% round 0px)",
        ease: "none",
        scrollTrigger: { trigger: el, start: "top 95%", end: "top 20%", scrub: 0.8 },
      },
    );
    gsap.fromTo(
      el.querySelector("[data-fundo]"),
      { scale: 1.18, yPercent: -6 },
      { scale: 1.02, yPercent: 6, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } },
    );
  });

  return (
    <section ref={ref} aria-labelledby="home-seja-lardan" className="bg-background">
      <div data-cortina className="relative isolate overflow-hidden bg-trust-background text-trust-foreground">
        <img
          data-fundo
          src={mulherCaixa.url}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 h-full w-full object-cover opacity-45"
          loading="lazy"
          decoding="async"
        />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-trust-background via-trust-background/85 to-trust-background/20" />
        <div aria-hidden className="home-grao pointer-events-none absolute inset-0 -z-10" />

        <div className="mx-auto max-w-[88rem] px-5 py-28 md:px-10 md:py-44">
          <div className="max-w-2xl">
            <p className="home-capitulo home-capitulo-claro">Seja Lardan</p>
            <TituloRevela
              id="home-seja-lardan"
              text={"Construa a sua história\ncom a Lardan."}
              className="mt-6 font-display text-[clamp(2.6rem,5.4vw,5.25rem)] font-light leading-[0.98]"
            />
            <p className="mt-8 max-w-lg text-base leading-relaxed text-trust-muted">
              A Consultora Lardan vende semijoias da marca e conta com produto, garantia de 2 anos, peças em
              consignado (sem um real de investimento para iniciar), treinamento e tecnologia para organizar
              clientes, vendas e recebimentos. Cada candidatura passa por análise, sem promessa de renda
              garantida.
            </p>
            <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-5">
              <Link to="/seja-lardan" className="btn-premium">
                Quero me candidatar
              </Link>
              <Link to="/a-lardan" className="home-link-linha text-[0.72rem] uppercase tracking-[0.24em] text-trust-foreground">
                Conhecer a marca antes
              </Link>
            </div>
            <p className="mt-14 text-sm text-trust-muted">
              Antes de decidir, conheça{" "}
              <Link to="/a-lardan" className="underline underline-offset-4 hover:text-trust-foreground">
                a história da marca
              </Link>
              ,{" "}
              <Link to="/semijoias" className="underline underline-offset-4 hover:text-trust-foreground">
                as semijoias Lardan
              </Link>{" "}
              e{" "}
              <Link to="/colecoes" className="underline underline-offset-4 hover:text-trust-foreground">
                as coleções
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
