/** 0486 — arquivo privado de extrato só dentro da conta escolhida e com permissão atual. */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const hash = (s: string) => `${s}${"0".repeat(64)}`.slice(0, 64);
let master: Conta;
let semPermissao: Conta;
let conta = "";

beforeAll(async () => {
  master = await criarConta({ nome: `seg0486-master-${marca}`, papeis: ["master"], comParty: true });
  semPermissao = await criarConta({ nome: `seg0486-sem-${marca}`, papeis: [], comParty: false });
  conta = ((await adm.unsafe("insert into public.financial_accounts(nome,kind) values ($1,'provedor') returning id", [`ISO 0486 ${marca}`])) as { id: string }[])[0]!.id;
});

const registrar = (ator: Conta, storagePath: string, sha: string) => rpc<{ file_id: string }>(ator, "fin_statement_file_register", {
  _payload: {
    financial_account_id: conta,
    storage_path: storagePath,
    original_name: "extrato.csv",
    format: "csv",
    size_bytes: 100,
    sha256: sha,
  },
});

describe("0486: arquivo do extrato", () => {
  test("quem não tem permissão não registra arquivo", async () => {
    const r = await registrar(semPermissao, `${conta}/negado.csv`, hash(`a${marca}`));
    expect(r.erro).toContain("Sem permissão");
  });

  test("caminho de outra conta é recusado antes de registrar linhas", async () => {
    const outra = crypto.randomUUID();
    const r = await registrar(master, `${outra}/extrato.csv`, hash(`b${marca}`));
    expect(r.erro).toContain("Arquivo fora da conta selecionada");
  });

  test("caminho da própria conta segue pelo registro oficial", async () => {
    const r = await registrar(master, `${conta}/extrato.csv`, hash(`c${marca}`));
    expect(r.erro).toBeNull();
    expect(r.dados.file_id).toBeTruthy();
  });
});
