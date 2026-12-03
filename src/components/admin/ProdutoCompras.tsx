/**
 * 0455 — Compras e custo médio do produto. Mostra custo médio ponderado, último custo
 * pago, alerta de margem mínima e o histórico de entradas; lança e desfaz entradas
 * pelas rotinas protegidas. Não mexe no estoque.
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, PackagePlus, Undo2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, Panel, StatusBadge } from "@/components/admin/ui";
import { DateField } from "@/components/premium/DateField";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { centavosParaTexto, mensagemDeErro, parseCentavos } from "@/lib/catalog";
import {
  desfazerCompra,
  lerCompras,
  previaDaCompra,
  registrarCompra,
  salvarMargemMinima,
  type CompraLinha,
  type ComprasProduto,
} from "@/lib/produto-compras";

const reais = (c: number | null | undefined) => (c == null ? "—" : `R$ ${centavosParaTexto(c)}`);
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Number(v).toFixed(1).replace(".", ",")}%`);
const dataBR = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—");
const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const campo =
  "w-full rounded-md border border-line-soft bg-paper px-3 py-2 text-sm text-ledger-text outline-none focus-visible:ring-2 focus-visible:ring-champagne disabled:opacity-60";
const rotulo = "mb-1 block text-xs uppercase tracking-wide text-ledger-muted";

interface Props {
  produtoId: string;
  /** nome com a referência na frente, para o título da janela */
  identificacao: string;
  podeEditar: boolean;
  /** abre a janela de entrada ao chegar (vindo do aviso "já existe, quer dar entrada nela?") */
  abrirEntrada?: boolean;
}

