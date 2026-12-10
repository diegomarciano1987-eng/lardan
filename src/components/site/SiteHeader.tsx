import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { HeaderAcoes } from "./HeaderAcoes";
import { NAV_ITEMS } from "@/lib/brand";
import { SocialLinks } from "./SocialLinks";
import diamante from "@/assets/lardan-diamante.webp.asset.json";
import { Button } from "@/components/ui/button";
import { useEcossistemaLardan } from "./EcossistemaLardan";

function NavLink({
  to,
  label,
  onNavigate,
}: {
  to: string;
  label: string;
  onNavigate?: () => void;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const active = to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
  return (
    <Link
      to={to}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className="group relative px-4 py-2 text-[0.6875rem] tracking-[0.22em] uppercase text-foreground/70 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      {label}
      <span
        aria-hidden
        className={`absolute inset-x-4 bottom-0 h-px origin-left bg-foreground/60 transition-transform duration-300 ${
          active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
        }`}
      />
    </Link>
  );
}

export function SiteHeader({ branded = false }: { branded?: boolean }) {
  const [open, setOpen] = useState(false);
  const [rolou, setRolou] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isHome = pathname === "/";
  const { abrirEcossistema } = useEcossistemaLardan();

  useEffect(() => {
    const medir = () => {
      if (!isHome) {
        setRolou(true);
        return;
      }
      // Na home, o fundo do menu aparece assim que a abertura começa a sair
      // (o conteúdo passa por baixo do menu e precisa de contraste).
      const limiar = window.innerHeight * 0.55;
      setRolou(window.scrollY > limiar);
    };
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
    };
  }, [isHome]);

  return (
    <header
      className={`fixed inset-x-0 z-50 flex items-center justify-center px-5 transition-[background-color,border-color,box-shadow,top] duration-500 ${
        branded
          ? "top-0 h-[4.5rem] border-b border-foreground/10 bg-background/82 shadow-[0_16px_42px_-34px_color-mix(in_oklab,var(--foreground)_28%,transparent)] backdrop-blur-xl md:h-24"
          : `h-[4.5rem] md:h-16 ${
              !isHome
                ? "top-0 border-b border-foreground/10 bg-background/70 shadow-[0_18px_46px_-38px_color-mix(in_oklab,var(--foreground)_30%,transparent)] backdrop-blur-xl"
                : rolou
                ? "top-0 border-b border-foreground/10 bg-background/85 shadow-[0_18px_46px_-38px_color-mix(in_oklab,var(--foreground)_30%,transparent)] backdrop-blur-xl"
                : "top-6 border-b border-transparent"
            }`
      }`}
    >
      {!isHome ? (
        <Link
          to="/"
          aria-label="Voltar para a página inicial"
          className="absolute left-5 top-1/2 hidden h-10 -translate-y-1/2 items-center gap-2 px-1 text-[0.5625rem] uppercase tracking-[0.2em] text-foreground/65 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring md:left-10 md:flex"
        >
          <img
            src={diamante.url}
            alt=""
            aria-hidden
            width={624}
            height={416}
            className="h-7 w-10 object-contain"
          />
          <span>Home</span>
        </Link>
      ) : (
        // Na home, a marca aparece no menu quando a abertura (que já mostra o logo) sai de cena.
        <Link
          to="/"
          aria-label="Lardan, página inicial"
          tabIndex={rolou ? 0 : -1}
          className={`absolute left-5 top-1/2 hidden -translate-y-1/2 items-center gap-3 transition-all duration-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring md:left-10 md:flex ${
            rolou ? "translate-x-0 opacity-100" : "pointer-events-none -translate-x-2 opacity-0"
          }`}
        >
          <img src="/img/lardan-diamante.webp" alt="" aria-hidden width={621} height={424} className="h-5 w-auto" />
          <span className="home-logo-brilho inline-block">
            <img src="/img/lardan-wordmark.webp" alt="" aria-hidden width={650} height={210} className="h-[0.9rem] w-auto" />
          </span>
        </Link>
      )}

      <nav aria-label="Navegação principal" className="hidden items-center gap-2 md:flex">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} label={item.label} />
        ))}
        <Button
          type="button"
          variant="ghost"
          onClick={abrirEcossistema}
          className="group relative h-auto rounded-none px-4 py-2 text-[0.6875rem] font-normal uppercase tracking-[0.22em] text-foreground/70 shadow-none hover:bg-transparent hover:text-foreground"
        >
          Ecossistema Lardan
          <span aria-hidden className="absolute inset-x-4 bottom-0 h-px origin-left scale-x-0 bg-foreground/60 transition-transform duration-300 group-hover:scale-x-100" />
        </Button>
      </nav>

      <div className="absolute right-5 top-1/2 hidden -translate-y-1/2 items-center gap-2 md:right-10 md:flex">
        <SocialLinks />
        <HeaderAcoes />
      </div>

      <div className="absolute inset-x-5 bottom-2.5 z-50 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center md:hidden">
        {isHome ? (
          <SocialLinks tamanho="sm" className="justify-self-start" />
        ) : (
          <Link
            to="/"
            aria-label="Voltar para a página inicial"
            className="inline-flex h-9 items-center gap-1.5 justify-self-start pr-2 text-[0.5rem] uppercase tracking-[0.16em] text-foreground/65 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <img
              src={diamante.url}
              alt=""
              aria-hidden
              width={624}
              height={416}
              className="h-6 w-8 object-contain"
            />
            <span>Home</span>
          </Link>
        )}

        <div className="relative flex flex-col items-center">
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? "Fechar menu" : "Abrir menu"}
            aria-controls="menu-mobile"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-foreground/10 bg-background/55 px-4 text-[0.5625rem] tracking-[0.24em] uppercase text-foreground/75 backdrop-blur-xl transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            {open ? <X className="h-3.5 w-3.5" strokeWidth={1.4} /> : <Menu className="h-3.5 w-3.5" strokeWidth={1.4} />}
            Menu
          </button>
          {open && (
            <div
              id="menu-mobile"
              className={`absolute left-1/2 top-full mt-3 flex max-h-[calc(100vh-8rem)] w-56 -translate-x-1/2 flex-col items-center gap-3 overflow-y-auto rounded-2xl border border-foreground/10 px-7 py-7 shadow-[0_28px_70px_-30px_color-mix(in_oklab,var(--foreground)_55%,transparent)] ${
                isHome ? "bg-background/70 backdrop-blur-2xl" : "bg-background"
              }`}
            >
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  label={item.label}
                  onNavigate={() => setOpen(false)}
                />
              ))}
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setOpen(false);
                  abrirEcossistema();
                }}
                className="h-auto rounded-none px-4 py-2 text-[0.6875rem] font-normal uppercase tracking-[0.18em] text-foreground/70 shadow-none hover:bg-transparent hover:text-foreground"
              >
                Ecossistema Lardan
              </Button>
            </div>
          )}
        </div>

        <HeaderAcoes className="justify-self-end [&_a]:h-9 [&_a]:w-9" />
      </div>

    </header>
  );
}
