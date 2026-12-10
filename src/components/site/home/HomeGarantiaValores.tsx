import { EMPRESA, VALORES } from "@/lib/institucional";
import { gsap, TextoAcende, useMotion } from "./motion";

/**
 * VII — A garantia e os valores. O "2" gigante se desenha em contorno; os
 * valores oficiais entram como um índice, com a régua rosé se traçando.
 */
export function HomeGarantiaValores() {
  const ref = useMotion<HTMLElement>(({ el, reduz }) => {
    if (reduz) return;
    const contorno = el.querySelector<SVGTextElement>("[data-contorno]");
    if (contorno) {
      gsap.fromTo(
        contorno,
        { strokeDashoffset: 1400, fillOpacity: 0 },
        {
          strokeDashoffset: 0,
          fillOpacity: 1,
          ease: "none",
          scrollTrigger: { trigger: contorno, start: "top 85%", end: "center 45%", scrub: 0.8 },
        },
      );
    }
    el.querySelectorAll<HTMLElement>("[data-valor]").forEach((v) => {
      const regua = v.querySelector("[data-regua]");
      const tl = gsap.timeline({ scrollTrigger: { trigger: v, start: "top 92%" } });
      if (regua) tl.fromTo(regua, { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: "expo.out" }, 0);
      tl.fromTo(v.querySelector("[data-valor-texto]"), { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 1, ease: "expo.out" }, 0.08);
    });
  });

  const [principal, ...demais] = VALORES;
  const destaque = principal.replace(/\s*\(.*\)\s*/, "");

  return (
    <section ref={ref} aria-labelledby="home-garantia" className="bg-background">
      {/* Garantia */}
      <div className="mx-auto grid max-w-[88rem] items-center gap-10 px-5 py-24 md:grid-cols-12 md:px-10 md:py-36">
        <div className="md:col-span-5">
          <svg viewBox="0 0 400 420" className="mx-auto w-[62%] max-w-[22rem] md:w-full" role="img" aria-label="2 anos">
            <text
              data-contorno
              x="50%"
              y="88%"
              textAnchor="middle"
              className="font-display"
              style={{
                fontSize: 480,
                fontWeight: 300,
                fill: "var(--primary)",
                stroke: "var(--primary)",
                strokeWidth: 1.2,
                strokeDasharray: 1400,
              }}
            >
              2
            </text>
          </svg>
        </div>
        <div className="md:col-span-6 md:col-start-7">
          <p className="home-capitulo">
            <span>VII</span> Garantia
          </p>
          <h2 id="home-garantia" className="mt-6 font-display text-[clamp(2.6rem,5vw,4.75rem)] font-light leading-[0.98] text-foreground">
            <span className="sr-only">2 </span>anos de garantia,
            <br />
            <span className="italic text-primary">em cada peça.</span>
          </h2>
          <TextoAcende text={EMPRESA.paragrafos[1]} className="mt-10 max-w-xl text-lg leading-relaxed text-foreground/85" />
        </div>
      </div>

      {/* Valores */}
      <div className="border-t border-foreground/10">
        <div className="mx-auto max-w-[88rem] px-5 py-24 md:px-10 md:py-36">
          <div className="grid gap-12 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="md:sticky md:top-32">
                <p className="brand-eyebrow">Nosso valor mais importante</p>
                <p className="mt-6 font-display text-[clamp(2.4rem,4.6vw,4.5rem)] font-light italic leading-[1.02] text-foreground">
                  {destaque}.
                </p>
                <div className="rose-rule mt-10 w-24" />
              </div>
            </div>
            <ol className="md:col-span-7">
              {demais.map((v, i) => (
                <li key={v} data-valor className="relative py-5 md:py-6">
                  <span data-regua aria-hidden className="absolute inset-x-0 top-0 block h-px origin-left bg-foreground/15" />
                  <div data-valor-texto className="flex items-baseline gap-6">
                    <span className="w-8 shrink-0 font-display text-sm italic text-primary">{String(i + 2).padStart(2, "0")}</span>
                    <span className="font-display text-[clamp(1.35rem,2.2vw,2rem)] font-light leading-snug text-foreground">{v}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
