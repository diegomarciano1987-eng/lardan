/**
 * 0398 — Captação: aprovadas sem maleta e os documentos delas.
 * 0435 — "Aprovadas" mostra só quem assinou o contrato; quem ainda está em documentos/conferência/contrato fica em "A caminho".
 * Destinos: Comercial Interno, Correios ou representante; escolher libera a consultora para a montagem.
 * 0436 — O destino pode ser escolhido já em "A caminho" (antes da assinatura): os botões ficam na linha de cada candidata.
 * Aprovadas (vista da Captação): o Daniel escolhe, para a candidata do site, Correios (a Lardan monta e manda)
 * ou um representante (ela passa para a carteira dele). Candidata de representante volta para ele, sem escolha.
 * DocumentosCandidata (ficha): os 4 itens com foto, conferir ou pedir de novo, e o link para mandar para ela.
 * Nada é enviado sozinho: o WhatsApp abre com a mensagem pronta para a pessoa conferir e enviar.
 */
import * as React from "react";
import { useRequisitosAprovacao } from "@/components/admin/candidaturas/RequisitosAprovacao";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlarmClock, Building2, Copy, ExternalLink, FileSignature, MessageCircle, PackageCheck, ScanSearch, Truck, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, ErrorState, Panel, Skeleton } from "@/components/admin/ui";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { linkWhatsapp } from "@/lib/crm/api";
import { documentosDaCandidata, type DocumentoEquipe, type DocumentosEquipe } from "@/lib/captacao/documentos.functions";
import { FACHADA_ANTIGA, ITENS_DOCUMENTO, ExemploDocumento } from "@/components/captacao/DocumentosAprovada";
import { cn } from "@/lib/utils";
import { arquivoLocalUrl } from "@/lib/arquivo-local";

type Aprovada = {
  id: string; nome: string; cidade: string; uf: string; whatsapp: string; protocolo: string; canal: "site" | "representante";
  aprovada_em: string; automatica: boolean; representante: { id: string; nome: string } | null; representante_origem: string | null;
  docs: { token: string | null; finalizado_em: string | null; enviados: number; conferidos: number; refazer: number };
  envio: { modo: "correios" | "representante" | "interno"; nota: string | null; em: string; representante: string | null; automatico?: boolean } | null;
  /** 0443: desde quando ela está no ponto atual; alerta = mais de 48 h. */
  parada?: { fase: "documentos" | "conferencia" | "pessoa" | "contrato" | "montagem"; desde: string; horas: number; alerta: boolean } | null;
  /** 0443: convite do portal automático (depois da assinatura). */
  convite?: { em: string | null; erro: string | null } | null;
  party_id: string | null;
  fase: "documentos" | "conferencia" | "contrato" | "pronta";
  contrato: { status: "pendente" | "assinado"; enviado_em: string; assinado_em: string | null; link: string | null } | null;
  esteira: { etapa: "conferir" | "revisao" | "contrato" | "aguardando_assinatura" | "assinado" | "parada"; resultado: "aprovado" | "revisao" | null; motivos: string[]; avisos?: string[]; erro: string | null } | null;
};
type Rep = { id: string; nome: string; whatsapp: string | null };

const dataBR = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
export const linkDocumentos = (token: string) => `${window.location.origin}/documentos/${token}`;
export const mensagemDocumentos = (nome: string, token: string) =>
  `Oi, ${nome.split(" ")[0]}! Aqui é da Lardan Semijoias. Para seguir com a sua candidatura, ` +
  `envie por este link 3 fotos: documento com foto, comprovante de residência e uma selfie com o documento. ` +
  `Leva uns 5 minutos: ${linkDocumentos(token)}`;

async function rpc<T>(f: string, a: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(f as never, a as never);
  if (error) throw new Error(error.message.includes("sem_permissao") ? "Sem permissão." : error.message);
  return data as T;
}

