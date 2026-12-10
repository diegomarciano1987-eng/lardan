/**
 * Movimento da página inicial: rolagem suave (Lenis) + GSAP ScrollTrigger.
 *
 * Só roda no navegador e só na home (a rolagem suave é desligada ao sair).
 * Com "reduzir movimento" ligado, tudo aparece parado e completo.
 * A abertura usa animação em CSS (sem piscar antes da hidratação); daqui
 * para baixo, o que está fora da tela é animado pelo GSAP.
 */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useRef, type ElementType, type ReactNode, type SyntheticEvent } from "react";

let registrado = false;
function registrar() {
  if (registrado || typeof window === "undefined") return;
  gsap.registerPlugin(ScrollTrigger);
  registrado = true;
}

export function reduzMovimento() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Rolagem suave da home, sincronizada com o ScrollTrigger. Desmonta ao sair da página. */
export function RolagemSuave() {
  useEffect(() => {
    registrar();
    if (reduzMovimento()) return;
    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 300);
    return () => {
      window.clearTimeout(t);
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, []);
  return null;
}

/** Cria animações GSAP num escopo e limpa tudo ao desmontar. */
export function useMotion<T extends HTMLElement = HTMLElement>(
  fn: (ctx: { el: T; reduz: boolean; mm: gsap.MatchMedia }) => void,
  deps: unknown[] = [],
) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    registrar();
    const el = ref.current;
    if (!el) return;
    const reduz = reduzMovimento();
    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => fn({ el, reduz, mm }), el);
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 160);
    return () => {
      window.clearTimeout(t);
      mm.revert();
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

/* ------------- Título que sobe palavra por palavra, saindo de uma máscara ------------- */
export function TituloRevela({
  text,
  as: Tag = "h2",
  className = "",
  id,
  stagger = 0.055,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  id?: string;
  stagger?: number;
}) {
  const ref = useMotion(
    ({ el, reduz }) => {
      if (reduz) return;
      const palavras = el.querySelectorAll<HTMLElement>("[data-w]");
      gsap.fromTo(
        palavras,
        { yPercent: 112, rotate: 3 },
        {
          yPercent: 0,
          rotate: 0,
          duration: 1.2,
          ease: "expo.out",
          stagger,
          scrollTrigger: { trigger: el, start: "top 88%" },
        },
      );
    },
    [text],
  );
  const linhas = text.split("\n");
  return (
    <Tag ref={ref} id={id} className={className} aria-label={text.replace(/\n/g, " ")}>
      {linhas.map((linha, li) => (
        <span key={li} className="block" aria-hidden="true">
          {linha.split(" ").map((w, i) => (
            <span key={i} className="-mb-[0.14em] inline-block overflow-hidden pb-[0.14em] align-top">
              <span data-w className="inline-block will-change-transform">
                {w}
                {" "}
              </span>
            </span>
          ))}
        </span>
      ))}
    </Tag>
  );
}

/* ------------- Parágrafo que acende palavra por palavra conforme a rolagem ------------- */
export function TextoAcende({ text, className = "" }: { text: string; className?: string }) {
  const ref = useMotion<HTMLParagraphElement>(
    ({ el, reduz }) => {
      if (reduz) return;
      gsap.fromTo(
        el.querySelectorAll("[data-s]"),
        { opacity: 0.16 },
        {
          opacity: 1,
          stagger: 0.08,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top 82%", end: "bottom 52%", scrub: 0.6 },
        },
      );
    },
    [text],
  );
  return (
    <p ref={ref} className={className}>
      {text.split(" ").map((w, i) => (
        <span key={i} data-s>
          {w}{" "}
        </span>
      ))}
    </p>
  );
}

/* ------------- Entrada: sobe e ganha nitidez ------------- */
export function Surge({
  children,
  className = "",
  y = 48,
  stagger = 0,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  y?: number;
  stagger?: number;
  as?: ElementType;
}) {
  const ref = useMotion(({ el, reduz }) => {
    if (reduz) return;
    const alvos = stagger ? Array.from(el.children) : [el];
    gsap.fromTo(
      alvos,
      { y, opacity: 0, filter: "blur(10px)" },
      {
        y: 0,
        opacity: 1,
        filter: "blur(0px)",
        duration: 1.25,
        ease: "expo.out",
        stagger,
        clearProps: "filter",
        scrollTrigger: { trigger: el, start: "top 90%" },
      },
    );
  });
  return (
    <Tag ref={ref} className={className}>
      {children}
    </Tag>
  );
}

/* ------------- Contador que sobe ao aparecer ------------- */
export function Contador({
  ate,
  prefixo = "",
  sufixo = "",
  className = "",
}: {
  ate: number;
  prefixo?: string;
  sufixo?: string;
  className?: string;
}) {
  const fmt = (v: number) => `${prefixo}${Math.round(v).toLocaleString("pt-BR")}${sufixo}`;
  const ref = useMotion<HTMLSpanElement>(
    ({ el, reduz }) => {
      if (reduz) return;
      const o = { v: 0 };
      gsap.to(o, {
        v: ate,
        duration: 2.2,
        ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 92%" },
        onUpdate: () => {
          el.textContent = fmt(o.v);
        },
      });
    },
    [ate],
  );
  return (
    <span ref={ref} className={className}>
      {fmt(ate)}
    </span>
  );
}

/** Esconde o quadro inteiro quando a foto não carrega (foto arquivada, por exemplo). */
export function ocultarQuadro(e: SyntheticEvent<HTMLImageElement>) {
  const quadro = e.currentTarget.closest<HTMLElement>("[data-quadro]");
  if (quadro) quadro.style.display = "none";
}

export { gsap, ScrollTrigger };
