/**
 * 0279 — transferir a maleta de uma consultora para outra (ou deixar como ABERTURA com o representante),
 * em dois momentos: depois da montagem e antes da nota, ou já na rua a caminho dela com nota e promissória.
 * A prévia do banco mostra o que trava e o que vai acontecer; a troca roda numa transação só.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRightLeft, CircleAlert, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buscarConsultorasDaRemessa, consultorasDaPraca } from "@/lib/remessas";
import { remessasDestino } from "@/lib/maleta-devolucao";
import { maletaTransferir } from "@/lib/maletas-transferir.functions";
import { avisosTransferencia } from "@/lib/transferencia-avisos";
import { traduzir } from "@/lib/maletas";

export interface PreviaTransferencia {
  cycle_id: string; maleta: string | null; status: string; remessa_id: string | null;
  consultora_party_id: string | null; consultora: string | null;
  representante_party_id: string | null; representante: string | null; abertura_numero: number | null;
  entrega_pendente: boolean; ja_recebeu: boolean; promissoria: "pendente" | "assinada" | null; nota_numero: string | null;
  momento: "antes_da_nota" | "com_nota"; bloqueio: string | null;
}

/** Status em que a transferência pode aparecer (o banco decide o resto). */
export const STATUS_TRANSFERIR = ["rascunho", "montagem", "conferida", "expedida", "transito", "recebida"];

