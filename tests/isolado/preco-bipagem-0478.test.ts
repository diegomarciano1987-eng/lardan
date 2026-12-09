/**
 * 0478 (Diego, 09/12/2026) — peça nova cuja variação não tem preço próprio (herda do produto)
 * aparecia com R$ 0,00 na bipagem da montagem. O leitor tem de devolver o mesmo preço que a
 * maleta grava (kit_reference_price). Banco ISOLADO, dados sintéticos.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { adm, criarConta, rpc, type Conta } from "./base";

type R = { encontrado: boolean; pede_aro?: boolean; variant_id?: string; variant_id_base?: string; preco_cents?: number | null };

const sorte = Math.floor(Math.random() * 9000);
const codColar = String(8100000 + sorte);   // 7 dígitos: não colide com as outras baterias
const codProprio = String(8200000 + sorte);
const codAnel = String(8300000 + sorte);
let master: Conta;
let colar = "", proprio = "", anel = "";

async function produto(nome: string, barras: string, precoProduto: number, precoVariante: number | null) {
  const slug = `${nome}-${barras}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const p = await adm.unsafe("insert into products(name,slug,status,price_cents) values($1,$2,'rascunho',$3) returning id", [`${nome} ${barras}`, slug, precoProduto]);
  const id = String(p[0].id);
  await adm.unsafe("update product_variants set barcode=$2, price_cents=$3, is_active=true where product_id=$1 and is_default", [id, barras, precoVariante]);
  return id;
}
async function ler(cod: string, interativo = true) {
  const r = await rpc<R>(master, "barcode_resolver", { _code: cod, _criar: true, _interativo: interativo });
  if (r.erro) throw new Error(r.erro);
  return r.dados;
}

beforeAll(async () => {
  master = await criarConta({ nome: `p478-master-${sorte}`, papeis: ["master"], comParty: true });
  colar = await produto("COLAR PONTO DE LUZ ISO", codColar, 15990, null);
  proprio = await produto("BRINCO PRECO PROPRIO ISO", codProprio, 9990, 12990);
  anel = await produto("AN DOU HERDA PRECO ISO", codAnel, 10990, null);
});

describe("preço na bipagem da montagem", () => {
  test("variação sem preço próprio devolve o preço do produto (antes vinha vazio = R$ 0,00)", async () => {
    const r = await ler(codColar);
    expect(r.encontrado).toBe(true);
    expect(r.preco_cents).toBe(15990);
    const v = await adm.unsafe("select price_cents from product_variants where product_id=$1 and is_default", [colar]);
    expect(v[0].price_cents).toBeNull(); // nada foi regravado no cadastro
  });

  test("o preço do leitor é o mesmo que a maleta grava", async () => {
    const r = await ler(codColar);
    const g = await adm.unsafe("select public.kit_reference_price($1::uuid) p", [r.variant_id]);
    expect(Number(g[0].p)).toBe(r.preco_cents);
  });

  test("variação com preço próprio continua valendo o preço dela", async () => {
    const r = await ler(codProprio);
    expect(r.preco_cents).toBe(12990);
    expect(proprio).toBeTruthy();
  });

  test("anel sem aro: a pergunta do aro e o aro escolhido já vêm com o preço do produto", async () => {
    const base = await ler(codAnel);
    expect(base.pede_aro).toBe(true);
    expect(base.preco_cents).toBe(10990);
    const aro = await rpc<R>(master, "anel_aro_variante", { _product: anel, _tamanho: "16" });
    expect(aro.erro).toBeNull();
    expect(aro.dados.preco_cents).toBe(10990);
    const lido = await ler(`${codAnel}16`);
    expect(lido.variant_id).toBe(aro.dados.variant_id);
    expect(lido.preco_cents).toBe(10990);
  });
});
