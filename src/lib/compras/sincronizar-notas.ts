/**
 * 0462 — Motor da sincronização de notas recebidas (sem rede nem banco: tudo entra por `deps`, para ser testável).
 * Regras herdadas do Pronttomob:
 *  - pagina pelo cursor `versao`, até 100 páginas por clique;
 *  - nota completa e ainda desconhecida: baixa o XML (até 60 por clique), confere e grava;
 *  - nota só em resumo: aparece como "aguardando XML" e recebe a ciência da operação (até 40 por clique);
 *  - repescagem por chave das que esperam XML (até 80 por clique);
 *  - um XML com defeito segura o cursor antes dele, para ser tentado de novo no próximo clique.
 * Nada de estoque ou financeiro acontece aqui: a nota só entra na lista para conferência.
 */
import type { DocFocus, TransporteRecebidas } from "./focus-recebidas.server";
import { cargaDaNota, ErroXmlNfe, lerXmlNfe, numeroSerieDaChave, sha256Hex } from "./nfe-xml";

export interface DepsSincronizacao {
  transporte: TransporteRecebidas;
  cnpj: string;
  ultVersao: number;
  /** null = sincronização automática (horário) */
  ator: string | null;
  /** 0466 — data de corte (AAAA-MM-DD): nota emitida antes dela não entra pela sincronização. */
  dataCorte?: string | null;
  gravar(carga: Record<string, unknown>): Promise<{ novo: boolean; completada: boolean }>;
  registrarManifestacao(m: { chave: string; tipo?: "ciencia" | "confirmacao"; status: "enviada" | "erro" | "fora_do_prazo"; protocolo: string | null; resposta: unknown; ator: string | null }): Promise<void>;
  aguardandoXml(): Promise<{ chave: string; manifestada: boolean }[]>;
  chavesCompletas(chaves: string[]): Promise<Set<string>>;
  limites?: { paginas?: number; xmls?: number; manifestos?: number; repescagem?: number };
}

export interface ResultadoSincronizacao {
  status: "sucesso" | "parcial" | "erro";
  mensagem: string;
  encontrados: number;
  importados: number;
  resumos: number;
  completadas: number;
  manifestadas: number;
  /** ciências que a SEFAZ recusou por passar dos 10 dias: o XML só vem pelo fornecedor */
  foraDoPrazo: number;
  ignoradas: number;
  /** 0466 — notas emitidas antes da data de corte, deixadas de fora */
  antigas: number;
  ultVersao: number;
  erros: string[];
}

