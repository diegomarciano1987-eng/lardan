/** Núcleo da sincronização do espelho Asaas — usado pelo botão manual e pela rotina da manhã. */
export const CONTA_PRODUCAO = "c5362598-6dc8-41ae-b32b-65bd7b3208c3";

const BASE = "https://api.asaas.com/v3";
const LIMITE_PAGINAS_POR_PASSADA = 2000; // 200 mil cobranças por passada; trava só contra laço infinito

/** GET no Asaas com tempo-limite e espera em 429/5xx (até 5 tentativas). */
async function getAsaas(chave: string, caminho: string): Promise<Record<string, unknown>> {
  let espera = 2000;
  for (let tentativa = 1; ; tentativa++) {
    let resp: Response;
    try {
      resp = await fetch(`${BASE}${caminho}`, {
        headers: { access_token: chave, "User-Agent": "lardan-espelho" },
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) {
      if (tentativa >= 5) throw new Error(`Asaas sem resposta: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, espera));
      espera *= 2;
      continue;
    }
    if (resp.ok) return (await resp.json()) as Record<string, unknown>;
    if ((resp.status === 429 || resp.status >= 500) && tentativa < 5) {
      const ra = Number(resp.headers.get("retry-after"));
      await new Promise((r) => setTimeout(r, Number.isFinite(ra) && ra > 0 ? ra * 1000 : espera));
      espera *= 2;
      continue;
    }
    throw new Error(`Asaas respondeu ${resp.status}.`);
  }
}

/**
 * Modos:
 *  - "diario": só o que mudou na janela [de, ate] — cobranças criadas, vencidas ou pagas no período
 *    (três passadas filtradas; o upsert é idempotente, então sobreposição não duplica).
 *  - "completo": todas as cobranças da conta, sem teto de 20 mil (conferência semanal).
 */
export async function executarSyncAsaas(p: { actor: string; de: string; ate: string; ignorarIntervalo?: boolean; modo?: "diario" | "completo" }) {
  const chave = process.env["ASAAS_PRODUCAO_LARDAN"];
  if (!chave) throw new Error("Chave do Asaas de produção não configurada.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: ultima } = await supabaseAdmin
    .from("asaas_charge_sync_runs" as never)
    .select("iniciado_em")
    .order("iniciado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  const u = ultima as { iniciado_em: string } | null;
  if (!p.ignorarIntervalo && u && Date.now() - new Date(u.iniciado_em).getTime() < 60_000) {
    throw new Error("Uma sincronização acabou de ser feita. Aguarde um minuto.");
  }

  const { data: run } = await supabaseAdmin
    .from("asaas_charge_sync_runs" as never)
    .insert({ account_id: CONTA_PRODUCAO, filtro: p.modo === "completo" ? "todas" : "janela", de: p.de, ate: p.ate, iniciado_por: p.actor } as never)
    .select("id")
    .single();
  const runId = (run as { id: string } | null)?.id;
  let paginas = 0, recebidas = 0, inseridas = 0, atualizadas = 0;
  const vistas = new Set<string>();
  try {
    const modo = p.modo ?? "diario";
    const passadas: Record<string, string>[] =
      modo === "completo"
        ? [{}]
        : [
            { "dateCreated[ge]": p.de, "dateCreated[le]": p.ate },
            { "paymentDate[ge]": p.de, "paymentDate[le]": p.ate },
            { "dueDate[ge]": p.de },
            // 22/11: vencidas e em negativação de qualquer data voltam todo dia, então só sobram para a conferência
            // uma a uma as que realmente mudaram (excluídas ou baixadas sem data no período)
            { status: "OVERDUE" },
            { status: "DUNNING_REQUESTED" },
          ];
    for (const filtro of passadas) {
      let offset = 0;
      for (let pagina = 0; ; pagina++) {
        if (pagina >= LIMITE_PAGINAS_POR_PASSADA) throw new Error("Limite de segurança de páginas atingido; sincronização parcial.");
        const qs = new URLSearchParams({ ...filtro, limit: "100", offset: String(offset) });
        const j = (await getAsaas(chave, `/payments?${qs}`)) as { data: Record<string, unknown>[]; hasMore: boolean };
        paginas++;
        recebidas += j.data.length;
        for (const x of j.data) if (typeof x["id"] === "string") vistas.add(x["id"]);
        if (j.data.length) {
          const { data: r, error } = await supabaseAdmin.rpc("asaas_espelho_upsert" as never, {
            _account_id: CONTA_PRODUCAO,
            _rows: j.data,
          } as never);
          if (error) throw new Error(error.message);
          const rr = r as { inseridas: number; atualizadas: number };
          inseridas += rr.inseridas;
          atualizadas += rr.atualizadas;
        }
        if (!j.hasMore || j.data.length === 0) break;
        offset += j.data.length;
      }
    }
    // 0297: a listagem do Asaas não devolve cobrança excluída — ela some e o espelho ficaria "em aberto".
    // Confere uma a uma, em rodízio, as abertas no espelho que a busca não trouxe; o banco gera o alerta.
    const conferencia = await conferirAbertasSumidas(chave, supabaseAdmin as never, vistas).catch((e) => ({ erro: (e as Error).message }));
    await supabaseAdmin
      .from("asaas_charge_sync_runs" as never)
      .update({ status: "concluida", paginas, recebidas, inseridas, atualizadas, concluido_em: new Date().toISOString() } as never)
      .eq("id", runId as never);
    // clientes do Asaas que ainda não estão no espelho (necessários para achar a pessoa pelo CPF)
    let clientesNovos = 0;
    try {
      const lerTudo = async (tabela: string, coluna: string) => {
        const out: string[] = [];
        for (let de = 0; ; de += 1000) {
          const { data } = await supabaseAdmin.from(tabela as never).select(coluna)
            .eq("account_id", CONTA_PRODUCAO as never).not(coluna, "is", null).range(de, de + 999);
          const linhas = (data ?? []) as unknown as Record<string, string>[];
          out.push(...linhas.flatMap((x) => typeof x[coluna] === "string" ? [x[coluna]] : []));
          if (linhas.length < 1000) break;
        }
        return out;
      };
      const tem = new Set(await lerTudo("asaas_customers", "external_id"));
      const faltam = [...new Set(await lerTudo("asaas_charges", "customer_external_id"))].filter((x) => !tem.has(x)).slice(0, 300);
      for (const id of faltam) {
        let c: Record<string, unknown>;
        try { c = await getAsaas(chave, `/customers/${encodeURIComponent(id)}`); } catch { continue; }
        const { error } = await supabaseAdmin.from("asaas_customers" as never).upsert({
          account_id: CONTA_PRODUCAO, external_id: id, name: c["name"] ?? null, doc: c["cpfCnpj"] ?? null, email: c["email"] ?? null, raw: c,
        } as never, { onConflict: "account_id,external_id" });
        if (!error) clientesNovos++;
      }
    } catch { /* segue: conciliação usa o que já existe */ }
    let vinculadas = 0, ambiguas = 0, baixas = 0;
    const { data: conc, error: ec } = await supabaseAdmin.rpc("asaas_conciliacao_automatica" as never, {
      _actor: p.actor, _executar: true,
    } as never);
    if (!ec && conc) ({ vinculadas, ambiguas, baixas } = conc as { vinculadas: number; ambiguas: number; baixas: number });
    return { paginas, recebidas, inseridas, atualizadas, conferencia, clientesNovos, vinculadas, ambiguas, baixas, conciliacaoErro: ec?.message ?? null };
  } catch (e) {
    const msg = (e as Error).message.replace(/\$aact_[A-Za-z0-9_]+/g, "[oculto]").slice(0, 300);
    await supabaseAdmin
      .from("asaas_charge_sync_runs" as never)
      .update({ status: "falhou", paginas, recebidas, inseridas, atualizadas, erro: msg, concluido_em: new Date().toISOString() } as never)
      .eq("id", runId as never);
    throw new Error(msg);
  }
}

const POR_RODADA = 120;

type Admin = {
  from: (t: string) => {
    select: (c: string) => {
      eq: (c: string, v: string) => { in: (c: string, v: string[]) => { order: (c: string) => { range: (a: number, b: number) => Promise<{ data: unknown[] | null; error: { message: string } | null }> } } };
    };
  };
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
};

/** Cobranças abertas no espelho que a busca do dia não trouxe: GET uma a uma (rodízio diário de até 120). */
async function conferirAbertasSumidas(chave: string, db: Admin, vistas: Set<string>) {
  const abertas: string[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await db.from("asaas_charges").select("external_id")
      .eq("account_id", CONTA_PRODUCAO).in("external_status", ["PENDING", "OVERDUE"]).order("external_id").range(de, de + 999);
    if (error) throw new Error(error.message);
    const linhas = (data ?? []) as { external_id: string }[];
    abertas.push(...linhas.map((l) => l.external_id).filter((id) => !vistas.has(id)));
    if (linhas.length < 1000) break;
  }
  if (!abertas.length) return { pendentes: 0, conferidas: 0, excluidas: 0 };
  const dia = Math.floor(Date.now() / 86_400_000);
  const inicio = (dia * POR_RODADA) % abertas.length;
  const lote = [...abertas.slice(inicio), ...abertas.slice(0, inicio)].slice(0, POR_RODADA);
  const atuais: Record<string, unknown>[] = [];
  for (const id of lote) {
    try { atuais.push(await getAsaas(chave, `/payments/${encodeURIComponent(id)}`)); } catch { /* fica para a próxima rodada */ }
  }
  const excluidas = atuais.filter((x) => x["deleted"] === true).length;
  for (let i = 0; i < atuais.length; i += 100) {
    const { error } = await db.rpc("asaas_espelho_upsert", { _account_id: CONTA_PRODUCAO, _rows: atuais.slice(i, i + 100) });
    if (error) throw new Error(error.message);
  }
  return { pendentes: abertas.length, conferidas: atuais.length, excluidas };
}

export type CobrancaRelida = {
  external_id: string;
  status: string;
  valor_cents: number;
  pagamento: string | null;
};

/** 22/11: relê no Asaas (produção) cobranças específicas e atualiza o espelho. Só leitura no Asaas. */
export async function releCobrancasProducao(ids: string[]): Promise<CobrancaRelida[]> {
  const chave = process.env["ASAAS_PRODUCAO_LARDAN"];
  if (!chave) throw new Error("Chave do Asaas de produção não configurada.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const atuais: Record<string, unknown>[] = [];
  for (const id of ids.slice(0, 30)) atuais.push(await getAsaas(chave, `/payments/${encodeURIComponent(id)}`));
  if (atuais.length) {
    const { error } = await supabaseAdmin.rpc("asaas_espelho_upsert" as never, { _account_id: CONTA_PRODUCAO, _rows: atuais } as never);
    if (error) throw new Error(error.message);
  }
  return atuais.map((x) => ({
    external_id: String(x["id"]),
    status: x["deleted"] === true ? "DELETED" : String(x["status"] ?? ""),
    valor_cents: Math.round(Number(x["value"] ?? 0) * 100),
    pagamento: (x["paymentDate"] as string | null) ?? (x["clientPaymentDate"] as string | null) ?? null,
  }));
}

// ---------------------------------------------------------------------------------------------
// 0498 — sincronização em passos curtos. A rotina de uma vez só ficava "executando" sem terminar
// desde 13/11; agora cada chamada lê poucas páginas, grava a posição no banco e a próxima continua.
// ---------------------------------------------------------------------------------------------
type Servico = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

async function servico(): Promise<Servico> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Servico;
}
const chamar = async <T>(db: Servico, fn: string, args: Record<string, unknown>): Promise<T> => {
  const r = await db.rpc(fn, args);
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};
const semChave = (m: string) => m.replace(/\$aact_[A-Za-z0-9_]+/g, "[oculto]").slice(0, 300);

type Cursor = { passo: number; offset: number; conferidas: number };
type EstadoSync = { id: string; de: string; ate: string; filtro: string; cursor: Cursor; iniciado_por: string | null };
const CONFERIR_POR_DIA = 120;

const passadasDe = (e: EstadoSync): Record<string, string>[] =>
  e.filtro === "todas"
    ? [{}]
    : [
        { "dateCreated[ge]": e.de, "dateCreated[le]": e.ate },
        { "paymentDate[ge]": e.de, "paymentDate[le]": e.ate },
        { "dueDate[ge]": e.de },
        { status: "OVERDUE" },
        { status: "DUNNING_REQUESTED" },
      ];

/** Abre a sincronização do dia (ou devolve a que já está em andamento). Não chama o Asaas. */
export async function abrirSyncAsaas(p: { actor: string; de: string; ate: string; modo?: "diario" | "completo" }) {
  const db = await servico();
  return chamar<{ id: string; ja_aberta: boolean }>(db, "asaas_sync_abrir", {
    _account: CONTA_PRODUCAO, _actor: p.actor, _de: p.de, _ate: p.ate, _modo: p.modo ?? "diario" });
}

/**
 * Anda um pedaço da sincronização em andamento: poucas páginas da lista do Asaas, depois a conferência
 * uma a uma das abertas que a lista não trouxe (excluídas somem da lista) e, no fim, a conciliação oficial.
 * Cada página é gravada junto com a posição; se a chamada for cortada, a próxima continua do mesmo ponto.
 */
export async function avancarSyncAsaas(p: { maxPaginas?: number; orcamentoMs?: number } = {}) {
  const chave = process.env["ASAAS_PRODUCAO_LARDAN"];
  if (!chave) throw new Error("Chave do Asaas de produção não configurada.");
  const db = await servico();
  const inicio = Date.now();
  const est = await chamar<EstadoSync | null>(db, "asaas_sync_estado", { _account: CONTA_PRODUCAO });
  if (!est) return { ativa: false as const };
  const passadas = passadasDe(est);
  let c: Cursor = { passo: est.cursor?.passo ?? 0, offset: est.cursor?.offset ?? 0, conferidas: est.cursor?.conferidas ?? 0 };
  let paginas = 0, lidas = 0;
  const max = p.maxPaginas ?? 4, orcamento = p.orcamentoMs ?? 3500;
  try {
    while (paginas < max && Date.now() - inicio < orcamento) {
      const filtro = passadas[c.passo];
      if (filtro) {
        const qs = new URLSearchParams({ ...filtro, limit: "100", offset: String(c.offset) });
        const j = (await getAsaas(chave, `/payments?${qs}`)) as { data: Record<string, unknown>[]; hasMore: boolean };
        const fim = !j.hasMore || j.data.length === 0 || c.offset / 100 >= LIMITE_PAGINAS_POR_PASSADA;
        c = fim ? { ...c, passo: c.passo + 1, offset: 0 } : { ...c, offset: c.offset + j.data.length };
        await chamar(db, "asaas_sync_pagina", { _run: est.id, _rows: j.data, _cursor: c, _paginas: 1 });
        paginas++; lidas += j.data.length;
        continue;
      }
      if (c.conferidas < CONFERIR_POR_DIA) {
        const ids = await chamar<string[]>(db, "asaas_sync_conferir", { _run: est.id, _limite: Math.min(8, CONFERIR_POR_DIA - c.conferidas) });
        const atuais: Record<string, unknown>[] = [];
        for (const id of ids) {
          try { atuais.push(await getAsaas(chave, `/payments/${encodeURIComponent(id)}`)); } catch { /* fica para a próxima rodada */ }
        }
        c = { ...c, conferidas: ids.length ? c.conferidas + ids.length : CONFERIR_POR_DIA };
        await chamar(db, "asaas_sync_pagina", { _run: est.id, _rows: atuais, _cursor: c, _paginas: 0 });
        lidas += atuais.length;
        break; // um lote de conferência por chamada
      }
      const fim = await chamar<{ recebidas: number; inseridas: number; atualizadas: number }>(db, "asaas_sync_concluir", { _run: est.id, _erro: null });
      let conciliacao: unknown = null;
      if (est.iniciado_por) {
        const r = await db.rpc("asaas_conciliacao_automatica", { _actor: est.iniciado_por, _executar: true });
        conciliacao = r.error ? { erro: r.error.message } : r.data;
      }
      return { ativa: true as const, concluida: true as const, paginas, lidas, total: fim, conciliacao };
    }
    return { ativa: true as const, concluida: false as const, paginas, lidas, cursor: c };
  } catch (e) {
    // não fecha a execução: a próxima chamada tenta de novo do ponto gravado (a abertura seguinte encerra as paradas)
    return { ativa: true as const, concluida: false as const, paginas, lidas, erro: semChave((e as Error).message) };
  }
}

/**
 * O que ainda falta para a cobrança aparecer na ficha da pessoa: a cliente do Asaas que não está no espelho
 * (sem ela não se sabe de quem é a cobrança) e a cobrança de avisos que ficaram presos. Só leitura no Asaas.
 */
export async function resolverFaltasEspelho(p: { actor: string; limite?: number }) {
  const chave = process.env["ASAAS_PRODUCAO_LARDAN"];
  if (!chave) throw new Error("Chave do Asaas de produção não configurada.");
  const db = await servico();
  const f = await chamar<{ clientes: string[]; cobrancas: string[]; ligar: boolean; herdaram_pessoa: number }>(
    db, "asaas_espelho_faltas", { _account: CONTA_PRODUCAO, _limite: p.limite ?? 4 });
  let clientes = 0, cobrancas = 0;
  for (const id of f.clientes) {
    if (await trazerClienteAsaas(chave, db, id)) clientes++;
  }
  const atuais: Record<string, unknown>[] = [];
  for (const id of f.cobrancas) {
    try { atuais.push(await getAsaas(chave, `/payments/${encodeURIComponent(id)}`)); } catch { /* próxima rodada */ }
  }
  if (atuais.length) {
    await chamar(db, "asaas_espelho_upsert", { _account_id: CONTA_PRODUCAO, _rows: atuais });
    cobrancas = atuais.length;
  }
  let ligadas: unknown = null;
  if (clientes > 0 || f.ligar) {
    const r = await db.rpc("asaas_clientes_cadastrar", { _actor: p.actor });
    ligadas = r.error ? { erro: r.error.message } : r.data;
  }
  return { clientes, cobrancas, herdaram_pessoa: f.herdaram_pessoa, ligadas };
}

/** Lê uma cliente no Asaas e guarda no espelho (nome, documento e e-mail), para achar a pessoa pelo CPF. */
export async function trazerClienteAsaas(chave: string, db: Servico, id: string): Promise<boolean> {
  if (!/^cus_[A-Za-z0-9]{4,40}$/.test(id)) return false;
  let c: Record<string, unknown>;
  try { c = await getAsaas(chave, `/customers/${encodeURIComponent(id)}`); } catch { return false; }
  const { error } = await db.from("asaas_customers").upsert({
    account_id: CONTA_PRODUCAO, external_id: id, name: c["name"] ?? null, doc: c["cpfCnpj"] ?? null, email: c["email"] ?? null, raw: c,
  }, { onConflict: "account_id,external_id", ignoreDuplicates: true });
  return !error;
}

/** Webhook: a cobrança acabou de entrar e a cliente dela ainda não está no espelho. */
export async function garantirClienteDaCobranca(customerExternalId: string): Promise<boolean> {
  const chave = process.env["ASAAS_PRODUCAO_LARDAN"];
  if (!chave) return false;
  return trazerClienteAsaas(chave, await servico(), customerExternalId);
}