export function ProdutoCompras({ produtoId, identificacao, podeEditar, abrirEntrada }: Props) {
  const qc = useQueryClient();
  const [entrada, setEntrada] = useState(false);
  const [desfazer, setDesfazer] = useState<CompraLinha | null>(null);
  const [editandoMinimo, setEditandoMinimo] = useState(false);
  const [minimo, setMinimo] = useState("");

  const compras = useQuery({ queryKey: ["produto-compras", produtoId], queryFn: () => lerCompras(produtoId) });
  useEffect(() => {
    if (abrirEntrada && podeEditar) setEntrada(true);
  }, [abrirEntrada, podeEditar]);

  const atualizar = (dados?: ComprasProduto) => {
    if (dados) qc.setQueryData(["produto-compras", produtoId], dados);
    void qc.invalidateQueries({ queryKey: ["produto-compras"] });
    void qc.invalidateQueries({ queryKey: ["produto-custos-vigentes", produtoId] });
    void qc.invalidateQueries({ queryKey: ["produto", produtoId] });
    void qc.invalidateQueries({ queryKey: ["produto-ref-fornecedor"] });
    void qc.invalidateQueries({ queryKey: ["products"] });
  };

  const gravarMinimo = useMutation({
    mutationFn: async () => {
      const t = minimo.trim().replace(",", ".");
      if (t === "") return salvarMargemMinima(null);
      const n = Number(t);
      if (!Number.isFinite(n) || n < 0) throw new Error("Informe a margem mínima em %, por exemplo 100.");
      return salvarMargemMinima(n);
    },
    onSuccess: (v) => {
      toast.success(v == null ? "Margem mínima removida: sem alerta." : `Margem mínima definida em ${pct(v)}.`);
      setEditandoMinimo(false);
      atualizar();
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  });

  const r = compras.data?.resumo;
  const linhas = compras.data?.linhas ?? [];

  return (
    <Panel
      title="Compras e custo médio"
      action={
        podeEditar ? (
          <button type="button" className="admin-btn border-champagne" onClick={() => setEntrada(true)} disabled={!r}>
            <PackagePlus aria-hidden className="size-4" /> Dar entrada de compra
          </button>
        ) : undefined
      }
    >
      {compras.isPending ? (
        <p className="text-sm text-ledger-muted">Carregando compras…</p>
      ) : compras.isError || !r ? (
        <p className="text-sm text-danger">{mensagemDeErro(compras.error)}</p>
      ) : (
        <div className="space-y-5">
          {r.abaixo_da_margem ? (
            <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger bg-surface-muted px-4 py-3 text-sm text-ledger-text">
              <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
              <p>
                <strong>Revisar o preço de venda.</strong> Com o custo de {reais(r.custo_atual_cents)} e o preço de{" "}
                {reais(r.preco_cents)}, a margem ficou em {pct(r.margem)}, abaixo do mínimo de {pct(r.margem_minima)}.
              </p>
            </div>
          ) : null}

          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Numero titulo="Custo médio ponderado" valor={r.entradas > 0 ? reais(r.custo_medio_cents) : "—"}
              nota={r.entradas > 0 ? `${r.quantidade_total} peças nas entradas` : `Sem entradas. Custo do cadastro: ${reais(r.custo_atual_cents)}`} />
            <Numero titulo="Último custo pago" valor={reais(r.ultimo_custo_cents)}
              nota={r.ultima_data ? `Compra de ${dataBR(r.ultima_data)}` : "Nenhuma compra lançada"} />
            <Numero titulo="Margem com o preço atual" valor={pct(r.margem)} nota={`Preço de venda ${reais(r.preco_cents)}`} />
            <div>
              <dt className={rotulo}>Margem mínima</dt>
              {editandoMinimo ? (
                <dd className="flex items-center gap-2">
                  <input aria-label="Margem mínima (%)" className={`${campo} w-24`} value={minimo} inputMode="decimal"
                    onChange={(e) => setMinimo(e.target.value)} placeholder="%" />
                  <button type="button" className="admin-btn" disabled={gravarMinimo.isPending} onClick={() => gravarMinimo.mutate()}>
                    Salvar
                  </button>
                  <button type="button" className="admin-btn" onClick={() => setEditandoMinimo(false)}>Cancelar</button>
                </dd>
              ) : (
                <dd>
                  <span className="num text-xl font-semibold text-ledger-text">
                    {r.margem_minima == null ? "Não definida" : pct(r.margem_minima)}
                  </span>
                  {podeEditar ? (
                    <button type="button" className="ml-3 text-sm underline text-ledger-muted"
                      onClick={() => { setMinimo(r.margem_minima == null ? "" : String(r.margem_minima).replace(".", ",")); setEditandoMinimo(true); }}>
                      {r.margem_minima == null ? "Definir" : "Alterar"}
                    </button>
                  ) : null}
                  <p className="mt-1 text-xs text-ledger-muted">
                    {r.margem_minima == null ? "Sem mínimo, o sistema não avisa." : "Vale para todos os produtos. Em branco desliga o aviso."}
                  </p>
                </dd>
              )}
            </div>
          </dl>

          {linhas.length === 0 ? (
            <EmptyState title="Nenhuma compra lançada" description="As entradas de compra deste produto aparecem aqui, com data, fornecedor, quantidade, custo e nota." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-line-soft text-left text-xs uppercase tracking-wide text-ledger-muted">
                    <th className="py-2 pr-3">Data</th><th className="py-2 pr-3">Fornecedor</th>
                    <th className="py-2 pr-3 text-right">Qtd.</th><th className="py-2 pr-3 text-right">Custo unit.</th>
                    <th className="py-2 pr-3 text-right">Custo médio depois</th><th className="py-2 pr-3">Nota</th>
                    <th className="py-2 pr-3">Lançado por</th><th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.id} className={`border-b border-line-soft align-top ${l.estornada_em ? "text-ledger-muted line-through decoration-ledger-muted/50" : "text-ledger-text"}`}>
                      <td className="num py-2 pr-3">{dataBR(l.data)}</td>
                      <td className="py-2 pr-3">
                        {l.tipo === "saldo_anterior" ? "Estoque que já existia (custo anterior)" : (l.fornecedor ?? "—")}
                        {l.observacao && l.tipo === "compra" ? <div className="text-xs text-ledger-muted">{l.observacao}</div> : null}
                        {l.estornada_em ? <div className="text-xs no-underline">Desfeita em {dataBR(l.estornada_em)}: {l.estorno_motivo}</div> : null}
                      </td>
                      <td className="num py-2 pr-3 text-right">{l.quantidade}</td>
                      <td className="num py-2 pr-3 text-right">{reais(l.custo_unit_cents)}</td>
                      <td className="num py-2 pr-3 text-right">
                        {l.tipo === "compra" ? reais(l.custo_depois_cents) : "—"}
                        {l.abaixo_da_margem && !l.estornada_em ? (
                          <div className="mt-1"><StatusBadge tone="danger">margem {pct(l.margem_depois)}</StatusBadge></div>
                        ) : null}
                      </td>
                      <td className="py-2 pr-3">{l.nota ?? "—"}</td>
                      <td className="py-2 pr-3">{l.lancado_por ?? "—"}<div className="text-xs text-ledger-muted">{dataBR(l.lancado_em)}</div></td>
                      <td className="py-2 text-right">
                        {podeEditar && l.tipo === "compra" && !l.estornada_em ? (
                          <button type="button" className="admin-btn" onClick={() => setDesfazer(l)}>
                            <Undo2 aria-hidden className="size-4" /> Desfazer
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-ledger-muted">
            A entrada de compra guarda a compra e atualiza o custo. O estoque continua entrando pelo leitor de entrada.
          </p>
        </div>
      )}

      {entrada && compras.data ? (
        <JanelaEntrada produtoId={produtoId} identificacao={identificacao} dados={compras.data}
          onFechar={() => setEntrada(false)} onGravou={(d) => { setEntrada(false); atualizar(d); }} />
      ) : null}
      {desfazer ? (
        <JanelaDesfazer linha={desfazer} onFechar={() => setDesfazer(null)} onGravou={(d) => { setDesfazer(null); atualizar(d); }} />
      ) : null}
    </Panel>
  );
}

function Numero({ titulo, valor, nota }: { titulo: string; valor: string; nota: string }) {
  return (
    <div>
      <dt className={rotulo}>{titulo}</dt>
      <dd className="num text-xl font-semibold text-ledger-text">{valor}</dd>
      <p className="mt-1 text-xs text-ledger-muted">{nota}</p>
    </div>
  );
}

function JanelaEntrada({ produtoId, identificacao, dados, onFechar, onGravou }: {
  produtoId: string; identificacao: string; dados: ComprasProduto; onFechar: () => void; onGravou: (d: ComprasProduto) => void;
}) {
  const r = dados.resumo;
  const ultimoFornecedor = dados.linhas.find((l) => l.tipo === "compra" && !l.estornada_em)?.fornecedor_id ?? null;
  const [chave] = useState(() => crypto.randomUUID());
  const [data, setData] = useState<Date | undefined>(() => new Date());
  const [fornecedor, setFornecedor] = useState(ultimoFornecedor ?? r.fornecedor_padrao_id ?? "");
  const [quantidade, setQuantidade] = useState("");
  const [custo, setCusto] = useState("");
  const [nota, setNota] = useState("");
  const [observacao, setObservacao] = useState("");

  const fornecedores = useQuery({
    queryKey: ["opcoes-fornecedores"],
    queryFn: async () => {
      const { data: f, error } = await supabase.from("suppliers").select("id, name").eq("is_active", true).order("name");
      if (error) throw error;
      return f ?? [];
    },
  });

  const qtd = Number(quantidade.replace(/\D/g, "")) || 0;
  const custoCents = parseCentavos(custo) ?? 0;
  const previa = useMemo(() => previaDaCompra(r, qtd, custoCents), [r, qtd, custoCents]);

  const gravar = useMutation({
    mutationFn: async () => {
      if (!fornecedor) throw new Error("Escolha o fornecedor da compra.");
      if (!data) throw new Error("Informe a data da compra.");
      if (qtd <= 0) throw new Error("Informe a quantidade comprada.");
      if (custoCents <= 0) throw new Error("Informe o custo unitário da compra.");
      return registrarCompra({ produtoId, fornecedorId: fornecedor, data: isoLocal(data), quantidade: qtd, custoUnitCents: custoCents, nota, observacao, chave });
    },
    onSuccess: (d) => {
      toast.success(d.resumo.abaixo_da_margem
        ? `Entrada lançada. Atenção: a margem ficou em ${pct(d.resumo.margem)}, abaixo do mínimo. Revise o preço.`
        : `Entrada lançada. Custo médio: ${reais(d.resumo.custo_medio_cents)}.`);
      onGravou(d);
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  });

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="admin-scope max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">Entrada de compra</DialogTitle>
          <DialogDescription>{identificacao}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className={rotulo}>Data da compra</span>
            <DateField value={data} onChange={setData} toYear={new Date().getFullYear()} />
          </div>
          <div>
            <span className={rotulo}>Fornecedor</span>
            <SmartSelect value={fornecedor} onChange={setFornecedor} placeholder="Escolha o fornecedor"
              options={(fornecedores.data ?? []).map((f) => ({ value: f.id, label: f.name }))}
              emptyLabel="Nenhum fornecedor cadastrado" />
          </div>
          <label className="block">
            <span className={rotulo}>Quantidade</span>
            <input className={campo} inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
          </label>
          <label className="block">
            <span className={rotulo}>Custo unitário (R$)</span>
            <input className={campo} inputMode="decimal" value={custo} onChange={(e) => setCusto(e.target.value)} placeholder="0,00" />
          </label>
          <label className="block">
            <span className={rotulo}>Nota fiscal (se houver)</span>
            <input className={campo} value={nota} onChange={(e) => setNota(e.target.value)} />
          </label>
          <label className="block">
            <span className={rotulo}>Observação</span>
            <input className={campo} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
          </label>
        </div>

        <div className="rounded-lg border border-line-soft bg-surface-muted px-4 py-3 text-sm text-ledger-text" aria-live="polite">
          {previa ? (
            <>
              <p>
                Custo do produto passa de <strong>{reais(r.custo_atual_cents)}</strong> para{" "}
                <strong>{reais(previa.custoMedio)}</strong> (média ponderada). Último custo pago: {reais(custoCents)}.
              </p>
              {previa.saldoAnterior > 0 ? (
                <p className="mt-1 text-ledger-muted">
                  As {previa.saldoAnterior} peças que já estão no estoque entram na média pelo custo atual de {reais(r.custo_atual_cents)}.
                </p>
              ) : null}
              <p className="mt-1">Margem com o preço de {reais(r.preco_cents)}: <strong>{pct(previa.margem)}</strong>
                {r.margem_minima != null ? ` (mínimo ${pct(r.margem_minima)})` : ""}.</p>
              {previa.abaixo ? (
                <p role="alert" className="mt-2 flex items-center gap-2 font-semibold text-danger">
                  <AlertTriangle aria-hidden className="size-4" /> Este custo derruba a margem abaixo do mínimo. Revise o preço de venda.
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-ledger-muted">Informe quantidade e custo para ver o novo custo médio e a margem.</p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className="admin-btn" onClick={onFechar}>Cancelar</button>
          <button type="button" className="admin-btn-primary" disabled={gravar.isPending} onClick={() => gravar.mutate()}>
            {gravar.isPending ? "Lançando…" : "Lançar entrada"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function JanelaDesfazer({ linha, onFechar, onGravou }: { linha: CompraLinha; onFechar: () => void; onGravou: (d: ComprasProduto) => void }) {
  const [motivo, setMotivo] = useState("");
  const desfazer = useMutation({
    mutationFn: () => desfazerCompra(linha.id, motivo),
    onSuccess: (d) => { toast.success("Entrada desfeita. O custo foi recalculado e o registro ficou guardado."); onGravou(d); },
    onError: (e) => toast.error(mensagemDeErro(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="admin-scope sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-2xl">Desfazer entrada de compra</DialogTitle>
          <DialogDescription>
            {dataBR(linha.data)} · {linha.fornecedor ?? "—"} · {linha.quantidade} × {reais(linha.custo_unit_cents)}. Nada é apagado: a entrada fica guardada como desfeita e o custo é recalculado.
          </DialogDescription>
        </DialogHeader>
        <label className="block">
          <span className={rotulo}>Motivo</span>
          <textarea className={campo} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="admin-btn" onClick={onFechar}>Cancelar</button>
          <button type="button" className="admin-btn" disabled={desfazer.isPending || motivo.trim().length < 3} onClick={() => desfazer.mutate()}>
            {desfazer.isPending ? "Desfazendo…" : "Desfazer entrada"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
