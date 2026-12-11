/**
 * 0529 — "Trocar maleta entregue por engano" (só Master). O representante entregou a maleta certa em mãos, mas marcou
 * outra no app: aqui o Master tira a errada da consultora (volta para o representante), escolhe a certa e o aceite acompanha.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeftRight, CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAdminRoles } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { maletaTrocaCorretiva } from "@/lib/maleta-troca-corretiva.functions";
import { brl, traduzir } from "@/lib/maletas";

interface Opcao {
  cycle_id: string; maleta: string; remessa: number | null; mesma_remessa: boolean; situacao: string; pecas: number | null;
  valor_cents: number | null; abertura_numero: number | null; em_nome_de: string | null; em_nome_de_codigo: string | null;
}
interface Opcoes { pode_abrir: boolean; aceita: boolean; opcoes: Opcao[] }
interface Previa { pode: boolean; bloqueio: string | null; passos: string[]; aceita: boolean; consultora: string | null }

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw error;
  return data as T;
}

export function TrocaCorretivaMaleta({ cycleId, maleta, consultora, status }: { cycleId: string; maleta: string; consultora: string | null; status: string }) {
  const master = useAdminRoles().includes("master");
  const [aberto, setAberto] = React.useState(false);
  if (!master || !consultora || !["transito", "recebida", "operacao"].includes(status)) return null;
  return (
    <>
      <Button size="sm" variant="outline" data-testid="troca-corretiva-abrir" onClick={() => setAberto(true)}>
        <ArrowLeftRight />Trocar maleta entregue por engano
      </Button>
      {aberto && <Dialogo cycleId={cycleId} maleta={maleta} consultora={consultora} onFechar={() => setAberto(false)} />}
    </>
  );
}

function Dialogo({ cycleId, maleta, consultora, onFechar }: { cycleId: string; maleta: string; consultora: string; onFechar: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const trocarFn = useServerFn(maletaTrocaCorretiva);
  const [certa, setCerta] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const opcoes = useQuery({ queryKey: ["maletas", "troca-corretiva", "opcoes", cycleId], queryFn: () => rpc<Opcoes>("maleta_troca_corretiva_opcoes", { _errada: cycleId }) });
  const previa = useQuery({
    queryKey: ["maletas", "troca-corretiva", "previa", cycleId, certa],
    queryFn: () => rpc<Previa>("maleta_troca_corretiva_previa", { _errada: cycleId, _certa: certa }),
    enabled: !!certa,
  });
  const trocar = useMutation({
    mutationFn: () => trocarFn({ data: { errada: cycleId, certa, motivo } }),
    onSuccess: async (r) => {
      const prom = r.promissoria.nova === "enviada" ? " Promissória da maleta certa enviada para ela."
        : r.promissoria.nova === "falhou" ? " A promissória da maleta certa não foi enviada: envie pela tela da maleta." : "";
      toast.success(`${r.certa} agora está com ${r.consultora ?? "a consultora"}${r.aceite_herdado ? ", já aceita" : ""}. ${r.errada} voltou para o representante.${prom}`);
      await qc.invalidateQueries();
      onFechar();
      await navigate({ to: "/admin/maletas/$id", params: { id: certa } });
    },
    onError: (e) => toast.error(traduzir(e)),
  });
  const lista = opcoes.data?.opcoes ?? [];
  const rotulo = (o: Opcao) => `${o.maleta} · ${o.pecas ?? 0} peças · ${brl(o.valor_cents ?? 0)}`;
  const dica = (o: Opcao) => [
    o.remessa != null ? `Remessa ${o.remessa}` : null,
    o.em_nome_de ? `em nome de ${o.em_nome_de}${o.em_nome_de_codigo ? ` (${o.em_nome_de_codigo})` : ""}` : o.abertura_numero != null ? `Abertura ${String(o.abertura_numero).padStart(2, "0")} · sem consultora` : "sem consultora",
  ].filter(Boolean).join(" · ");

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="max-w-xl" data-testid="troca-corretiva-dialogo">
        <DialogHeader>
          <DialogTitle>Trocar maleta entregue por engano</DialogTitle>
          <DialogDescription>
            A maleta <strong>{maleta}</strong> está no sistema com <strong>{consultora}</strong>, mas não é a que ela recebeu em mãos.
          </DialogDescription>
        </DialogHeader>

        {opcoes.isLoading && <p className="text-sm text-ledger-muted">Procurando as maletas do representante…</p>}
        {opcoes.isError && <p className="text-sm text-destructive">{traduzir(opcoes.error)}</p>}
        {opcoes.isSuccess && lista.length === 0 && (
          <p className="rounded-lg border border-line-soft bg-surface-muted px-4 py-3 text-sm text-ledger-muted">
            O representante não tem outra maleta fora da empresa e sem aceite para colocar no lugar.
          </p>
        )}
        {lista.length > 0 && (
          <div className="grid gap-4">
            <label className="grid gap-2 text-sm font-medium">
              Maleta certa (a que está na mão dela)
              <SmartSelect value={certa} onChange={setCerta} placeholder="Escolher a maleta certa" searchPlaceholder="Buscar pelo número da maleta, remessa ou nome"
                searchThreshold={5}
                options={lista.map((o) => ({ value: o.cycle_id, label: rotulo(o), hint: dica(o), group: o.mesma_remessa ? "Mesma remessa" : "Outras remessas do representante" }))} />
            </label>

            {certa && previa.isLoading && <p className="text-sm text-ledger-muted">Conferindo a troca…</p>}
            {certa && previa.isError && <p className="text-sm text-destructive">{traduzir(previa.error)}</p>}
            {previa.data && !previa.data.pode && (
              <p className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive" data-testid="troca-corretiva-bloqueio">
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{previa.data.bloqueio}
              </p>
            )}
            {previa.data?.pode && (
              <div className="rounded-lg border border-line-soft bg-surface-muted px-4 py-3" data-testid="troca-corretiva-passos">
                <p className="ledger-eyebrow">O que vai acontecer</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-ledger-text">
                  {previa.data.passos.map((p) => <li key={p}>{p}</li>)}
                </ol>
              </div>
            )}
            <label className="grid gap-2 text-sm font-medium">
              Motivo
              <textarea className="admin-input min-h-20" maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ex.: o representante marcou a maleta errada no app na hora da entrega" />
            </label>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button data-testid="troca-corretiva-confirmar" disabled={!certa || !previa.data?.pode || motivo.trim().length < 10 || trocar.isPending} onClick={() => trocar.mutate()}>
            <ArrowLeftRight />{trocar.isPending ? "Trocando…" : "Trocar a maleta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
