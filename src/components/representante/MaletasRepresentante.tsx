/**
 * Portal do representante → Maletas (0130).
 * Maletas da remessa que saíram com ele (sem consultora): confirma o recebimento e passa
 * para uma consultora ou candidata da carteira dele. A candidata vira consultora; a maleta
 * segue o fluxo normal (ela confirma a entrega, aceita e assina o termo).
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Smartphone } from "lucide-react";
import {
  brl,
  dataBr,
  destinatariasDoRepresentante,
  entregarEmMaos,
  maletasDoRepresentante,
  mensagem,
  receberMaleta,
  repassarMaleta,
  rotuloAbertura,
  trocarDestinoMaleta,
  type Destinataria,
} from "@/lib/maletas-perdidas";
import { avisosTransferencia } from "@/lib/transferencia-avisos";
import { DevolverEmpresaRep, useDevolucoesRep } from "@/components/representante/DevolverEmpresaRep";
import { AssinaturaDigital } from "@/components/representante/AssinaturaDigital";
import { maletaJaTemNaRemessa, promissoriasPendentesRep } from "@/lib/rep-assinaturas";

export function MaletasRepresentante({ rep, onRepasse, semPromissoriasPendentes = false }: {
  rep: string; onRepasse?: (r: { partyId: string; nome: string; nova: boolean }) => void;
  /** 0515 (projeto do Daniel): na tela Maletas a lista "Promissórias para assinar" sai; cada maleta segue com a sua promissória no cartão. */
  semPromissoriasPendentes?: boolean;
}) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["rep", rep, "maletas"], queryFn: () => maletasDoRepresentante(rep) });
  const recarregar = () => {
    void qc.invalidateQueries({ queryKey: ["rep", rep, "maletas"] });
    void qc.invalidateQueries({ queryKey: ["rep", rep, "promissorias-pendentes"] });
    void qc.invalidateQueries({ queryKey: ["assinaturas"] });
  };
  const [trocando, setTrocando] = React.useState<string | null>(null);
  // maleta que acabou de mudar de consultora: a promissória dela abre em destaque no topo
  const [destaque, setDestaque] = React.useState<string | null>(null);
  const devol = useDevolucoesRep(rep);
  const pedidaDe = (cycle: string) => devol.data?.find((x) => x.cycle_id === cycle) ?? null;
  const receber = useMutation({
    mutationFn: (transfer: string) => receberMaleta(transfer),
    onSuccess: () => {
      toast.success("Recebimento confirmado.");
      recarregar();
    },
    onError: (e) => toast.error(mensagem(e)),
  });
  const receberTodas = useMutation({
    mutationFn: async (ids: string[]) => {
      let ok = 0;
      for (const id of ids) { await receberMaleta(id); ok += 1; }
      return ok;
    },
    onSuccess: (n) => { toast.success(`${n} maletas confirmadas com você.`); recarregar(); },
    onError: (e) => { toast.error(mensagem(e)); recarregar(); },
  });
  const entregar = useMutation({
    mutationFn: (cycle: string) => entregarEmMaos(cycle),
    onSuccess: () => { toast.success("Entrega registrada. Agora a consultora confirma que recebeu e confere as peças no app dela."); recarregar(); },
    onError: (e) => toast.error(mensagem(e)),
  });

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando maletas…</p>;
  if (q.error) return <p className="text-sm text-destructive">{mensagem(q.error)}</p>;
  const d = q.data!;
  const paraEntregar = d.para_entregar ?? [];
  const vazio = d.a_receber.length + d.sem_consultora.length + d.a_caminho.length + paraEntregar.length === 0;

  return (
    <div className="space-y-6">
      {/* 0421: maleta repassada nunca perde a promissória — fica aqui, com o nome da nova consultora, até assinar */}
      {!semPromissoriasPendentes && <PromissoriasPendentes rep={rep} destaque={destaque} />}
      {vazio && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Nenhuma maleta com você agora. Quando a empresa enviar uma maleta da remessa para você, ela aparece aqui.
        </p>
      )}

      {d.a_receber.length > 0 && (
        <section className="space-y-3">
          <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
            <h3 className="text-base font-semibold">A empresa enviou {d.a_receber.length} {d.a_receber.length === 1 ? "maleta" : "maletas"} para você</h3>
            <p className="mt-1 text-sm text-muted-foreground">Confira se estão todas no carro e confirme. Depois disso elas ficam com você até entregar em mãos a cada consultora.</p>
            {d.a_receber.length > 1 && (
              <button className="mt-3 h-12 w-full rounded-lg bg-primary px-4 text-base font-semibold text-primary-foreground disabled:opacity-50"
                disabled={receberTodas.isPending || receber.isPending}
                onClick={() => receberTodas.mutate(d.a_receber.map((m) => m.transfer_id))}>
                {receberTodas.isPending ? "Confirmando…" : `Recebi todas as ${d.a_receber.length} maletas`}
              </button>
            )}
          </div>
          {d.a_receber.map((m) => (
            <div key={m.transfer_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
              <div>
                <p className="font-medium">{m.consultora ?? rotuloAbertura(m.abertura_numero, m.remessa) ?? "Sem consultora (abertura)"}{m.consultora_codigo ? <span className="text-muted-foreground"> · cód. {m.consultora_codigo}</span> : null}</p>
                <p className="text-xs text-muted-foreground">Maleta {m.maleta}{m.remessa && !(m.abertura_numero && !m.consultora) ? ` · remessa ${m.remessa}` : ""} · {m.pecas} peças · {brl(m.valor_cents)}</p>
              </div>
              <button className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                disabled={receber.isPending} onClick={() => receber.mutate(m.transfer_id)}>Confirmar que recebi</button>
            </div>
          ))}
        </section>
      )}

      {paraEntregar.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold">Para entregar em mãos ({paraEntregar.length})</h3>
          <p className="text-sm text-muted-foreground">As peças já aparecem na vitrine de cada consultora para ela divulgar. Ela só vende depois que você entregar e ela confirmar que recebeu no app dela.</p>
          {paraEntregar.map((m) => (
            <div key={m.cycle_id} className="space-y-3 rounded-xl border border-border bg-card p-4">
              <div>
                <p className="font-medium">{m.consultora}{m.consultora_codigo ? <span className="text-muted-foreground"> · cód. {m.consultora_codigo}</span> : null}</p>
                <p className="text-xs text-muted-foreground">{[m.cidade, `Maleta ${m.maleta}`, m.remessa ? `remessa ${m.remessa}` : null, `${m.pecas} peças`, brl(m.valor_cents)].filter(Boolean).join(" · ")}</p>
              </div>
              {/* 0332 + 10/12 (Diego): primeiro a promissória (celular ou papel com foto), depois a entrega; não trava a entrega */}
              {m.consultora_party_id && <PromissoriaDaMaleta party={m.consultora_party_id} rep={rep} telefone={m.telefone} cycleId={m.cycle_id} />}
              <div className="flex flex-wrap gap-2">
                {m.telefone && (
                  <a className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium"
                    href={`https://wa.me/55${m.telefone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>
                )}
                <button className="h-11 flex-1 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  disabled={entregar.isPending}
                  onClick={() => { if (window.confirm(`Confirmar que entregou a maleta em mãos para ${m.consultora}?`)) entregar.mutate(m.cycle_id); }}>
                  {entregar.isPending && entregar.variables === m.cycle_id ? "Registrando…" : "Entreguei em mãos"}
                </button>
              </div>
              {/* 0273: ele pode deixar esta maleta para uma abertura (outra consultora/candidata) */}
              {trocando === m.cycle_id ? (
                <div className="space-y-2 rounded-lg border border-dashed border-primary/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">Usar esta maleta para outra pessoa</p>
                    <button className="h-9 rounded-lg border border-border px-3 text-sm" onClick={() => setTrocando(null)}>Cancelar</button>
                  </div>
                  <p className="text-xs text-muted-foreground">{m.consultora} fica sem esta maleta. Escolha a candidata da abertura (ou outra consultora da sua carteira).</p>
                  <Repasse rep={rep} trocarDe={m.consultora}
                    maleta={{ cycle_id: m.cycle_id, maleta: m.maleta, remessa: m.remessa, praca: null, abertura_numero: m.abertura_numero ?? null, pecas: m.pecas, valor_cents: m.valor_cents, acerto: null }}
                    onFeito={(r) => { setTrocando(null); if (r) setDestaque(m.cycle_id); recarregar(); if (r) onRepasse?.(r); }} />
                </div>
              ) : (
                <button className="h-10 w-full rounded-lg border border-dashed border-border px-4 text-sm text-muted-foreground"
                  onClick={() => setTrocando(m.cycle_id)}>Não vai ficar com ela? Usar para abertura</button>
              )}
              <DevolverEmpresaRep rep={rep} cycleId={m.cycle_id} maleta={m.maleta} pedida={pedidaDe(m.cycle_id)} />
            </div>
          ))}
        </section>
      )}

      {d.sem_consultora.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold">Maletas de abertura com você ({d.sem_consultora.length})</h3>
          <p className="text-sm text-muted-foreground">Em ordem de número: é o mesmo "ABERTURA 01, 02…" impresso no pedido que vai dentro da maleta.</p>
          {d.sem_consultora.map((m) => (
            <div key={m.cycle_id} className="space-y-2">
              <Repasse rep={rep} maleta={m} onFeito={(r) => { if (r) setDestaque(m.cycle_id); recarregar(); if (r) onRepasse?.(r); }} />
              <DevolverEmpresaRep rep={rep} cycleId={m.cycle_id} maleta={m.maleta} pedida={pedidaDe(m.cycle_id)} />
            </div>
          ))}
        </section>
      )}

      {d.a_caminho.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Entregues por você, aguardando a consultora confirmar</h3>
          {d.a_caminho.map((m) => (
            <div key={m.cycle_id} className="space-y-3 rounded-xl border border-border bg-card p-4 text-sm">
              <p>
                {rotuloAbertura(m.abertura_numero, m.remessa) ? <span className="font-semibold">{rotuloAbertura(m.abertura_numero, m.remessa)} · </span> : null}
                Maleta {m.maleta}{m.remessa && !m.abertura_numero ? ` · remessa ${m.remessa}` : ""} → <span className="font-medium">{m.consultora}</span> · {m.pecas} peças
              </p>
              {m.consultora_party_id && <PromissoriaDaMaleta party={m.consultora_party_id} rep={rep} telefone={m.telefone ?? null} cycleId={m.cycle_id} />}
              {/* 0279: ela ainda não confirmou — se a maleta não ficou com ela, passa para outra */}
              {trocando === m.cycle_id ? (
                <div className="space-y-2 rounded-lg border border-dashed border-primary/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">Passar esta maleta para outra pessoa</p>
                    <button className="h-9 rounded-lg border border-border px-3 text-sm" onClick={() => setTrocando(null)}>Cancelar</button>
                  </div>
                  <p className="text-xs text-muted-foreground">A entrega para {m.consultora} é cancelada. Se ela já tinha promissória, a antiga é cancelada e a nova vai para quem ficar com a maleta.</p>
                  <Repasse rep={rep} trocarDe={m.consultora}
                    maleta={{ cycle_id: m.cycle_id, maleta: m.maleta, remessa: m.remessa, praca: null, abertura_numero: m.abertura_numero ?? null, pecas: m.pecas, valor_cents: 0, acerto: null }}
                    onFeito={(r) => { setTrocando(null); if (r) setDestaque(m.cycle_id); recarregar(); if (r) onRepasse?.(r); }} />
                </div>
              ) : (
                <button className="h-10 w-full rounded-lg border border-dashed border-border px-4 text-sm text-muted-foreground"
                  onClick={() => setTrocando(m.cycle_id)}>Não ficou com ela? Passar para outra</button>
              )}
              <DevolverEmpresaRep rep={rep} cycleId={m.cycle_id} maleta={m.maleta} pedida={pedidaDe(m.cycle_id)} />
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function Repasse({ rep, maleta, onFeito, trocarDe }: {
  rep: string;
  maleta: { cycle_id: string; maleta: string; remessa: number | null; praca: string | null; abertura_numero?: number | null; pecas: number; valor_cents: number; acerto: string | null };
  onFeito: (r?: { partyId: string; nome: string; nova: boolean }) => void;
  /** 0273: maleta designada a esta consultora, ainda com o representante → troca de destino. */
  trocarDe?: string;
}) {
  const [busca, setBusca] = React.useState("");
  const [escolhida, setEscolhida] = React.useState<Destinataria | null>(null);
  const opcoes = useQuery({
    queryKey: ["rep", rep, "destinatarias", busca],
    queryFn: () => destinatariasDoRepresentante(rep, busca),
    enabled: busca.trim().length >= 2,
  });
  const [segunda, setSegunda] = React.useState(false);
  const [motivoSegunda, setMotivoSegunda] = React.useState("");
  // 0332 (Diego 17/11): se ela já tem maleta nesta remessa, o app já oferece "2ª maleta" em vez de dar erro
  const jaTem = useQuery({
    queryKey: ["rep", rep, "ja-tem", maleta.cycle_id, escolhida?.tipo === "consultora" ? escolhida.id : null],
    queryFn: () => maletaJaTemNaRemessa(rep, maleta.cycle_id, escolhida!.id),
    enabled: escolhida?.tipo === "consultora",
  });
  const outraMaleta = escolhida?.tipo === "consultora" ? jaTem.data?.maleta ?? null : null;
  React.useEffect(() => { if (outraMaleta) setSegunda(true); }, [outraMaleta]);
  const passar = useMutation({
    mutationFn: async () => {
      if (segunda && escolhida?.tipo === "consultora") {
        const motivo = motivoSegunda.trim().length >= 5 ? motivoSegunda.trim() : "Segunda maleta deixada pelo representante na rua";
        const { maletaTransferir } = await import("@/lib/maletas-transferir.functions");
        const r = await maletaTransferir({ data: { cycleId: maleta.cycle_id, modo: "representante", rep, consultoraId: escolhida.id, motivo, segunda: true } });
        return { ...r, consultora_party_id: r.consultora_party_id ?? "" };
      }
      return (trocarDe ? trocarDestinoMaleta : repassarMaleta)(rep, maleta.cycle_id, escolhida!);
    },
    onSuccess: (r) => {
      toast.success(r.nova_consultora ? "Maleta enviada. A candidata agora é sua consultora." : segunda ? "Segunda maleta enviada para a consultora. A promissória desta maleta aparece no cartão dela." : "Maleta enviada para a consultora.");
      for (const aviso of avisosTransferencia(r as Parameters<typeof avisosTransferencia>[0])) toast.info(aviso, { duration: 9000 });
      onFeito({ partyId: r.consultora_party_id, nome: escolhida?.nome ?? "", nova: r.nova_consultora });
    },
    onError: (e) => toast.error(mensagem(e)),
  });

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div>
        {rotuloAbertura(maleta.abertura_numero, maleta.remessa) && !trocarDe ? (
          <>
            <p className="text-lg font-bold tracking-wide">{rotuloAbertura(maleta.abertura_numero, maleta.remessa)}</p>
            <p className="text-xs text-muted-foreground">Maleta {maleta.maleta}{maleta.praca ? ` · ${maleta.praca}` : ""} · {maleta.pecas} peças{maleta.valor_cents ? ` · ${brl(maleta.valor_cents)}` : ""}{maleta.acerto ? ` · acerto ${dataBr(maleta.acerto)}` : ""}</p>
          </>
        ) : (
          <>
            <p className="font-medium">Maleta {maleta.maleta}{maleta.remessa ? ` · remessa ${maleta.remessa}` : ""}{maleta.praca ? ` · ${maleta.praca}` : ""}</p>
            <p className="text-xs text-muted-foreground">{maleta.pecas} peças{maleta.valor_cents ? ` · ${brl(maleta.valor_cents)}` : ""}{maleta.acerto ? ` · acerto ${dataBr(maleta.acerto)}` : ""}</p>
          </>
        )}
      </div>
      {escolhida ? (
        <div className="space-y-2">
        {escolhida.tipo === "consultora" && (
          <div className={`space-y-2 rounded-lg border p-3 text-sm ${outraMaleta ? "border-primary/50 bg-primary/5" : "border-border"}`}>
            {outraMaleta && (
              <p className="font-medium">{escolhida.nome} já tem a maleta {outraMaleta} nesta remessa. Esta vai como <strong>2ª maleta</strong> — pode deixar.</p>
            )}
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1 size-5" checked={segunda} onChange={(e) => setSegunda(e.target.checked)} />
              <span><strong>É uma segunda maleta para ela</strong>
                <span className="block text-xs text-muted-foreground">Ela fica com as duas. Cada maleta tem a sua promissória, com o valor dela.</span></span>
            </label>
            {segunda && (
              <textarea value={motivoSegunda} onChange={(e) => setMotivoSegunda(e.target.value)} rows={2}
                placeholder="Motivo (opcional — ex.: vende muito, fim de ano)"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Passar para <strong>{escolhida.nome}</strong> ({escolhida.tipo === "candidata" ? "candidata — vira sua consultora" : "consultora"})</span>
          <button className="h-9 rounded-lg border border-border px-3" onClick={() => setEscolhida(null)}>Trocar</button>
          <button className="h-9 rounded-lg bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
            disabled={passar.isPending}
            onClick={() => { if (trocarDe && !window.confirm(`${trocarDe} vai ficar sem a maleta ${maleta.maleta} e ${escolhida.nome} recebe no lugar. Confirmar?`)) return; passar.mutate(); }}>
            {passar.isPending ? "Enviando…" : "Confirmar e enviar"}</button>
        </div>
        </div>
      ) : (
        <div className="space-y-2">
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar consultora ou candidata da sua carteira"
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" />
          {busca.trim().length >= 2 && (
            <div className="max-h-64 overflow-auto rounded-lg border border-border">
              {opcoes.isLoading && <p className="p-3 text-xs text-muted-foreground">Buscando…</p>}
              {opcoes.data?.length === 0 && <p className="p-3 text-xs text-muted-foreground">Ninguém da sua carteira com esse nome.</p>}
              {opcoes.data?.map((o) => (
                <button key={`${o.tipo}-${o.id}`} onClick={() => setEscolhida(o)}
                  className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-muted">
                  <span>{o.nome}{o.cidade ? <span className="text-muted-foreground"> · {o.cidade}</span> : null}</span>
                  <span className="text-xs text-muted-foreground">{o.tipo === "candidata" ? "Candidata" : `Consultora ${o.codigo ?? ""}`}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 0332: promissória da maleta dentro do cartão de entrega. Fechada por padrão (a lista pode ter dezenas de
 * maletas e cada uma consultaria a assinatura); ao abrir: ZapSign (enviar/copiar/SMS) ou papel A4.
 */
function PromissoriaDaMaleta({ party, rep, telefone, cycleId }: { party: string; rep: string; telefone: string | null; cycleId: string }) {
  const [modo, setModo] = React.useState<"celular" | "papel" | null>(null);
  if (modo) return <AssinaturaDigital party={party} rep={rep} telefone={telefone} soMaleta={cycleId} inicio={modo} />;
  return (
    <div className="space-y-2" data-testid="promissoria-escolha">
      <p className="text-sm font-medium">Promissória: como ela vai assinar?</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setModo("celular")}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold">
          <Smartphone className="size-4" aria-hidden /> No celular
        </button>
        <button type="button" onClick={() => setModo("papel")}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold">
          <Camera className="size-4" aria-hidden /> No papel
        </button>
      </div>
    </div>
  );
}

/**
 * 0421 (Diego, 27/11): depois de transferir/repassar, a promissória da NOVA consultora fica fixa aqui até ela
 * assinar (ZapSign ou papel) — mesmo depois que ela confirma o recebimento e a maleta sai das outras listas.
 */
function PromissoriasPendentes({ rep, destaque }: { rep: string; destaque: string | null }) {
  const q = useQuery({ queryKey: ["rep", rep, "promissorias-pendentes"], queryFn: () => promissoriasPendentesRep(rep) });
  const [aberta, setAberta] = React.useState<string | null>(null);
  const ref = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    if (!destaque) return;
    setAberta(destaque);
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [destaque]);
  const lista = q.data ?? [];
  if (!lista.length) return null;
  return (
    <section ref={ref} className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50/60 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
      <h3 className="text-base font-semibold">Promissórias para assinar ({lista.length})</h3>
      <p className="text-sm text-muted-foreground">Maletas que você passou para outra consultora. A promissória sai no nome de quem ficou com a maleta e só sai daqui quando ela assinar, no celular ou no papel.</p>
      <ul className="space-y-2">
        {lista.map((m) => {
          const aberto = aberta === m.cycle_id;
          return (
            <li key={m.cycle_id} className={`rounded-xl border bg-card p-3 ${destaque === m.cycle_id ? "border-primary ring-2 ring-primary/30" : "border-border"}`}>
              <button type="button" onClick={() => setAberta(aberto ? null : m.cycle_id)}
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-left">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{m.consultora}{m.codigo ? <span className="text-muted-foreground"> · cód. {m.codigo}</span> : null}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[`Maleta ${m.maleta}`, m.remessa ? `remessa ${m.remessa}` : null, m.anterior ? `era de ${m.anterior}` : null, `passada em ${dataBr(m.movida_em)}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${m.digital === "pendente" ? "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300" : "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300"}`}>
                  {m.digital === "pendente" ? "Link enviado" : "Falta assinar"}
                </span>
              </button>
              {aberto && <div className="mt-3"><AssinaturaDigital party={m.party_id} rep={rep} telefone={m.telefone} soMaleta={m.cycle_id} /></div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
