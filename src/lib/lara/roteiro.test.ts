// 0402 — roteiro da Lara: como ela entende a resposta e qual o próximo passo (sem banco e sem rede).
import { describe, expect, it } from "vitest";
import { decidir, juntar, ler, lerCpf, lerNascimento, type Contexto } from "./roteiro";
import { BOTAO, MODELOS, TEXTO } from "./textos";

const ctx = (o: Partial<Contexto> = {}): Contexto => ({ estado: "msg1", humano: false, optOut: false, nome: "Maria", testeConcluido: false, soMidia: false, ...o });

describe("ler a resposta", () => {
  it("botões do modelo valem exatamente", () => {
    expect(ler(BOTAO.sim).intencao).toBe("sim");
    expect(ler(BOTAO.pensar).intencao).toBe("pensar");
    expect(ler(BOTAO.nao).intencao).toBe("nao");
    expect(ler(BOTAO.combinado).intencao).toBe("sim");
    expect(ler(BOTAO.revisao).revisao).toBe(true);
  });
  it("sim, não e pensar escritos do jeito dela", () => {
    for (const t of ["Sim", "siiim!", "Claro que sim", "tenho interesse sim", "Quero sim 😍", "ok", "Combinado", "quero"]) expect(ler(t).intencao).toBe("sim");
    for (const t of ["Não", "nao tenho interesse", "Não quero, obrigada", "desisti"]) expect(ler(t).intencao).toBe("nao");
    for (const t of ["vou pensar", "Não sei ainda", "agora não", "depois te falo"]) expect(ler(t).intencao).toBe("pensar");
  });
  it("'tenho uma dúvida' não vira sim", () => {
    const l = ler("tenho uma dúvida, quanto eu ganho?");
    expect(l.intencao).toBeNull();
    expect(l.duvida).toBe(true);
  });
  it("como conheceu", () => {
    expect(ler("Sim! Conheci pelo Instagram").comoConheceu).toBe("instagram");
    expect(ler("minha amiga me indicou").comoConheceu).toBe("indicacao");
    expect(ler("vi no google").comoConheceu).toBe("google");
    expect(ler("Sim! Conheci pelo Instagram").intencao).toBe("sim");
  });
  it("robô, pessoa, sair, revisão", () => {
    expect(ler("você é robô?").robo).toBe(true);
    expect(ler("isso é um bot?").robo).toBe(true);
    expect(ler("quero falar com uma pessoa").humano).toBe(true);
    expect(ler("pare de me mandar mensagem").sair).toBe(true);
    expect(ler("SAIR").sair).toBe(true);
    expect(ler("quero que revisem minha candidatura").revisao).toBe(true);
  });
  it("a IA só completa o que a regra não entendeu", () => {
    const nada = ler("hmm então né");
    expect(nada.entendeu).toBe(false);
    expect(juntar(nada, { intencao: "sim" }).intencao).toBe("sim");
    expect(juntar(ler("não"), { intencao: "sim" }).intencao).toBe("nao");
  });
});

