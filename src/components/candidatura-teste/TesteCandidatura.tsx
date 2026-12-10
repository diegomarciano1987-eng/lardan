/**
 * Teste de candidatura (0284) — o que a candidata vê, celular primeiro.
 * Início (autorização) → Parte 1 Seu dia a dia → Parte 2 Como você se organiza → Parte 3 Perfil (4 grupos) → Final.
 * Salva a cada tela no servidor; o mesmo link retoma de onde parou. Pontos, cores e riscos nunca aparecem aqui.
 */
import * as React from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2 } from "lucide-react";
import { testeAbrir, testeConcluir, testeSalvar, testeSalvarDiscEscolha } from "@/lib/candidatura-teste/teste.functions";
import { Button } from "@/components/ui/button";
import { GrupoDisc } from "./GrupoDisc";
import { respostaDiscCompleta, type EscolhaDisc } from "@/lib/candidatura-teste/disc-selecao";
import {
  ACEITE_DETALHE, ACEITE_RESUMO, ACEITE_TEXTO, DISC, ESCALA, FINAL_TEXTO, FINAL_TEXTO_SEM_DOCUMENTOS, FRASES, ORGANIZACAO, PARTE1, PARTE2_ABERTURA, RESTRICAO, SITE,
  type Opcao, type RespostaDisc, type Respostas,
} from "@/lib/candidatura-teste/perguntas";

type Estado = Awaited<ReturnType<typeof testeAbrir>>;
type Tela = { tipo: "inicio" } | { tipo: "p1" } | { tipo: "p2" } | { tipo: "disc"; grupo: number } | { tipo: "final" };

const btn = "min-h-11 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors";
const marcado = "border-primary bg-primary/10 font-semibold text-foreground";
const livre = "border-border bg-card text-foreground hover:border-primary/50";

