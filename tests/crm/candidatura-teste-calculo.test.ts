import { describe, expect, test } from "bun:test";
import { calcular, perfilDisc, semaforo } from "@/lib/candidatura-teste/calculo";
import { PADRAO } from "@/lib/candidatura-teste/padrao";
import { DISC, type RespostaDisc, type Respostas } from "@/lib/candidatura-teste/perguntas";

// Exemplo do documento do Daniel (30/09/2026)
const respostas: Respostas = {
  contatos_semana: "mais100", publico_feminino: "quase_todas", onde_pretende_vender: ["trabalho", "igreja"],
  experiencia_venda: "nunca", contatos_whatsapp: "101a200", horas_semana: "7a15",
  o1: "anota", o2: "amiga", o3: "em_dia", o4: "devolvo", o5: "conta_anoto", restricao_declarada: "naosei",
  frases: { l1: 4, l2: 4, l3: 2, l4: 4, l5: 3, l6: 3, l7: 3, l8: 3 },
};
const disc: RespostaDisc[] = [
  ...Array.from({ length: 5 }, () => ({ mais: "C", menos: "D" }) as RespostaDisc),
  { mais: "C", menos: "I" },
  ...Array.from({ length: 4 }, () => ({ mais: "S", menos: "I" }) as RespostaDisc),
  ...Array.from({ length: 5 }, () => [{ mais: "S", menos: "C" }, { mais: "C", menos: "S" }] as RespostaDisc[]).flat(),
];

describe("teste de candidatura — exemplo do documento", () => {
  const r = calcular(respostas, disc, PADRAO);
  test("DISC bruto D −5, I −5, S +4, C +6", () => expect(r.disc).toEqual({ D: -5, I: -5, S: 4, C: 6 }));
  test("Rede 65 (alta)", () => { expect(r.rp).toBe(65); expect(r.rp_faixa).toBe("alta"); });
  test("Disciplina 75, Iniciativa 50", () => { expect(r.disciplina).toBe(75); expect(r.iniciativa).toBe(50); });
  test("Aptidão 41 (baixa)", () => { expect(r.av).toBe(41); expect(r.av_faixa).toBe("baixa"); });
  test("Organização 78 e IOA 77 (risco baixo)", () => { expect(r.o_soma).toBe(78); expect(r.ioa).toBe(77); expect(r.risco_acerto).toBe("baixo"); });
  test("Semáforo verde pela rede alta", () => { expect(r.semaforo_base).toBe("verde"); expect(r.semaforo_final).toBe("verde"); });
  test("IPL 55,4 e critério Público = 2", () => { expect(r.ipl).toBe(55.4); expect(r.publico_sugerido).toBe(2); });
});

describe("regras", () => {
  test("ajuste +15 da analista soma na rede, máximo 100", () => {
    expect(calcular(respostas, disc, PADRAO, { ajuste: true }).rp).toBe(80);
  });
  test("risco alto rebaixa verde para amarelo", () => {
    const r = calcular({ ...respostas, o2: "quando_puder", o3: "varias" }, disc, PADRAO);
    expect(r.risco_acerto).toBe("alto");
    expect(r.semaforo_base).toBe("verde");
    expect(r.semaforo_final).toBe("amarelo");
    expect(r.alertas).toContain("critico_o2");
  });
  test("semáforo: rede baixa e aptidão média = vermelho; rede média e aptidão alta = verde", () => {
    expect(semaforo("baixa", "media")).toBe("vermelho");
    expect(semaforo("media", "alta")).toBe("verde");
    expect(semaforo("baixa", "alta")).toBe("amarelo");
  });
  test("perfil: empate desempata na ordem I, S, D, C; secundário só se > 0", () => {
    expect(perfilDisc({ D: 3, I: 3, S: -6, C: 0 }).perfil).toBe("I+D");
    expect(perfilDisc({ D: -2, I: 4, S: -1, C: -1 }).perfil).toBe("I");
  });
  test("resposta rápida demais (< 120 s) gera alerta", () => {
    const r = calcular(respostas, disc, PADRAO, { discInicio: "2026-11-11T10:00:00Z", discFim: "2026-11-11T10:01:30Z" });
    expect(r.alertas).toContain("disc_rapido");
  });
});