function Docs({ d }: { d: Aprovada["docs"] }) {
  if (d.refazer) return <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-danger">{d.refazer} para refazer</span>;
  if (d.finalizado_em) return <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold", d.conferidos === 4 ? "bg-success/15 text-success" : "bg-warning/15 text-warning")}>{d.conferidos === 4 ? "Conferidos" : `Enviados · ${d.conferidos}/4 conferidos`}</span>;
  return <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[0.6875rem] font-semibold text-ledger-muted">{d.enviados}/4 enviados</span>;
}

/** 0443 — Selo de alerta: parada há mais de 48 h no ponto atual. */
function Parada({ a }: { a: Aprovada }) {
  if (!a.parada?.alerta) return null;
  const dias = Math.floor(a.parada.horas / 24);
  const onde = { documentos: "sem enviar os documentos", conferencia: "na conferência", pessoa: "esperando uma pessoa", contrato: "sem assinar o contrato", montagem: "sem maleta" }[a.parada.fase];
  return (
    <span data-testid="parada-48h" className="inline-flex items-center gap-1 rounded-full bg-danger/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-danger" title={`Desde ${new Date(a.parada.desde).toLocaleString("pt-BR")}`}>
      <AlarmClock aria-hidden className="size-3.5" /> Parada há {dias} {dias === 1 ? "dia" : "dias"} {onde}
    </span>
  );
}

type Modo = "interno" | "correios" | "representante";
const FASE: Record<Aprovada["fase"], { rotulo: string; cor: string }> = {
  documentos: { rotulo: "Enviando documentos", cor: "bg-surface-muted text-ledger-muted" },
  conferencia: { rotulo: "Conferência dos documentos", cor: "bg-warning/15 text-warning" },
  contrato: { rotulo: "Contrato para assinar", cor: "bg-champagne-soft text-bronze" },
  pronta: { rotulo: "Contrato assinado", cor: "bg-success/15 text-success" },
};

/** O que está acontecendo com quem ainda não assinou — sempre com o motivo, nunca só "aguardando". */
function situacao(a: Aprovada): string {
  const e = a.esteira;
  if (a.fase === "documentos") return a.docs.refazer ? "Ela precisa refazer foto(s) pedida(s) pela equipe." : "Aguardando ela enviar as 3 fotos pelo link.";
  if (a.fase === "contrato") {
    if (a.contrato?.status === "pendente") return `Contrato enviado em ${dataBR(a.contrato.enviado_em)} pela ZapSign. Aguardando a assinatura dela.`;
    if (e?.etapa === "parada") return `O contrato não saiu: ${e.erro ?? "falta um dado no cadastro"}`;
    return e?.erro ? `Preparando o contrato (nova tentativa em instantes): ${e.erro}` : "Documentos conferidos. O contrato sai em até 1 minuto.";
  }
  if (!e) return "Documentos enviados. Peça a conferência automática ou confira na ficha.";
  if (e.etapa === "revisao") return `A conferência automática pediu o olhar de uma pessoa: ${e.motivos.join(" ") || "abra a ficha para ver as fotos."}`;
  if (e.etapa === "parada") return `A conferência automática parou: ${e.erro ?? "abra a ficha."}`;
  return e.erro ? `Conferência automática vai tentar de novo: ${e.erro}` : "Conferência automática em andamento (até 1 minuto).";
}

