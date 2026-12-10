import { Link } from "@tanstack/react-router";
import { EMPRESA } from "@/lib/institucional";
import { TextoAcende, TituloRevela } from "./motion";

/**
 * I — Quem somos. Texto oficial (sem reescrita), aceso palavra por palavra
 * conforme a rolagem; o título fica preso à esquerda enquanto o texto passa.
 */
export function HomeManifesto() {
  return (
    <section aria-labelledby="home-manifesto" className="bg-background">
      <div className="mx-auto grid max-w-[88rem] gap-12 px-5 pt-14 pb-24 md:grid-cols-12 md:gap-10 md:px-10 md:pt-20 md:pb-40">
        <header className="md:col-span-4">
          <div className="md:sticky md:top-32">
            <p className="home-capitulo">
              <span>I</span> Quem somos
            </p>
            <TituloRevela
              id="home-manifesto"
              text={"Somos\nLARDAN."}
              className="mt-6 font-display text-[clamp(3rem,6vw,5.75rem)] font-light leading-[0.95] text-foreground"
            />
            <div className="rose-rule mt-10 w-24" />
          </div>
        </header>

        <div className="space-y-12 md:col-span-7 md:col-start-6 md:space-y-16">
          <TextoAcende
            text={EMPRESA.paragrafos[0]}
            className="font-display text-[clamp(1.55rem,2.6vw,2.45rem)] font-light leading-[1.28] text-foreground"
          />
          <TextoAcende
            text={EMPRESA.paragrafos[4]}
            className="font-display text-[clamp(1.35rem,2.1vw,2rem)] font-light italic leading-[1.32] text-foreground/90"
          />
          <Link to="/a-lardan" className="home-link-linha inline-block text-[0.72rem] uppercase tracking-[0.24em] text-foreground">
            Conheça a marca
          </Link>
        </div>
      </div>
    </section>
  );
}
