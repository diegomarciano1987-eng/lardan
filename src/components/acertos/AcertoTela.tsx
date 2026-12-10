/**
 * 0444 — Tela do ACERTO (equipe da Lardan e representante). Um acerto = todas as maletas da consultora na mesma
 * remessa e no mesmo acerto. Passos: 1) bipar as peças que VOLTARAM (o que não for bipado é vendido);
 * 2) Conferido (vendido, comissão, vendas pelo app no Asaas, saldo); 3) Fechar; 4) Pagamento.
 */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Minus, PackageCheck, ScanBarcode } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { acertoConferido, acertoDevolucao, acertoFechar, somarLeituras, type Conferido } from "@/lib/acertos";
import { ConferidoResumo, brl } from "@/components/acertos/ConferidoResumo";
import { NomePeca } from "@/components/NomePeca";
import { PagamentoAcerto } from "@/components/acertos/PagamentoAcerto";
import { RemarcarPecas } from "@/components/acertos/RemarcarPecas";
import { acharPecas, codigoForaDoAcerto, codigosDoAcerto, explicarCodigoFora } from "@/lib/bip-acerto";

type Passo = "bipar" | "conferido" | "pagamento";

export function AcertoTela({ cycle, onClose }: { cycle: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["acertos", "conferido", cycle], queryFn: () => acertoConferido((cycle ?? "")), enabled: !!cycle });
  const c = q.data;
  // 0499: todos os códigos que identificam cada peça (barras, referência da etiqueta, código antigo, base do anel)
  const codigosQ = useQuery({ queryKey: ["acertos", "codigos", cycle], queryFn: () => codigosDoAcerto(cycle ?? ""), enabled: !!cycle, staleTime: 5 * 60_000 });
  const [passo, setPasso] = React.useState<Passo>("bipar");
  const [lidas, setLidas] = React.useState<Record<string, number>>({});
  const [sujo, setSujo] = React.useState(false);
  const [codigo, setCodigo] = React.useState("");
  const [confirmar, setConfirmar] = React.useState(false);
  const [conferirAqui, setConferirAqui] = React.useState(true);
  const campo = React.useRef<HTMLInputElement>(null);
  /** 0499: código lido que não está na lista (explicado) e código que serve para mais de uma peça da lista */
  const [fora, setFora] = React.useState<string | null>(null);
  const [escolha, setEscolha] = React.useState<{ codigo: string; ids: string[] } | null>(null);
  const consultaFora = React.useRef(0);

  // ao abrir: passo certo e leituras já registradas
  const iniciado = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!c || iniciado.current === c.cycle_id) return;
    iniciado.current = c.cycle_id;
    const l: Record<string, number> = {};
    for (const i of c.itens) l[i.variant_id] = (l[i.variant_id] ?? 0) + (c.escaneado || c.status === "fechada" ? Number(i.devolvida) : 0);
    setLidas(l); setSujo(false); setConfirmar(false);
    setPasso(c.status === "fechada" ? "pagamento" : c.escaneado ? "conferido" : "bipar");
  }, [c]);
  React.useEffect(() => { if (!cycle) { iniciado.current = null; setCodigo(""); setFora(null); setEscolha(null); } }, [cycle]);

  // peças por variante somando as maletas (a leitura não precisa saber de qual maleta é)
  const pecas = React.useMemo(() => {
    const m = new Map<string, { variant_id: string; produto: string; variante: string | null; sku: string | null; barcode: string | null; enviada: number; app: number; preco: number; maletas: string[] }>();
    for (const i of c?.itens ?? []) {
      const a = m.get(i.variant_id) ?? { variant_id: i.variant_id, produto: i.produto, variante: i.variante, sku: i.sku, barcode: i.barcode, enviada: 0, app: 0, preco: i.preco_cents, maletas: [] };
      a.enviada += Number(i.enviada); a.app += Number(i.app); if (!a.maletas.includes(i.maleta)) a.maletas.push(i.maleta);
      m.set(i.variant_id, a);
    }
    return [...m.values()];
  }, [c]);
  const voltaram = Object.values(lidas).reduce((a, n) => a + n, 0);
  const enviadas = pecas.reduce((a, p) => a + p.enviada, 0);

  type Peca = (typeof pecas)[number];
  const restante = (p: Peca) => p.enviada - p.app - (lidas[p.variant_id] ?? 0);
  const contar = (p: Peca) => {
    const atual = lidas[p.variant_id] ?? 0;
    const max = p.enviada - p.app;
    if (atual >= max) {
      toast.error(p.app > 0 && atual >= max && atual < p.enviada
        ? `${p.produto}: ${p.app} já foi(ram) vendida(s) pelo app (paga ou fiado). Confira com a consultora.`
        : `Já bipou as ${p.enviada} unidade(s) de ${p.produto}.`);
      return;
    }
    setLidas({ ...lidas, [p.variant_id]: atual + 1 }); setSujo(true);
  };

  const ler = (e: React.FormEvent) => {
    e.preventDefault();
    const t = codigo.trim().toUpperCase();
    setCodigo(""); campo.current?.focus();
    if (!t) return;
    consultaFora.current++; setFora(null); setEscolha(null);
    // lista de códigos carregada: reconhece barras (com zeros ou "U"), referência, código antigo e base do anel
    const ids = codigosQ.data ? acharPecas(t, codigosQ.data) : [];
    let achadas = pecas.filter((x) => ids.includes(x.variant_id));
    if (!achadas.length) achadas = pecas.filter((x) => [x.barcode, x.sku].some((y) => y && y.toUpperCase() === t));
    if (!achadas.length) {
      toast.error(`Código ${t} não está na lista deste acerto.`);
      setFora(`Código ${t}: conferindo que peça é…`);
      const vez = ++consultaFora.current; // só a última leitura escreve o aviso
      codigoForaDoAcerto(cycle ?? "", t)
        .then((r) => { if (consultaFora.current === vez) setFora(explicarCodigoFora(t, r)); })
        .catch(() => { if (consultaFora.current === vez) setFora(`Código ${t} não está na lista deste acerto.`); });
      return;
    }
    // o mesmo código serve para mais de uma peça (ex.: anel lido sem o aro): conta a única que ainda falta ou pergunta
    const faltam = achadas.filter((x) => restante(x) > 0);
    const [unica] = faltam.length ? faltam : achadas;
    if (faltam.length > 1) { setEscolha({ codigo: t, ids: faltam.map((x) => x.variant_id) }); return; }
    if (unica) contar(unica);
  };

  const conferir = useMutation({
    mutationFn: () => acertoDevolucao((cycle ?? ""), somarLeituras(lidas)),
    onSuccess: (r) => { qc.setQueryData(["acertos", "conferido", cycle], r); setSujo(false); setPasso("conferido"); void qc.invalidateQueries({ queryKey: ["acertos", "lista"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const fechar = useMutation({
    mutationFn: () => acertoFechar((cycle ?? ""), !!c?.pode.conferir_aqui && conferirAqui),
    onSuccess: (r) => {
      qc.setQueryData(["acertos", "conferido", cycle], r.conferido);
      toast.success(r.conferencia?.length ? "Acerto fechado e maleta conferida: as peças voltaram ao estoque." : "Acerto fechado.");
      setConfirmar(false); setPasso("pagamento");
      void qc.invalidateQueries({ queryKey: ["acertos"] }); void qc.invalidateQueries({ queryKey: ["rep"] }); void qc.invalidateQueries({ queryKey: ["maletas"] });
    },
    onError: (e: Error) => { toast.error(e.message); setConfirmar(false); },
  });

  const passos: [Passo, string][] = [["bipar", "1. Bipar"], ["conferido", "2. Conferido"], ["pagamento", "3. Pagamento"]];
  const somenteLeitura = !!c && !c.pode.escrever;

  return (
    <Dialog open={!!cycle} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[96dvh] w-[calc(100%-1rem)] max-w-2xl min-w-0 grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto p-3 sm:p-6">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="break-words leading-snug">Acerto · {c?.consultora ?? "…"}</DialogTitle>
          <DialogDescription>
            {c?.grupo ? `As ${c.maletas.length} maletas desta remessa fecham juntas: um acerto e um pagamento só. ` : ""}
            Bipe cada peça que VOLTOU. O que não for bipado conta como vendido, pelo preço gravado na remessa.
          </DialogDescription>
        </DialogHeader>

        {!c ? <p className="text-sm text-muted-foreground">{q.isLoading ? "Abrindo o acerto…" : q.error ? (q.error as Error).message : ""}</p> : (
          <div className="space-y-4">
            <ol className="grid grid-cols-3 gap-1 text-center text-xs font-semibold">
              {passos.map(([k, rot]) => {
                const pode = k === "bipar" ? c.status === "aberta" : k === "conferido" ? c.status === "aberta" ? c.escaneado && !sujo : true : c.status === "fechada";
                return (
                  <li key={k}>
                    <Button type="button" disabled={!pode} onClick={() => setPasso(k)}
                      className={`h-auto min-h-10 w-full whitespace-normal rounded-lg px-1 py-2 text-xs ${passo === k ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"} disabled:opacity-40`}>{rot}</Button>
                  </li>
                );
              })}
            </ol>

            {passo === "bipar" && c.status === "aberta" && (
              somenteLeitura ? <p className="text-sm text-muted-foreground">Você pode ver este acerto, mas não lançar.</p> : (
              <div className="space-y-3 text-sm">
                <form onSubmit={ler} className="flex gap-2">
                  <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border px-3">
                    <ScanBarcode aria-hidden className="size-4 text-muted-foreground" />
                    <input ref={campo} autoFocus value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Bipe ou digite: código de barras ou referência" className="h-12 min-w-0 flex-1 bg-transparent outline-none" />
                  </label>
                  <Button type="submit" className="rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Ler</Button>
                </form>
                {escolha && (
                  <div className="space-y-2 rounded-lg border-2 border-primary p-3" data-testid="acerto-escolher-peca">
                    <p className="font-semibold">O código {escolha.codigo} serve para mais de uma peça desta lista. Qual voltou?</p>
                    <div className="flex flex-wrap gap-2">
                      {pecas.filter((x) => escolha.ids.includes(x.variant_id)).map((x) => (
                        <Button key={x.variant_id} type="button" onClick={() => { contar(x); setEscolha(null); campo.current?.focus(); }}
                          className="h-auto whitespace-normal rounded-lg border border-border px-3 py-2 text-left text-xs font-semibold">
                          <NomePeca variantId={x.variant_id} nome={`${x.produto}${x.variante ? ` · ${x.variante}` : ""}`} />
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
                {fora && (
                  <p role="alert" data-testid="acerto-codigo-fora" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">{fora}</p>
                )}
                <p className="text-xs text-muted-foreground">Voltaram <strong>{voltaram}</strong> de {enviadas} peça(s) · vendidas até agora: <strong>{enviadas - voltaram}</strong></p>
                <ul className="max-h-[40vh] divide-y divide-border overflow-auto rounded-lg border border-border">
                  {pecas.map((p) => {
                    const l = lidas[p.variant_id] ?? 0;
                    return (
                      <li key={p.variant_id} className={`flex items-center justify-between gap-2 px-3 py-2 ${l === p.enviada ? "bg-success/5" : ""}`}>
                        <span className="min-w-0">
                          <span className="block truncate font-medium"><NomePeca variantId={p.variant_id} nome={`${p.produto}${p.variante ? ` · ${p.variante}` : ""}`} /></span>
                          <span className="text-xs text-muted-foreground">{p.barcode ?? ""} · {brl(p.preco)}{c.grupo ? ` · ${p.maletas.join(" + ")}` : ""}{p.app ? ` · ${p.app} paga(s) no app` : ""}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 tabular-nums">
                          <Button type="button" disabled={!l} onClick={() => { setLidas({ ...lidas, [p.variant_id]: l - 1 }); setSujo(true); }}
                            className="grid size-8 place-items-center rounded-full border border-border disabled:opacity-30" aria-label="Tirar uma leitura"><Minus className="size-3.5" /></Button>
                          <span className="w-20 text-center text-xs">voltou {l}/{p.enviada}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <Button type="button" disabled={conferir.isPending} onClick={() => conferir.mutate()}
                  className="h-auto w-full whitespace-normal rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">
                  {conferir.isPending ? "Conferindo…" : voltaram === 0 ? "Nenhuma peça voltou · conferir" : `Conferido: ${voltaram} voltaram, ${enviadas - voltaram} vendidas`}
                </Button>
              </div>)
            )}

            {passo === "conferido" && (
              <div className="space-y-3">
                <ConferidoResumo c={c} />
                {c.status === "aberta" && c.pode.escrever && (
                  <div className="space-y-2">
                    {c.pode.conferir_aqui && (
                      <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                        <input type="checkbox" checked={conferirAqui} onChange={(e) => setConferirAqui(e.target.checked)} className="mt-1" />
                        <span><strong>As peças estão aqui comigo.</strong> Conferir a maleta agora: as peças voltam para o estoque e a maleta encerra.
                          <span className="block text-xs text-muted-foreground">Desmarque se a maleta ainda vai voltar para a Lardan.</span></span>
                      </label>
                    )}
                    {!confirmar ? (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" onClick={() => setPasso("bipar")} className="rounded-lg border border-border px-4 py-3 text-sm font-semibold">Bipar de novo</Button>
                        <Button type="button" onClick={() => setConfirmar(true)} className="h-auto min-w-0 flex-1 whitespace-normal rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground">Fechar o acerto</Button>
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-lg border-2 border-primary p-3 text-sm">
                        <p>Fechar o acerto de <strong>{c.consultora}</strong> com saldo de <strong>{brl(Math.max(Number(c.calculo.valor_pagar_cents), 0))}</strong>
                          {c.pode.conferir_aqui && conferirAqui ? " e conferir a maleta agora" : ""}? Depois de fechar, só a equipe consegue desfazer.</p>
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" onClick={() => setConfirmar(false)} className="rounded-lg border border-border px-4 py-2.5 font-semibold">Voltar</Button>
                          <Button type="button" disabled={fechar.isPending} onClick={() => fechar.mutate()} className="h-auto min-w-0 flex-1 whitespace-normal rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-50">
                            {fechar.isPending ? "Fechando…" : "Sim, fechar e ir para o pagamento"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {passo === "pagamento" && c.status === "fechada" && (
              <div className="space-y-3">
                <details className="rounded-lg border border-border px-3 py-2 text-sm">
                  <summary className="cursor-pointer font-semibold">Ver o conferido (vendido {brl(c.calculo.vendido_cents)} · comissão {brl(c.calculo.comissao_cents)} · app Asaas {brl(c.vendas_app.pago_lardan_cents)})</summary>
                  <div className="pt-3"><ConferidoResumo c={c} /></div>
                </details>
                {c.situacao === "aguardando_conferencia" && (
                  <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm"><PackageCheck className="size-4" /> Pago. A maleta volta para a Lardan e a equipe confere as peças.</p>
                )}
                {c.situacao === "encerrada" && <p className="flex items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-sm text-success"><CheckCircle2 className="size-4" /> Maleta conferida e encerrada.</p>}
                {c.pagamento ? (c.pode.escrever ? <PagamentoAcerto c={c} onPago={() => void q.refetch()} /> : null)
                  : <p className="rounded-lg bg-success/10 px-4 py-3 text-center text-sm font-semibold text-success">Nada a pagar: as clientes já pagaram à Lardan o que ela devia.</p>}
                {cycle && <RemarcarPecas cycle={cycle} podeEscrever={c.pode.escrever} />}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
