import { gsap, ScrollTrigger, useMotion } from "./motion";

const ITENS = ["Anéis", "Colares", "Pulseiras", "Brincos", "Relógios", "2 anos de garantia", "Fabricação própria", "Consignado"];

function Losango() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="mx-7 inline-block h-3 w-3 align-middle text-primary md:mx-10 md:h-3.5 md:w-3.5">
      <path d="M10 1 19 10 10 19 1 10Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

/**
 * Faixa corrida entre seções. Gira sozinha em CSS; ao rolar, inclina com a
 * velocidade da rolagem e volta ao repouso.
 */
export function HomeFaixa() {
  const ref = useMotion<HTMLDivElement>(({ el, reduz }) => {
    if (reduz) return;
    const trilho = el.querySelector("[data-trilho]");
    const inclina = gsap.quickTo(trilho, "skewX", { duration: 0.5, ease: "power3.out" });
    ScrollTrigger.create({
      trigger: el,
      start: "top bottom",
      end: "bottom top",
      onUpdate: (self) => inclina(gsap.utils.clamp(-8, 8, self.getVelocity() / -260)),
      onLeave: () => inclina(0),
      onLeaveBack: () => inclina(0),
    });
  });

  const linha = (
    <span className="inline-flex shrink-0 items-center">
      {ITENS.map((t) => (
        <span key={t} className="inline-flex items-center">
          {t}
          <Losango />
        </span>
      ))}
    </span>
  );

  return (
    <div ref={ref} aria-hidden className="overflow-hidden border-b border-foreground/10 bg-background py-7 md:py-10">
      <div data-trilho className="will-change-transform">
        <div className="home-marquee flex w-max whitespace-nowrap font-display text-[clamp(2rem,5vw,4.5rem)] font-light italic leading-none text-foreground/85">
          {linha}
          {linha}
        </div>
      </div>
    </div>
  );
}