const ABERTURA = "__abertura__";
const MESMA = "__mesma__";
const dataBr = (s: string | null) => (s ? new Date(`${s.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "sem data");

export function TransferirForm({ cycleId, pracaId, onFeito }: { cycleId: string; pracaId: string | null; onFeito?: () => void }) {
  const qc = useQueryClient();
  const transferirFn = useServerFn(maletaTransferir);
  const [busca, setBusca] = React.useState("");
  const [destino, setDestino] = React.useState<string | undefined>(undefined);
  const [motivo, setMotivo] = React.useState("");
  const [confirmar, setConfirmar] = React.useState(false);
  const [segunda, setSegunda] = React.useState(false);
  /** 0306: na rua, onde a maleta está agora (obrigatório escolher) */
  const [ondeEsta, setOndeEsta] = React.useState<"" | "com_ela" | "com_rep">("");
  /** 0499: remessa de destino (praça e representante) e busca fora da praça */
  const [remessaDestino, setRemessaDestino] = React.useState<string>(MESMA);
  const [outraPraca, setOutraPraca] = React.useState(false);

  const previa = useQuery({
    queryKey: ["maletas", "transferir-previa", cycleId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("maleta_transferir_previa" as never, { _cycle: cycleId } as never);
      if (error) throw error;
      return data as unknown as PreviaTransferencia;
    },
  });
  const p = previa.data;
  /** na rua com o representante, para uma consultora: perguntar se ele já deixou com ela */
  const mudaRemessa = remessaDestino !== MESMA;
  const perguntarOnde = !!p && !mudaRemessa && p.status === "transito" && !!p.representante && !!destino && destino !== ABERTURA;
  const remessas = useQuery({ queryKey: ["maletas", "remessas-destino", cycleId], queryFn: () => remessasDestino(cycleId), enabled: !!p && !p.bloqueio });
  const remessaNova = mudaRemessa ? (remessas.data ?? []).find((r) => r.id === remessaDestino) ?? null : null;
  const opcoesRemessa = React.useMemo(() => [
    { value: MESMA, label: "Manter na remessa atual", hint: "Troca só a consultora" },
    ...(remessas.data ?? []).map((r) => ({
      value: r.id, label: `Remessa ${r.numero}${r.praca ? ` · ${r.praca}` : ""}`,
      hint: `${r.status === "fechada" ? "Finalizada · " : ""}${r.representante ?? "sem representante"} · acerto ${dataBr(r.data_acerto)}`,
    })),
  ], [remessas.data]);
  /** remessa em que a consultora é procurada: a de destino ou a atual */
  const remessaBusca = mudaRemessa ? remessaDestino : p?.remessa_id ?? null;
  const consultoras = useQuery({
    queryKey: ["remessas", "consultoras-transferir", remessaBusca, pracaId, busca, outraPraca],
    queryFn: () => (remessaBusca ? buscarConsultorasDaRemessa(remessaBusca, busca, outraPraca) : consultorasDaPraca(pracaId!, busca)),
    enabled: !!p && (!!remessaBusca || !!pracaId),
  });
  const repDestino = mudaRemessa ? remessaNova?.representante ?? null : p?.representante ?? null;
  const opcoes = React.useMemo(() => {
    const lista = (consultoras.data ?? []).filter((o) => o.value !== p?.consultora_party_id);
    const topo: { value: string; label: string; hint: string }[] = [];
    if (mudaRemessa && p?.consultora_party_id) {
      topo.push({ value: p.consultora_party_id, label: `Continuar com ${p.consultora ?? "a mesma consultora"}`, hint: "Ela passa para a praça e a carteira do representante da remessa nova" });
    }
    if (repDestino && (p?.consultora_party_id || mudaRemessa)) {
      topo.push({ value: ABERTURA, label: `Deixar como ABERTURA com o representante ${repDestino}`, hint: "Sem consultora: ele passa para uma candidata" });
    }
    return [...topo, ...lista];
  }, [consultoras.data, p?.consultora_party_id, p?.consultora, repDestino, mudaRemessa]);

  const transferir = useMutation({
    mutationFn: () => {
      if (!destino) throw new Error("Escolha para quem vai a maleta.");
      if (motivo.trim().length < 5) throw new Error("Escreva o motivo (mínimo 5 letras).");
      if (perguntarOnde && !ondeEsta) throw new Error("Diga onde a maleta está agora.");
      return transferirFn({ data: { cycleId, modo: "equipe", consultoraId: destino === ABERTURA ? null : destino, motivo: motivo.trim(),
        segunda: !mudaRemessa && segunda && destino !== ABERTURA, jaComEla: perguntarOnde && ondeEsta === "com_ela",
        remessaId: mudaRemessa ? remessaDestino : null } });
    },
    onSuccess: (r) => {
      toast.success(r.consultora_nova ? `Maleta transferida para ${r.consultora_nova}.` : `Maleta virou ABERTURA ${String(r.abertura_numero ?? "").padStart(2, "0")} com o representante.`);
      for (const aviso of avisosTransferencia(r)) toast.info(aviso, { duration: 10000 });
      if (r.entrega_registrada) toast.info(`Entrega registrada: o app de ${r.consultora_nova ?? "dela"} pede para confirmar o recebimento e aceitar as peças, como na primeira maleta.`, { duration: 12000 });
      setConfirmar(false); setDestino(undefined); setMotivo(""); setSegunda(false); setOndeEsta(""); setRemessaDestino(MESMA); setOutraPraca(false);
      void qc.invalidateQueries({ queryKey: ["maletas"] });
      void qc.invalidateQueries({ queryKey: ["remessas"] });
      onFeito?.();
    },
    onError: (e) => { setConfirmar(false); toast.error(traduzir(e)); void previa.refetch(); },
  });

  if (previa.isLoading) return <p className="text-sm text-ledger-muted">Conferindo a maleta…</p>;
  if (previa.isError || !p) return <p className="text-sm text-destructive">{traduzir(previa.error)}</p>;

  const nomeDestino = destino === ABERTURA ? `ABERTURA com ${repDestino ?? p.representante}` : opcoes.find((o) => o.value === destino)?.label;
  const efeitos: string[] = [];
  if (remessaNova) efeitos.push(`A maleta passa para a remessa ${remessaNova.numero}${remessaNova.praca ? ` · ${remessaNova.praca}` : ""}, com ${remessaNova.representante ?? "sem representante"}. Etiqueta da maleta, pedido e destino do representante saem com esses dados: imprima de novo.`);
  if (remessaNova && p.consultora && destino !== p.consultora_party_id) efeitos.push(`${p.consultora} continua na praça e na carteira em que está hoje.`);
  if (p.consultora) efeitos.push(`A maleta sai do app de ${p.consultora} na hora.`);
  if (p.ja_recebeu) efeitos.push(`${p.consultora} já confirmou que recebeu (sem aceite): a maleta volta para a custódia de ${p.representante ?? "do representante"}, que busca com ela.`);
  if (p.entrega_pendente) efeitos.push(`A entrega em mãos para ${p.consultora}, ainda sem confirmação dela, é cancelada.`);
  if (p.promissoria === "pendente") efeitos.push("A promissória pendente é cancelada na ZapSign e a nova vai para quem ficar com a maleta.");
  if (p.promissoria === "assinada") efeitos.push(`A promissória assinada por ${p.consultora} fica guardada como prova, marcada como substituída (nunca é cobrada), e a nova vai para quem ficar com a maleta.`);
  if (p.nota_numero) efeitos.push(`Nota fiscal: a nota nº ${p.nota_numero} de ${p.consultora} é cancelada ou devolvida sozinha e a nota nova sai automaticamente.`);
  else if (p.consultora) efeitos.push("Ainda não tem nota fiscal: a nota sai direto no nome de quem ficar com a maleta.");
  if (perguntarOnde && ondeEsta === "com_ela") efeitos.push(`Fica registrado que ${p.representante} já entregou: o app dela pede o recebimento e o aceite peça a peça.`);
  else if (["transito", "recebida"].includes(p.status) && repDestino) efeitos.push(mudaRemessa ? `Quem entrega em mãos passa a ser ${repDestino}.` : `Quem entrega em mãos continua sendo ${repDestino}.`);

  return (
    <div className="space-y-4" data-transferir-maleta="">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex h-7 items-center rounded-full bg-primary/10 px-3 font-semibold text-primary">
          {p.momento === "com_nota" ? "Na rua, com nota" : "Antes da nota"}
        </span>
        {p.consultora && <span className="text-ledger-muted">Hoje com: <strong className="text-ledger-text">{p.consultora}</strong></span>}
      </div>

      {p.bloqueio ? (
        <div className="flex gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-ledger-text" role="alert">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" /> {p.bloqueio}
        </div>
      ) : (
        <>
          <label className="grid gap-1.5 text-sm" data-testid="transferir-remessa">
            <span className="font-semibold text-ledger-text">1. Remessa e praça de destino</span>
            <SmartSelect value={remessaDestino} onChange={(v) => { setRemessaDestino(v || MESMA); setDestino(undefined); setConfirmar(false); setOndeEsta(""); setSegunda(false); setOutraPraca(false); }}
              options={opcoesRemessa} loading={remessas.isFetching} searchPlaceholder="Buscar remessa, praça ou representante" placeholder="Manter na remessa atual" />
            <span className="text-xs text-ledger-muted">Escolha outra remessa para mudar a praça e o representante. Remessas finalizadas também recebem maleta já conferida.</span>
          </label>
          <div className="grid gap-1.5 text-sm" data-testid="transferir-consultora">
            <span className="font-semibold text-ledger-text">2. Para quem vai a maleta</span>
            <SmartSelect value={destino} onChange={(v) => { setDestino(v); setConfirmar(false); setOndeEsta(""); }} options={opcoes} onSearch={setBusca}
              loading={consultoras.isFetching} searchPlaceholder="Buscar por código, nome ou CPF"
              placeholder={remessaBusca || pracaId ? (outraPraca ? "Escolher consultora (todas as praças)" : `Escolher consultora da praça${remessaNova?.praca ? ` ${remessaNova.praca}` : ""}`) : "Maleta fora de remessa"}
              disabled={!remessaBusca && !pracaId && !p.representante} />
            {remessaBusca && (
              <span className="flex flex-wrap items-center gap-2 text-xs text-ledger-muted">
                <span>{outraPraca ? "Mostrando todas as praças. Quem vier de outra praça passa para a praça da remessa." : "Mostrando só as consultoras da praça da remessa."}</span>
                <button type="button" data-testid="btn-transferir-outra-praca" className="admin-btn h-7 px-2.5 text-xs" aria-pressed={outraPraca}
                  onClick={() => { setOutraPraca((v) => !v); setDestino(undefined); setConfirmar(false); }}>
                  {outraPraca ? "Voltar para só esta praça" : "Procurar em outra praça"}
                </button>
              </span>
            )}
          </div>
          <label className="grid gap-1.5 text-sm">
            <span className="font-semibold text-ledger-text">Motivo</span>
            <input className="admin-input w-full" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: consultora desistiu; representante deixou com outra" />
          </label>
          {destino && destino !== ABERTURA && !mudaRemessa && (
            <label className="flex items-start gap-2 rounded-xl border border-line-soft bg-surface p-3 text-sm">
              <input type="checkbox" className="mt-1 size-4" checked={segunda} onChange={(e) => setSegunda(e.target.checked)} />
              <span><strong className="text-ledger-text">É uma segunda maleta para ela nesta remessa</strong>
                <span className="block text-xs text-ledger-muted">Use quando ela já tem maleta e vai ficar com mais uma. O motivo acima fica registrado (ex.: forçar uma melhor venda de fim de ano).</span></span>
            </label>
          )}
          {perguntarOnde && (
            <fieldset className="space-y-2 rounded-xl border border-line-soft bg-surface p-3 text-sm">
              <legend className="px-1 font-semibold text-ledger-text">Onde a maleta está agora?</legend>
              <label className="flex items-start gap-2">
                <input type="radio" name="onde-esta" className="mt-1 size-4" checked={ondeEsta === "com_ela"} onChange={() => setOndeEsta("com_ela")} />
                <span><strong className="text-ledger-text">Já está com ela</strong> (o representante deixou)
                  <span className="block text-xs text-ledger-muted">O app dela pede para confirmar o recebimento e aceitar as peças, igual à primeira maleta. Ninguém aceita por ela.</span></span>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" name="onde-esta" className="mt-1 size-4" checked={ondeEsta === "com_rep"} onChange={() => setOndeEsta("com_rep")} />
                <span><strong className="text-ledger-text">Ainda com o representante</strong>
                  <span className="block text-xs text-ledger-muted">Ele toca em "Entreguei em mãos" no app quando entregar; aí ela confirma e aceita.</span></span>
              </label>
            </fieldset>
          )}
          {efeitos.length > 0 && (
            <div className="rounded-xl border border-line-soft bg-surface p-4">
              <p className="ledger-eyebrow mb-2">O que vai acontecer</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-ledger-muted">{efeitos.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}
          {!confirmar ? (
            <button type="button" className="admin-btn admin-btn-primary w-full justify-center" disabled={!destino || motivo.trim().length < 5 || (perguntarOnde && !ondeEsta)}
              onClick={() => setConfirmar(true)}>
              {destino === ABERTURA ? <UserRound aria-hidden className="size-4" /> : <ArrowRightLeft aria-hidden className="size-4" />} Transferir maleta
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-primary/40 bg-primary/5 p-4">
              <p className="text-sm text-ledger-text">
                Confirmar: maleta {p.maleta ?? ""} {p.consultora ? `de ${p.consultora} ` : ""}vai para <strong>{nomeDestino}</strong>
                {remessaNova ? <> na <strong>remessa {remessaNova.numero}{remessaNova.praca ? ` · ${remessaNova.praca}` : ""}</strong></> : null}?
              </p>
              <div className="flex gap-2">
                <button type="button" className="admin-btn flex-1 justify-center" onClick={() => setConfirmar(false)}>Voltar</button>
                <button type="button" className="admin-btn admin-btn-primary flex-1 justify-center" disabled={transferir.isPending} onClick={() => transferir.mutate()}>
                  {transferir.isPending ? "Transferindo…" : "Sim, transferir"}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Botão da linha da remessa: abre a transferência numa janela, sem sair da lista. */
export function TransferirMaletaBotao({ cycleId, pracaId, rotulo }: { cycleId: string; pracaId: string | null; rotulo: string }) {
  const [aberto, setAberto] = React.useState(false);
  return (
    <>
      <button type="button" className="admin-btn h-9 px-3 text-xs" onClick={() => setAberto(true)} aria-label={`Transferir a maleta de ${rotulo}`}>
        <ArrowRightLeft aria-hidden className="size-3.5" /> Transferir
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Transferir maleta — {rotulo}</DialogTitle>
            <DialogDescription>Para outra consultora, outra remessa e praça, ou como abertura do representante. Vale até o aceite da consultora. Fica registrado quem fez e o motivo.</DialogDescription>
          </DialogHeader>
          {aberto && <TransferirForm cycleId={cycleId} pracaId={pracaId} onFeito={() => setAberto(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