describe("próximo passo", () => {
  it("mensagem 1 → sim → mensagem 2 com botões; guarda como conheceu", () => {
    const p = decidir(ctx(), ler("Sim! Vi no Instagram"));
    expect(p.estado).toBe("msg2");
    expect(p.enviar[0]).toMatchObject({ tipo: "botoes" });
    expect(p.comoConheceu).toBe("instagram");
  });
  it("mensagem 2 → combinado → link do teste e lembrete em 48 h; se já fez o teste, não manda link", () => {
    expect(decidir(ctx({ estado: "msg2" }), ler(BOTAO.combinado))).toMatchObject({ estado: "teste", proximaEmHoras: 48, enviar: [{ tipo: "link_teste", modelo: "msg3" }] });
    expect(decidir(ctx({ estado: "msg2", testeConcluido: true }), ler("sim")).estado).toBe("teste_feito");
  });
  it("não ou preciso pensar: agradece, não manda o teste; porta aberta depois", () => {
    expect(decidir(ctx(), ler(BOTAO.nao)).estado).toBe("desistiu");
    expect(decidir(ctx({ estado: "msg2" }), ler("vou pensar")).estado).toBe("pensando");
    expect(decidir(ctx({ estado: "pensando" }), ler("pensei, quero sim")).estado).toBe("msg2");
  });
  it("dúvida livre vai para uma pessoa (uma mensagem só) e a Lara para", () => {
    const p = decidir(ctx({ estado: "msg2" }), ler("quanto tempo demora pra maleta chegar?"));
    expect(p.humano).toBeTruthy();
    expect(p.enviar).toHaveLength(1);
    expect(decidir(ctx({ humano: true }), ler("oi?")).enviar).toEqual([]);
  });
  it("robô: diz a verdade e não muda o passo", () => {
    const p = decidir(ctx({ estado: "msg2" }), ler("vc é uma IA?"));
    expect(p.estado).toBeUndefined();
    expect((p.enviar[0] as { texto: string }).texto).toContain("assistente de IA");
  });
  it("sair: para tudo, nem a equipe manda depois", () => {
    expect(decidir(ctx(), ler("parar"))).toMatchObject({ optOut: true });
    expect(decidir(ctx({ optOut: true }), ler("sim")).enviar).toEqual([]);
  });
  it("durante o teste: pede o link de novo; dúvida vai para pessoa", () => {
    expect(decidir(ctx({ estado: "lembrete" }), ler("me manda o link de novo")).enviar[0]).toMatchObject({ tipo: "link_teste", modelo: "link_de_novo" });
    expect(decidir(ctx({ estado: "teste" }), ler("Oi Lara\nPode me enviar o link com as perguntas de novo por favor")).enviar[0]).toMatchObject({ tipo: "link_teste", modelo: "link_de_novo" });
    expect(decidir(ctx({ estado: "teste" }), ler("como faço a parte 3?")).humano).toBeTruthy();
  });
  it("recusada: pedir revisão registra; áudio pede texto", () => {
    expect(decidir(ctx({ estado: "recusada" }), ler(BOTAO.revisao)).revisao).toBe(true);
    expect(decidir(ctx({ soMidia: true }), ler("")).enviar[0]).toMatchObject({ tipo: "texto" });
  });
});

describe("modelos da Meta", () => {
  it("nenhuma variável no começo ou no fim; botões até 20 letras; nada de promessa de renda", () => {
    for (const m of MODELOS) {
      expect(m.corpo.trim().startsWith("{{")).toBe(false);
      expect(/\{\{\d\}\}[.!?]?$/.test(m.corpo.trim())).toBe(false);
      expect((m.corpo.match(/\{\{\d\}\}/g) ?? []).length).toBe(m.exemplo.length);
      for (const b of m.botoes) expect(b.texto.length).toBeLessThanOrEqual(20);
      expect(m.corpo).not.toMatch(/garant|renda de|ganhe R\$/i);
    }
  });
});

// 0439 — a Lara pede o CPF de novo quando a consulta não localiza o do cadastro
describe("confirmação de CPF", () => {
  it("acha os 11 números soltos, com pontos e traço ou ditados em áudio", () => {
    expect(lerCpf("123.456.789-09")).toBe("12345678909");
    expect(lerCpf("meu cpf é 123 456 789 09, tá?")).toBe("12345678909");
    expect(lerCpf("1 2 3 4 5 6 7 8 9 0 9")).toBe("12345678909");
    expect(lerCpf("cpf 123.456.789-09 e meu zap 43 99999-0000")).toBe("12345678909");
  });
  it("tentativa com números a menos segue para o banco recusar; conversa sem números não é CPF", () => {
    expect(lerCpf("1234567890")).toBe("1234567890");
    expect(lerCpf("moro no número 120")).toBeNull();
    expect(lerCpf("oi, tudo bem?")).toBeNull();
    expect(lerCpf("")).toBeNull();
  });
  it("no passo do CPF, os números vão para conferência e a Lara não responde antes do banco", () => {
    const p = decidir(ctx({ estado: "cpf", cpf: "12345678909" }), ler("123.456.789-09"));
    expect(p).toEqual({ enviar: [], cpf: "12345678909" });
  });
  it("dúvida ou outra conversa no passo do CPF vai para uma pessoa; fora desse passo os números não mudam nada", () => {
    expect(decidir(ctx({ estado: "cpf", cpf: null }), ler("por que precisa do meu cpf?")).humano).toBe("Dúvida na confirmação do CPF");
    expect(decidir(ctx({ estado: "cpf", cpf: null }), ler("depois eu vejo isso")).humano).toBe("Mensagem na confirmação do CPF");
    expect(decidir(ctx({ estado: "msg1", cpf: null }), ler("123.456.789-09")).cpf).toBeUndefined();
  });
  it("pedir para sair continua valendo no passo do CPF; áudio que não deu para ouvir pede texto", () => {
    expect(decidir(ctx({ estado: "cpf", cpf: null }), ler("para de me mandar mensagem")).optOut).toBe(true);
    expect(decidir(ctx({ estado: "cpf", soMidia: true }), ler("")).enviar[0]).toEqual({ tipo: "texto", texto: TEXTO.midia() });
  });
  it("o pedido fala dos 11 números e não promete resultado", () => {
    expect(TEXTO.cpfPedir("Ana")).toContain("11 números do seu CPF");
    expect(TEXTO.cpfCorrigido("Ana")).not.toMatch(/aprovad/i);
    expect(MODELOS.some((m) => m.nome === "lara_cpf_confirmar" && m.categoria === "UTILITY")).toBe(true);
  });
});

