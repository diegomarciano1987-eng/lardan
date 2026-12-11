import * as React from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, BarChart3, LayoutGrid, X, Briefcase, ClipboardCheck, Eye, HandCoins, ListChecks, LogOut, Moon, PiggyBank, Send, Sparkles, Sun, Users } from "lucide-react";
import wordmarkAsset from "@/assets/lardan-wordmark.png.asset.json";
import { fetchMyRoles, type AppRole } from "@/lib/session";
import { portaLiberada } from "@/lib/portas";
import { supabase } from "@/integrations/supabase/client";
import { AcessoNaoLiberado } from "@/components/site/AcessoNaoLiberado";
import { ConexaoInstavel } from "@/components/site/ConexaoInstavel";
import { estadoPermissao } from "@/lib/sessao-regras";
import { AberturaApp, InstalarApp } from "@/components/consultora/InstalarApp";
import { repResumo } from "@/lib/representante";
import { AberturaHost } from "@/components/representante/AberturaNaRua";
import { MaletasCarteira } from "@/components/representante/CampoRepresentante";
import { AcertosSemana } from "@/components/representante/semana/AcertosSemana";
import { RemessasRep } from "@/components/representante/semana/RemessasRep";
import { CobrancaRep } from "@/components/representante/semana/CobrancaRep";
import { CaptacaoRep } from "@/components/representante/semana/CaptacaoRep";
import { PainelSemanaRep } from "@/components/representante/semana/PainelSemanaRep";
import { repCobrancaPainel } from "@/lib/rep-semana";
import { EnviarConvites } from "@/components/representante/EnviarConvites";
import { MaletasRepresentante } from "@/components/representante/MaletasRepresentante";
import { DesfazerRep } from "@/components/representante/DesfazerRep";
import { ExpedicaoRetornoRep } from "@/components/representante/ExpedicaoRetornoRep";
import { OperationalGlass } from "@/components/premium/OperationalGlass";
import { useOperationalTheme } from "@/lib/operational-theme";
import { FamiliaTrancada, FinanceiroFamilia } from "@/components/familia/FinanceiroFamilia";

// 0515 (projeto do Daniel, 07/12/2026; Diego confirmou em 10/12): seis itens no menu, na ordem abaixo, e dois no
// rodapé. No celular os mesmos seis itens viram a barra inferior e o rodapé fica em "Mais". Abre sempre em Acertos.
// "Consultoras" deixa de ser item (a lista da praça fica no Painel); Agenda e Abertura ficam dentro de Captação.
type Aba = "acertos" | "remessas" | "cobranca" | "maletas" | "captacao" | "painel" | "familia" | "convites";
const ABAS: { id: Aba; rotulo: string; curto: string; icone: typeof Users }[] = [
  { id: "acertos", rotulo: "Acertos", curto: "Acertos", icone: ClipboardCheck },
  { id: "remessas", rotulo: "Praças e remessas", curto: "Praças", icone: ListChecks },
  { id: "cobranca", rotulo: "Cobrança", curto: "Cobrança", icone: HandCoins },
  { id: "maletas", rotulo: "Maletas", curto: "Maletas", icone: Briefcase },
  { id: "captacao", rotulo: "Captação", curto: "Captação", icone: Sparkles },
  { id: "painel", rotulo: "Painel", curto: "Painel", icone: BarChart3 },
];
const RODAPE: { id: Aba; rotulo: string; icone: typeof Users }[] = [
  { id: "familia", rotulo: "Financeiro da família", icone: PiggyBank },
  { id: "convites", rotulo: "Enviar convite", icone: Send },
];
/** Endereços antigos (?aba=agenda, abertura, consultoras) continuam abrindo a tela nova certa. */
const ANTIGAS: Record<string, Aba> = { agenda: "captacao", abertura: "captacao", consultoras: "painel" };
const TODAS: Aba[] = [...ABAS.map((a) => a.id), ...RODAPE.map((a) => a.id)];
const ESPELHO: AppRole[] = ["master", "diretoria", "financeiro", "cobranca"] as AppRole[];
const UUID = /^[0-9a-f-]{36}$/i;

