import { beforeAll, describe, expect, test } from 'bun:test';
import { adm, criarConta, rpc, VISITANTE, type Conta } from './base';

const um = async <T>(sql: string, p: unknown[] = []): Promise<T> => {
  const rows = await adm.unsafe(sql, p) as T[];
  const row = rows[0]; if (!row) throw new Error('Cenário isolado não criado'); return row;
};
const sucesso = <T>(r: {ok: boolean; dados: T; erro: string | null}): T => { if (!r.ok) throw new Error(r.erro ?? 'Falha'); return r.dados; };
let master: Conta, consultora: Conta;
let seq=0;
const marca = () => `ISO-0475-${Date.now()}-${++seq}`;
const DIA='2026-12-07';
beforeAll(async()=>{
  master=await criarConta({nome:marca(),papeis:['master'],comParty:true});
  consultora=await criarConta({nome:marca(),papeis:['consultora']});
});
/** Caso da Vanessa (cód. 7850): alvará de R$ 386,74 pago em 2 TEDs (227,54 + 159,99 = 387,53; juros 0,79). */
async function cenario(valores=[22754,15999],principal=38674) {
  const conta=async()=>(await um<{id:string}>("insert into financial_accounts(nome,kind) values($1,'conta_corrente') returning id",[marca()])).id;
  const acc=await conta();
  const linha=async(c:string,valor:number,dia=DIA,kind='entrada')=>{
    const f=await um<{id:string}>("insert into financial_statement_files(financial_account_id,storage_path,original_name,format,sha256) values($1,'iso/0475.csv','0475.csv','csv',$2) returning id",[c,marca()]);
    const imp=await um<{id:string}>("insert into financial_statement_imports(file_id,financial_account_id) values($1,$2) returning id",[f.id,c]);
    return (await um<{id:string}>("insert into financial_statement_lines(import_id,file_id,financial_account_id,line_no,data,valor_cents,kind,historico,bank_id,hash,status) values($1,$2,$3,1,$4,$5,$7,'TED LIBERACAO RECURSO JUDICAIL',$6,$6,'pendente') returning id",[imp.id,f.id,c,dia,valor,marca(),kind])).id;
  };
  const lines:string[]=[]; for (const v of valores) lines.push(await linha(acc,v));
  const pessoa=await um<{id:string}>("insert into parties(kind,display_name,legal_name,status) values('pessoa',$1,$1,'ativo') returning id",[marca()]);
  const titulo=sucesso(await rpc<string>(master,'fin_title_create',{_payload:{direction:'receivable',party_id:pessoa.id,descricao:marca(),valor_cents:100000,parcelas:[{vencimento:'2026-01-10',valor_cents:100000}]}}));
  const inst=await um<{id:string}>('select id from financial_installments where title_id=$1',[titulo]);
  sucesso(await rpc(master,'cob_judicial_encaminhar',{_party:pessoa.id,_d:{}}));
  const acordo=sucesso(await rpc<string>(master,'cob_judicial_acordo_salvar',{_party:pessoa.id,_d:{data_acordo:'2026-11-16',installment_ids:[inst.id],total_cents:90000,desconto_cents:10000,plano:[{numero:1,data:'2026-12-30',valor_cents:principal,alvara:true,asaas:false},{numero:2,data:'2026-12-10',valor_cents:90000-principal,asaas:true,alvara:false}]}}));
  return {acc,lines,party:pessoa.id,inst:inst.id,acordo,linha,conta};
}
const soma=async(sql:string,p:unknown[])=>Number((await um<{v:string}>(sql,p)).v);
type Res={id:string;settlement_id:string;repetido:boolean};