export async function sincronizarNotasRecebidas(d: DepsSincronizacao): Promise<ResultadoSincronizacao> {
  const lim = { paginas: 100, xmls: 60, manifestos: 40, repescagem: 80, ...(d.limites ?? {}) };
  const cnpj = d.cnpj.replace(/\D/g, "");
  const r: ResultadoSincronizacao = { status: "sucesso", mensagem: "", encontrados: 0, importados: 0, resumos: 0, completadas: 0, manifestadas: 0, foraDoPrazo: 0, ignoradas: 0, antigas: 0, ultVersao: d.ultVersao, erros: [] };
  if (cnpj.length !== 14) throw new Error("CNPJ da Lardan não definido (Integrações > Nota fiscal > emissor).");

  // 1) lista paginada pelo cursor oficial
  const porChave = new Map<string, DocFocus>();
  let cursor = Math.max(0, d.ultVersao);
  let maior = cursor;
  for (let pagina = 0; pagina < lim.paginas; pagina += 1) {
    const { docs, maxVersao } = await d.transporte.listar(cnpj, cursor);
    if (!docs.length) break;
    for (const doc of docs) {
      maior = Math.max(maior, doc.versao);
      const ant = porChave.get(doc.chave);
      if (!ant || (doc.completa && !ant.completa) || doc.versao > ant.versao) porChave.set(doc.chave, doc);
    }
    const prox = Math.max(maxVersao, ...docs.map((x) => x.versao));
    if (docs.length < 100 || prox <= cursor) break;
    cursor = prox;
  }

  const corte = /^\d{4}-\d{2}-\d{2}$/.test(d.dataCorte ?? "") ? (d.dataCorte as string) : null;
  const antesDoCorte = (data: string | null | undefined) => corte !== null && !!data && data.slice(0, 10) < corte;

  const completas = porChave.size ? await d.chavesCompletas([...porChave.keys()]) : new Set<string>();
  let travaEm: number | null = null;
  let baixados = 0;
  const lidas = new Set<string>();

  const gravarXml = async (xml: string, doc: { chave: string; versao: number | null; manifestacao: string | null; situacao: string | null }) => {
    const nota = lerXmlNfe(xml);
    if (nota.chave !== doc.chave) throw new ErroXmlNfe("O XML baixado é de outra chave.");
    if (nota.validacao.tp_amb && nota.validacao.tp_amb !== "1") throw new ErroXmlNfe("XML de homologação (sem valor fiscal).");
    const dest = (nota.destinatario_cnpj ?? "").replace(/\D/g, "");
    if (dest && dest !== cnpj) return "outro_cnpj" as const;
    if (antesDoCorte(nota.data_emissao)) return "antiga" as const;
    const g = await d.gravar(cargaDaNota(nota, { xml, sha: await sha256Hex(xml), origem: "sefaz", nsu: doc.versao, manifestacao: doc.manifestacao, situacao: doc.situacao, ator: d.ator }));
    return g.novo ? ("nova" as const) : g.completada ? ("completada" as const) : ("ja_tinha" as const);
  };

  const ordenados = [...porChave.values()].sort((a, b) => a.versao - b.versao);
  for (const doc of ordenados) {
    if (completas.has(doc.chave)) {
      // já está completa no banco: só atualiza situação (cancelada etc.) sem baixar de novo
      if (doc.situacao) await d.gravar({ chave: doc.chave, nsu: doc.versao, situacao: normalizarSituacao(doc.situacao), manifestacao: doc.manifestacao, ator: d.ator });
      continue;
    }
    // 0466 — anterior à data de corte: não grava, não manda ciência, não baixa XML
    if (antesDoCorte(doc.data_emissao)) { r.antigas += 1; continue; }
    if (doc.completa && baixados < lim.xmls) {
      baixados += 1;
      const xml = await d.transporte.baixarXml(cnpj, doc.chave);
      if (xml) {
        try {
          const res = await gravarXml(xml, { chave: doc.chave, versao: doc.versao, manifestacao: doc.manifestacao, situacao: normalizarSituacao(doc.situacao) });
          lidas.add(doc.chave);
          if (res === "outro_cnpj") { r.ignoradas += 1; continue; }
          if (res === "antiga") { r.antigas += 1; continue; }
          r.encontrados += 1;
          if (res === "nova") r.importados += 1; else if (res === "completada") r.completadas += 1;
          continue;
        } catch (e) {
          r.status = "parcial";
          r.erros.push(`Nota ${doc.chave}: ${e instanceof Error ? e.message : "XML ilegível"}`);
          if (travaEm === null || doc.versao < travaEm) travaEm = doc.versao;
          continue;
        }
      }
    }
    // 3) resumo: a nota existe e precisa aparecer, aguardando o XML completo
    const { numero, serie } = numeroSerieDaChave(doc.chave);
    try {
      const g = await d.gravar({
        chave: doc.chave, nsu: doc.versao, origem: "sefaz", emitente_cnpj: doc.emitente_cnpj, emitente_nome: doc.emitente_nome,
        destinatario_cnpj: cnpj, numero, serie, data_emissao: doc.data_emissao, valor_total: doc.valor_total,
        situacao: normalizarSituacao(doc.situacao), manifestacao: doc.manifestacao, completa: false, ator: d.ator,
      });
      if (g.novo) { r.resumos += 1; r.encontrados += 1; }
    } catch (e) {
      r.status = "parcial";
      r.erros.push(`Resumo ${doc.chave}: ${e instanceof Error ? e.message : "falha"}`);
      continue;
    }
    if (!doc.manifestacao && normalizarSituacao(doc.situacao) === "autorizada" && r.manifestadas < lim.manifestos) {
      const m = await d.transporte.manifestarCiencia(cnpj, doc.chave);
      await d.registrarManifestacao({ chave: doc.chave, status: m.ok ? "enviada" : m.foraDoPrazo ? "fora_do_prazo" : "erro", protocolo: protocoloDe(m.mensagem), resposta: m, ator: d.ator });
      if (m.ok) r.manifestadas += 1; else if (m.foraDoPrazo) r.foraDoPrazo += 1; else r.erros.push(`Ciência ${doc.chave}: ${m.mensagem}`);
    }
  }

  // 4) repescagem por chave das que seguem aguardando o XML completo
  const pendentes = (await d.aguardandoXml()).filter((p) => !lidas.has(p.chave)).slice(0, lim.repescagem);
  for (const p of pendentes) {
    let c = await d.transporte.consultar(cnpj, p.chave);
    if (c && !c.completa && !c.manifestacao && !p.manifestada && normalizarSituacao(c.situacao) === "autorizada" && r.manifestadas < lim.manifestos) {
      const m = await d.transporte.manifestarCiencia(cnpj, p.chave);
      await d.registrarManifestacao({ chave: p.chave, status: m.ok ? "enviada" : m.foraDoPrazo ? "fora_do_prazo" : "erro", protocolo: protocoloDe(m.mensagem), resposta: m, ator: d.ator });
      if (m.ok) { r.manifestadas += 1; c = await d.transporte.consultar(cnpj, p.chave); } else if (m.foraDoPrazo) r.foraDoPrazo += 1;
    }
    if (c?.situacao && normalizarSituacao(c.situacao) !== "autorizada") {
      await d.gravar({ chave: p.chave, situacao: normalizarSituacao(c.situacao), ator: d.ator });
      continue;
    }
    if (baixados >= lim.xmls) continue;
    const xml = await d.transporte.baixarXml(cnpj, p.chave);
    if (!xml) continue;
    baixados += 1;
    try {
      const res = await gravarXml(xml, { chave: p.chave, versao: null, manifestacao: c?.manifestacao ?? null, situacao: "autorizada" });
      if (res === "completada" || res === "nova") r.completadas += 1;
      else if (res === "antiga") r.antigas += 1;
    } catch (e) {
      r.status = "parcial";
      r.erros.push(`Repescagem ${p.chave}: ${e instanceof Error ? e.message : "XML ilegível"}`);
    }
  }

  r.ultVersao = travaEm !== null ? Math.max(d.ultVersao, travaEm - 1) : Math.max(d.ultVersao, maior);
  const partes: string[] = [];
  if (r.importados) partes.push(`${r.importados} nota(s) nova(s) com XML`);
  if (r.completadas) partes.push(`${r.completadas} XML(s) completado(s)`);
  if (r.resumos) partes.push(`${r.resumos} aguardando o XML completo`);
  if (r.manifestadas) partes.push(`${r.manifestadas} ciência(s) enviada(s) à SEFAZ`);
  if (r.ignoradas) partes.push(`${r.ignoradas} destinada(s) a outro CNPJ, ignorada(s)`);
  if (r.antigas && corte) partes.push(`${r.antigas} anterior(es) a ${corte.slice(8, 10)}/${corte.slice(5, 7)}/${corte.slice(0, 4)}, fora da lista`);
  r.mensagem = partes.length ? `${partes.join(" · ")}.` : "Nenhuma nota nova.";
  if (r.manifestadas) r.mensagem += " O XML completo costuma chegar alguns minutos depois da ciência: sincronize de novo.";
  if (r.foraDoPrazo) r.mensagem += ` ${r.foraDoPrazo} nota(s) com mais de 10 dias: a SEFAZ não aceita mais a ciência — abra a nota e use "Confirmar recebimento e buscar XML", ou peça o XML ao fornecedor e use Enviar XML.`;
  if (travaEm !== null) r.mensagem += " Uma nota com XML defeituoso será tentada de novo no próximo clique.";
  return r;
}

