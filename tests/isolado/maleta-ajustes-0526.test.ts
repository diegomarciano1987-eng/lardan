import { beforeAll, test, expect } from 'bun:test';
import { adm, criarConta, criarDeposito, criarVariante, porEstoque, rpc, ler, type Conta } from './base';
let master: Conta, cons: Conta, montagem: Conta;
let ciclo='', movimento='', praca='', remessa='', deposito='', variante='';
const marca=String(Date.now());
async function ok<T>(conta: Conta, nome: string, args: Record<string,unknown>) { const r=await rpc<T>(conta,nome,args); if(r.erro) throw new Error(r.erro); return r.dados; }
async function row<T>(sql: string,p: unknown[]=[]) { const r=(await adm.unsafe(sql,p)) as T[]; const x=r[0]; if(!x) throw new Error('sem linha'); return x; }
beforeAll(async()=>{
 master=await criarConta({nome:`aj-master-${marca}`,papeis:['master'],comParty:true});
 cons=await criarConta({nome:`aj-cons-${marca}`,papeis:['consultora'],comParty:true});
 montagem=await criarConta({nome:`aj-mont-${marca}`,papeis:['montagem'],comParty:true});
 deposito=await criarDeposito(`aj-${marca}`); variante=await criarVariante(`aj-${marca}`,9900); await porEstoque(variante,deposito,40);
 const p=(await ler<{id:string}>(master,'select (public.praca_criar($1)).id',[`AJ ${marca}`])).linhas[0]; if(!p) throw new Error('praça'); praca=p.id;
 await adm.unsafe('insert into consultant_profiles(party_id,praca_id) values($1,$2)',[cons.partyId,praca]);
 remessa=(await ok<{id:string}>(master,'remessa_criar',{_praca:praca,_deposito:deposito,_data_acerto:'2026-12-24'})).id;
 ciclo=(await ok<{cycle_id:string}>(master,'remessa_abrir_maleta',{_remessa:remessa,_consultora:cons.partyId})).cycle_id;
 await ok(master,'kit_item_upsert',{_cycle:ciclo,_variant:variante,_qty:2}); await ok(master,'kit_conferir',{_cycle:ciclo,_note:null});
 movimento=(await ok<{movement_id:string}>(master,'kit_acrescimo',{_cycle:ciclo,_payload:{itens:[{variant_id:variante,quantity:9}],origem_location_id:deposito,via:'extra',idempotency_key:marca}})).movement_id;
 await Bun.write('/tmp/browser/maleta-ajustes/fixture.json',JSON.stringify({master,ciclo,movimento}));
});
test('extra → Correios mantém nove peças e saldo, grava histórico',async()=>{
 const antes=await row('select qty_accepted,qty_available from kit_balances where cycle_id=$1 and variant_id=$2',[ciclo,variante]);
 await ok(master,'kit_acrescimo_via_alterar',{_movement:movimento,_via:'correios',_motivo:'Forma selecionada errada',_esperada:'extra'});
 expect(await row('select entrega_via,status from kit_movements where id=$1',[movimento])).toEqual({entrega_via:'correios',status:'confirmado'});
 expect(await row<{n:number}>('select sum(quantity)::int n from kit_movement_items where movement_id=$1',[movimento])).toEqual({n:9});
 expect(await row('select qty_accepted,qty_available from kit_balances where cycle_id=$1 and variant_id=$2',[ciclo,variante])).toEqual(antes);
 expect(await row('select payload->>\'de\' de,payload->>\'para\' para from audit_logs where action=\'extras.entrega_alterada\' and entity_id=$1',[movimento])).toEqual({de:'extra',para:'correios'});
});
test('envio vivo impede alterar entrega e consultora não escreve',async()=>{
 await adm.unsafe("insert into extras_correios_envios(movement_id,cycle_id,ambiente,servico,status) values($1,$2,'producao','03298','pre_postada')",[movimento,ciclo]);
 expect((await rpc(master,'kit_acrescimo_via_alterar',{_movement:movimento,_via:'retirada',_motivo:'Correção de entrega',_esperada:'correios'})).erro).toContain('envio');
 expect((await rpc(cons,'kit_acrescimo_via_alterar',{_movement:movimento,_via:'extra',_motivo:'Correção de entrega',_esperada:'correios'})).erro).toContain('permissão');
});
test('Master antecipa 24 para 22 e adia para 28, sem mudar a remessa',async()=>{
 await ok(master,'maleta_data_acerto_definir',{_cycle:ciclo,_data:'2026-12-22',_motivo:'Antes do Natal',_esperada:'2026-12-24'});
 expect((await ok<{data_acerto:string}>(master,'kit_detail',{_cycle:ciclo})).data_acerto).toBe('2026-12-22');
 await ok(master,'maleta_data_acerto_definir',{_cycle:ciclo,_data:'2026-12-28',_motivo:'Depois do Natal',_esperada:'2026-12-22'});
 expect((await row<{d:string}>('select kit_data_acerto(c)::text d from kit_cycles c where id=$1',[ciclo])).d).toBe('2026-12-28');
 expect((await row<{d:string}>('select data_acerto::text d from remessas where id=$1',[remessa])).d).toBe('2026-12-24');
 await adm.unsafe("update kit_cycles set due_at='2027-01-20' where id=$1",[ciclo]);
 expect((await row<{d:string}>('select kit_data_acerto(c)::text d from kit_cycles c where id=$1',[ciclo])).d).toBe('2026-12-28');
});
test('data: somente Master, motivo obrigatório e conflito não sobrescreve',async()=>{
 const args={_cycle:ciclo,_data:'2026-12-25',_motivo:'Ajuste de Natal',_esperada:'2026-12-28'};
 expect((await rpc(montagem,'maleta_data_acerto_definir',args)).erro).toContain('Master');
 expect((await rpc(master,'maleta_data_acerto_definir',{...args,_motivo:''})).erro).toContain('motivo');
 expect((await rpc(master,'maleta_data_acerto_definir',{...args,_esperada:'2026-12-24'})).erro).toContain('mudou');
});
test('Captação retorna telefone existente da candidata aprovada',async()=>{
 const lead=await row<{id:string}>("insert into leads(full_name,whatsapp,city,uf,outcome,party_id,privacy_version,stage_id) values($1,'11987654321','São Paulo','SP','ganha',$2,'teste',(select id from candidatura_stages where key='aprovada' limit 1)) returning id",[`AJ aprovada ${marca}`,master.partyId]);
 await adm.unsafe("insert into captacao_envios(lead_id,modo) values($1,'interno')",[lead.id]);
 const p=await ok<{itens:{lead_id:string;telefone:string}[]}>(master,'captacao_montagem_painel',{});
 expect(p.itens.find(x=>x.lead_id===lead.id)?.telefone).toBe('11987654321');
});

test('acerto em 25 também antecipa; cancelada impede edição',async()=>{
 await adm.unsafe("update kit_cycles set acerto_data_manual='2026-12-25' where id=$1",[ciclo]);
 await ok(master,'maleta_data_acerto_definir',{_cycle:ciclo,_data:'2026-12-23',_motivo:'Ajuste antes do Natal',_esperada:'2026-12-25'});
 expect((await ok<{data_acerto:string}>(master,'kit_detail',{_cycle:ciclo})).data_acerto).toBe('2026-12-23');
 await adm.unsafe("update kit_cycles set status='cancelada' where id=$1",[ciclo]);
 expect((await rpc(master,'maleta_data_acerto_definir',{_cycle:ciclo,_data:'2026-12-28',_motivo:'Ajuste antes do Natal',_esperada:'2026-12-23'})).erro).toContain('cancelada');
});