export function Aprovadas({ canal, podeEscolher }: { canal: "site" | "representante"; podeEscolher: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["crm", "aprovadas", canal], queryFn: () => rpc<Aprovada[]>("captacao_aprovadas", { _canal: canal }), refetchInterval: 60_000 });
  const reps = useQuery({ queryKey: ["crm", "captacao-reps"], enabled: podeEscolher && canal === "site", staleTime: 300_000,
    queryFn: () => rpc<Rep[]>("captacao_representantes", {}) });
  const definir = useMutation({
    mutationFn: (a: { lead: string; modo: Modo; rep?: string | null | undefined; cadastro: boolean }) =>
      rpc<{ modo: Modo; representante: string | null; liberou_montagem: boolean }>("captacao_envio_definir", { _lead: a.lead, _modo: a.modo, _rep: a.rep ?? null, _nota: null }),
    onSuccess: (r, v) => {
      const destino = r.modo === "correios" ? "Correios: a Lardan monta e envia." : r.modo === "interno" ? "Comercial Interno monta e entrega." : `Encaminhada para ${r.representante}.`;
      toast.success(`${destino} ${v.cadastro ? "Liberada para a montagem." : "Ela entra na montagem assim que o cadastro for criado, depois da conferência dos documentos."}`);
      void qc.invalidateQueries({ queryKey: ["crm", "aprovadas"] });
      void qc.invalidateQueries({ queryKey: ["captacao-montagem"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const iniciar = useMutation({
    mutationFn: (lead: string) => rpc<string>("captacao_esteira_iniciar", { _lead: lead }),
    onSuccess: (etapa) => { toast.success(etapa === "contrato" ? "Contrato pedido: sai em até 1 minuto." : "Conferência automática pedida: resultado em até 1 minuto."); void qc.invalidateQueries({ queryKey: ["crm", "aprovadas"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <Skeleton className="h-[360px] w-full" />;
  if (q.error) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;
  const itens = q.data ?? [];
  // Aprovadas = contrato assinado (ou já encaminhada antes desta regra). As outras ficam em "A caminho".
  const prontas = itens.filter((a) => a.fase === "pronta" || !!a.envio);
  const caminho = itens.filter((a) => !(a.fase === "pronta" || !!a.envio));
  const paradas = itens.filter((a) => a.parada?.alerta);
  return (
    <div className="space-y-6">
      {paradas.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/10 px-5 py-4 text-sm text-ledger-text">
          <AlarmClock aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          <p><strong>{paradas.length} {paradas.length === 1 ? "aprovada parada" : "aprovadas paradas"} há mais de 48 horas.</strong>{" "}
            Cada uma está marcada abaixo com o ponto em que parou. A equipe também recebe o aviso no celular.</p>
        </div>
      )}
      <Panel title={`Contrato assinado ou já encaminhadas · ${prontas.length}`} flush>
        <p className="border-b border-line px-5 py-3 text-xs text-ledger-muted">
          {canal === "site"
            ? "Quem já assinou o contrato e quem já teve o destino escolhido. Escolha quem cuida da maleta: Comercial Interno, Correios ou um representante. Ao escolher, ela fica liberada para a montagem."
            : "Candidatas de representante voltam para ele: com o contrato assinado, o app dele libera a maleta."}
        </p>
        {prontas.length === 0 ? (
          <div className="px-5"><EmptyState title="Nenhuma aprovada com contrato assinado ou encaminhada esperando maleta." description="Assim que a candidata assina o contrato ou alguém escolhe quem cuida da maleta, ela aparece aqui." /></div>
        ) : (
          <ul className="divide-y divide-line-soft">
            {prontas.map((a) => (
              <li key={a.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[1.3fr_0.9fr_2fr] lg:items-center">
                <div className="min-w-0">
                  <Link to="/admin/candidaturas/$id" params={{ id: a.id }} className="font-semibold text-ledger-text hover:text-bronze">{a.nome}</Link>
                  <p className="text-xs text-ledger-muted">{a.cidade}/{a.uf} · aprovada {a.automatica ? "automaticamente" : "pela equipe"} em {dataBR(a.aprovada_em)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {a.fase === "pronta"
                    ? <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-success"><FileSignature aria-hidden className="size-3.5" /> Contrato assinado{a.contrato?.assinado_em ? ` em ${dataBR(a.contrato.assinado_em)}` : ""}</span>
                    : <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-warning" title={situacao(a)}>Encaminhada · {FASE[a.fase].rotulo.toLowerCase()}</span>}
                  <Docs d={a.docs} />
                  <Parada a={a} />
                  {a.convite?.em && <span className="rounded-full bg-success/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-success">Convite do portal enviado</span>}
                  {a.convite?.erro && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-warning" title={a.convite.erro}>Convite do portal: enviar pela ficha</span>}
                </div>
                <div>
                  {a.canal === "representante" ? (
                    <p className="inline-flex items-center gap-1.5 text-sm"><UserRound aria-hidden className="size-4" /> Com o representante {a.representante?.nome ?? ""}</p>
                  ) : (
                    <Envio a={a} reps={reps.data ?? []} pode={podeEscolher} ocupado={definir.isPending}
                      onDefinir={(modo, rep) => definir.mutate({ lead: a.id, modo, rep, cadastro: !!a.party_id })} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={`A caminho · ${caminho.length}`} flush>
        <p className="border-b border-line px-5 py-3 text-xs text-ledger-muted">
          Aprovadas no crédito que ainda não assinaram. Os documentos são conferidos sozinhos (nome e CPF do documento contra o cadastro) e o contrato sai em seguida pela ZapSign, com aviso da Lara.
          Quando ela assina, o convite do portal sai sozinho e ela cai direto no Comercial Interno (troque abaixo se for representante ou Correios).
          O que a conferência não fechar fica aqui com o motivo, para uma pessoa olhar. Nada é recusado sozinho.
          {canal === "site" && " Você já pode escolher quem cuida da maleta na linha de cada uma, mesmo antes da assinatura."}
        </p>
        {caminho.length === 0 ? (
          <div className="px-5"><EmptyState title="Ninguém a caminho." description="Quando alguém for aprovada no crédito, ela aparece aqui até assinar o contrato." /></div>
        ) : (
          <ul className="divide-y divide-line-soft">
            {caminho.map((a) => {
              const precisaPessoa = a.esteira?.etapa === "revisao" || a.esteira?.etapa === "parada";
              const podePedir = a.fase === "conferencia" && (!a.esteira || precisaPessoa);
              return (
                <li key={a.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[1.3fr_2fr_auto] lg:items-center">
                  <div className="min-w-0">
                    <Link to="/admin/candidaturas/$id" params={{ id: a.id }} className="font-semibold text-ledger-text hover:text-bronze">{a.nome}</Link>
                    <p className="text-xs text-ledger-muted">{a.cidade}/{a.uf} · aprovada em {dataBR(a.aprovada_em)}{a.canal === "representante" && a.representante ? ` · ${a.representante.nome}` : ""}</p>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold", precisaPessoa ? "bg-danger/15 text-danger" : FASE[a.fase].cor)}>
                        {precisaPessoa ? "Precisa de uma pessoa" : FASE[a.fase].rotulo}
                      </span>
                      <Docs d={a.docs} />
                      <Parada a={a} />
                    </div>
                    <p className="text-xs text-ledger-muted">{situacao(a)}</p>
                    {a.esteira?.resultado === "aprovado" && a.esteira.avisos?.length ? (
                      <p className="text-xs text-warning" data-testid="aprovada-avisos">Avisos da conferência (não seguram a candidata): {a.esteira.avisos.join(" ")}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    {a.fase === "documentos" && a.docs.token && (
                      <>
                        <a href={linkWhatsapp(a.whatsapp, mensagemDocumentos(a.nome, a.docs.token))} target="_blank" rel="noopener noreferrer" className="admin-btn inline-flex items-center gap-1.5" title="Abre o WhatsApp com a mensagem pronta">
                          <MessageCircle aria-hidden className="size-4" /> Link
                        </a>
                        <button type="button" className="admin-btn inline-flex items-center gap-1.5" onClick={() => void navigator.clipboard.writeText(linkDocumentos(a.docs.token!)).then(() => toast.success("Link copiado."))}>
                          <Copy aria-hidden className="size-4" /> Copiar
                        </button>
                      </>
                    )}
                    {a.fase === "documentos" && !a.docs.token && <Link to="/admin/candidaturas/$id" params={{ id: a.id }} className="text-xs font-semibold text-bronze">Gerar link na ficha</Link>}
                    {podePedir && (
                      <button type="button" className="admin-btn inline-flex items-center gap-1.5" disabled={iniciar.isPending} onClick={() => iniciar.mutate(a.id)}>
                        <ScanSearch aria-hidden className="size-4" /> {a.esteira ? "Conferir de novo" : "Conferir sozinho"}
                      </button>
                    )}
                    {(precisaPessoa || a.fase === "conferencia") && (
                      <Link to="/admin/candidaturas/$id" params={{ id: a.id }} className="admin-btn inline-flex items-center gap-1.5"><ExternalLink aria-hidden className="size-4" /> Ver fotos</Link>
                    )}
                    {a.contrato?.status === "pendente" && a.contrato.link && (
                      <button type="button" className="admin-btn inline-flex items-center gap-1.5" onClick={() => void navigator.clipboard.writeText(a.contrato!.link!).then(() => toast.success("Link do contrato copiado."))}>
                        <Copy aria-hidden className="size-4" /> Link do contrato
                      </button>
                    )}
                  </div>
                  {a.canal === "site" && (
                    <div className="space-y-1.5 rounded-xl bg-surface-muted/60 px-3 py-2.5 lg:col-span-3">
                      <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-ledger-muted">Quem cuida da maleta</p>
                      <Envio a={a} reps={reps.data ?? []} pode={podeEscolher} ocupado={definir.isPending}
                        onDefinir={(modo, rep) => definir.mutate({ lead: a.id, modo, rep, cadastro: !!a.party_id })} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Envio({ a, reps, pode, ocupado, onDefinir }: {
  a: Aprovada; reps: Rep[]; pode: boolean; ocupado: boolean; onDefinir: (modo: Modo, rep?: string) => void;
}) {
  const [rep, setRep] = React.useState(a.envio?.modo === "representante" ? a.representante?.id ?? "" : "");
  const atual = a.envio
    ? a.envio.modo === "correios" ? "Correios: a Lardan monta e envia" : a.envio.modo === "interno" ? `Comercial Interno monta e entrega${a.envio.automatico ? " (automático, contrato assinado)" : ""}` : `Representante: ${a.envio.representante ?? ""}`
    : null;
  if (!pode) return <p className="text-sm text-ledger-muted">{atual ?? "Aguardando a escolha de quem cuida da maleta (precisa da permissão de encaminhar candidaturas)."}</p>;
  const escolhido = reps.find((r) => r.id === rep);
  return (
    <div className="space-y-2">
      {atual && <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-success"><PackageCheck aria-hidden className="size-4" /> {atual} · {a.party_id ? "liberada para a montagem" : "entra na montagem quando o cadastro for criado"}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={ocupado || a.envio?.modo === "interno"} onClick={() => onDefinir("interno")}
          title="A equipe interna monta e entrega a maleta. Libera para a montagem."
          className={cn("admin-btn inline-flex items-center gap-1.5", a.envio?.modo === "interno" && "bg-champagne-soft text-bronze")}>
          <Building2 aria-hidden className="size-4" /> Comercial Interno
        </button>
        <button type="button" disabled={ocupado || a.envio?.modo === "correios"} onClick={() => onDefinir("correios")}
          title="A Lardan monta e envia pelos Correios. Libera para a montagem."
          className={cn("admin-btn inline-flex items-center gap-1.5", a.envio?.modo === "correios" && "bg-champagne-soft text-bronze")}>
          <Truck aria-hidden className="size-4" /> Correios
        </button>
        <div className="min-w-[11rem] flex-1">
          <SmartSelect value={rep} onChange={setRep} placeholder="Representante…" options={reps.map((r) => ({ value: r.id, label: r.nome }))} />
        </div>
        <button type="button" disabled={ocupado || !rep || (a.envio?.modo === "representante" && a.representante?.id === rep)} onClick={() => onDefinir("representante", rep)} className="admin-btn"
          title={!rep ? "Escolha o representante ao lado." : "Passa para a carteira do representante e libera para a montagem."}>
          Encaminhar
        </button>
      </div>
      {a.envio?.modo === "representante" && escolhido?.whatsapp && (
        <a href={linkWhatsapp(escolhido.whatsapp, `Olá, ${escolhido.nome.split(" ")[0]}! A Lardan aprovou ${a.nome} (${a.cidade}/${a.uf}) e ela está na sua carteira no app para a abertura da maleta.`)}
          target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-bronze">
          <MessageCircle aria-hidden className="size-3.5" /> Avisar o representante no WhatsApp
        </a>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ ficha
export function DocumentosCandidata({ leadId, nome, whatsapp, podeEditar }: { leadId: string; nome: string; whatsapp: string | null; podeEditar: boolean }) {
  const qc = useQueryClient();
  const ver = useServerFn(documentosDaCandidata);
  const chave = ["crm", "documentos", leadId];
  const q = useQuery({ queryKey: chave, queryFn: () => ver({ data: { lead: leadId } }), staleTime: 240_000 });
  // 0427: na Análise, os documentos só são pedidos quando alguém decide seguir (e sempre depois da Assertiva)
  const req = useRequisitosAprovacao(leadId);
  const consultou = !!req.data?.requisitos?.credito;
  const gerar = useMutation({
    mutationFn: () => rpc<string>("candidatura_documentos_link_gerar", { _lead: leadId }),
    onSuccess: () => { toast.success("Link dos documentos pronto. Mande para ela."); void qc.invalidateQueries({ queryKey: chave }); void qc.invalidateQueries({ queryKey: ["crm"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const conferir = useMutation({
    mutationFn: (a: { doc: string; ok: boolean; motivo?: string | undefined }) => rpc("candidatura_documento_conferir", { _doc: a.doc, _ok: a.ok, _motivo: a.motivo ?? null }),
    onSuccess: (_d, a) => { toast.success(a.ok ? "Conferido." : "Pedido de novo: o link volta a valer para ela."); void qc.invalidateQueries({ queryKey: chave }); void qc.invalidateQueries({ queryKey: ["crm", "aprovadas"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <Skeleton className="h-40 w-full" />;
  if (q.error) return <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} />;
  const d = q.data as DocumentosEquipe;
  if (!d.aprovada && !d.link && !consultou) return null;
  const por = new Map(d.itens.map((i) => [i.tipo, i]));
  const token = d.link && !d.link.vencido ? d.link.token : null;
  return (
    <Panel title="Documentos">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {d.link?.finalizado_em ? <span className="text-success">Enviados por ela em {new Date(d.link.finalizado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.</span>
            : <span className="text-ledger-muted">{d.itens.length ? `${d.itens.filter((i) => i.situacao !== "refazer").length} de 3 enviados, ainda sem terminar.`
                : token ? "Ela ainda não enviou nada." : "Ainda não pedidos. Na Análise, peça só se for seguir com ela."}</span>}
          {token && whatsapp && (
            <a href={linkWhatsapp(whatsapp, mensagemDocumentos(nome, token))} target="_blank" rel="noopener noreferrer" className="admin-btn inline-flex items-center gap-1.5">
              <MessageCircle aria-hidden className="size-4" /> Mandar o link
            </a>
          )}
          {token && (
            <button type="button" className="admin-btn inline-flex items-center gap-1.5" onClick={() => void navigator.clipboard.writeText(linkDocumentos(token)).then(() => toast.success("Link copiado."))}>
              <Copy aria-hidden className="size-4" /> Copiar link
            </button>
          )}
          {podeEditar && (d.aprovada || consultou) && !d.link?.finalizado_em && (!d.link || d.link.vencido) && (
            <button type="button" disabled={gerar.isPending} onClick={() => gerar.mutate()} className="admin-btn">{gerar.isPending ? "Gerando…" : "Pedir documentos"}</button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {(por.has("fachada") ? [...ITENS_DOCUMENTO, FACHADA_ANTIGA] : ITENS_DOCUMENTO).map((it) => (
            <ItemEquipe key={it.tipo} titulo={it.titulo} tipo={it.tipo} doc={por.get(it.tipo) ?? null} podeEditar={podeEditar} ocupado={conferir.isPending}
              onConferir={(ok, motivo) => { const doc = por.get(it.tipo); if (doc) conferir.mutate({ doc: doc.id, ok, motivo }); }} />
          ))}
        </div>
        <p className="text-xs text-ledger-muted">As fotos têm dados pessoais: não encaminhe fora da Lardan.</p>
      </div>
    </Panel>
  );
}

function ItemEquipe({ titulo, tipo, doc, podeEditar, ocupado, onConferir }: {
  titulo: string; tipo: DocumentoEquipe["tipo"]; doc: DocumentoEquipe | null; podeEditar: boolean; ocupado: boolean; onConferir: (ok: boolean, motivo?: string) => void;
}) {
  const [pedindo, setPedindo] = React.useState(false);
  const [motivo, setMotivo] = React.useState("");
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!doc?.url) { setUrl(null); return; }
    const local = arquivoLocalUrl(doc.url);
    setUrl(local);
    return () => { if (local.startsWith("blob:")) URL.revokeObjectURL(local); };
  }, [doc?.url]);
  const imagem = doc?.url && doc.mime.startsWith("image/") && !/hei[cf]/.test(doc.mime);
  return (
    <div className={cn("rounded-xl border p-3", doc?.situacao === "refazer" ? "border-danger/50" : doc?.situacao === "conferido" ? "border-success/50" : "border-line")}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{titulo}</p>
        <span className="text-[0.6875rem] font-semibold text-ledger-muted">
          {!doc ? "Falta" : doc.situacao === "conferido" ? "Conferido" : doc.situacao === "refazer" ? "Pedido de novo" : "Para conferir"}
        </span>
      </div>
      <div className="mt-2 overflow-hidden rounded-lg bg-surface-muted text-ledger-muted">
        {imagem ? (
          <a href={url ?? undefined} target="_blank" rel="noopener noreferrer"><img src={url ?? undefined} alt={titulo} className="aspect-[4/3] w-full object-cover" loading="lazy" /></a>
        ) : url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="flex aspect-[4/3] items-center justify-center gap-1.5 text-sm font-semibold text-bronze"><ExternalLink aria-hidden className="size-4" /> Abrir arquivo</a>
        ) : (
          <ExemploDocumento tipo={tipo} className="mx-auto aspect-[4/3] w-2/3 opacity-40" />
        )}
      </div>
      {doc?.situacao === "refazer" && doc.motivo && <p className="mt-2 text-xs text-danger">{doc.motivo}</p>}
      {podeEditar && doc && doc.situacao === "enviado" && !pedindo && (
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={ocupado} onClick={() => onConferir(true)} className="admin-btn flex-1">Conferido</button>
          <button type="button" disabled={ocupado} onClick={() => setPedindo(true)} className="admin-btn flex-1">Pedir de novo</button>
        </div>
      )}
      {pedindo && (
        <div className="mt-2 space-y-2">
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={300} placeholder="O que ela precisa refazer (ela vê esta frase)"
            className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-sm" />
          <div className="flex gap-2">
            <button type="button" disabled={ocupado || motivo.trim().length < 5} onClick={() => { onConferir(false, motivo.trim()); setPedindo(false); setMotivo(""); }} className="admin-btn flex-1">Pedir de novo</button>
            <button type="button" onClick={() => setPedindo(false)} className="admin-btn flex-1">Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
