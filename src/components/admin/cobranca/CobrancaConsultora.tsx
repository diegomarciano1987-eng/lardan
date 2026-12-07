/**
 * 0476 (Diego, 07/12/2026): aba "Cobrança" no financeiro da consultora.
 * Mostra o número da cobrança, a etapa, tudo o que a equipe já fez e o atalho para a tela de cobrança.
 * Aparece só para quem tem ou já teve cobrança. Somente leitura (consultora_cobranca_ficha).
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { cobrancaDaPessoa, brl, dataBR, rotuloEtapa, ROTULO_TIPO, ROTULO_PROMESSA } from "@/lib/cobranca";

export const chaveCobrancaPessoa = (partyId: string) => ["cob", "cobranca-ficha", partyId] as const;
export const useCobrancaPessoa = (partyId: string) =>
  useQuery({ queryKey: chaveCobrancaPessoa(partyId), queryFn: () => cobrancaDaPessoa(partyId) });

const ACORDO: Record<string, string> = { simulada: "Simulação", aguardando_entrada: "Aguardando entrada", efetivada: "Efetivado", cancelada: "Cancelado", excluida: "Excluído" };
const TAREFA: Record<string, string> = { aberta: "Aberta", concluida: "Concluída", cancelada: "Cancelada" };
const ORIGEM_TAREFA: Record<string, string> = { regua: "Régua", manual: "Equipe", promessa: "Promessa" };
const RESULTADO: Record<string, string> = { sucesso: "Atendeu", sem_sucesso: "Sem sucesso", nao_atendeu: "Não atendeu", recado: "Recado", simulacao: "Simulação", efetivada: "Efetivada", cancelada: "Cancelada", suspensa: "Suspensa", liberada: "Liberada", excluida: "Excluída", comprovante: "Comprovante", cadastro: "Cadastro", outro: "Outro" };
const dia = (v: string | null | undefined) => (v ? dataBR(v.slice(0, 10)) : "—");

export function CobrancaConsultora({ partyId, parcelasAbertas, naCobranca, leitura, onAbrirTitulo }: {
  partyId: string; parcelasAbertas: number; naCobranca?: boolean | undefined; leitura: boolean; onAbrirTitulo: (id: string) => void;
}) {
  const q = useCobrancaPessoa(partyId);
  if (q.isLoading) return <p className="p-5 text-sm text-muted-foreground">Carregando a cobrança…</p>;
  if (q.error) return <p className="p-5 text-sm text-destructive">{(q.error as Error).message}</p>;
  const d = q.data;
  if (!d?.tem) return <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Esta pessoa nunca passou pela cobrança.</p>;
  const abertas = d.tarefas.filter((t) => t.status === "aberta");
  const Secao = ({ titulo, vazio, cab, linhas }: { titulo: string; vazio: string; cab: string[]; linhas: React.ReactNode[][] }) => (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{titulo} ({linhas.length})</h3>
      {linhas.length ? (
        <div className="overflow-auto rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground"><tr>{cab.map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{linhas.map((l, i) => <tr key={i} className="border-t border-border align-top">{l.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">{vazio}</p>}
    </section>
  );
  const Titulo = ({ id, numero }: { id: string | null; numero: string | null }) =>
    id && !leitura ? <button type="button" onClick={() => onAbrirTitulo(id)} title="Abrir a ficha do título" className="font-mono font-semibold text-primary underline-offset-2 hover:underline">{numero ?? "Abrir título"}</button> : <span className="font-mono">{numero ?? "—"}</span>;

  return (
    <div className="space-y-5" data-testid="cobranca-consultora">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Número da cobrança</p>
          <strong className="block font-mono text-2xl tabular-nums" data-testid="cobranca-numero">{d.codigo ?? "Sem número"}</strong>
          <p className="text-sm">
            Etapa: <b>{d.caso ? rotuloEtapa(d.caso.etapa) : "Régua automática"}</b>
            {d.judicial ? <> · <b>Com processo judicial</b></> : null}
            {" · "}Responsável: <b>{d.caso?.responsavel ?? "Não informado"}</b>
            {d.caso ? <> · Desde <b>{dia(d.caso.desde)}</b></> : null}
          </p>
          {d.caso?.pausa_ate ? <p className="text-sm text-muted-foreground">Régua pausada até {dataBR(d.caso.pausa_ate)}{d.caso.pausa_motivo ? ` (${d.caso.pausa_motivo})` : ""}</p> : null}
          {d.caso?.suspensa ? <p className="text-sm font-semibold text-destructive">Suspensa para nova maleta e novo pedido{d.caso.suspensa_motivo ? `: ${d.caso.suspensa_motivo}` : ""}</p> : null}
          {parcelasAbertas === 0 ? <p className="text-sm text-muted-foreground" data-testid="cobranca-sem-aberto">Sem débito em aberto hoje: por isso ela não aparece na lista da Cobrança. O histórico continua aqui.</p> : null}
        </div>
        {d.pode_abrir && !naCobranca ? (
          <Link to="/admin/cobranca/$id" params={{ id: partyId }} data-testid="atalho-cobranca"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">
            Abrir a tela de cobrança <ArrowUpRight className="h-4 w-4" />
          </Link>
        ) : null}
      </div>

      <Secao titulo="Próximas ações" vazio="Nenhuma ação aberta." cab={["Data", "Ação", "Origem"]}
        linhas={abertas.map((t) => [dataBR(t.vence_em), t.titulo, ORIGEM_TAREFA[t.origem] ?? t.origem])} />
      <Secao titulo="Contatos e movimentos" vazio="Nenhum contato registrado." cab={["Data", "O que foi feito", "Anotação", "Quem"]}
        linhas={d.interacoes.map((i) => [dia(i.created_at), `${ROTULO_TIPO[i.tipo] ?? i.tipo}${i.resultado ? ` · ${RESULTADO[i.resultado] ?? i.resultado}` : ""}`, i.observacao ?? "—", i.autor ?? "—"])} />
      <Secao titulo="Acordos e simulações" vazio="Nenhum acordo ou simulação." cab={["Data", "Situação", "Total", "Parcelas", "Entrada", "Observação"]}
        linhas={d.acordos.map((a) => [dia(a.created_at), `${ACORDO[a.status] ?? a.status}${a.origem === "historica" ? " · Histórica" : ""}`,
          <span className="font-mono tabular-nums">{brl(Number(a.total_cents))}</span>, String(a.parcelas),
          <span className="font-mono tabular-nums">{Number(a.entrada_cents) > 0 ? brl(Number(a.entrada_cents)) : "—"}</span>, a.motivo ?? "—"])} />
      <Secao titulo="Promessas de pagamento" vazio="Nenhuma promessa." cab={["Registrada", "Para", "Valor", "Situação", "Observação"]}
        linhas={d.promessas.map((p) => [dia(p.created_at), dataBR(p.data_prometida), <span className="font-mono tabular-nums">{brl(Number(p.valor_cents))}</span>,
          ROTULO_PROMESSA[p.status] ?? p.status, p.cancel_motivo ?? p.observacao ?? "—"])} />
      <Secao titulo="Títulos cancelados" vazio="Nenhum título cancelado." cab={["Título", "Descrição", "Vencimento", "Valor", "Cancelado em", "Motivo"]}
        linhas={d.titulos_cancelados.map((t) => [<Titulo id={t.title_id} numero={t.numero} />, t.descricao ?? "—", t.vencimento ? dataBR(t.vencimento) : "—",
          <span className="font-mono tabular-nums">{brl(Number(t.valor_cents))}</span>, dia(t.cancelado_em), t.motivo ?? "—"])} />
      <Secao titulo="Cobranças apagadas no Asaas" vazio="Nenhuma cobrança apagada no Asaas." cab={["Apagada em", "Vencimento", "Valor", "Título no Lardan", "Cobrança"]}
        linhas={d.asaas_apagadas.map((c) => [dia(c.apagada_em), c.vencimento ? dataBR(c.vencimento) : "—", <span className="font-mono tabular-nums">{brl(Number(c.valor_cents))}</span>,
          <Titulo id={c.title_id} numero={c.titulo} />, <span className="font-mono text-[11px] text-muted-foreground">{c.external_id}</span>])} />
      {d.tarefas.length > abertas.length ? (
        <details className="rounded-xl border border-border bg-card p-4">
          <summary className="cursor-pointer text-sm font-medium">Ações já encerradas ({d.tarefas.length - abertas.length})</summary>
          <ul className="mt-3 space-y-1 text-sm">
            {d.tarefas.filter((t) => t.status !== "aberta").map((t) => (
              <li key={t.id}>{dataBR(t.vence_em)} · {t.titulo} · <span className="text-muted-foreground">{TAREFA[t.status] ?? t.status}{t.motivo_fim ? `: ${t.motivo_fim}` : ""}</span></li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
