/**
 * 0444 — Tela do ACERTO (equipe da Lardan e representante). Um acerto = todas as maletas da consultora na mesma
 * remessa e no mesmo acerto. Passos: 1) bipar as peças que VOLTARAM (o que não for bipado é vendido);
 * 2) Conferido (vendido, comissão, vendas pelo app no Asaas, saldo); 3) Fechar; 4) Pagamento.
 */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { acertoReabrirComSenha } from "@/lib/acertos.functions";
import { CheckCircle2, Minus, PackageCheck, Plus, RotateCcw, Save, ScanBarcode } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { acertoBoletosLer, acertoConferido, acertoDevolucao, acertoFecharRemarcacao, acertoFinalizar, acertoReabrir, acertoReabrirComSenhaPode, type Conferido, acertoRascunhoLer, acertoRascunhoSalvar, acertoResetar, bipLocalApagar, bipLocalGravar, bipLocalLer, somarLeituras } from "@/lib/acertos";
import { ConferidoResumo, brl } from "@/components/acertos/ConferidoResumo";
import { NomePeca } from "@/components/NomePeca";
import { PagamentoAcerto } from "@/components/acertos/PagamentoAcerto";
import { RemarcarPecas } from "@/components/acertos/RemarcarPecas";
import { BoletosAcerto, chaveBoletos } from "@/components/acertos/BoletosAcerto";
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
  /** 0530: resposta obrigatória antes de fechar — teve ou não teve remarcação — e as peças que ficam com ela */
  const [remarc, setRemarc] = React.useState<"teve" | "nao_teve" | null>(null);
  const [qtdRem, setQtdRem] = React.useState<Record<string, number>>({});
  const boletosQ = useQuery({ queryKey: chaveBoletos(cycle), queryFn: () => acertoBoletosLer(cycle ?? ""), enabled: !!cycle && c?.status === "fechada" });
  const juntoAberto = !!boletosQ.data?.junto_aberto;
  const campo = React.useRef<HTMLInputElement>(null);
  /** 0499: código lido que não está na lista (explicado) e código que serve para mais de uma peça da lista */
  const [fora, setFora] = React.useState<string | null>(null);
  const [escolha, setEscolha] = React.useState<{ codigo: string; ids: string[] } | null>(null);
  const consultaFora = React.useRef(0);
  /** 0504: bipagem guardada (continuar depois), pergunta ao fechar e resetar */
  const [saida, setSaida] = React.useState(false);
  const [resetando, setResetando] = React.useState(false);
  const [guardado, setGuardado] = React.useState<{ estado: "guardando" | "ok" | "local"; em?: string } | null>(null);
  const [restaurada, setRestaurada] = React.useState<string | null>(null);
  const sujoRef = React.useRef(false);
  sujoRef.current = sujo;
  const rascQ = useQuery({ queryKey: ["acertos", "rascunho", cycle], queryFn: () => acertoRascunhoLer(cycle ?? ""),
    enabled: !!cycle && c?.status === "aberta" && !!c?.pode.escrever, staleTime: 0, gcTime: 0, retry: 1 });

  // ao abrir: passo certo e leituras já registradas
  const iniciado = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!c || iniciado.current === c.cycle_id) return;
    iniciado.current = c.cycle_id;
    const l: Record<string, number> = {};
    for (const i of c.itens) l[i.variant_id] = (l[i.variant_id] ?? 0) + (c.escaneado || c.status === "fechada" ? Number(i.devolvida) : 0);
    setLidas(l); setSujo(false); setConfirmar(false); setRemarc(null); setQtdRem({});
    setPasso(c.status === "fechada" ? "pagamento" : c.escaneado ? "conferido" : "bipar");
  }, [c]);
  React.useEffect(() => { if (!cycle) { iniciado.current = null; restaurou.current = null; setSujo(false); setCodigo(""); setFora(null); setEscolha(null); setSaida(false); setResetando(false); setGuardado(null); setRestaurada(null); } }, [cycle]);

  // 0504: ao abrir um acerto ainda aberto, volta a bipagem guardada (no sistema ou neste aparelho, a mais nova)
  const restaurou = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!c || !cycle || c.status !== "aberta" || !c.pode.escrever || restaurou.current === c.cycle_id) return;
    if (!rascQ.isFetched && !rascQ.isError) return;
    restaurou.current = c.cycle_id;
    if (sujoRef.current) return; // já começou a bipar: não troca o que está na tela
    const local = bipLocalLer(cycle);
    const servidor = rascQ.data ?? null;
    const doServidor: Record<string, number> = {};
    for (const l of servidor?.leituras ?? []) doServidor[l.variant_id] = (doServidor[l.variant_id] ?? 0) + Number(l.qtd);
    const usarLocal = !!local && (!servidor || local.em > servidor.salvo_em);
    const fonte = usarLocal ? local?.lidas : servidor ? doServidor : null;
    if (!fonte) return;
    const max = new Map<string, number>(); const base = new Map<string, number>();
    for (const i of c.itens) {
      max.set(i.variant_id, (max.get(i.variant_id) ?? 0) + Math.max(Number(i.enviada) - Number(i.app), 0));
      base.set(i.variant_id, (base.get(i.variant_id) ?? 0) + (c.escaneado ? Number(i.devolvida) : 0));
    }
    const nova: Record<string, number> = {};
    for (const [v, m] of max) nova[v] = Math.min(Math.max(Math.trunc(fonte[v] ?? 0), 0), m);
    if ([...max.keys()].every((v) => (nova[v] ?? 0) === (base.get(v) ?? 0))) { if (usarLocal) bipLocalApagar(cycle); return; }
    const quando = new Date(usarLocal ? local?.em ?? "" : servidor?.salvo_em ?? "");
    const total = Object.values(nova).reduce((a, n) => a + n, 0);
    setLidas(nova); setSujo(true); setPasso("bipar");
    setRestaurada(`Bipagem guardada em ${quando.toLocaleDateString("pt-BR")} às ${quando.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}${!usarLocal && servidor?.salvo_por ? ` por ${servidor.salvo_por}` : ""}: ${total} peça(s) já bipada(s). Continue de onde parou.`);
  }, [c, cycle, rascQ.isFetched, rascQ.isError, rascQ.data]);

  // 0504: cada bip fica guardado neste aparelho na hora e no sistema logo em seguida
  React.useEffect(() => {
    if (!cycle || !sujo || c?.status !== "aberta" || !c.pode.escrever) return;
    bipLocalGravar(cycle, lidas);
    setGuardado({ estado: "guardando" });
    const t = window.setTimeout(() => {
      acertoRascunhoSalvar(cycle, somarLeituras(lidas))
        .then((r) => setGuardado({ estado: "ok", em: r.salvo_em }))
        .catch(() => setGuardado({ estado: "local" }));
    }, 1200);
    return () => window.clearTimeout(t);
  }, [lidas, sujo, cycle, c?.status, c?.pode.escrever]);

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
  const pecasVoltaram = pecas.filter((p) => (lidas[p.variant_id] ?? 0) > 0);
  const remarcadasN = Object.values(qtdRem).reduce((a, n) => a + n, 0);
  const remarcOk = remarc === "nao_teve" || (remarc === "teve" && remarcadasN > 0);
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
    onSuccess: (r) => { if (cycle) bipLocalApagar(cycle); setGuardado(null); setRestaurada(null); qc.setQueryData(["acertos", "conferido", cycle], r); setSujo(false); setPasso("conferido"); void qc.invalidateQueries({ queryKey: ["acertos", "lista"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const fechar = useMutation({
    mutationFn: () => {
      if (!remarc) throw new Error("Marque se teve ou não teve remarcação de peças.");
      return acertoFecharRemarcacao((cycle ?? ""), !!c?.pode.conferir_aqui && conferirAqui, remarc,
        remarc === "teve" ? Object.entries(qtdRem).filter(([, n]) => n > 0).map(([variant_id, n]) => ({ variant_id, qtd: n })) : []);
    },
    onSuccess: (r) => {
      qc.setQueryData(["acertos", "conferido", cycle], r.conferido);
      toast.success((r.conferencia?.length ? "Acerto fechado e maleta conferida: as peças voltaram ao estoque." : "Acerto fechado.")
        + (r.remarcadas > 0 ? ` ${r.remarcadas} peça(s) remarcada(s): ficam com ela.` : ""));
      if (cycle) bipLocalApagar(cycle);
      setConfirmar(false); setPasso("pagamento");
      void qc.invalidateQueries({ queryKey: ["acertos"] }); void qc.invalidateQueries({ queryKey: ["rep"] }); void qc.invalidateQueries({ queryKey: ["maletas"] });
    },
    onError: (e: Error) => { toast.error(e.message); setConfirmar(false); },
  });

  // 0504: fechar a tela com bipagem não conferida pergunta antes
  const bipando = !!c && passo === "bipar" && sujo && c.status === "aberta" && c.pode.escrever;
  const pedirFechar = () => { if (bipando) setSaida(true); else onClose(); };
  const sairSalvando = useMutation({
    mutationFn: () => acertoRascunhoSalvar(cycle ?? "", somarLeituras(lidas)),
    onSuccess: (r) => { toast.success(`Bipagem guardada: ${r.pecas} peça(s). Abra este acerto de novo para continuar.`); setSaida(false); onClose(); },
    onError: () => toast.error("Sem conexão para guardar no sistema. A bipagem está guardada neste aparelho: tente de novo antes de fechar."),
  });
  /** descarta só o que ainda não foi conferido: volta ao que já estava gravado */
  const sairPerdendo = useMutation({
    mutationFn: () => {
      const gravado: Record<string, number> = {};
      for (const i of c?.itens ?? []) if (c?.escaneado) gravado[i.variant_id] = (gravado[i.variant_id] ?? 0) + Number(i.devolvida);
      return acertoRascunhoSalvar(cycle ?? "", somarLeituras(gravado));
    },
    onSettled: () => { if (cycle) bipLocalApagar(cycle); setSaida(false); onClose(); },
  });
  const resetar = useMutation({
    mutationFn: () => acertoResetar(cycle ?? ""),
    onSuccess: (r) => {
      if (cycle) bipLocalApagar(cycle);
      qc.setQueryData(["acertos", "conferido", cycle], r);
      const zero: Record<string, number> = {}; for (const i of r.itens) zero[i.variant_id] = 0;
      setLidas(zero); setSujo(false); setResetando(false); setGuardado(null); setRestaurada(null); setFora(null); setEscolha(null); setPasso("bipar");
      toast.success("Acerto resetado: a bipagem voltou ao zero.");
      void qc.invalidateQueries({ queryKey: ["acertos", "lista"] }); campo.current?.focus();
    },
    onError: (e: Error) => { toast.error(e.message); setResetando(false); },
  });

  // 0509: finalizar trava as formas de pagamento; só o Master reabre, com motivo
  const [confirmaFim, setConfirmaFim] = React.useState(false);
  const [reabrindo, setReabrindo] = React.useState<string | null>(null);
  const [loginReabrir, setLoginReabrir] = React.useState("");
  const [senhaReabrir, setSenhaReabrir] = React.useState("");
  const reabrirComSenha = useServerFn(acertoReabrirComSenha);
  React.useEffect(() => { setConfirmaFim(false); setReabrindo(null); }, [cycle]);
  const finalizado = !!c?.finalizado_em;
  const aposFim = (r: Conferido, msg: string) => {
    qc.setQueryData(["acertos", "conferido", cycle], r); setConfirmaFim(false); setReabrindo(null); setLoginReabrir(""); setSenhaReabrir(""); toast.success(msg);
    void qc.invalidateQueries({ queryKey: ["acertos", "lista"] });
  };
  const finalizar = useMutation({ mutationFn: () => acertoFinalizar(cycle ?? ""), onSuccess: (r) => aposFim(r, "Acerto finalizado."), onError: (e: Error) => toast.error(e.message) });
  const repPode = useQuery({ queryKey: ["acertos", "reabrir-com-senha", cycle], queryFn: () => acertoReabrirComSenhaPode(cycle ?? ""), enabled: !!cycle && finalizado && !c?.pode.reabrir, staleTime: 60_000 });
  const comSenha = !c?.pode.reabrir && repPode.data === true;
  const reabrir = useMutation({
    mutationFn: async () => {
      const motivo = (reabrindo ?? "").trim();
      if (!comSenha) return acertoReabrir(cycle ?? "", motivo);
      await reabrirComSenha({ data: { cycle: cycle ?? "", motivo, login: loginReabrir, senha: senhaReabrir } });
      return acertoConferido(cycle ?? "");
    },
    onSuccess: (r) => aposFim(r, "Acerto reaberto: as formas de pagamento voltaram a aceitar lançamento."),
    onError: (e: Error) => { setSenhaReabrir(""); toast.error(e.message); },
  });

  const passos: [Passo, string][] = [["bipar", "1. Bipar"], ["conferido", "2. Conferido"], ["pagamento", "3. Pagamento"]];
  const somenteLeitura = !!c && !c.pode.escrever;

  return (
    <Dialog open={!!cycle} onOpenChange={(o) => { if (!o) pedirFechar(); }}>
      <DialogContent className="max-h-[96dvh] w-[calc(100%-1rem)] max-w-2xl min-w-0 grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto p-3 sm:p-6">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="break-words leading-snug">Acerto · {c?.consultora ?? "…"}</DialogTitle>
          <DialogDescription className="sr-only">
            {c?.grupo ? `As ${c.maletas.length} maletas desta remessa fecham juntas: um acerto e um pagamento só. ` : ""}
            Bipe cada peça que VOLTOU. O que não for bipado conta como vendido, pelo preço gravado na remessa.
          </DialogDescription>
        </DialogHeader>

        {!c ? <p className="text-sm text-muted-foreground">{q.isLoading ? "Abrindo o acerto…" : q.error ? (q.error as Error).message : ""}</p> : (
          <div className="space-y-4">
            {saida && (
              <div role="alertdialog" aria-label="Fechar o acerto" data-testid="acerto-sair" className="space-y-3 rounded-lg border-2 border-primary p-3 text-sm">
                <p className="font-semibold">Você já bipou {voltaram} peça(s) e ainda não conferiu. O que fazer com essa bipagem?</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Button type="button" data-testid="btn-sair-salvar" disabled={sairSalvando.isPending || sairPerdendo.isPending} onClick={() => sairSalvando.mutate()}
                    className="h-auto whitespace-normal rounded-lg bg-primary px-3 py-3 font-semibold text-primary-foreground disabled:opacity-50">
                    <Save aria-hidden className="size-4" />{sairSalvando.isPending ? "Guardando…" : "Fechar e salvar (continuar depois)"}
                  </Button>
                  <Button type="button" variant="outline" data-testid="btn-sair-perder" disabled={sairSalvando.isPending || sairPerdendo.isPending} onClick={() => sairPerdendo.mutate()}
                    className="h-auto whitespace-normal rounded-lg border-destructive/50 px-3 py-3 font-semibold text-destructive disabled:opacity-50">
                    Fechar e perder tudo
                  </Button>
                  <Button type="button" variant="outline" data-testid="btn-sair-continuar" onClick={() => { setSaida(false); campo.current?.focus(); }}
                    className="h-auto whitespace-normal rounded-lg px-3 py-3 font-semibold">Continuar bipando</Button>
                </div>
              </div>
            )}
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
                {restaurada && <p role="status" data-testid="acerto-restaurada" className="rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">{restaurada}</p>}
                <p className="text-xs text-muted-foreground">Voltaram <strong>{voltaram}</strong> de {enviadas} peça(s) · vendidas até agora: <strong>{enviadas - voltaram}</strong>
                  {guardado && <span data-testid="acerto-guardado"> · {guardado.estado === "guardando" ? "guardando a bipagem…" : guardado.estado === "ok"
                    ? `bipagem guardada às ${new Date(guardado.em ?? "").toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                    : "sem conexão: bipagem guardada só neste aparelho"}</span>}
                </p>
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
                {!resetando ? (
                  <Button type="button" variant="outline" data-testid="btn-resetar-acerto" disabled={voltaram === 0 && !c.escaneado} onClick={() => setResetando(true)}
                    className="h-auto w-full whitespace-normal rounded-lg border-destructive/40 px-4 py-2.5 text-sm font-semibold text-destructive disabled:opacity-40">
                    <RotateCcw aria-hidden className="size-4" />Resetar acerto
                  </Button>
                ) : (
                  <div role="alertdialog" aria-label="Resetar acerto" data-testid="acerto-resetar" className="space-y-2 rounded-lg border-2 border-destructive/60 p-3 text-sm">
                    <p>Zerar toda a bipagem deste acerto de <strong>{c.consultora}</strong>? As {voltaram} peça(s) bipada(s) voltam a zero e a leitura recomeça. As vendas pelo app continuam contando.</p>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" onClick={() => setResetando(false)} className="rounded-lg px-4 py-2.5 font-semibold">Voltar</Button>
                      <Button type="button" data-testid="btn-confirmar-resetar" disabled={resetar.isPending} onClick={() => resetar.mutate()}
                        className="h-auto min-w-0 flex-1 whitespace-normal rounded-lg bg-destructive px-4 py-2.5 font-semibold text-destructive-foreground disabled:opacity-50">
                        {resetar.isPending ? "Resetando…" : "Sim, resetar a bipagem"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>)
            )}

            {passo === "conferido" && (
              <div className="space-y-3">
                <ConferidoResumo c={c} />
                {cycle && <BoletosAcerto cycle={cycle} resumo acertoCents={Number(c.calculo.valor_pagar_cents)} />}
                {c.status === "aberta" && c.pode.escrever && (
                  <div className="space-y-2">
                    <fieldset data-testid="acerto-remarcacao" className={`space-y-2 rounded-lg border-2 p-3 text-sm ${remarc ? "border-border" : "border-primary"}`}>
                      <legend className="px-1 font-semibold">Remarcação de peças (obrigatório)</legend>
                      <div role="radiogroup" aria-label="Teve remarcação de peças?" className="grid grid-cols-2 gap-2">
                        {([["teve", "Teve remarcação"], ["nao_teve", "Não teve remarcação"]] as const).map(([k, rot]) => (
                          <Button key={k} type="button" role="radio" aria-checked={remarc === k} data-testid={`remarcacao-${k}`} disabled={k === "teve" && pecasVoltaram.length === 0}
                            variant={remarc === k ? "default" : "outline"} onClick={() => { setRemarc(k); setConfirmar(false); if (k === "nao_teve") setQtdRem({}); }}
                            className="h-auto min-h-12 whitespace-normal rounded-lg px-3 py-3 font-semibold disabled:opacity-40">{rot}</Button>
                        ))}
                      </div>
                      {pecasVoltaram.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma peça voltou neste acerto: não há o que remarcar.</p>}
                      {remarc === "teve" && (
                        <div className="space-y-2" data-testid="remarcacao-pecas">
                          <p className="text-xs text-muted-foreground">Marque as peças que voltaram e ficam com ela. Não são venda nem são cobradas; entram na maleta nova dela.</p>
                          <ul className="max-h-[36vh] divide-y divide-border overflow-auto rounded-lg border border-border">
                            {pecasVoltaram.map((p) => {
                              const n = qtdRem[p.variant_id] ?? 0; const max = lidas[p.variant_id] ?? 0;
                              return (
                                <li key={p.variant_id} className={`flex items-center justify-between gap-2 px-3 py-2 ${n ? "bg-primary/5" : ""}`}>
                                  <span className="min-w-0">
                                    <span className="block truncate font-medium"><NomePeca variantId={p.variant_id} nome={`${p.produto}${p.variante ? ` · ${p.variante}` : ""}`} /></span>
                                    <span className="text-xs text-muted-foreground">{brl(p.preco)} · voltaram {max}</span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                                    <Button type="button" disabled={!n} onClick={() => { setQtdRem({ ...qtdRem, [p.variant_id]: n - 1 }); setConfirmar(false); }} aria-label="Tirar uma"
                                      className="grid size-8 place-items-center rounded-full border border-border disabled:opacity-30"><Minus className="size-3.5" /></Button>
                                    <span className="w-6 text-center font-semibold">{n}</span>
                                    <Button type="button" disabled={n >= max} onClick={() => { setQtdRem({ ...qtdRem, [p.variant_id]: n + 1 }); setConfirmar(false); }} aria-label="Fica mais uma com ela"
                                      className="grid size-8 place-items-center rounded-full border border-border disabled:opacity-30"><Plus className="size-3.5" /></Button>
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                      {!remarcOk && <p role="status" data-testid="remarcacao-pendente" className="text-xs text-warning">{remarc === "teve" ? "Escolha pelo menos uma peça que fica com ela." : "Marque uma das duas opções para liberar o fechamento."}</p>}
                    </fieldset>
                    {c.pode.conferir_aqui && (
                      <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                        <input type="checkbox" checked={conferirAqui} onChange={(e) => setConferirAqui(e.target.checked)} className="mt-1" />
                        <span><strong>As peças estão aqui comigo.</strong> Conferir a maleta agora: as peças voltam para o estoque e a maleta encerra.</span>
                      </label>
                    )}
                    {!confirmar ? (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" onClick={() => setPasso("bipar")} className="rounded-lg border border-border px-4 py-3 text-sm font-semibold">Bipar de novo</Button>
                        <Button type="button" data-testid="btn-fechar-o-acerto" disabled={!remarcOk} onClick={() => setConfirmar(true)} className="h-auto min-w-0 flex-1 whitespace-normal rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">Fechar o acerto</Button>
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-lg border-2 border-primary p-3 text-sm">
                        <p>Fechar o acerto de <strong>{c.consultora}</strong> com saldo de <strong>{brl(Math.max(Number(c.calculo.valor_pagar_cents), 0))}</strong>
                          {c.pode.conferir_aqui && conferirAqui ? " e conferir a maleta agora" : ""}{remarc === "teve" ? `, com ${remarcadasN} peça(s) remarcada(s)` : ", sem remarcação"}? Depois de fechar, só a equipe consegue desfazer.</p>
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" onClick={() => setConfirmar(false)} className="rounded-lg border border-border px-4 py-2.5 font-semibold">Voltar</Button>
                          <Button type="button" data-testid="btn-confirmar-fechar" disabled={fechar.isPending || !remarcOk} onClick={() => fechar.mutate()} className="h-auto min-w-0 flex-1 whitespace-normal rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-50">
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
                {juntoAberto && !finalizado && <p role="status" data-testid="acerto-em-fatura-conjunta" className="rounded-lg bg-warning/15 px-3 py-2 text-xs text-warning">Este acerto está em uma cobrança conjunta com boletos anteriores: o pagamento é por ela (veja abaixo).</p>}
                {c.pagamento ? ((c.pode.escrever || finalizado) ? <PagamentoAcerto c={c} conferencia={finalizado || juntoAberto} onPago={() => { void q.refetch(); void boletosQ.refetch(); }} /> : null)
                  : <p className="rounded-lg bg-success/10 px-4 py-3 text-center text-sm font-semibold text-success">Nada a pagar: as clientes já pagaram à Lardan o que ela devia.</p>}
                {cycle && <BoletosAcerto cycle={cycle} onMudou={() => void q.refetch()} />}
                {finalizado && cycle && <RemarcarPecas cycle={cycle} podeEscrever={c.pode.escrever} />}
                {finalizado ? (
                  <div className="space-y-2 border-t border-border pt-3" data-testid="acerto-finalizado">
                    <p className="flex items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-sm font-semibold text-success">
                      <CheckCircle2 aria-hidden className="size-4" />Acerto finalizado em {new Date(c.finalizado_em ?? "").toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}{c.finalizado_por ? ` por ${c.finalizado_por}` : ""}
                    </p>
                    {(c.pode.reabrir || comSenha) && (reabrindo === null ? (
                      <Button type="button" variant="outline" data-testid="btn-reabrir-acerto" onClick={() => setReabrindo("")} className="h-auto w-full whitespace-normal rounded-lg px-3 py-2 text-xs">{comSenha ? "Reabrir acerto para editar" : "Reabrir acerto (só o Master)"}</Button>
                    ) : (
                      <div className="space-y-2 rounded-lg border-2 border-primary p-3" data-testid="acerto-reabrir">
                        <input aria-label="Motivo da reabertura" placeholder="Motivo da reabertura" value={reabrindo} onChange={(e) => setReabrindo(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" />
                        {comSenha && (
                          <div className="space-y-2" data-testid="acerto-reabrir-senha">
                            <p className="text-xs text-muted-foreground">Para reabrir, confirme o seu login e a sua senha. Fica registrado quem reabriu e o motivo.</p>
                            <input aria-label="Seu login (e-mail)" placeholder="Seu login (e-mail)" type="email" autoComplete="username" value={loginReabrir} onChange={(e) => setLoginReabrir(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" />
                            <input aria-label="Sua senha" placeholder="Sua senha" type="password" autoComplete="current-password" value={senhaReabrir} onChange={(e) => setSenhaReabrir(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" />
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <Button type="button" data-testid="btn-confirmar-reabrir" disabled={reabrir.isPending || reabrindo.trim().length < 5 || (comSenha && (!loginReabrir.trim() || !senhaReabrir))} onClick={() => reabrir.mutate()} className="h-auto whitespace-normal rounded-lg px-3 py-2.5 font-semibold disabled:opacity-50">{reabrir.isPending ? "Reabrindo…" : "Reabrir"}</Button>
                          <Button type="button" variant="outline" onClick={() => setReabrindo(null)} className="h-auto whitespace-normal rounded-lg px-3 py-2.5 font-semibold">Voltar</Button>
                        </div>
                      </div>
                    ))}
                    <Button type="button" variant="outline" data-testid="btn-fechar-acerto" onClick={onClose} className="h-auto w-full whitespace-normal rounded-lg px-4 py-3 font-semibold">Fechar</Button>
                  </div>
                ) : c.pode.escrever && (() => {
                  const pg = c.pagamento;
                  const reservado = (pg?.cheques ?? []).filter((x) => ["em_maos", "depositado"].includes(x.situacao)).reduce((t, x) => t + Number(x.valor_cents), 0)
                    + (pg?.cartoes ?? []).filter((x) => x.situacao === "a_conciliar").reduce((t, x) => t + Number(x.valor_cents) - Number(x.conciliado_cents), 0);
                  const cobrando = (pg?.cobrancas ?? []).some((x) => ["PENDING", "OVERDUE"].includes(x.situacao));
                  const falta = cobrando ? 0 : Math.max(Number(pg?.saldo_cents ?? 0) - reservado, 0);
                  return (
                    <div className="space-y-2 border-t border-border pt-3">
                      {falta > 0 && <p role="status" data-testid="acerto-falta-lancar" className="rounded-lg bg-warning/15 px-3 py-2 text-xs text-warning">Falta lançar {brl(falta)}: se finalizar agora, esse valor fica em aberto nos débitos dela.</p>}
                      {!confirmaFim ? (
                        <Button type="button" data-testid="btn-finalizar-acerto" onClick={() => setConfirmaFim(true)} className="h-auto w-full whitespace-normal rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground">
                          <CheckCircle2 aria-hidden className="size-4" />Finalizar acerto
                        </Button>
                      ) : (
                        <div role="alertdialog" aria-label="Finalizar o acerto" data-testid="acerto-confirmar-finalizar" className="space-y-2 rounded-lg border-2 border-primary p-3 text-sm">
                          <p className="font-semibold">Finalizar o acerto? Depois disso as formas de pagamento não mudam mais.</p>
                          <div className="grid grid-cols-2 gap-2">
                            <Button type="button" data-testid="btn-confirmar-finalizar" disabled={finalizar.isPending} onClick={() => finalizar.mutate()} className="h-auto whitespace-normal rounded-lg bg-primary px-3 py-3 font-semibold text-primary-foreground disabled:opacity-50">{finalizar.isPending ? "Finalizando…" : "Finalizar"}</Button>
                            <Button type="button" variant="outline" disabled={finalizar.isPending} onClick={() => setConfirmaFim(false)} className="h-auto whitespace-normal rounded-lg px-3 py-3 font-semibold">Voltar</Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
