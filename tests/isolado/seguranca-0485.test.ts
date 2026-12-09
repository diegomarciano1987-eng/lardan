/** 0485 — convites, segundo fator, identificadores de login e destinos de push. Banco isolado, dados sintéticos. */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, escritaDireta, rpc, type Conta } from "./base";

const marca = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const hash = () => (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "").slice(0, 64);
let master: Conta;
let volumeMaster: Conta;
const pessoas: string[] = [];

async function mfaComo(conta: Conta, aal: "aal1" | "aal2") {
  const cx = await adm.reserve();
  try {
    await cx.unsafe("set role authenticated");
    await cx.unsafe("select set_config('lardan.test_uid',$1,false), set_config('request.jwt.claims',$2,false)", [conta.uid, JSON.stringify({ sub: conta.uid, aal })]);
    const linhas = await cx.unsafe("select * from public.access_mfa_situacao()");
    return { ok: true, linhas, erro: null as string | null };
  } catch (e) {
    return { ok: false, linhas: [], erro: (e as Error).message };
  } finally {
    try {
      await cx.unsafe("reset role");
      await cx.unsafe("select set_config('lardan.test_uid','',false), set_config('request.jwt.claims','',false)");
    } catch { /* conexão já encerrada */ }
    cx.release();
  }
}

async function novaPessoa(sufixo: string) {
  const [p] = await adm.unsafe("insert into public.parties(kind,display_name,status) values ('pessoa',$1,'ativo') returning id", [`ISO 0485 ${marca} ${sufixo}`]) as { id: string }[];
  await adm.unsafe("insert into public.party_roles(party_id,role,status) values ($1,'consultora','ativo')", [p!.id]);
  pessoas.push(p!.id);
  return p!.id;
}

async function convidar(party: string, email: string, ator: Conta = master) {
  await adm.unsafe("insert into public.contact_points(party_id,kind,value) values ($1,'email',$2) on conflict do nothing", [party, email]);
  return rpc<{ ok: boolean; id?: string; email?: string }>(ator, "access_invite_create", {
    _party: party, _email: email, _roles: ["consultora"], _token_hash: hash(),
  });
}

beforeAll(async () => {
  // O Postgres da bancada não tem a extensão de autenticação completa; a tabela mínima reproduz a leitura.
  await adm.unsafe("create table if not exists auth.mfa_factors(user_id uuid, status text)");
  master = await criarConta({ nome: `seg0485-master-${marca}`, papeis: ["master"], comParty: true });
  volumeMaster = await criarConta({ nome: `seg0485-volume-${marca}`, papeis: ["master"], comParty: true });
});

describe("0485: segundo fator vale fora da tela", () => {
  test("aal1 não lê os autenticadores dos colegas; aal2 lê", async () => {
    expect((await mfaComo(master, "aal1")).erro).toContain("Entre com seu autenticador");
    const aal2 = await mfaComo(master, "aal2");
    expect(aal2.erro).toBeNull();
    expect(aal2.linhas.length).toBeGreaterThan(0);
  });

  test("aal1 também não liga nem desliga a exigência", async () => {
    const cx = await adm.reserve();
    try {
      await cx.unsafe("set role authenticated");
      await cx.unsafe("select set_config('lardan.test_uid',$1,false), set_config('request.jwt.claims',$2,false)", [master.uid, JSON.stringify({ sub: master.uid, aal: "aal1" })]);
      let erro = "";
      try { await cx.unsafe("select public.access_mfa_exigir(false)"); } catch (e) { erro = (e as Error).message; }
      expect(erro).toContain("Entre com o autenticador");
    } finally {
      await cx.unsafe("reset role");
      await cx.unsafe("select set_config('lardan.test_uid','',false), set_config('request.jwt.claims','',false)");
      cx.release();
    }
  });
});

describe("0485: convites com limites e destinatário gravado", () => {
  test("o mesmo endereço recebe no máximo 3 convites novos por dia", async () => {
    const email = `mesma-pessoa-${marca}@teste.dev`;
    for (let i = 0; i < 3; i++) {
      const r = await convidar(await novaPessoa(`destinatario-${i}`), email);
      expect(r.erro).toBeNull();
      expect(r.dados.email).toBe(email);
    }
    const quarto = await convidar(await novaPessoa("destinatario-4"), email);
    expect(quarto.erro).toContain("Limite de convites atingido");
  });

  test("cada pessoa autorizada cria no máximo 40 convites novos por dia", async () => {
    for (let i = 0; i < 40; i++) {
      const r = await convidar(await novaPessoa(`volume-${i}`), `volume-${marca}-${i}@teste.dev`, volumeMaster);
      expect(r.erro).toBeNull();
    }
    const extra = await convidar(await novaPessoa("volume-41"), `volume-${marca}-41@teste.dev`, volumeMaster);
    expect(extra.erro).toContain("Limite de convites atingido");
  });
});

describe("0485: identificadores e push não ficam abertos", () => {
  test("a consulta pública do par código/nome de acesso perdeu a permissão", async () => {
    const r = await rpc(master, "colab_login_par", { _t: "1001" });
    expect(r.erro).toContain("permission denied");
  });

  test("o banco recusa destino externo mesmo com INSERT direto e aceita Apple Push", async () => {
    const invalido = await escritaDireta(master,
      "insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values ($1,$2,'chave-publica-teste','segredo-teste')", [master.uid, "https://example.com/capturar"]);
    expect(invalido.erro).toContain("push_subscriptions_endpoint_conhecido");

    const valido = await escritaDireta(master,
      "insert into public.push_subscriptions(user_id,endpoint,p256dh,auth) values ($1,$2,'chave-publica-teste','segredo-teste')", [master.uid, `https://web.push.apple.com/Q${marca}`]);
    expect(valido.erro).toBeNull();
  });
});
