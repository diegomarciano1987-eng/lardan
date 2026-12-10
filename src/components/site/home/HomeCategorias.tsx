import { Link } from "@tanstack/react-router";
import { gsap, TituloRevela, useMotion } from "./motion";

export type CenaCategoria = {
  categoria: string;
  title: string;
  imageWebp: string;
  mobileImageWebp: string;
  imageAlt: string;
};

/**
 * Por onde começar: as categorias que a curadoria da home deixa visíveis,
 * em colunas altas que se abrem ao passar o mouse.
 */
export function HomeCategorias({ cenas }: { cenas: CenaCategoria[] }) {
  const ref = useMotion<HTMLElement>(({ el, reduz }) => {
    if (reduz) return;
    gsap.fromTo(
      el.querySelectorAll("[data-cat]"),
      { yPercent: 18, opacity: 0 },
      {
        yPercent: 0,
        opacity: 1,
        duration: 1.4,
        ease: "expo.out",
        stagger: 0.1,
        scrollTrigger: { trigger: el.querySelector("[data-cats]"), start: "top 85%" },
      },
    );
  });

  if (cenas.length === 0) return null;

  return (
    <section ref={ref} aria-labelledby="home-categorias" className="bg-background">
      <div className="mx-auto max-w-[88rem] px-5 py-24 md:px-10 md:py-36">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <TituloRevela
            id="home-categorias"
            text="Por onde começar."
            className="font-display text-[clamp(2.3rem,4.4vw,4.25rem)] font-light leading-none text-foreground"
          />
          <Link to="/colecoes" className="home-link-linha text-[0.72rem] uppercase tracking-[0.24em] text-foreground">
            Ver as coleções
          </Link>
        </div>

        <div data-cats className="home-cats mt-12 grid grid-cols-2 gap-3 md:mt-16 md:flex md:h-[34rem] md:gap-4">
          {cenas.map((c) => (
            <Link
              key={c.categoria}
              to="/semijoias/$categoria"
              params={{ categoria: c.categoria }}
              data-cat
              className="home-cat group relative block aspect-[3/4] overflow-hidden rounded-[1rem] bg-secondary md:aspect-auto md:h-full"
            >
              <picture>
                <source media="(max-width: 767px)" srcSet={c.mobileImageWebp} type="image/webp" />
                <img
                  src={c.imageWebp}
                  alt={c.imageAlt}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.4s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.05]"
                  loading="lazy"
                  decoding="async"
                />
              </picture>
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/0 to-black/0" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5 text-white md:p-7">
                <span className="font-display text-2xl font-light md:text-4xl">{c.title}</span>
                <span aria-hidden className="translate-x-[-6px] text-lg opacity-0 transition-all duration-500 group-hover:translate-x-0 group-hover:opacity-100">
                  →
                </span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