// 0441 — a Lara pede a data de nascimento a quem se candidatou antes de o campo ser obrigatório
describe("data de nascimento pelo WhatsApp", () => {
  const hoje = new Date("2026-12-01T12:00:00Z");
  it("entende a data com barra, traço, ponto, espaço, só números, ano curto e mês por extenso", () => {
    expect(lerNascimento("05/03/1990", hoje)).toBe("1990-03-05");
    expect(lerNascimento("nasci em 5-3-1990", hoje)).toBe("1990-03-05");
    expect(lerNascimento("05.03.1990", hoje)).toBe("1990-03-05");
    expect(lerNascimento("05 03 1990", hoje)).toBe("1990-03-05");
    expect(lerNascimento("05031990", hoje)).toBe("1990-03-05");
    expect(lerNascimento("5 de março de 1990", hoje)).toBe("1990-03-05");
    expect(lerNascimento("19 jan 89", hoje)).toBe("1989-01-19");
  });
  it("ano com 2 números: 90 é 1990 e 05 é 2005; nunca devolve criança", () => {
    expect(lerNascimento("05/03/90", hoje)).toBe("1990-03-05");
    expect(lerNascimento("29/08/05", hoje)).toBe("2005-08-29");
    expect(lerNascimento("01/01/20", hoje)).toBe("1920-01-01");
  });
  it("data que não existe ou números soltos pedem de novo; conversa sem data não é resposta", () => {
    expect(lerNascimento("31/02/1990", hoje)).toBe("invalida");
    expect(lerNascimento("15/13/1990", hoje)).toBe("invalida");
    expect(lerNascimento("09970275410", hoje)).toBe("invalida");
    expect(lerNascimento("tenho 30 anos", hoje)).toBeNull();
    expect(lerNascimento("por que precisa?", hoje)).toBeNull();
    expect(lerNascimento("", hoje)).toBeNull();
  });
  it("no passo da data, ela vai para conferência e a Lara não responde antes do banco", () => {
    expect(decidir(ctx({ estado: "nascimento", nascimento: "1990-03-05" }), ler("05/03/1990"))).toEqual({ enviar: [], nascimento: "1990-03-05" });
    expect(decidir(ctx({ estado: "nascimento", nascimento: "invalida" }), ler("31/02/1990")).nascimento).toBe("invalida");
  });
  it("dúvida ou outra conversa no passo da data vai para uma pessoa; fora desse passo a data não muda nada", () => {
    expect(decidir(ctx({ estado: "nascimento", nascimento: null }), ler("por que precisa disso?")).humano).toBe("Dúvida na confirmação da data de nascimento");
    expect(decidir(ctx({ estado: "nascimento", nascimento: null }), ler("depois eu vejo isso")).humano).toBe("Mensagem na confirmação da data de nascimento");
    expect(decidir(ctx({ estado: "teste_feito", nascimento: null }), ler("05/03/1990")).nascimento).toBeUndefined();
    expect(decidir(ctx({ estado: "nascimento", nascimento: null }), ler("para de me mandar mensagem")).optOut).toBe(true);
  });
  it("o pedido mostra o formato e não promete resultado", () => {
    expect(TEXTO.nascimentoPedir("Ana")).toContain("dia/mês/ano");
    expect(TEXTO.nascimentoRecebida("Ana")).not.toMatch(/aprovad/i);
    expect(MODELOS.some((m) => m.nome === "lara_nascimento_confirmar" && m.categoria === "UTILITY")).toBe(true);
  });
});

