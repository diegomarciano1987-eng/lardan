import { Link } from "@tanstack/react-router";
import { VITRINE_PECA_A_PECA, urlFotoHome } from "@/lib/home-vitrine";
import { gsap, ocultarQuadro, TituloRevela, useMotion } from "./motion";

/**
 * VI — Peça a peça. Segunda vitrine de exposição: a peça sozinha em fundo
 * branco. No computador o trilho corre na horizontal com a seção presa e a
 * peça que cruza o centro cresce; no celular, deslize lateral com encaixe.
 */
export function HomeVitrinePecas() {
  const pecas = VITRINE_PECA_A_PECA;

  const ref = useMotion<HTMLElement>(({ el, reduz, mm }) => {
    if (reduz) return;
    mm.add("(min-width: 1024px)", () => {
      const trilho = el.querySelector<HTMLElement>("[data-trilho]");
      const palco = el.querySelector<HTMLElement>("[data-palco]");
      const contador = el.querySelector<HTMLElement>("[data-contador]");
      if (!trilho || !palco) return;
      const distancia = () => trilho.scrollWidth - window.innerWidth;
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: palco,
          start: "top top",
          end: () => `+=${distancia() * 1.1}`,
          pin: true,
          scrub: 0.9,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (!contador) return;
            const atual = Math.min(pecas.length, Math.max(1, Math.round(self.progress * (pecas.length - 1)) + 1));
            contador.textContent = String(atual).padStart(2, "0");
          },
        },
      });
      tl.to(trilho, { x: () => -distancia(), ease: "none" });
      trilho.querySelectorAll<HTMLElement>("[data-peca-img]").forEach((img) => {
        gsap.fromTo(
          img,
          { scale: 0.82 },
          {
            scale: 1,
            ease: "sine.inOut",
            yoyo: true,
            repeat: 1,
            scrollTrigger: { trigger: img, containerAnimation: tl, start: "left right", end: "right left", scrub: true },
          },
        );
      });
    });
  });

  return (
    <section ref={ref} aria-labelledby="home-pecas" className="relative bg-white">
      <div className="mx-auto max-w-[88rem] px-5 pt-24 md:px-10 md:pt-36">
        <header className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-7">
            <p className="home-capitulo">
              <span>VI</span> Peça a peça
            </p>
            <TituloRevela
              id="home-pecas"
              text={"O detalhe é\na assinatura."}
              className="mt-6 font-display text-[clamp(2.6rem,5.4vw,5.25rem)] font-light leading-[0.98] text-foreground"
            />
          </div>
          <p className="self-end text-base leading-relaxed text-muted-foreground md:col-span-4 md:col-start-9">
            Peças recém-chegadas ao catálogo Lardan, apresentadas uma a uma. Cada uma com 2 anos de garantia.
          </p>
        </header>
      </div>

      <div data-palco className="relative overflow-hidden lg:flex lg:h-[100svh] lg:flex-col lg:justify-center">
        <ol
          data-trilho
          className="home-trilho-celular mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-6 lg:mt-0 lg:w-max lg:snap-none lg:gap-6 lg:overflow-visible lg:px-[max(2.5rem,calc((100vw-88rem)/2+2.5rem))] lg:pb-0"
        >
          {pecas.map((p, i) => (
            <li key={p.media} data-quadro className="w-[78vw] shrink-0 snap-center sm:w-[46vw] lg:w-[30vw] xl:w-[27vw]">
              <div className="relative aspect-square overflow-hidden bg-white">
                <img
                  data-peca-img
                  src={urlFotoHome(p.media)}
                  alt={`${p.nome}, semijoia Lardan`}
                  className="h-full w-full object-contain"
                  loading="lazy"
                  decoding="async"
                  width={1200}
                  height={1200}
                  onError={ocultarQuadro}
                />
              </div>
              <div className="mt-5 flex items-baseline gap-4 border-t border-foreground/10 pt-4">
                <span className="font-display text-lg italic text-primary">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <p className="font-display text-xl font-light leading-snug text-foreground md:text-2xl">{p.nome}</p>
                  <p className="mt-1 text-[0.62rem] uppercase tracking-[0.24em] text-muted-foreground">{p.categoria}</p>
                </div>
              </div>
            </li>
          ))}
          <li className="flex w-[70vw] shrink-0 snap-center items-center justify-center sm:w-[40vw] lg:w-[26vw]">
            <div className="text-center">
              <p className="font-display text-3xl font-light italic text-foreground md:text-4xl">e muito mais.</p>
              <Link to="/semijoias" className="btn-premium mt-8">
                Ver as semijoias
              </Link>
            </div>
          </li>
        </ol>

        <div aria-hidden className="mx-auto mt-10 hidden w-full max-w-[88rem] items-center justify-between px-10 text-[0.66rem] uppercase tracking-[0.26em] text-muted-foreground lg:flex">
          <span>
            <span data-contador className="font-display text-2xl tracking-normal text-foreground">01</span> / {String(pecas.length).padStart(2, "0")}
          </span>
          <span>Role para ver</span>
        </div>
      </div>
      <div className="h-20 md:h-28" />
    </section>
  );
}