function Escolha({ titulo, opcoes, valor, onChange }: { titulo: string; opcoes: readonly Opcao[]; valor?: string | undefined; onChange: (v: string) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-base font-semibold text-foreground">{titulo}</legend>
      <div className="grid gap-2">
        {opcoes.map((o) => (
          <Button variant="outline" key={o.codigo} type="button" aria-pressed={valor === o.codigo} onClick={() => onChange(o.codigo)} className={`h-auto justify-start whitespace-normal ${btn} ${valor === o.codigo ? marcado : livre}`}>
            {o.texto}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

function primeiraTela(e: Estado): Tela {
  if (e.concluido) return { tipo: "final" };
  if (e.precisa_aceite) return { tipo: "inicio" };
  const r = e.respostas as Respostas;
  if (!r.experiencia_venda || !r.horas_semana || !r.local_trabalho || !r.contatos_semana || !r.publico_feminino || !r.onde_pretende_vender?.length || !r.contatos_whatsapp) return { tipo: "p1" };
  if (ORGANIZACAO.some((o) => !r[o.id]) || !r.restricao_declarada || FRASES.some((f) => typeof r.frases?.[f.id] !== "number")) return { tipo: "p2" };
  const d = e.disc_respostas as (RespostaDisc | null)[];
  const g = DISC.findIndex((_, i) => { const resposta = d[i]; return !resposta || !respostaDiscCompleta(resposta); });
  return { tipo: "disc", grupo: g < 0 ? DISC.length - 1 : g };
}

/** `novaAba`: dentro do app do representante o link dos documentos abre em outra aba, para não sair do app. */
export function TesteCandidatura({ token, novaAba = false }: { token: string; novaAba?: boolean }) {
  const abrirFn = useServerFn(testeAbrir);
  const salvarFn = useServerFn(testeSalvar);
  const concluirFn = useServerFn(testeConcluir);
  const salvarDiscFn = useServerFn(testeSalvarDiscEscolha);
  const [estado, setEstado] = React.useState<Estado | null>(null);
  const [erro, setErro] = React.useState<string | null>(null);
  const [tela, setTela] = React.useState<Tela | null>(null);
  const [r, setR] = React.useState<Respostas>({});
  const [disc, setDisc] = React.useState<(RespostaDisc | null)[]>([]);
  const [rascunhos, setRascunhos] = React.useState<Record<string, EscolhaDisc>>({});
  const [aceite, setAceite] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [devolutiva, setDevolutiva] = React.useState<string | null>(null);
  const [documentos, setDocumentos] = React.useState<string | null>(null);
  const topo = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    abrirFn({ data: { token } })
      .then((e) => { setEstado(e); setR(e.respostas as Respostas); setDisc(e.disc_respostas as (RespostaDisc | null)[]); setRascunhos(e.disc_rascunhos); setDevolutiva(e.devolutiva); setDocumentos(e.documentos ?? null); setTela(primeiraTela(e)); })
      .catch((x: Error) => setErro(x.message));
  }, [token, abrirFn]);
  React.useEffect(() => { topo.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [tela]);

  const set = <K extends keyof Respostas>(k: K, v: Respostas[K]) => setR((o) => ({ ...o, [k]: v }));

  async function salvar(parte: number, patch: Partial<Respostas>, extra: Record<string, unknown> = {}) {
    setBusy(true); setErro(null);
    try { await salvarFn({ data: { token, parte, respostas: patch as never, ...extra } }); return true; }
    catch (x) { setErro((x as Error).message); return false; }
    finally { setBusy(false); }
  }

  if (erro && !estado) return <Caixa><p role="alert" className="text-base text-foreground">{erro}</p></Caixa>;
  if (!estado || !tela) return <Caixa><p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Abrindo o seu teste…</p></Caixa>;
  const ordem = estado.disc_ordem as number[][];

  const passo = tela.tipo === "inicio" ? 0 : tela.tipo === "p1" ? 1 : tela.tipo === "p2" ? 2 : 3;
  const cabecalho = tela.tipo !== "final" && (
    <div className="mb-6">
      <p className="brand-eyebrow">Candidatura Lardan{estado.nome ? ` · ${estado.nome}` : ""}</p>
      {passo > 0 && (
        <div className="mt-3 flex gap-1.5" aria-label={`Parte ${passo} de 3`}>
          {[1, 2, 3].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= passo ? "bg-primary" : "bg-muted"}`} />)}
        </div>
      )}
    </div>
  );

  let corpo: React.ReactNode = null;
  if (tela.tipo === "inicio") {
    corpo = (
      <div className="space-y-5">
        <h1 className="text-2xl text-foreground">Vamos conhecer o seu perfil para liberar a sua maleta</h1>
        <p className="text-base leading-relaxed text-muted-foreground">São 3 partes rápidas, só de tocar: leva uns 3 minutos no celular e não tem resposta certa ou errada. Tudo fica salvo: se precisar parar, é só abrir este mesmo link depois.</p>
        <label className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-sm text-foreground">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
          <span>
            {ACEITE_RESUMO}
            <span className="mt-1 block text-xs text-muted-foreground">{ACEITE_DETALHE}</span>
          </span>
        </label>
        <Avancar disabled={!aceite || busy} busy={busy} onClick={async () => { if (await salvar(1, {}, { aceite: ACEITE_TEXTO })) setTela({ tipo: "p1" }); }}>Começar</Avancar>
      </div>
    );
  } else if (tela.tipo === "p1") {
    const ok = r.experiencia_venda && r.horas_semana && (r.local_trabalho ?? "").trim().length >= 2 && r.contatos_semana && r.publico_feminino && r.onde_pretende_vender?.length && r.contatos_whatsapp;
    corpo = (
      <div className="space-y-7">
        <h1 className="text-2xl text-foreground">Parte 1 · Seu dia a dia</h1>
        <Escolha titulo={PARTE1.contatos_semana.pergunta} opcoes={PARTE1.contatos_semana.opcoes} valor={r.contatos_semana} onChange={(v) => set("contatos_semana", v)} />
        <Escolha titulo={PARTE1.publico_feminino.pergunta} opcoes={PARTE1.publico_feminino.opcoes} valor={r.publico_feminino} onChange={(v) => set("publico_feminino", v)} />
        <fieldset className="space-y-2">
          <legend className="mb-1 text-base font-semibold text-foreground">{PARTE1.onde_pretende_vender.pergunta}</legend>
          <p className="mb-2 text-sm text-muted-foreground">Pode marcar mais de uma.</p>
          <div className="grid grid-cols-2 gap-2">
            {PARTE1.onde_pretende_vender.opcoes.map((o) => {
              const on = r.onde_pretende_vender?.includes(o.codigo) ?? false;
              return (
                <Button variant="outline" key={o.codigo} type="button" aria-pressed={on} className={`h-auto justify-start whitespace-normal ${btn} ${on ? marcado : livre}`}
                  onClick={() => set("onde_pretende_vender", on ? (r.onde_pretende_vender ?? []).filter((x) => x !== o.codigo) : [...(r.onde_pretende_vender ?? []), o.codigo])}>
                  {on && <Check className="mr-1 inline size-4" />}{o.texto}
                </Button>
              );
            })}
          </div>
        </fieldset>
        <Escolha titulo={PARTE1.contatos_whatsapp.pergunta} opcoes={PARTE1.contatos_whatsapp.opcoes} valor={r.contatos_whatsapp} onChange={(v) => set("contatos_whatsapp", v)} />
        <Escolha titulo={SITE.experiencia_venda.pergunta} opcoes={SITE.experiencia_venda.opcoes} valor={r.experiencia_venda} onChange={(v) => set("experiencia_venda", v)} />
        <Escolha titulo={SITE.horas_semana.pergunta} opcoes={SITE.horas_semana.opcoes} valor={r.horas_semana} onChange={(v) => set("horas_semana", v)} />
        {/* 0511: a única pergunta de digitar fica por último; a parte começa só com toques */}
        <label className="grid gap-2">
          <span className="text-base font-semibold text-foreground">Onde você trabalha hoje?</span>
          <input value={r.local_trabalho ?? ""} onChange={(e) => set("local_trabalho", e.target.value)} maxLength={200}
            className="min-h-11 rounded-xl border border-border bg-background px-4 text-base" placeholder="Ex.: caixa no Mercado Bom Preço, ou em casa" />
        </label>
        <Avancar disabled={!ok || busy} busy={busy} onClick={async () => {
          const patch: Partial<Respostas> = { local_trabalho: r.local_trabalho?.trim(), contatos_semana: r.contatos_semana, publico_feminino: r.publico_feminino, onde_pretende_vender: r.onde_pretende_vender, contatos_whatsapp: r.contatos_whatsapp, experiencia_venda: r.experiencia_venda, horas_semana: r.horas_semana };
          if (await salvar(2, patch)) setTela({ tipo: "p2" });
        }}>Continuar</Avancar>
      </div>
    );
  } else if (tela.tipo === "p2") {
    const ok = ORGANIZACAO.every((o) => r[o.id]) && r.restricao_declarada && FRASES.every((f) => typeof r.frases?.[f.id] === "number");
    corpo = (
      <div className="space-y-7">
        <h1 className="text-2xl text-foreground">Parte 2 · Como você se organiza</h1>
        <p className="rounded-xl bg-muted p-4 text-sm leading-relaxed text-foreground">{PARTE2_ABERTURA}</p>
        {ORGANIZACAO.map((o) => <Escolha key={o.id} titulo={o.pergunta} opcoes={o.opcoes} valor={r[o.id]} onChange={(v) => set(o.id, v)} />)}
        <div>
          <Escolha titulo={RESTRICAO.pergunta} opcoes={RESTRICAO.opcoes} valor={r.restricao_declarada} onChange={(v) => set("restricao_declarada", v)} />
          <p className="mt-2 text-sm text-muted-foreground">{RESTRICAO.dica}</p>
        </div>
        <div className="space-y-5">
          <p className="text-base font-semibold text-foreground">Quanto cada frase parece com você?</p>
          {FRASES.map((f) => (
            <fieldset key={f.id} className="space-y-2">
              <legend className="mb-2 text-sm text-foreground">{f.texto}</legend>
              <div className="grid grid-cols-5 gap-1.5">
                {ESCALA.map((rot, i) => {
                  const v = i + 1; const on = r.frases?.[f.id] === v;
                  return (
                    <Button variant="outline" key={v} type="button" aria-pressed={on} aria-label={rot}
                      onClick={() => setR((o) => ({ ...o, frases: { ...(o.frases ?? {}), [f.id]: v } }))}
                      className={`h-auto min-h-14 whitespace-normal rounded-xl border px-1 py-2 text-[0.7rem] leading-tight [overflow-wrap:anywhere] ${on ? marcado : livre}`}>
                      {rot}
                    </Button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <Avancar disabled={!ok || busy} busy={busy} onClick={async () => {
          const patch: Partial<Respostas> = { o1: r.o1, o2: r.o2, o3: r.o3, o4: r.o4, o5: r.o5, restricao_declarada: r.restricao_declarada, frases: r.frases };
          if (await salvar(3, patch, { iniciarDisc: true })) setTela({ tipo: "disc", grupo: Math.max(0, DISC.findIndex((_, i) => !disc[i])) });
        }}>Continuar</Avancar>
      </div>
    );
  } else if (tela.tipo === "disc") {
    corpo = <GrupoDisc key={tela.grupo} grupo={tela.grupo} ordem={ordem[tela.grupo] ?? [0, 1, 2, 3]} atual={rascunhos[String(tela.grupo)] ?? disc[tela.grupo] ?? null} busy={busy}
      onSalvar={async (escolha) => {
        await salvarDiscFn({ data: { token, grupo: tela.grupo, ...escolha } });
        setRascunhos((anteriores) => ({ ...anteriores, [String(tela.grupo)]: escolha }));
        setDisc((anteriores) => {
          const novo = [...anteriores]; while (novo.length < DISC.length) novo.push(null);
          novo[tela.grupo] = respostaDiscCompleta(escolha); return novo;
        });
      }}
      onVoltar={tela.grupo > 0 ? () => setTela({ tipo: "disc", grupo: tela.grupo - 1 }) : () => setTela({ tipo: "p2" })}
      onConfirmar={async (resp) => {
        if (!(await salvar(3, {}, { disc: { grupo: tela.grupo, ...resp } }))) return;
        const novo = [...disc]; while (novo.length < DISC.length) novo.push(null); novo[tela.grupo] = resp; setDisc(novo);
        const prox = novo.findIndex((x, i) => i > tela.grupo && !x);
        const falta = novo.findIndex((x) => !x);
        if (prox >= 0) { setTela({ tipo: "disc", grupo: prox }); return; }
        if (falta >= 0) { setTela({ tipo: "disc", grupo: falta }); return; }
        setBusy(true);
        try { const f = await concluirFn({ data: { token } }); setDevolutiva(f.devolutiva); setDocumentos(f.documentos ?? null); setTela({ tipo: "final" }); }
        catch (x) { setErro((x as Error).message); }
        finally { setBusy(false); }
      }} />;
  } else {
    corpo = (
      <div className="space-y-5 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary"><Check className="size-7" /></span>
        <h1 className="text-2xl text-foreground">Obrigada{estado.nome ? `, ${estado.nome}` : ""}!</h1>
        {devolutiva && <p className="text-base leading-relaxed text-foreground">{devolutiva}</p>}
        <p className="text-base leading-relaxed text-muted-foreground">{documentos ? FINAL_TEXTO : FINAL_TEXTO_SEM_DOCUMENTOS}</p>
        {documentos && (
          <div className="space-y-2">
            <a href={`/documentos/${documentos}`} {...(novaAba ? { target: "_blank", rel: "noreferrer" } : {})} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-base font-semibold text-primary-foreground">
              Enviar meus documentos
            </a>
            <p className="text-xs text-muted-foreground">3 fotos: documento com foto, comprovante de residência e selfie com o documento. Leva uns 3 minutos.</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <Caixa>
      <div ref={topo} className="scroll-mt-24" />
      {cabecalho}
      {corpo}
      {erro && <p role="alert" className="mt-4 text-sm text-destructive">{erro}</p>}
    </Caixa>
  );
}

function Avancar({ children, disabled, busy, onClick }: { children: React.ReactNode; disabled: boolean; busy: boolean; onClick: () => void }) {
  return (
    <Button type="button" disabled={disabled} onClick={onClick}
      className="h-auto min-h-12 w-full gap-2 rounded-xl px-6 text-base">
      {busy && <Loader2 className="size-4 animate-spin" />}{children}
    </Button>
  );
}

function Caixa({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">{children}</div>;
}
