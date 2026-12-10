import { Link } from "@tanstack/react-router";
import { VITRINE_NA_PELE, urlFotoHome, type FotoVitrine } from "@/lib/home-vitrine";
import { gsap, ocultarQuadro, TituloRevela, useMotion } from "./motion";

function Quadro({ foto, n, alto }: { foto: FotoVitrine; n: number; alto?: boolean }) {
  return (
    <figure data-quadro className="group">
      <div className={`home-quadro relative overflow-hidden bg-secondary ${alto ? "aspect-[3/4]" : "aspect-[4/5]"}`}>
        <img
          src={urlFotoHome(foto.media)}
          alt={`${foto.nome}, semijoia Lardan em uso`}
          className="h-full w-full scale-[1.06] object-cover transition-transform duration-[1.6s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-100"
          loading="lazy"
          decoding="async"
          width={1200}
          height={1200}
          onError={ocultarQuadro}
        />
      </div>
      <figcaption className="mt-3 flex items-baseline justify-between gap-4 text-[0.64rem] uppercase tracking-[0.22em] text-muted-foreground">
        <span className="text-foreground/80">{foto.nome}</span>
        <span className="shrink-0 tabular-nums">{String(n).padStart(2, "0")}</span>
      </figcaption>
    </figure>
  );
}

/**
 * II — Na pele. Primeira vitrine de exposição: fotografias de uso em três
 * colunas que correm em velocidades diferentes. Sem preço, sem compra.
 */
export function HomeVitrineNaPele() {
  const fotos = VITRINE_NA_PELE;
  const colunas: FotoVitrine[][] = [[], [], []];
  fotos.forEach((f, i) => colunas[i % 3]?.push(f));

  const ref = useMotion<HTMLElement>(({ el, reduz, mm }) => {
    if (reduz) return;
    mm.add("(min-width: 768px)", () => {
      const velocidades = [-10, 8, -18];
      el.querySelectorAll<HTMLElement>("[data-coluna]").forEach((c, i) => {
        const v = velocidades[i] ?? 0;
        gsap.fromTo(
          c,
          { yPercent: -v / 2 },
          {
            yPercent: v / 2,
            ease: "none",
            scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true },
          },
        );
      });
    });
    el.querySelectorAll<HTMLElement>(".home-quadro").forEach((q) => {
      gsap.fromTo(
        q,
        { clipPath: "inset(14% 8% 14% 8%)" },
        {
          clipPath: "inset(0% 0% 0% 0%)",
          ease: "expo.out",
          duration: 1.6,
          scrollTrigger: { trigger: q, start: "top 92%" },
        },
      );
    });
  });

  return (
    <section ref={ref} aria-labelledby="home-na-pele" className="overflow-hidden bg-background">
      <div className="mx-auto max-w-[88rem] px-5 pb-24 md:px-10 md:pb-44">
        <header className="grid gap-8 border-t border-foreground/10 pt-16 md:grid-cols-12 md:pt-24">
          <div className="md:col-span-7">
            <p className="home-capitulo">
              <span>II</span> Na pele
            </p>
            <TituloRevela
              id="home-na-pele"
              text={"Feitas para serem\nvistas de perto."}
              className="mt-6 font-display text-[clamp(2.6rem,5.4vw,5.25rem)] font-light leading-[0.98] text-foreground"
            />
          </div>
          <p className="self-end text-base leading-relaxed text-muted-foreground md:col-span-4 md:col-start-9">
            Algumas das peças mais recentes do catálogo Lardan, fotografadas como devem ser vistas: em uso,
            no dia a dia de quem as escolhe.
          </p>
        </header>

        <div className="mt-16 grid grid-cols-2 gap-x-4 gap-y-10 md:mt-28 md:grid-cols-3 md:gap-x-10">
          {colunas.map((col, ci) => (
            <div
              key={ci}
              data-coluna
              className={`flex flex-col gap-10 md:gap-16 ${ci === 1 ? "md:pt-40" : ""} ${ci === 2 ? "col-span-2 grid grid-cols-2 gap-x-4 md:col-span-1 md:flex md:pt-12" : ""}`}
            >
              {col.map((foto, i) => (
                <Quadro key={foto.media} foto={foto} n={fotos.indexOf(foto) + 1} alto={(ci + i) % 2 === 0} />
              ))}
            </div>
          ))}
        </div>

        <div className="mt-20 flex justify-center md:mt-28">
          <Link to="/semijoias" className="home-link-linha text-[0.72rem] uppercase tracking-[0.24em] text-foreground">
            Conheça as semijoias Lardan
          </Link>
        </div>
      </div>
    </section>
  );
}
