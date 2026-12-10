import { Link } from "@tanstack/react-router";
import { DANIEL, LARISSA } from "@/lib/institucional";
import { danielPortrait, larissaPortrait } from "../retratos";
import { gsap, TituloRevela, useMotion } from "./motion";

type Pessoa = typeof DANIEL | typeof LARISSA;

function Retrato({ pessoa, src, w, h }: { pessoa: Pessoa; src: string | null; w?: number | undefined; h?: number | undefined }) {
  return (
    <figure data-retrato className="relative overflow-hidden rounded-t-[999px] bg-secondary">
      {src ? (
        <img src={src} alt={pessoa.alt} width={w} height={h} className="aspect-[4/5] w-full object-cover" loading="lazy" decoding="async" />
      ) : (
        <div className="aspect-[4/5] w-full" />
      )}
    </figure>
  );
}

function Bloco({ pessoa, src, w, h, deslocado }: { pessoa: Pessoa; src: string | null; w?: number | undefined; h?: number | undefined; deslocado?: boolean }) {
  return (
    <article data-pessoa className={deslocado ? "md:mt-48" : ""}>
      <Retrato pessoa={pessoa} src={src} w={w} h={h} />
      <h3 className="mt-8 font-display text-3xl font-light text-foreground md:text-4xl">{pessoa.nome}</h3>
      <p className="mt-2 text-[0.66rem] uppercase leading-relaxed tracking-[0.24em] text-muted-foreground">{pessoa.cargo}</p>
      <blockquote className="mt-8 border-l border-primary/60 pl-6 font-display text-2xl font-light italic leading-snug text-foreground md:text-[1.75rem]">
        “{pessoa.citacao}”
      </blockquote>
      <p className="mt-8 max-w-prose text-[0.98rem] leading-relaxed text-muted-foreground">{pessoa.paragrafos[0]}</p>
    </article>
  );
}

/**
 * V — Fundadores. Dois retratos oficiais em arco; o da direita corre mais
 * devagar, criando profundidade. Texto oficial, sem reescrita.
 */
export function HomeFundadores() {
  const ref = useMotion<HTMLElement>(({ el, reduz, mm }) => {
    if (reduz) return;
    el.querySelectorAll<HTMLElement>("[data-retrato]").forEach((r) => {
      gsap.fromTo(
        r,
        { clipPath: "inset(30% 12% 0% 12% round 999px 999px 0 0)" },
        {
          clipPath: "inset(0% 0% 0% 0% round 999px 999px 0 0)",
          duration: 1.6,
          ease: "expo.out",
          scrollTrigger: { trigger: r, start: "top 88%" },
        },
      );
    });
    mm.add("(min-width: 768px)", () => {
      const [, segundo] = el.querySelectorAll<HTMLElement>("[data-pessoa]");
      if (segundo)
        gsap.fromTo(
          segundo,
          { y: 80 },
          { y: -80, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } },
        );
    });
  });

  return (
    <section ref={ref} aria-labelledby="home-fundadores" className="bg-secondary/50">
      <div className="mx-auto max-w-[88rem] px-5 py-24 md:px-10 md:py-40">
        <header className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-8">
            <p className="home-capitulo">
              <span>V</span> Fundadores
            </p>
            <TituloRevela
              id="home-fundadores"
              text={"Uma história que começou\npela família."}
              className="mt-6 font-display text-[clamp(2.6rem,5.4vw,5.25rem)] font-light leading-[0.98] text-foreground"
            />
          </div>
        </header>

        <div className="mt-16 grid gap-20 md:mt-24 md:grid-cols-2 md:gap-16 lg:gap-28">
          <Bloco pessoa={DANIEL} src={danielPortrait.src} w={danielPortrait.width} h={danielPortrait.height} />
          <Bloco pessoa={LARISSA} src={larissaPortrait.src} w={larissaPortrait.width} h={larissaPortrait.height} deslocado />
        </div>

        <div className="mt-20 text-center md:mt-10">
          <Link to="/a-lardan" className="home-link-linha text-[0.72rem] uppercase tracking-[0.24em] text-foreground">
            Ler a história completa
          </Link>
        </div>
      </div>
    </section>
  );
}
