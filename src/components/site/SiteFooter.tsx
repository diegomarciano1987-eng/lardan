import { Link } from "@tanstack/react-router";
import diamanteAsset from "@/assets/lardan-diamante.webp.asset.json";
import smalldataAsset from "@/assets/smalldata-logo.webp.asset.json";
import { SocialLinks } from "./SocialLinks";
import { SelosSeguranca } from "./SelosSeguranca";
import { EMPRESA, ENDERECO_LINHAS, MAPA_URL } from "@/lib/institucional";
import { CookieSettingsButton } from "./CookieConsent";

/**
 * Rodapé institucional.
 *
 * Só entram aqui rotas que existem de fato no projeto e informações
 * confirmadas. A rede oficial (Instagram) vem de SOCIALS em src/lib/brand.ts.
 * TODO — pendente de dados reais do cliente: WhatsApp, e-mail e horário de
 * atendimento. Nada disso pode ser inventado.
 */

const COLUNAS: { titulo: string; links: { label: string; to: string }[] }[] = [
  {
    titulo: "Descubra",
    links: [
      { label: "Todas as semijoias", to: "/semijoias" },
      { label: "Brincos", to: "/semijoias/brincos" },
      { label: "Colares", to: "/semijoias/colares" },
      { label: "Pulseiras", to: "/semijoias/pulseiras" },
      { label: "Anéis", to: "/semijoias/aneis" },
    ],
  },
  {
    titulo: "Lardan",
    links: [
      { label: "Sobre a Lardan", to: "/a-lardan" },
      { label: "Garantia e cuidados", to: "/como-cuidar-de-semijoias" },
      { label: "Seja Consultora Lardan", to: "/seja-lardan" },
      { label: "Contato", to: "/contato" },
      { label: "Aviso de privacidade", to: "/privacidade" },
    ],
  },
  {
    titulo: "Guias",
    links: [
      { label: "Renda extra com vendas", to: "/renda-extra-com-vendas" },
      { label: "Como começar a vender semijoias", to: "/como-comecar-a-vender-semijoias" },
      { label: "Semijoias consignadas", to: "/semijoias-consignadas-para-revenda" },
      { label: "Vendas pelo WhatsApp", to: "/como-vender-semijoias-pelo-whatsapp" },
      { label: "Perguntas sobre revenda", to: "/perguntas-sobre-revenda-de-semijoias" },
      { label: "Como cuidar de semijoias", to: "/como-cuidar-de-semijoias" },
      { label: "Semijoia, folheado ou bijuteria", to: "/guia/semijoia-folheado-ou-bijuteria" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-12 sm:grid-cols-2 md:grid-cols-[1.25fr_1fr_1fr_1fr_1fr]">
          <div>
            <img
              src={diamanteAsset.url}
              alt="Símbolo Lardan — diamante"
              className="h-8 w-auto"
              loading="lazy"
              width={64}
              height={40}
            />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Semijoias, relacionamento e tecnologia conectando pessoas a novas histórias.
            </p>
            <ul className="mt-5 space-y-2 text-sm text-foreground" aria-label="Diferenciais Lardan">
              <li className="flex items-center gap-2.5">
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
                Semijoias com dois anos de garantia
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
                Consignado, sem um real de investimento para iniciar
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
                A única do Brasil a oferecer uma página própria para cada revendedora
              </li>
            </ul>
            <SocialLinks suave className="mt-6" />
          </div>

          {COLUNAS.map((coluna) => (
            <nav key={coluna.titulo} aria-label={coluna.titulo}>
              <h2 className="brand-eyebrow mb-4">{coluna.titulo}</h2>
              <ul className="space-y-2.5">
                {coluna.links.map((link) => (
                  <li key={`${coluna.titulo}-${link.label}`}>
                    <Link
                      to={link.to}
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div>
            <h2 className="brand-eyebrow mb-4">Endereço</h2>
            <address className="text-sm not-italic leading-relaxed text-muted-foreground">
              <span className="block text-foreground">Lardan</span>
              {ENDERECO_LINHAS.map((linha) => (
                <span key={linha} className="block">
                  {linha}
                </span>
              ))}
            </address>
            <a
              href={MAPA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-block text-xs tracking-[0.18em] uppercase text-muted-foreground underline-offset-8 transition-colors hover:text-foreground hover:underline"
            >
              Ver localização
            </a>
          </div>
        </div>

        <p className="mt-10 max-w-3xl text-xs leading-relaxed text-muted-foreground">
          {EMPRESA.razaoSocial} · CNPJ {EMPRESA.cnpj}
        </p>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground md:flex-row md:items-center">
          <span>© {new Date().getFullYear()} Lardan. Todos os direitos reservados.</span>
          <CookieSettingsButton />
          <Link
            to="/equipe"
            className="tracking-[0.18em] uppercase transition-colors hover:text-foreground"
          >
            Acessar Lardan
          </Link>
        </div>

      </div>

      <SelosSeguranca />

      <div className="mx-auto max-w-6xl px-6">
        <div className="flex items-center justify-center gap-2 py-6 text-[11px] tracking-[0.08em] text-muted-foreground/70">
          <span>desenvolvimento:</span>
          <a
            href="https://smalldata.cloud/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center opacity-70 transition-opacity hover:opacity-100"
            aria-label="Small Data — smalldata.cloud"
          >
            <img
              src={smalldataAsset.url}
              alt="Small Data"
              className="h-3.5 w-auto"
              loading="lazy"
              width={369}
              height={64}
            />
          </a>
        </div>
        <p className="pb-6 text-center text-[11px] tracking-[0.08em] text-muted-foreground/70">
          © 2025 Small Data — http://www.smalldata.cloud · Todos os direitos reservados
        </p>
      </div>
    </footer>
  );
}
