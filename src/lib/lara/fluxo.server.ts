/**
 * 0402 — A Lara rodando: aviso da Meta (mensagem nova ou status) → roteiro → fila → envio.
 * A fila é a única porta de saída (idempotente, com novas tentativas). Desligada (lara_ativa = false):
 * as mensagens que chegam ficam gravadas, mas ninguém responde sozinho.
 */
import { decidir, juntar, ler, lerCpf, lerNascimento, leituraCortesia, type Contexto, type Envio, type Estado } from "./roteiro";
import { TEXTO, linkTeste } from "./textos";

type Rpc = (f: string, a?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin as unknown as { rpc: Rpc };
async function chamar<T>(f: string, a: Record<string, unknown> = {}): Promise<T> {
  const sb = await admin();
  const r = await sb.rpc(f, a);
  if (r.error) throw new Error(`${f}: ${r.error.message}`);
  return r.data as T;
}

type MsgMeta = {
  from: string; id: string; timestamp?: string; type: string;
  text?: { body?: string }; button?: { text?: string; payload?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  audio?: { id?: string };
  reaction?: { emoji?: string };
};
type StatusMeta = { id: string; status: string; errors?: { code?: number; title?: string; message?: string }[] };
type Aviso = { entry?: { changes?: { field?: string; value?: { messages?: MsgMeta[]; statuses?: StatusMeta[] } }[] }[] };

function textoDe(m: MsgMeta): { texto: string; soMidia: boolean; tipo: string; aceno?: boolean } {
  // 0443: reação e figurinha são um aceno ("ok"): ficam no histórico, mas a Lara não responde nem chama uma pessoa
  if (m.type === "reaction") return { texto: m.reaction?.emoji ? `[reação ${m.reaction.emoji}]` : "[reação]", soMidia: false, tipo: "reacao", aceno: true };
  if (m.type === "sticker") return { texto: "[figurinha]", soMidia: false, tipo: "figurinha", aceno: true };
  if (m.type === "text") return { texto: m.text?.body ?? "", soMidia: false, tipo: "texto" };
  if (m.type === "button") return { texto: m.button?.text ?? m.button?.payload ?? "", soMidia: false, tipo: "botao" };
  if (m.type === "interactive") return { texto: m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "", soMidia: false, tipo: "botao" };
  return { texto: `[${m.type}]`, soMidia: true, tipo: m.type.slice(0, 30) };
}

const ETAPA: Record<string, string> = {
  nova: "a Lara perguntou como ela conheceu a Lardan e se tem interesse em revender no consignado",
  msg1: "a Lara perguntou como ela conheceu a Lardan e se tem interesse em revender no consignado",
  msg2: "a Lara explicou o consignado e perguntou 'Combinado?'",
  teste: "a Lara mandou o link do teste de perfil", lembrete: "a Lara lembrou do teste de perfil",
  recusada: "a Lara avisou que a candidatura não seguiu e ofereceu pedir revisão",
  cpf: "a Lara pediu para ela mandar de novo os números do CPF",
  nascimento: "a Lara pediu a data de nascimento dela",
};

/** Processa o aviso inteiro da Meta. Nunca lança: o que falhar fica no log e a Meta não reenvia em loop. */
export async function tratarAviso(aviso: Aviso) {
  let novas = 0;
  for (const e of aviso.entry ?? []) {
    for (const ch of e.changes ?? []) {
      const v = ch.value ?? {};
      for (const s of v.statuses ?? []) {
        try {
          const err = s.errors?.[0];
          await chamar("lara_status", { _wamid: s.id, _status: s.status, _erro: err ? `${err.code ?? ""} ${err.title ?? err.message ?? ""}`.trim() : null });
        } catch (x) { console.error("[lara] status:", (x as Error).message); }
      }
      for (const m of v.messages ?? []) {
        try { await tratarMensagem(m); novas += 1; } catch (x) { console.error("[lara] mensagem:", (x as Error).message); }
      }
    }
  }
  if (novas) await processarFila(10).catch((x) => console.error("[lara] fila:", (x as Error).message));
  return { novas };
}

type Entrada = {
  duplicada?: boolean; mensagem_id?: string; lead_id: string | null; estado?: Estado; humano?: boolean; opt_out?: boolean; nome?: string; teste_concluido?: boolean;
};

async function tratarMensagem(m: MsgMeta) {
  if (!/^\d{10,15}$/.test(m.from ?? "") || !m.id) return;
  const { texto, soMidia, tipo, aceno } = textoDe(m);
  const em = m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : new Date().toISOString();
  const r = await chamar<Entrada>("lara_entrada", { _wa_id: m.from, _wamid: m.id, _tipo: tipo, _texto: texto, _em: em });
  if (r.duplicada) return;
  const { marcarLida } = await import("./meta.server");
  void marcarLida(m.id);
  // 0439: áudio de candidata conhecida é transcrito e segue o roteiro como se ela tivesse escrito
  if (m.type === "audio" && m.audio?.id && r.lead_id && r.mensagem_id) {
    const guardado = await chamar<boolean>("lara_audio_registrar", { _mensagem: r.mensagem_id, _midia: m.audio.id });
    if (guardado) { await transcreverAudios(1, r.mensagem_id); return; }
  }
  await responder(r, m.from, texto, soMidia, !!aceno);
}

/** A Lara responde ao que chegou (escrito, botão ou áudio já transcrito). Desligada: fica só o registro. */
async function responder(r: Entrada, wa: string, texto: string, soMidia: boolean, aceno = false) {
  const ativa = await chamar<boolean>("lara_ativa");
  if (!ativa) return;

  if (!r.lead_id) {
    // número sem candidatura: uma resposta por dia, explicando como se candidatar
    const dia = new Date().toISOString().slice(0, 10);
    await chamar("lara_enfileirar", { _lead: null, _wa: wa, _tipo: "texto", _conteudo: { texto: TEXTO.desconhecido() }, _registro: TEXTO.desconhecido(), _chave: `desconhecido:${wa}:${dia}` });
    return;
  }

  // 0439: quando a Lara pediu o CPF, os números da resposta nunca vão para a IA
  const cpf = r.estado === "cpf" && !soMidia ? lerCpf(texto) : null;
  // 0441: a data de nascimento pedida pela Lara também é lida por regra, sem IA
  const nascimento = r.estado === "nascimento" && !soMidia ? lerNascimento(texto) : null;
  let leitura = aceno ? leituraCortesia() : ler(soMidia ? "" : texto);
  if (!aceno && !soMidia && !cpf && !nascimento && !leitura.entendeu && !r.humano && !r.opt_out) {
    const { lerComIa } = await import("./ia.server");
    leitura = juntar(leitura, await lerComIa(texto, ETAPA[r.estado ?? ""] ?? "conversa de candidatura"));
  }
  const ctx: Contexto = { estado: r.estado ?? "msg1", humano: !!r.humano, optOut: !!r.opt_out, nome: r.nome ?? "", testeConcluido: !!r.teste_concluido, soMidia, cpf, nascimento };
  const passo = decidir(ctx, leitura);

  for (const envio of passo.enviar) await enfileirar(r.lead_id, wa, envio, ctx.nome);
  if (passo.cpf) await responderCpf(r.lead_id, wa, passo.cpf, ctx.nome);
  if (passo.nascimento) await responderNascimento(r.lead_id, wa, passo.nascimento, ctx.nome);
  if (passo.revisao) await chamar("lara_revisao_pedir", { _lead: r.lead_id, _texto: texto });
  if (passo.estado || passo.humano || passo.comoConheceu || passo.optOut || passo.limparProxima || passo.proximaEmHoras) {
    await chamar("lara_transicao", {
      _lead: r.lead_id,
      _estado: passo.revisao ? null : passo.estado ?? null,
      _proxima_em: passo.proximaEmHoras ? new Date(Date.now() + passo.proximaEmHoras * 3600_000).toISOString() : null,
      _limpar_proxima: !!passo.limparProxima,
      _humano_motivo: passo.humano ?? null,
      _como_conheceu: passo.comoConheceu ?? null,
      _opt_out: !!passo.optOut,
    });
  }
}

/** 0439 — O banco confere o CPF (válido, diferente do anterior, sem outro cadastro) e a Lara responde conforme o resultado. */
async function responderCpf(lead: string, wa: string, cpf: string, nome: string) {
  const r = await chamar<{ resultado: string }>("lara_cpf_resposta", { _lead: lead, _cpf: cpf });
  const texto = r.resultado === "corrigido" ? TEXTO.cpfCorrigido(nome)
    : r.resultado === "invalido" ? TEXTO.cpfInvalido()
    : r.resultado === "fora" ? null
    : TEXTO.cpfPessoa(nome);
  if (texto) await chamar("lara_enfileirar", { _lead: lead, _wa: wa, _tipo: "texto", _conteudo: { texto }, _registro: texto });
}

/** 0441 — O banco confere a data (existe, 18 anos ou mais), grava no cadastro e devolve a decisão para a fila. */
async function responderNascimento(lead: string, wa: string, data: string, nome: string) {
  const r = await chamar<{ resultado: string }>("lara_nascimento_resposta", { _lead: lead, _data: data === "invalida" ? null : data });
  const texto = r.resultado === "informada" ? TEXTO.nascimentoRecebida(nome)
    : r.resultado === "invalida" ? TEXTO.nascimentoInvalida()
    : r.resultado === "fora" ? null
    : TEXTO.cpfPessoa(nome);
  if (texto) await chamar("lara_enfileirar", { _lead: lead, _wa: wa, _tipo: "texto", _conteudo: { texto }, _registro: texto });
}

type AudioPendente = { id: string; midia_id: string; lead_id: string | null; wa_id: string };

/** 0439 — Transcreve áudios pendentes (o que acabou de chegar ou os que falharam antes) e segue o roteiro com o texto. */
export async function transcreverAudios(n = 3, mensagem: string | null = null) {
  const itens = (await chamar<AudioPendente[] | null>("lara_audio_pegar", { _n: n, _mensagem: mensagem })) ?? [];
  let transcritos = 0;
  for (const a of itens) {
    let texto: string | null = null;
    let erro: string | null = null;
    try {
      const { transcreverMidia } = await import("./audio.server");
      texto = await transcreverMidia(a.midia_id);
    } catch (e) {
      erro = (e as Error).message.slice(0, 300);
      console.error("[lara] áudio:", erro);
    }
    const fim = await chamar<{ ok: boolean; final: boolean; contexto: Entrada | null }>("lara_audio_concluir", { _mensagem: a.id, _texto: texto, _erro: erro });
    if (!fim.contexto) continue;
    if (fim.ok) { transcritos += 1; await responder(fim.contexto, a.wa_id, texto ?? "", false); }
    else if (fim.final) await responder(fim.contexto, a.wa_id, "", true); // não deu para ouvir: pede para escrever
  }
  return transcritos;
}

async function enfileirar(lead: string, wa: string, e: Envio, nome: string) {
  if (e.tipo === "texto") {
    await chamar("lara_enfileirar", { _lead: lead, _wa: wa, _tipo: "texto", _conteudo: { texto: e.texto }, _registro: e.texto });
  } else if (e.tipo === "botoes") {
    await chamar("lara_enfileirar", { _lead: lead, _wa: wa, _tipo: "botoes", _conteudo: { texto: e.texto, botoes: e.botoes }, _registro: `${e.texto}\n[${e.botoes.join(" | ")}]` });
  } else {
    const token = await chamar<string>("lara_teste_token", { _lead: lead });
    const texto = e.modelo === "msg3" ? TEXTO.msg3(nome, linkTeste(token)) : TEXTO.linkDeNovo(nome, linkTeste(token));
    await chamar("lara_enfileirar", { _lead: lead, _wa: wa, _tipo: "texto", _conteudo: { texto }, _registro: texto });
  }
}

type ItemFila = { id: string; lead_id: string | null; wa_id: string; tipo: "template" | "texto" | "botoes"; conteudo: Record<string, unknown> };

/** Envia o que está na fila (até n por vez). Falha temporária volta em 2, 4, 6… minutos; definitiva vira "falhou". */
export async function processarFila(n = 20) {
  const meta = await import("./meta.server");
  const lista = await chamar<unknown[]>("lara_fila_pegar", { _n: n });
  const itens = (lista ?? []).map((x) => (x && typeof x === "object" && "lara_fila_pegar" in (x as object) ? (x as { lara_fila_pegar: ItemFila }).lara_fila_pegar : x)) as ItemFila[];
  let enviadas = 0;
  let falhas = 0;
  for (const it of itens) {
    try {
      const c = it.conteudo;
      let wamid = "";
      if (it.tipo === "template") wamid = await meta.enviarModelo(it.wa_id, String(c["template"]), (c["params"] as string[]) ?? [], (c["url"] as string | undefined) ?? null);
      else if (it.tipo === "botoes") wamid = await meta.enviarBotoes(it.wa_id, String(c["texto"]), (c["botoes"] as string[]) ?? []);
      else wamid = await meta.enviarTexto(it.wa_id, String(c["texto"]));
      await chamar("lara_fila_concluir", { _id: it.id, _wamid: wamid, _erro: null, _definitivo: false });
      enviadas += 1;
    } catch (e) {
      falhas += 1;
      const definitivo = e instanceof meta.ErroMeta ? e.definitivo : false;
      await chamar("lara_fila_concluir", { _id: it.id, _wamid: null, _erro: (e as Error).message.slice(0, 400), _definitivo: definitivo }).catch(() => undefined);
    }
  }
  return { enviadas, falhas };
}

/** 0443 — Régua de quem parou: lembrete em 24 h, 3 dias e 7 dias; depois a candidatura vira "Sem retorno". */
async function rodarRegua() {
  // quem parou antes do teste só recebe o modelo de retomada depois que a Meta aprovar (conferido a cada 10 minutos)
  let retomarOk = false;
  if (new Date().getUTCMinutes() % 10 === 0) {
    try {
      const meta = await import("./meta.server");
      retomarOk = (await meta.listarModelos()).some((m) => m.nome === "lara_retomar_conversa" && m.status === "APPROVED");
    } catch (e) { console.error("[lara] régua (modelos):", (e as Error).message); }
  }
  return chamar<{ lembretes: number; sem_retorno: number; aguardando_modelo: number }>("lara_regua", { _retomar_ok: retomarOk });
}

/** Rotina de 1 minuto: régua de lembretes, áudios pendentes, pedido de CPF e de data de nascimento, e fila. */
export async function rodarRotina() {
  const ativa = await chamar<boolean>("lara_ativa");
  let prazos = { lembretes: 0, sem_retorno: 0, aguardando_modelo: 0 };
  if (ativa) {
    try { prazos = await rodarRegua(); }
    catch (e) { console.error("[lara] régua:", (e as Error).message); }
  }
  // 0428: quem enviou o formulário nas últimas 24 h e ficou sem conversa (falha no envio, reenvio, Lara ligada depois) começa agora.
  let iniciadas = 0;
  if (ativa) {
    try { iniciadas = await chamar<number>("lara_iniciar_pendentes", { _n: 20 }); }
    catch (e) { console.error("[lara] pendentes:", (e as Error).message); }
  }
  // 0439: áudios que não deram na hora e CPF não localizado (a Lara pede uma vez; 24 h sem resposta vai para pessoa)
  let audios = 0;
  try { audios = await transcreverAudios(3); }
  catch (e) { console.error("[lara] áudios:", (e as Error).message); }
  let cpf = { pedidos: 0, vencidos: 0 };
  if (ativa) {
    try { cpf = await (await import("./cpf.server")).rodarCpf(); }
    catch (e) { console.error("[lara] cpf:", (e as Error).message); }
  }
  // 0441: data de nascimento que falta no cadastro (candidaturas anteriores ao campo obrigatório)
  let nasc = { pedidos: 0, vencidos: 0 };
  if (ativa) {
    try { nasc = await (await import("./nascimento.server")).rodarNascimento(); }
    catch (e) { console.error("[lara] nascimento:", (e as Error).message); }
  }
  const fila = await processarFila(50);
  return {
    ...prazos, iniciadas, audios, cpf_pedidos: cpf.pedidos, cpf_vencidos: cpf.vencidos,
    nascimento_pedidos: nasc.pedidos, nascimento_vencidos: nasc.vencidos, ...fila,
  };
}
