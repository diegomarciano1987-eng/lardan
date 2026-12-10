/**
 * 0520 (Diego, 10/12/2026) — Central de avisos no sino do topo: contas a pagar, anomalias, comercial e captação.
 * Cada aviso leva à tela onde ele se resolve. Nada aqui grava em dinheiro, estoque ou cadastro: só marca "lido".
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { AlertTriangle, Bell, CheckCheck, ChevronRight, Mail, Sparkles, UserRoundSearch, Wallet } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAdminRoles } from "@/components/admin/AdminShell";
import { enviarContasPagarAgoraFn } from "@/lib/avisos-central/contas-pagar.functions";
import { ROTULO_CATEGORIA, haQuanto, marcarAvisosLidos, meusAvisos, type Aviso, type CategoriaAviso, type MeusAvisos } from "@/lib/central-avisos";

const CHAVE = ["central-avisos"] as const;
const ICONE: Record<CategoriaAviso, typeof Bell> = { financeiro: Wallet, anomalia: AlertTriangle, comercial: Sparkles, captacao: UserRoundSearch };
const COR: Record<Aviso["gravidade"], string> = { critico: "bg-danger", atencao: "bg-warning", info: "bg-success" };
const ORDEM: CategoriaAviso[] = ["financeiro", "anomalia", "comercial", "captacao"];

export function CentralAvisos() {
  const qc = useQueryClient();
  const router = useRouter();
  const [aberto, setAberto] = React.useState(false);
  const [filtro, setFiltro] = React.useState<CategoriaAviso | "tudo">("tudo");
  const caixa = React.useRef<HTMLDivElement>(null);

  const q = useQuery({ queryKey: CHAVE, queryFn: meusAvisos, refetchInterval: 5 * 60_000, staleTime: 60_000, retry: 1 });
  const lidos = useMutation({
    mutationFn: (ids?: string[]) => marcarAvisosLidos(ids),
    onMutate: (ids) => {
      qc.setQueryData<MeusAvisos>(CHAVE, (d) => {
        if (!d) return d;
        const itens = d.itens.map((i) => (!ids || ids.includes(i.id) ? { ...i, lido: true } : i));
        return { ...d, itens, nao_lidos: itens.filter((i) => !i.lido).length };
      });
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: CHAVE }),
  });

  const master = useAdminRoles().includes("master");
  const [confirmaEmail, setConfirmaEmail] = React.useState(false);
  const enviarFn = useServerFn(enviarContasPagarAgoraFn);
  const enviar = useMutation({
    mutationFn: () => enviarFn(),
    onSuccess: (r) => {
      setConfirmaEmail(false);
      if (r.enviados.length) toast.success(`E-mail das contas enviado para ${r.enviados.join(" e ")}.`);
      if (r.bloqueados.length) toast.error(`Não saiu para ${r.bloqueados.join(" e ")}: o endereço está bloqueado para receber e-mails.`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  React.useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);

  const itens = q.data?.itens ?? [];
  const naoLidos = q.data?.nao_lidos ?? 0;
  const categorias = ORDEM.filter((c) => itens.some((i) => i.categoria === c));
  const visiveis = filtro === "tudo" ? itens : itens.filter((i) => i.categoria === filtro);

  const abrir = (a: Aviso) => {
    if (!a.lido) lidos.mutate([a.id]);
    setAberto(false);
    if (a.link) router.history.push(a.link);
  };

  return (
    <div className="relative" ref={caixa}>
      <button
        type="button"
        data-testid="sino-avisos"
        aria-label={naoLidos ? `Avisos: ${naoLidos} não lidos` : "Avisos"}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        onClick={() => { setAberto((v) => !v); if (!aberto) void q.refetch(); }}
        className="relative rounded-[10px] border border-line-soft p-2 text-ledger-muted transition-colors hover:bg-surface-muted"
      >
        <Bell className="size-4" />
        {naoLidos > 0 && (
          <span data-testid="sino-contador" className="num absolute -right-1.5 -top-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[0.625rem] font-semibold leading-[18px] text-white">
            {naoLidos > 99 ? "99+" : naoLidos}
          </span>
        )}
      </button>

      {aberto && (
        <div
          role="dialog"
          aria-label="Central de avisos"
          data-testid="central-avisos"
          className="absolute right-0 top-[calc(100%+8px)] z-40 flex max-h-[min(78vh,640px)] w-[min(92vw,440px)] flex-col overflow-hidden rounded-2xl border border-line-soft bg-surface shadow-xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line-soft px-5 py-4">
            <div className="min-w-0">
              <strong className="block text-sm font-semibold text-ledger-text">Central de avisos</strong>
              <span className="block text-[0.6875rem] text-ledger-muted">
                {q.data?.gerado_em ? `Conferido ${haQuanto(q.data.gerado_em)}` : "Conferindo…"}
                {naoLidos > 0 ? ` · ${naoLidos} ${naoLidos === 1 ? "novo" : "novos"}` : ""}
              </span>
            </div>
            <button
              type="button"
              disabled={naoLidos === 0 || lidos.isPending}
              onClick={() => lidos.mutate(undefined)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line-soft px-2.5 py-1.5 text-xs text-ledger-text transition-colors hover:bg-surface-muted disabled:opacity-40"
            >
              <CheckCheck className="size-3.5" aria-hidden /> Marcar tudo como lido
            </button>
          </div>

          {categorias.length > 1 && (
            <div className="flex flex-wrap gap-1.5 border-b border-line-soft px-5 py-3">
              {(["tudo", ...categorias] as const).map((c) => {
                const n = c === "tudo" ? itens.length : itens.filter((i) => i.categoria === c).length;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={filtro === c}
                    onClick={() => setFiltro(c)}
                    className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${filtro === c ? "border-graphite bg-graphite text-warm-ivory" : "border-line-soft text-ledger-muted hover:bg-surface-muted"}`}
                  >
                    {c === "tudo" ? "Tudo" : ROTULO_CATEGORIA[c]} <span className="num opacity-70">{n}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {q.isLoading && <p className="px-5 py-8 text-center text-sm text-ledger-muted">Carregando os avisos…</p>}
            {q.error && <p className="px-5 py-8 text-center text-sm text-danger">Não foi possível carregar os avisos agora.</p>}
            {q.data && visiveis.length === 0 && (
              <p className="px-5 py-10 text-center text-sm text-ledger-muted">Nenhum aviso em aberto.</p>
            )}
            <ul>
              {visiveis.map((a) => {
                const Icone = ICONE[a.categoria];
                return (
                  <li key={a.id} className="border-b border-line-soft last:border-0">
                    <button
                      type="button"
                      data-testid="aviso"
                      data-lido={a.lido}
                      onClick={() => abrir(a)}
                      className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-muted ${a.lido ? "opacity-70" : ""}`}
                    >
                      <span className="relative mt-0.5 flex size-9 items-center justify-center rounded-full bg-surface-muted text-ledger-text">
                        <Icone className="size-4" aria-hidden />
                        <span className={`absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface ${COR[a.gravidade]}`} aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[0.625rem] uppercase tracking-[0.14em] text-ledger-muted">
                          {ROTULO_CATEGORIA[a.categoria]} · {haQuanto(a.criado_em)}
                        </span>
                        <strong className={`mt-0.5 block text-sm text-ledger-text ${a.lido ? "font-normal" : "font-semibold"}`}>{a.titulo}</strong>
                        {a.texto && <span className="mt-1 block text-xs leading-relaxed text-ledger-muted">{a.texto}</span>}
                      </span>
                      <span className="mt-2 flex items-center gap-1.5">
                        {!a.lido && <span className="size-2 rounded-full bg-champagne" aria-label="Não lido" />}
                        {a.link && <ChevronRight className="size-4 text-ledger-muted" aria-hidden />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {master && (
            <div className="flex items-center justify-between gap-3 border-t border-line-soft px-5 py-3" data-testid="email-contas-agora">
              {confirmaEmail ? (
                <>
                  <span className="min-w-0 text-xs text-ledger-muted">Enviar agora para o e-mail das contas e para o seu?</span>
                  <span className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => setConfirmaEmail(false)} className="rounded-lg border border-line-soft px-2.5 py-1.5 text-xs text-ledger-text hover:bg-surface-muted">Cancelar</button>
                    <button type="button" disabled={enviar.isPending} onClick={() => enviar.mutate()} className="rounded-lg bg-graphite px-2.5 py-1.5 text-xs text-warm-ivory disabled:opacity-50">{enviar.isPending ? "Enviando…" : "Sim, enviar"}</button>
                  </span>
                </>
              ) : (
                <>
                  <span className="min-w-0 text-xs text-ledger-muted">E-mail das contas a pagar: todo dia às 6h30.</span>
                  <button type="button" onClick={() => setConfirmaEmail(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line-soft px-2.5 py-1.5 text-xs text-ledger-text hover:bg-surface-muted">
                    <Mail className="size-3.5" aria-hidden /> Enviar agora
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