describe("0443: aceno, emoji e resposta automática não chamam uma pessoa", () => {
  it("ok, obrigada, combinado e emoji são acenos; pergunta nunca é aceno", () => {
    for (const t of ["Ok", "Obrigada!", "Combinado!", "ok obrigada", "Tá bom", "blz", "🙏", "👍", "❤️❤️", "Muito obrigada, boa noite"]) expect(ler(t).cortesia).toBe(true);
    for (const t of ["ok, mas quanto eu ganho?", "obrigada, qual o valor da maleta", "?", "Não quero, obrigada"]) expect(ler(t).cortesia).toBe(false);
    expect(ler("👍").intencao).toBe("sim");
    expect(ler("🙏").intencao).toBeNull();
  });
  it("resposta automática do WhatsApp dela é ignorada em qualquer passo", () => {
    const auto = "Olá! Agradecemos seu contato. No momento não podemos responder, retornaremos assim que possível.";
    expect(ler(auto).automatica).toBe(true);
    expect(ler("Olá, como posso ajudar?").automatica).toBe(true);
    for (const estado of ["msg1", "msg2", "teste", "teste_feito", "aprovada", "recusada", "cpf", "nascimento"] as const) {
      const p = decidir(ctx({ estado }), ler(auto));
      expect(p.enviar).toHaveLength(0);
      expect(p.humano).toBeUndefined();
    }
  });
  it("depois do teste: aceno não repete 'Recebemos o seu teste' nem escala; pergunta de verdade vai para uma pessoa", () => {
    for (const t of ["Ok", "Obrigada", "Combinado!", "🙏", "Sim"]) {
      const p = decidir(ctx({ estado: "teste_feito", testeConcluido: true }), ler(t));
      expect(p.enviar).toHaveLength(0);
      expect(p.humano).toBeUndefined();
    }
    expect(decidir(ctx({ estado: "teste_feito", testeConcluido: true }), ler("quando sai o resultado?")).humano).toBe("Mensagem depois do teste");
    // a mensagem sai uma vez, na passagem para "teste feito"
    const passagem = decidir(ctx({ estado: "teste", testeConcluido: true }), ler("terminei"));
    expect(passagem.enviar[0]).toMatchObject({ tipo: "texto", texto: TEXTO.analisando("Maria") });
    expect(passagem.estado).toBe("teste_feito");
  });
  it("aprovada, recusada, CPF e data de nascimento: aceno fica em silêncio, sem pessoa e sem pedido de revisão", () => {
    for (const estado of ["aprovada", "recusada", "cpf", "nascimento", "pensando", "expirada"] as const) {
      const p = decidir(ctx({ estado }), ler("Ok, obrigada"));
      expect(p.enviar).toHaveLength(0);
      expect(p.humano).toBeUndefined();
      expect(p.revisao).toBeUndefined();
    }
    expect(decidir(ctx({ estado: "aprovada" }), ler("quando chega minha maleta?")).humano).toBe("Aprovada mandou mensagem");
    expect(decidir(ctx({ estado: "recusada" }), ler(BOTAO.revisao)).revisao).toBe(true);
  });
  it("com o link do teste na mão, 'ok' não reenvia o link; pedir o link continua funcionando", () => {
    expect(decidir(ctx({ estado: "teste" }), ler("ok")).enviar).toHaveLength(0);
    expect(decidir(ctx({ estado: "teste" }), ler("pode mandar o link de novo")).enviar[0]).toMatchObject({ tipo: "link_teste" });
  });
  it("o roteiro de entrada não muda: 'ok' e 'Combinado!' seguem valendo como sim", () => {
    expect(decidir(ctx({ estado: "msg1" }), ler("ok")).estado).toBe("msg2");
    expect(decidir(ctx({ estado: "msg2" }), ler(BOTAO.combinado)).estado).toBe("teste");
    expect(decidir(ctx({ estado: "msg2" }), ler("👍")).estado).toBe("teste");
    // só agradecimento na pergunta do consignado: silêncio (a régua lembra em 24 h), sem chamar pessoa
    const p = decidir(ctx({ estado: "msg2" }), ler("obrigada"));
    expect(p.enviar).toHaveLength(0);
    expect(p.humano).toBeUndefined();
  });
  it("modelo de retomada da régua existe com os 3 botões do começo", () => {
    const m = MODELOS.find((x) => x.nome === "lara_retomar_conversa")!;
    expect(m.botoes.map((b) => b.texto)).toEqual([BOTAO.sim, BOTAO.pensar, BOTAO.nao]);
  });
});
