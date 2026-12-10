/**
 * 0513 — Cobrança: painel simples (vencido, vence hoje, em aberto no prazo) e a lista de títulos, uma linha por
 * título, do mais atrasado para o mais novo. Por padrão mostra a praça da semana (com opção Todas as praças);
 * a busca procura a cliente em qualquer praça. "Cobrar no WhatsApp" pega o link de pagamento do título no
 * Asaas (reaproveita o que já existe, nunca duplica), mostra a mensagem pronta para editar e, ao abrir a
 * conversa, registra o contato no título (mesmo histórico da Central de Cobrança).
 */
import * as React from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { repCobrar } from "@/lib/representante.functions";
import { repCobRegistrar } from "@/lib/representante";
import { brl, dm, dmy, foneBR, mensagemCobranca, nomesPracas, repCobrancaPainel, repSemana, waLink, type CobrancaItem, type FiltroCobranca } from "@/lib/rep-semana";
import { Abas, Cabecalho, Indicador, Selo, Vazio } from "./comum";

const ROT: Record<string, string> = { ligacao: "ligação", whatsapp_aberto: "WhatsApp", negociacao: "negociação", anotacao: "anotação" };

export function CobrancaRep({ rep }: { rep: string }) {
  const semana = useQuery({ queryKey: ["rep", rep, "semana", null], queryFn: () => repSemana(rep, null) });
  const pracaSemana = semana.data?.pracas[0] ?? null;
  const [todas, setTodas] = React.useState(false);
  const [filtro, setFiltro] = React.useState<FiltroCobranca>("todos");
  const [texto, setTexto] = React.useState("");
  const [busca, setBusca] = React.useState("");
  const [pagina, setPagina] = React.useState(1);
  const [cobrar, setCobrar] = React.useState<CobrancaItem | null>(null);
  React.useEffect(() => { const t = setTimeout(() => { setBusca(texto.trim()); setPagina(1); }, 300); return () => clearTimeout(t); }, [texto]);
  const praca = todas || !pracaSemana ? null : pracaSemana.id;
  const q = useQuery({
    queryKey: ["rep", rep, "cobranca-painel", praca, filtro, busca, pagina],
    queryFn: () => repCobrancaPainel(rep, praca, filtro, busca, pagina),
    enabled: !semana.isLoading, placeholderData: keepPreviousData,
  });
  const p = q.data?.painel;
  const ult = Math.max(1, Math.ceil((q.data?.total ?? 0) / 50));
  return (
    <div className="space-y-6">
      <Cabecalho eyebrow={semana.data ? `Semana em foco · ${dm(semana.data.inicio)} a ${dm(semana.data.fim)}` : undefined} titulo="Cobrança" />
      <div className="grid gap-3 md:grid-cols-3">
        <Indicador rotulo="Total vencido" valor={p ? brl(p.vencido_cents) : "—"} tom="rosa" sub={p ? `${p.vencido_qtd} título(s)` : undefined} />
        <Indicador rotulo="Vence hoje" valor={p ? brl(p.hoje_cents) : "—"} tom="ouro" sub={p ? `${p.hoje_qtd} título(s)` : undefined} />
        <Indicador rotulo="Em aberto, no prazo" valor={p ? brl(p.a_vencer_cents) : "—"} sub={p ? `${p.a_vencer_qtd} título(s) a vencer` : undefined} />
      </div>
      <label className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 focus-within:border-primary">
        <Search className="size-4 text-muted-foreground" aria-hidden />
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar cliente em qualquer praça" className="h-11 w-full bg-transparent outline-none" />
      </label>
      {!busca && (
        <Abas op={[["semana", pracaSemana ? `Praça da semana · ${nomesPracas([pracaSemana])}` : "Praça da semana"], ["todas", "Todas as praças"]] as ["semana" | "todas", string][]}
          valor={todas || !pracaSemana ? "todas" : "semana"} set={(v) => { setTodas(v === "todas"); setPagina(1); }} />
      )}
      <Abas op={[["todos", "Todos", p?.todos_qtd], ["vencidos", "Vencidos", p?.vencido_qtd], ["hoje", "Vence hoje", p?.hoje_qtd], ["a_vencer", "A vencer", p?.a_vencer_qtd]] as [FiltroCobranca, string, number?][]}
        valor={filtro} set={(v) => { setFiltro(v); setPagina(1); }} />
      {q.error && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}
      {q.data && q.data.itens.length === 0 && <Vazio>Nenhum título neste filtro.</Vazio>}
      {q.data && q.data.itens.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {q.data.itens.map((c) => (
            <li key={c.installment_id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.display_name}</p>
                <p className="text-xs text-muted-foreground">título {c.numero ?? "—"} · vencimento {dmy(c.vencimento)}{c.praca ? ` · ${c.praca}` : ""}</p>
                {c.ultimo_contato && <p className="text-xs text-muted-foreground">Último contato: {ROT[c.ultimo_contato.tipo] ?? c.ultimo_contato.tipo} em {new Date(c.ultimo_contato.em).toLocaleDateString("pt-BR")}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {c.atraso > 0 ? <Selo tom="rosa">Vencido há {c.atraso} dias</Selo> : c.atraso === 0 ? <Selo tom="ouro">Vence hoje</Selo> : <Selo>A vencer em {-c.atraso} dias</Selo>}
                <span className="min-w-24 text-right font-semibold tabular-nums">{brl(c.saldo_cents)}</span>
                <button type="button" onClick={() => setCobrar(c)} className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">Cobrar no WhatsApp</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {q.data && ult > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{q.data.total} título(s) · página {pagina} de {ult}</span>
          <div className="flex gap-2">
            <button type="button" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)} className="h-9 rounded-full border border-border px-3 disabled:opacity-40">Anterior</button>
            <button type="button" disabled={pagina >= ult} onClick={() => setPagina(pagina + 1)} className="h-9 rounded-full border border-border px-3 disabled:opacity-40">Próxima</button>
          </div>
        </div>
      )}
      <CobrarWhatsApp c={cobrar} onClose={() => setCobrar(null)} rep={rep} />
    </div>
  );
}

function CobrarWhatsApp({ c, onClose, rep }: { c: CobrancaItem | null; onClose: () => void; rep: string }) {
  const gerar = useServerFn(repCobrar);
  const qc = useQueryClient();
  const [link, setLink] = React.useState<string | null>(null);
  const [texto, setTexto] = React.useState("");
  const [erro, setErro] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!c) return;
    setErro(null); setLink(c.link); setTexto(c.link ? mensagemCobranca(c.display_name, c.saldo_cents, c.vencimento, c.link, c.atraso > 0) : "");
    if (c.link) return;
    let vivo = true;
    gerar({ data: { installmentId: c.installment_id, forma: "UNDEFINED" } })
      .then((r) => {
        if (!vivo) return;
        if (!r.url) { setErro("O Asaas não devolveu o link agora. Tente de novo em instantes."); return; }
        setLink(r.url); setTexto(mensagemCobranca(c.display_name, c.saldo_cents, c.vencimento, r.url, c.atraso > 0));
      })
      .catch((e: Error) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [c, gerar]);
  const registrar = useMutation({
    mutationFn: () => repCobRegistrar(c!.party_id, "whatsapp_aberto", null, `Cobrança pelo WhatsApp do título ${c!.numero ?? ""} (${brl(c!.saldo_cents)})`, [c!.installment_id]),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["rep", rep, "cobranca-painel"] }),
    onError: (e: Error) => toast.error(`A conversa abriu, mas o contato não foi registrado: ${e.message}`),
  });
  if (!c) return null;
  const abrir = () => {
    window.open(waLink(c.telefone, texto), "_blank", "noopener");
    registrar.mutate();
    onClose();
  };
  return (
    <Dialog open={!!c} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Cobrar no WhatsApp</DialogTitle>
          <DialogDescription>{c.display_name} · título {c.numero ?? "—"}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <p className="text-[0.7rem] uppercase tracking-[0.14em] text-muted-foreground">Telefone</p>
          <p className="font-medium">{c.telefone ? foneBR(c.telefone) : "sem telefone cadastrado"}</p>
        </div>
        <label className="block space-y-1">
          <span className="text-[0.7rem] uppercase tracking-[0.14em] text-muted-foreground">Mensagem, pode editar</span>
          {erro ? <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>
            : !link ? <p className="text-sm text-muted-foreground">Buscando o link de pagamento…</p>
            : <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} className="w-full rounded-xl border border-border bg-background p-3 text-sm" />}
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!link || !c.telefone} onClick={abrir} className="h-11 flex-1 rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">Abrir no WhatsApp</button>
          <button type="button" disabled={!link} onClick={() => { void navigator.clipboard.writeText(texto); toast.success("Mensagem copiada."); }} className="h-11 rounded-full border border-border px-4 text-sm disabled:opacity-50">Copiar mensagem</button>
        </div>
        <p className="text-xs text-muted-foreground">Ao abrir a conversa, o contato fica registrado no título com a data e o canal.</p>
      </DialogContent>
    </Dialog>
  );
}