describe('alvará pago em 2 TEDs (0475)',()=>{
  test('227,54 + 159,99 = alvará 386,74 + juros 0,79: uma baixa, duas linhas conciliadas, sem dinheiro em dobro',async()=>{
    const c=await cenario();
    const args={_lines:c.lines,_acordo:c.acordo,_numero:1,_juros_confirmados:79};
    const r=sucesso(await rpc<Res>(master,'fin_mesa_alvara_conciliar_lote',args));
    expect(r.repetido).toBe(false);
    expect(await soma('select fin_installment_saldo($1) v',[c.inst])).toBe(100000-38674);
    expect(await soma('select sum(valor_cents) v from financial_account_movements where financial_account_id=$1',[c.acc])).toBe(38753);
    expect(await soma('select count(*) v from financial_settlements where financial_account_id=$1',[c.acc])).toBe(1);
    expect(await soma("select sum(valor_cents) v from financial_adjustments where settlement_id=$1 and kind='juros'",[r.settlement_id])).toBe(79);
    expect(await soma('select count(*) v from cob_judicial_alvara_recebimentos where acordo_id=$1',[c.acordo])).toBe(1);
    expect(await soma("select count(*) v from financial_statement_lines where id=any($1::uuid[]) and status='conciliada' and conciliado_cents=valor_cents",[c.lines])).toBe(2);
    expect(await soma('select count(*) v from financial_reconciliation_allocations where reconciliation_id=$1',[r.id])).toBe(2);
    // duplo clique e ordem trocada das linhas: mesma conciliação, nada novo
    expect(sucesso(await rpc<Res>(master,'fin_mesa_alvara_conciliar_lote',args)).repetido).toBe(true);
    expect(sucesso(await rpc<Res>(master,'fin_mesa_alvara_conciliar_lote',{...args,_lines:[...c.lines].reverse()})).id).toBe(r.id);
    expect((await rpc(master,'fin_mesa_alvara_conciliar_lote',{...args,_juros_confirmados:78})).ok).toBe(false);
    expect(await soma('select sum(valor_cents) v from financial_account_movements where financial_account_id=$1',[c.acc])).toBe(38753);
    // desfazer devolve tudo e permite refazer
    sucesso(await rpc(master,'fin_reconcile_undo',{_reconciliation:r.id,_motivo:'Conferência isolada 0475'}));
    expect(await soma('select fin_installment_saldo($1) v',[c.inst])).toBe(100000);
    expect(await soma('select sum(valor_cents) v from financial_account_movements where financial_account_id=$1',[c.acc])).toBe(0);
    expect(await soma("select count(*) v from financial_statement_lines where id=any($1::uuid[]) and status='pendente' and conciliado_cents=0",[c.lines])).toBe(2);
    const novo=sucesso(await rpc<Res>(master,'fin_mesa_alvara_conciliar_lote',args));
    expect(novo.repetido).toBe(false); expect(novo.id).not.toBe(r.id);
    expect(await soma('select sum(valor_cents) v from financial_account_movements where financial_account_id=$1',[c.acc])).toBe(38753);
  });
  test('soma que não fecha com alvará + juros confirmados não lança nada',async()=>{
    const c=await cenario();
    for (const juros of [0,78,80,-1]) expect((await rpc(master,'fin_mesa_alvara_conciliar_lote',{_lines:c.lines,_acordo:c.acordo,_numero:1,_juros_confirmados:juros})).ok).toBe(false);
    expect(await soma('select count(*) v from financial_settlements where financial_account_id=$1',[c.acc])).toBe(0);
    expect(await soma("select count(*) v from financial_statement_lines where id=any($1::uuid[]) and status='pendente'",[c.lines])).toBe(2);
  });
  test('três entradas em dias diferentes: baixa na data da última',async()=>{
    const c=await cenario([10000,8674],38674);
    const terceira=await c.linha(c.acc,20000,'2026-12-05');
    const r=sucesso(await rpc<Res>(master,'fin_mesa_alvara_conciliar_lote',{_lines:[...c.lines,terceira],_acordo:c.acordo,_numero:1,_juros_confirmados:0}));
    expect((await um<{data:string}>("select data::text from financial_settlements where id=$1",[r.settlement_id])).data).toBe(DIA);
    expect(await soma('select fin_installment_saldo($1) v',[c.inst])).toBe(100000-38674);
  });
  test('recusa uma linha só, linha repetida, saída, outra conta, linha já conciliada, parcela Asaas e quem não pode',async()=>{
    const c=await cenario(); const base={_acordo:c.acordo,_numero:1,_juros_confirmados:79};
    expect((await rpc(master,'fin_mesa_alvara_conciliar_lote',{...base,_lines:[c.lines[0]]})).ok).toBe(false);
    expect((await rpc(master,'fin_mesa_alvara_conciliar_lote',{...base,_lines:[c.lines[0],c.lines[0]]})).ok).toBe(false);
    const saida=await c.linha(c.acc,15999,DIA,'saida');
    expect((await rpc(master,'fin_mesa_alvara_conciliar_lote',{...base,_lines:[c.lines[0],saida]})).ok).toBe(false);
    const outra=await c.linha(await c.conta(),15999);
    expect((await rpc(master,'fin_mesa_alvara_conciliar_lote',{...base,_lines:[c.lines[0],outra]})).ok).toBe(false);
    expect((await rpc(master,'fin_mesa_alvara_conciliar_lote',{...base,_lines:c.lines,_numero:2})).ok).toBe(false);
    expect((await rpc(consultora,'fin_mesa_alvara_conciliar_lote',{...base,_lines:c.lines})).ok).toBe(false);
    expect((await rpc(VISITANTE,'fin_mesa_alvara_conciliar_lote',{...base,_lines:c.lines})).ok).toBe(false);
    expect(await soma('select count(*) v from financial_settlements where financial_account_id=$1',[c.acc])).toBe(0);
    sucesso(await rpc<Res>(master,'fin_mesa_alvara_conciliar_lote',{...base,_lines:c.lines}));
    const nova=await c.linha(c.acc,22754);
    expect((await rpc(master,'fin_mesa_alvara_conciliar_lote',{...base,_lines:[c.lines[0],nova]})).ok).toBe(false);
    expect(await soma('select sum(valor_cents) v from financial_account_movements where financial_account_id=$1',[c.acc])).toBe(38753);
  });
  test('alvará já registrado pela ficha de cobrança: as duas linhas só são ligadas à baixa existente',async()=>{
    const c=await cenario([22754,15920],38674);
    sucesso(await rpc(master,'cob_judicial_alvara_liberar',{_acordo:c.acordo,_numero:1,_conta:c.acc,_data:DIA,_referencia:'Alvará ficha'}));
    expect(await soma('select sum(valor_cents) v from financial_account_movements where financial_account_id=$1',[c.acc])).toBe(38674);
    const r=sucesso(await rpc<Res>(master,'fin_mesa_alvara_conciliar_lote',{_lines:c.lines,_acordo:c.acordo,_numero:1,_juros_confirmados:0}));
    expect(r.repetido).toBe(false);
    expect(await soma('select count(*) v from financial_settlements where financial_account_id=$1',[c.acc])).toBe(1);
    expect(await soma('select sum(valor_cents) v from financial_account_movements where financial_account_id=$1',[c.acc])).toBe(38674);
    expect(await soma("select count(*) v from financial_statement_lines where id=any($1::uuid[]) and status='conciliada'",[c.lines])).toBe(2);
  });
});