export const Route = createFileRoute("/_authenticated/representante")({
  validateSearch: (s: Record<string, unknown>): { aba?: Aba; rep?: string } => {
    const bruto = String(s["aba"] ?? "");
    const a = (ANTIGAS[bruto] ?? bruto) as Aba;
    const r = typeof s["rep"] === "string" && UUID.test(s["rep"]) ? s["rep"] : undefined;
    return { ...(TODAS.includes(a) ? { aba: a } : {}), ...(r ? { rep: r } : {}) };
  },
  head: () => ({
    meta: [
      { title: "Área do representante — LARDAN" },
      { name: "description", content: "Área do representante LARDAN." },
      { property: "og:title", content: "Área do representante — LARDAN" },
      { property: "og:description", content: "Área do representante LARDAN." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "theme-color", content: "#1c1614" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "LARDAN Rep" },
    ],
    links: [
      { rel: "manifest", href: "/representante.webmanifest" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/consultora-apple-180.png" },
    ],
  }),
  component: AreaRepresentante,
});

async function minhaFicha(): Promise<string | null> {
  const { data } = await supabase.rpc("my_party_id" as never);
  return (data as string | null) ?? null;
}

function AreaRepresentante() {
  const rolesQ = useQuery({ queryKey: ["my-roles"], queryFn: fetchMyRoles, staleTime: 10 * 60_000 });
  const { data: roles, isLoading } = rolesQ;
  const minha = useQuery({ queryKey: ["representante", "minha-ficha"], queryFn: minhaFicha });
  const { aba = "acertos", rep: repEspelho } = Route.useSearch();
  const navigate = useNavigate({ from: "/representante" });
  const sair = async () => { await supabase.auth.signOut(); window.location.href = "/acesso"; };

  if (isLoading || minha.isLoading) return null;
  if (estadoPermissao([rolesQ]) === "instavel") return <ConexaoInstavel onTentar={() => void rolesQ.refetch()} />;
  const r = roles ?? [];
  const espelho = !!repEspelho;
  if (espelho ? !r.some((x) => ESPELHO.includes(x)) : !portaLiberada("representante", r)) return <AcessoNaoLiberado />;
  const rep = repEspelho ?? minha.data ?? null;
  const ir = (id: Aba) => void navigate({ search: (s) => ({ ...s, aba: id }), replace: true });

  return (
    <OperationalGlass area="representante">
    <div className="representante-shell min-h-screen bg-background text-foreground md:flex">
      {!espelho && <AberturaApp />}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card p-6 md:sticky md:top-0 md:flex md:h-screen md:overflow-y-auto">
        <img src={wordmarkAsset.url} alt="Lardan" className="mb-2 w-32" width={650} height={210} />
        <p className="brand-eyebrow mb-8">Representante</p>
        <nav className="flex flex-col gap-1">
          {ABAS.map((a) => (
            <button key={a.id} type="button" onClick={() => ir(a.id)} aria-current={aba === a.id ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${aba === a.id ? "bg-primary/10 font-semibold text-foreground shadow-[inset_3px_0_0_var(--primary)]" : "text-muted-foreground hover:bg-muted"}`}>
              <a.icone className="size-4 shrink-0" aria-hidden /> <span className="min-w-0 flex-1">{a.rotulo}</span>
              {a.id === "cobranca" && rep && <ContadorVencidos rep={rep} />}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-1 border-t border-border pt-4">
          {RODAPE.map((a) => (
            <button key={a.id} type="button" onClick={() => ir(a.id)} aria-current={aba === a.id ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm ${aba === a.id ? "bg-primary/10 font-semibold text-foreground" : "text-muted-foreground hover:bg-muted"}`}>
              <a.icone className="size-4 shrink-0" aria-hidden /> {a.rotulo}
            </button>
          ))}
          <BotaoTema className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-muted-foreground hover:bg-muted" icone="size-4" />
          {!espelho && (
            <button type="button" onClick={() => void sair()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-muted-foreground hover:bg-muted">
              <LogOut className="size-4" /> Sair
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-0">
        {repEspelho && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-primary px-5 py-2 text-sm text-primary-foreground md:px-10">
            <span className="flex items-center gap-2"><Eye className="size-4" /> Você está no sistema deste representante, com os mesmos números e ações (tudo fica registrado com o seu usuário).</span>
            <Link to="/admin/cadastros/pessoas/$id" params={{ id: repEspelho }} className="flex items-center gap-1 underline">
              <ArrowLeft className="size-4" /> Voltar à ficha
            </Link>
          </div>
        )}
        {!rep ? (
          <main className="px-5 py-10 md:px-10">
            <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Seu login ainda não está ligado à sua ficha de representante. Peça ao Daniel para vincular.</p>
          </main>
        ) : (
          <Painel rep={rep} aba={aba} espelho={espelho} onSair={sair}
            gestao={espelho && r.some((x) => x === "master" || x === "diretoria")}
            financeiro={espelho && r.some((x) => x === "master" || x === "diretoria" || x === "financeiro")} />
        )}
      </div>

      <BarraCelular aba={aba} ir={ir} rep={rep} espelho={espelho} onSair={sair} />
      {rep && <AberturaHost rep={rep} />}
    </div>
    </OperationalGlass>
  );
}

/** O tema (vidro escuro ou claro) é o mesmo do sistema interno e fica guardado no aparelho: aqui dá para voltar ao escuro. */
function BotaoTema({ className, icone }: { className: string; icone: string }) {
  const [tema, setTema] = useOperationalTheme();
  const escuro = tema === "dark";
  return (
    <button type="button" data-testid="rep-tema" aria-pressed={escuro} onClick={() => setTema(escuro ? "light" : "dark")} className={className}>
      {escuro ? <Sun className={icone} aria-hidden /> : <Moon className={icone} aria-hidden />} {escuro ? "Modo claro" : "Modo escuro (vidro)"}
    </button>
  );
}

function ContadorVencidos({ rep }: { rep: string }) {
  const q = useQuery({ queryKey: ["rep", rep, "cobranca-painel", "badge"], queryFn: () => repCobrancaPainel(rep, null, "vencidos", "", 1), staleTime: 5 * 60_000 });
  const n = q.data?.painel.vencido_qtd ?? 0;
  if (!n) return null;
  return <span className="rounded-full bg-destructive/85 px-2 py-0.5 text-[0.7rem] font-semibold tabular-nums text-white">{n}</span>;
}

/** Barra do celular: os seis itens do menu + "Mais" (Financeiro da família, Enviar convite e Sair). Sem rolagem lateral. */
function BarraCelular({ aba, ir, rep, espelho, onSair }: { aba: Aba; ir: (id: Aba) => void; rep: string | null; espelho: boolean; onSair: () => Promise<void> }) {
  const [mais, setMais] = React.useState(false);
  const maisAtiva = RODAPE.some((x) => x.id === aba);
  React.useEffect(() => {
    if (!mais) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMais(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [mais]);
  const botao = "relative flex min-w-0 flex-col items-center gap-1 py-2.5 text-[0.62rem] leading-tight tracking-tight";
  return (
    <>
      {mais && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Mais opções">
          <button type="button" className="absolute inset-0 bg-foreground/30" aria-label="Fechar" onClick={() => setMais(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-border bg-card px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-xl">Mais opções</p>
              <button type="button" onClick={() => setMais(false)} className="grid size-12 place-items-center rounded-full bg-muted" aria-label="Fechar">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {RODAPE.map((a) => (
                <button key={a.id} type="button" onClick={() => { setMais(false); ir(a.id); }} aria-current={aba === a.id ? "page" : undefined}
                  className={`flex min-h-16 min-w-0 items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm ${aba === a.id ? "border-primary bg-primary/10 font-semibold" : "border-border"}`}>
                  <a.icone className="size-5 shrink-0" aria-hidden /> <span className="min-w-0">{a.rotulo}</span>
                </button>
              ))}
              <BotaoTema className="flex min-h-16 min-w-0 items-center gap-3 rounded-2xl border border-border px-4 py-3 text-left text-sm" icone="size-5 shrink-0" />
              {!espelho && (
                <button type="button" onClick={() => void onSair()} className="flex min-h-16 min-w-0 items-center gap-3 rounded-2xl border border-border px-4 py-3 text-left text-sm">
                  <LogOut className="size-5 shrink-0" aria-hidden /> Sair
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-7 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Menu do representante">
        {ABAS.map((a) => {
          const ativa = aba === a.id;
          return (
            <button key={a.id} type="button" onClick={() => ir(a.id)} aria-current={ativa ? "page" : undefined}
              className={`${botao} ${ativa ? "font-semibold text-primary" : "text-muted-foreground"}`}>
              <a.icone className="size-5" aria-hidden /> <span className="max-w-full truncate px-0.5">{a.curto}</span>
              {a.id === "cobranca" && rep && <span className="absolute right-1 top-1"><ContadorVencidos rep={rep} /></span>}
            </button>
          );
        })}
        <button type="button" onClick={() => setMais(true)} aria-expanded={mais} aria-current={maisAtiva ? "page" : undefined}
          className={`${botao} ${maisAtiva ? "font-semibold text-primary" : "text-muted-foreground"}`}>
          <LayoutGrid className="size-5" aria-hidden /> <span className="max-w-full truncate px-0.5">Mais</span>
        </button>
      </nav>
    </>
  );
}

function Painel({ rep, aba, espelho, onSair, gestao, financeiro }: { rep: string; aba: Aba; espelho: boolean; onSair: () => Promise<void>; gestao: boolean; financeiro: boolean }) {
  const resumo = useQuery({ queryKey: ["rep", rep, "resumo"], queryFn: () => repResumo(rep) });
  const nome = resumo.data?.nome ?? "";
  const primeiro = nome.split(" ")[0] ?? "";
  return (
    <>
      <header className="flex items-center justify-between border-b border-border px-5 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] md:hidden">
        <div className="min-w-0">
          <p className="brand-eyebrow">LARDAN · Representante</p>
          {primeiro && <p className="truncate text-sm text-muted-foreground">Olá, {primeiro.charAt(0)}{primeiro.slice(1).toLowerCase()}</p>}
        </div>
        {!espelho && (
          <button type="button" onClick={() => void onSair()} className="grid size-11 place-items-center rounded-full active:bg-muted" aria-label="Sair">
            <LogOut className="size-5" />
          </button>
        )}
      </header>
      <main className="flex-1 space-y-6 px-5 py-6 md:px-10 md:py-10">
        {!espelho && <div className="md:hidden"><InstalarApp /></div>}
        {aba === "acertos" && <AcertosSemana rep={rep} gestao={gestao} />}
        {aba === "remessas" && <RemessasRep rep={rep} />}
        {aba === "cobranca" && <CobrancaRep rep={rep} />}
        {aba === "maletas" && (
          <div className="space-y-6">
            <header className="admin-deck p-5 md:p-7">
              <h2 className="font-display text-3xl md:text-4xl">Maletas</h2>
              <p className="mt-1 text-sm text-muted-foreground">As que vão e as que voltam.</p>
            </header>
            <MaletasRepresentante rep={rep} semPromissoriasPendentes /><ExpedicaoRetornoRep rep={rep} /><MaletasCarteira rep={rep} /><DesfazerRep rep={rep} />
          </div>
        )}
        {aba === "captacao" && <CaptacaoRep rep={rep} />}
        {aba === "painel" && <PainelSemanaRep rep={rep} financeiro={financeiro} />}
        {aba === "convites" && <EnviarConvites rep={rep} />}
        {/* Família: dado pessoal do login. No espelho (Master/Daniel) fica trancada e nada é consultado. */}
        {aba === "familia" && (espelho ? <FamiliaTrancada /> : (
          <section className="space-y-4">
            <h2 className="font-display text-3xl">Financeiro da família</h2>
            <FinanceiroFamilia />
          </section>
        ))}
      </main>
    </>
  );
}
