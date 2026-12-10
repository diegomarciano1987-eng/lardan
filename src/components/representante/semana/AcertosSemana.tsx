/**
 * 0515 — Acertos (tela inicial do representante). Abre sozinha na semana atual e mostra a praça da semana
 * (automática pela data de acerto das remessas), o painel da semana e a lista de acertos com endereço,
 * telefone e saldo devedor na própria linha. Botões: Fazer acerto (módulo oficial de acerto),
 * Promissória maleta nova e Entregar maleta nova (os mesmos motores da tela Maletas).
 */
import * as React from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AcertoTela } from "@/components/acertos/AcertoTela";
import { AssinaturaDigital } from "@/components/representante/AssinaturaDigital";
import { entregarEmMaos, mensagem } from "@/lib/maletas-perdidas";
import { brl, dm, dmy, foneBR, nomesPracas, repMetaDefinir, repSemana, waLink, type ItemSemana, type Semana } from "@/lib/rep-semana";
import { Abas, Barra, Cabecalho, ChipsSemana, Indicador, Selo, Vazio } from "./comum";

export function AcertosSemana({ rep, gestao }: { rep: string; gestao: boolean }) {
  const [inicio, setInicio] = React.useState<string | null>(null);
  const q = useQuery({ queryKey: ["rep", rep, "semana", inicio], queryFn: () => repSemana(rep, inicio), placeholderData: keepPreviousData });
  const [aba, setAba] = React.useState<"fazer" | "feitos">("fazer");
  const [outras, setOutras] = React.useState(false);
  const [acerto, setAcerto] = React.useState<string | null>(null);
  const [promissoria, setPromissoria] = React.useState<ItemSemana | null>(null);
  const [meta, setMeta] = React.useState(false);
  const qc = useQueryClient();
  const recarregar = () => void qc.invalidateQueries({ queryKey: ["rep", rep] });

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando a semana…</p>;
  if (q.error) return <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{(q.error as Error).message}</p>;
  const s = q.data!;
  const ind = s.indicadores;
  const metaV = s.meta?.vendido_cents ?? null;
  const metaA = s.meta?.acertos ?? null;
  const aFazer = s.itens.filter((i) => !i.feito && (outras || !i.outra_praca));
  const feitos = s.itens.filter((i) => i.feito);
  const lista = aba === "fazer" ? aFazer : feitos;
  const praca = nomesPracas(s.pracas);

  return (
    <div className="space-y-6">
      <Cabecalho eyebrow={`Semana em foco · ${dm(s.inicio)} a ${dm(s.fim)}`} titulo={praca ? `Praça ${praca}` : "Sem remessa com acerto nesta semana"}
        sub={s.atual ? <Selo tom="verde">semana atual, definida automaticamente</Selo> : <button type="button" onClick={() => setInicio(null)} className="text-sm text-primary underline underline-offset-4">Voltar para a semana atual</button>}
        acao={gestao ? <button type="button" onClick={() => setMeta(true)} className="rounded-full border border-border px-4 py-2 text-sm">Definir meta</button> : undefined} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Total vendido" valor={brl(ind.vendido_cents)} tom="verde"
          sub={metaV ? `meta ${brl(metaV)} · ${Math.round((100 * ind.vendido_cents) / metaV)}%` : "bruto dos acertos feitos"} />
        <Indicador rotulo="Total recebido" valor={brl(ind.recebido_cents)} tom="verde"
          sub={ind.vendido_cents > 0 ? `${Math.round((100 * ind.recebido_cents) / ind.vendido_cents)}% do vendido` : "no ato dos acertos"} />
        <Indicador rotulo="Acertos feitos" valor={String(ind.feitos)} sufixo={`de ${metaA ?? ind.total}`}
          sub={`${ind.total > 0 ? Math.round((100 * ind.feitos) / ind.total) : 0}% da semana${metaA ? ` · meta ${metaA}` : ""}`} />
        <Indicador rotulo="Faltam atender" valor={String(ind.faltam)} tom="rosa"
          sub={`${ind.atrasados} atrasado(s) · ${brl(ind.faltam_valor_cents)} em maletas`} />
      </div>

      <div className="space-y-3">
        <Barra valor={ind.feitos} total={metaA ?? ind.total} rotulo={`${ind.feitos} de ${metaA ?? ind.total} acertos feitos nesta semana${metaA ? ` · meta ${metaA}` : ""}`} />
        {metaV ? <Barra tom="rosa" valor={ind.vendido_cents} total={metaV} rotulo={`${brl(ind.vendido_cents)} vendidos de ${brl(metaV)} de meta`} /> : null}
      </div>

      <ChipsSemana semanas={s.semanas} inicio={s.inicio} onEscolher={(d) => setInicio(d)} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Abas op={[["fazer", "A fazer", aFazer.length], ["feitos", "Feitos", feitos.length]]} valor={aba} set={setAba} />
        {aba === "fazer" && ind.outras_pracas > 0 && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" className="size-4" checked={outras} onChange={(e) => setOutras(e.target.checked)} />
            Mostrar atrasados de outras praças ({ind.outras_pracas})
          </label>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {lista.length > 0 && (
          <p data-testid="total-lista" className="flex flex-wrap items-baseline gap-x-2 border-b border-border px-4 py-3">
            <strong className="font-display text-2xl tabular-nums">{lista.length}</strong>
            <span className="text-sm text-muted-foreground">
              {aba === "fazer" ? `acerto${lista.length === 1 ? "" : "s"} a fazer` : `acerto${lista.length === 1 ? "" : "s"} feito${lista.length === 1 ? "" : "s"}`}
              {` · ${dm(s.inicio)} a ${dm(s.fim)}`}
              {aba === "fazer" ? ` · ${brl(lista.reduce((t, i) => t + Number(i.valor_cents ?? 0), 0))} em maletas` : ""}
            </span>
          </p>
        )}
        {lista.length === 0 ? (
          <div className="p-4"><Vazio>{aba === "fazer" ? "Nenhum acerto para fazer nesta semana." : "Nenhum acerto feito nesta semana ainda."}</Vazio></div>
        ) : (
          <ul className="divide-y divide-border">
            {lista.map((i) => (
              <Linha key={`${i.cycle_id ?? i.maleta}-${i.party_id}`} i={i} onAcerto={() => i.cycle_id && setAcerto(i.cycle_id)} onPromissoria={() => setPromissoria(i)} onEntregue={recarregar} />
            ))}
          </ul>
        )}
      </div>

      <AcertoTela cycle={acerto} onClose={() => { setAcerto(null); recarregar(); }} />
      <Dialog open={!!promissoria} onOpenChange={(v) => { if (!v) { setPromissoria(null); recarregar(); } }}>
        <DialogContent className="max-h-[94dvh] w-[calc(100%-1rem)] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Promissória da maleta nova</DialogTitle>
            <DialogDescription>{promissoria ? `${promissoria.consultora} · maleta ${promissoria.nova?.maleta ?? ""}. Assinatura no celular dela ou no papel.` : ""}</DialogDescription>
          </DialogHeader>
          {promissoria?.nova && <AssinaturaDigital party={promissoria.party_id} rep={rep} telefone={promissoria.telefone} soMaleta={promissoria.nova.cycle_id} />}
        </DialogContent>
      </Dialog>
      {gestao && <MetaDialog rep={rep} aberto={meta} onClose={() => setMeta(false)} s={s} />}
    </div>
  );
}

function Linha({ i, onAcerto, onPromissoria, onEntregue }: { i: ItemSemana; onAcerto: () => void; onPromissoria: () => void; onEntregue: () => void }) {
  const [confirmar, setConfirmar] = React.useState(false);
  const entregar = useMutation({
    mutationFn: () => entregarEmMaos(i.nova!.cycle_id),
    onSuccess: () => { toast.success("Maleta nova entregue. Agora ela confirma no app dela."); setConfirmar(false); onEntregue(); },
    onError: (e) => toast.error(mensagem(e)),
  });
  const nova = i.nova;
  const promFeita = !!nova?.promissoria_assinada;
  const entregue = !!nova?.entregue;
  const podeEntregar = !!nova && nova.com_rep && !entregue;
  const selo = i.feito ? <Selo tom="verde">feito {dm(i.feito_dia)}</Selo>
    : i.atrasado ? <Selo tom="rosa">atrasado {Math.abs(i.dias ?? 0)}d · previsto {dm(i.acerto)}</Selo>
    : <Selo tom="ouro">{dm(i.acerto)}</Selo>;
  const botao = "h-10 rounded-full border px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45";
  return (
    <li className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:p-5">
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">{i.consultora}{i.outra_praca && i.praca ? <span className="ml-2 text-xs font-normal text-muted-foreground">· {i.praca}</span> : null}</p>
        <p className="text-xs text-muted-foreground">
          {[i.codigo ? `cód. ${i.codigo}` : null, i.maleta, `${i.pecas} peças`, brl(i.valor_cents), i.fonte === "smalldata" ? "maleta do sistema antigo" : null].filter(Boolean).join(" · ")}
        </p>
        <p className="text-xs text-muted-foreground">Endereço: {i.endereco?.texto ?? "não cadastrado"}{i.endereco?.referencia ? ` (${i.endereco.referencia})` : ""}</p>
        <p className="text-xs text-muted-foreground">Telefone/WhatsApp: {i.telefone
          ? <a href={waLink(i.telefone, `Oi, ${(i.consultora.split(" ")[0] ?? "")}! Tudo bem? Vamos combinar o acerto da sua maleta?`)} target="_blank" rel="noreferrer" className="text-foreground underline-offset-2 hover:underline">{foneBR(i.telefone)}</a>
          : "não cadastrado"}</p>
        <p className={`text-xs ${i.saldo_devedor_cents > 0 ? "text-destructive" : "text-success"}`}>Saldo devedor: {brl(i.saldo_devedor_cents)}</p>
        {i.feito && <p className="text-xs text-muted-foreground">Vendido {brl(i.vendido_cents)} · recebido no acerto {brl(i.recebido_cents)}</p>}
        {i.info_acerto && <p className="mt-2 rounded-lg bg-warning/10 p-2.5 text-xs text-foreground"><strong>Para o acerto:</strong> {i.info_acerto}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 md:justify-end">
        {selo}
        {i.feito ? (
          <button type="button" onClick={onAcerto} disabled={!i.cycle_id} className={`${botao} border-border`}>Ver acerto</button>
        ) : (
          <button type="button" onClick={onAcerto} disabled={!i.cycle_id} title={i.cycle_id ? undefined : "Maleta do sistema antigo: o acerto é feito na Lardan"}
            className={`${botao} border-primary bg-primary text-primary-foreground`}>Fazer acerto</button>
        )}
        <button type="button" onClick={onPromissoria} disabled={!nova || promFeita} title={nova ? undefined : "Ela ainda não tem maleta nova"}
          className={`${botao} border-border`}>{promFeita ? "Promissória feita" : "Promissória maleta nova"}</button>
        {confirmar ? (
          <span className="flex items-center gap-2">
            <button type="button" disabled={entregar.isPending} onClick={() => entregar.mutate()} className={`${botao} border-primary bg-primary text-primary-foreground`}>
              {entregar.isPending ? "Registrando…" : "Confirmar entrega"}</button>
            <button type="button" onClick={() => setConfirmar(false)} className={`${botao} border-border`}>Cancelar</button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmar(true)} disabled={!podeEntregar}
            title={!nova ? "Ela ainda não tem maleta nova" : entregue ? undefined : !nova.com_rep ? "A maleta nova ainda não está com você" : undefined}
            className={`${botao} border-border`}>{entregue ? "Maleta nova entregue" : "Entregar maleta nova"}</button>
        )}
      </div>
    </li>
  );
}

function MetaDialog({ rep, aberto, onClose, s }: { rep: string; aberto: boolean; onClose: () => void; s: Semana }) {
  const [vendido, setVendido] = React.useState("");
  const [acertos, setAcertos] = React.useState("");
  React.useEffect(() => {
    if (!aberto) return;
    setVendido(s.meta?.vendido_cents != null ? String(s.meta.vendido_cents / 100) : "");
    setAcertos(s.meta?.acertos != null ? String(s.meta.acertos) : "");
  }, [aberto, s.meta]);
  const qc = useQueryClient();
  const salvar = useMutation({
    mutationFn: () => {
      const v = vendido.trim() ? Math.round(Number(vendido.replace(/\./g, "").replace(",", ".")) * 100) : null;
      const a = acertos.trim() ? Number(acertos) : null;
      if ((v != null && (!Number.isFinite(v) || v < 0)) || (a != null && (!Number.isInteger(a) || a < 0))) throw new Error("Meta inválida.");
      return repMetaDefinir(rep, v, a);
    },
    onSuccess: () => { toast.success("Meta salva."); void qc.invalidateQueries({ queryKey: ["rep", rep, "semana"] }); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Meta semanal do representante</DialogTitle>
          <DialogDescription>Vale para todas as semanas. Deixe em branco para não usar meta. Atualizado em {dmy(s.hoje)}.</DialogDescription>
        </DialogHeader>
        <label className="block text-sm"><span className="mb-1 block text-xs text-muted-foreground">Vendido por semana (R$)</span>
          <input inputMode="decimal" value={vendido} onChange={(e) => setVendido(e.target.value)} className="h-11 w-full rounded-xl border border-border bg-background px-3" placeholder="25000" /></label>
        <label className="block text-sm"><span className="mb-1 block text-xs text-muted-foreground">Acertos por semana</span>
          <input inputMode="numeric" value={acertos} onChange={(e) => setAcertos(e.target.value.replace(/\D/g, ""))} className="h-11 w-full rounded-xl border border-border bg-background px-3" placeholder="10" /></label>
        <button type="button" disabled={salvar.isPending} onClick={() => salvar.mutate()} className="h-11 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {salvar.isPending ? "Salvando…" : "Salvar meta"}</button>
      </DialogContent>
    </Dialog>
  );
}