// DISC curto (01/12/2026): 8 grupos, 16 marcações. Os resultados de 20 grupos continuam como estavam.
describe("DISC curto de 8 grupos", () => {
  const curto: RespostaDisc[] = [
    ...Array.from({ length: 5 }, () => ({ mais: "I", menos: "C" }) as RespostaDisc),
    ...Array.from({ length: 3 }, () => ({ mais: "S", menos: "D" }) as RespostaDisc),
  ];
  const r = calcular(respostas, curto, PADRAO);
  test("resultado antigo de 8 grupos continua na escala de 8", () => expect(curto.length).toBe(8));
  test("guarda a contagem real das 16 marcações", () => expect(r.disc).toEqual({ D: -3, I: 5, S: 3, C: -5 }));
  test("percentual na mesma escala do teste de 20 grupos", () => expect(r.disc_pct).toEqual({ D: 31.25, I: 81.25, S: 68.75, C: 18.75 }));
  test("perfil principal e secundário", () => { expect(r.disc_principal).toBe("I"); expect(r.disc_perfil).toBe("I+S"); });
  test("8 respostas completas não geram alerta de grupo sem resposta", () => expect(r.alertas).not.toContain("disc_incompleto"));
  test("faltando um dos 8 grupos gera o alerta", () => {
    expect(calcular(respostas, [...curto.slice(0, 7), null], PADRAO).alertas).toContain("disc_incompleto");
  });
  test("preenchimento rápido: limite proporcional de 48 s", () => {
    const em = (s: number) => calcular(respostas, curto, PADRAO, { discInicio: "2026-12-01T10:00:00Z", discFim: new Date(Date.parse("2026-12-01T10:00:00Z") + s * 1000).toISOString() }).alertas;
    expect(PADRAO.alertas.disc_rapido_s * 8 / 20).toBe(48);
    expect(em(47)).toContain("disc_rapido");
    expect(em(48)).not.toContain("disc_rapido");
    expect(em(90)).not.toContain("disc_rapido");
  });
  test("teste antigo de 20 grupos segue com o limite de 120 s e o mesmo resultado", () => {
    const antigo = calcular(respostas, disc, PADRAO, { discInicio: "2026-11-11T10:00:00Z", discFim: "2026-11-11T10:01:30Z" });
    expect(antigo.alertas).toContain("disc_rapido");
    expect(antigo.disc).toEqual({ D: -5, I: -5, S: 4, C: 6 });
    expect(antigo.av).toBe(41); expect(antigo.ipl).toBe(55.4);
    expect(calcular(respostas, disc, PADRAO, { discInicio: "2026-11-11T10:00:00Z", discFim: "2026-11-11T10:02:00Z" }).alertas).not.toContain("disc_rapido");
  });
});

// 0511 (Diego, 10/12/2026): DISC de 4 telas. Resultados de 8 e de 20 grupos continuam como estavam.
describe("DISC de 4 grupos", () => {
  const quatro: RespostaDisc[] = [
    { mais: "I", menos: "C" }, { mais: "I", menos: "C" }, { mais: "S", menos: "D" }, { mais: "I", menos: "D" },
  ];
  const r = calcular(respostas, quatro, PADRAO);
  test("o instrumento tem 4 grupos", () => expect(DISC.length).toBe(4));
  test("guarda a contagem real das 8 marcações", () => expect(r.disc).toEqual({ D: -2, I: 3, S: 1, C: -2 }));
  test("percentual na mesma escala do teste de 20 grupos", () => expect(r.disc_pct).toEqual({ D: 25, I: 87.5, S: 62.5, C: 25 }));
  test("perfil principal e secundário", () => { expect(r.disc_principal).toBe("I"); expect(r.disc_perfil).toBe("I+S"); });
  test("4 respostas completas não geram alerta de grupo sem resposta", () => expect(r.alertas).not.toContain("disc_incompleto"));
  test("faltando um dos 4 grupos gera o alerta", () => {
    expect(calcular(respostas, [...quatro.slice(0, 3), null], PADRAO).alertas).toContain("disc_incompleto");
  });
  test("preenchimento rápido: limite proporcional de 24 s", () => {
    const em = (s: number) => calcular(respostas, quatro, PADRAO, { discInicio: "2026-12-10T10:00:00Z", discFim: new Date(Date.parse("2026-12-10T10:00:00Z") + s * 1000).toISOString() }).alertas;
    expect(em(23)).toContain("disc_rapido");
    expect(em(24)).not.toContain("disc_rapido");
  });
});