export interface ResultadoConfirmacao { confirmada: boolean; xml: boolean; mensagem: string }

/**
 * Nota que passou dos 10 dias da ciência: a pessoa confirma que a mercadoria chegou (confirmação da operação, aceita
 * pela SEFAZ até 180 dias) e isso também libera o XML completo. Só por clique de quem recebeu — nunca automático.
 */
export async function confirmarRecebimentoNota(d: Pick<DepsSincronizacao, "transporte" | "cnpj" | "ator" | "gravar" | "registrarManifestacao"> & { chave: string; tentativas?: number; esperar?: (ms: number) => Promise<void> }): Promise<ResultadoConfirmacao> {
  const cnpj = d.cnpj.replace(/\D/g, "");
  if (cnpj.length !== 14) throw new Error("CNPJ da Lardan não definido (Integrações > Nota fiscal > emissor).");
  const m = await d.transporte.confirmarOperacao(cnpj, d.chave);
  await d.registrarManifestacao({ chave: d.chave, tipo: "confirmacao", status: m.ok ? "enviada" : m.foraDoPrazo ? "fora_do_prazo" : "erro", protocolo: protocoloDe(m.mensagem), resposta: m, ator: d.ator });
  if (!m.ok) {
    return { confirmada: false, xml: false, mensagem: m.foraDoPrazo
      ? "A SEFAZ também não aceita mais a confirmação desta nota (passou de 180 dias). Agora só com o arquivo do fornecedor, em Enviar XML."
      : `A SEFAZ não registrou a confirmação: ${m.mensagem.slice(0, 200)}` };
  }
  const espera = d.esperar ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  const vezes = Math.max(1, d.tentativas ?? 3);
  for (let i = 0; i < vezes; i += 1) {
    if (i) await espera(4000);
    const xml = await d.transporte.baixarXml(cnpj, d.chave);
    if (!xml) continue;
    const nota = lerXmlNfe(xml);
    if (nota.chave !== d.chave) throw new ErroXmlNfe("O XML baixado é de outra chave.");
    await d.gravar(cargaDaNota(nota, { xml, sha: await sha256Hex(xml), origem: "sefaz", nsu: null, manifestacao: "confirmacao", situacao: "autorizada", ator: d.ator }));
    return { confirmada: true, xml: true, mensagem: `Recebimento confirmado na SEFAZ e XML completo baixado: ${nota.itens.length} item(ns).` };
  }
  return { confirmada: true, xml: false, mensagem: "Recebimento confirmado na SEFAZ. O XML completo costuma ser liberado em alguns minutos: clique em Sincronizar daqui a pouco." };
}

export function normalizarSituacao(s: string | null | undefined): string {
  const t = (s ?? "").toLowerCase();
  if (t.includes("cancel")) return "cancelada";
  if (t.includes("denega")) return "denegada";
  return "autorizada";
}
const protocoloDe = (msg: string) => /"(?:protocolo|numero_protocolo|nProt)"\s*:\s*"?(\d{10,20})/i.exec(msg)?.[1] ?? null;
