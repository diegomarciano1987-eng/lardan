import React from 'react'
import { Column, Link, Row, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'
import { LardanLayout, Paragrafo, SITE } from './_layout'

/** 0520/0524 — e-mail das 6h30: no topo as contas que vencem hoje; depois as vencidas e as que vencem amanhã. Cada conta abre o seu título. */
interface Conta {
  title_id?: string
  numero?: string | null
  descricao?: string | null
  documento?: string | null
  parcela?: number | null
  total_parcelas?: number | null
  saldo_cents?: number
  favorecido?: string | null
  centro?: string | null
  forma?: string | null
  vencimento?: string | null
}
interface Props {
  dia?: string
  hoje?: Conta[]
  hoje_qtd?: number
  hoje_cents?: number
  vencidas?: Conta[]
  vencidas_qtd?: number
  vencidas_cents?: number
  amanha?: Conta[]
  amanha_qtd?: number
  amanha_cents?: number
}

const brl = (c?: number) => ((c ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataLonga = (dia?: string) => {
  if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return 'hoje'
  const s = new Date(`${dia}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const linkTitulo = (id?: string) => `${SITE}/admin/financeiro/pagar-receber?natureza=pagar${id ? `&titulo=${id}` : ''}`

const dataCurta = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '')
const nContas = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

const Linha = ({ c, comData }: { c: Conta; comData?: boolean }) => (
  <Section style={linha}>
    <Row>
      <Column style={{ verticalAlign: 'top' }}>
        <Text style={favorecido}>{c.favorecido || c.descricao || 'Sem favorecido informado'}</Text>
        {c.favorecido && c.descricao ? <Text style={detalhe}>{c.descricao}</Text> : null}
        <Text style={miudo}>
          {[
            comData && c.vencimento ? `Venceu em ${dataCurta(c.vencimento)}` : null,
            c.numero ? `Título ${c.numero}` : null,
            c.total_parcelas && c.total_parcelas > 1 ? `Parcela ${c.parcela}/${c.total_parcelas}` : null,
            c.documento ? `Doc. ${c.documento}` : null,
            c.centro,
            c.forma,
          ].filter(Boolean).join(' · ')}
        </Text>
      </Column>
      <Column style={{ verticalAlign: 'top', width: '150px', textAlign: 'right' }}>
        <Text style={valor}>{brl(c.saldo_cents)}</Text>
        <Link href={linkTitulo(c.title_id)} style={abrir}>Abrir título →</Link>
      </Column>
    </Row>
  </Section>
)

const Email = ({ dia, hoje = [], hoje_qtd = 0, hoje_cents = 0, vencidas = [], vencidas_qtd = 0, vencidas_cents = 0, amanha = [], amanha_qtd = 0, amanha_cents = 0 }: Props) => {
  const base = `${SITE}/admin/financeiro/pagar-receber?natureza=pagar`
  const linkDia = dia ? `${base}&situacao=aberto&de=${dia}&ate=${dia}` : base
  const fora = [
    vencidas_qtd > 0 ? nContas(vencidas_qtd, 'vencida', 'vencidas') : null,
    amanha_qtd > 0 ? nContas(amanha_qtd, 'vence amanhã', 'vencem amanhã') : null,
  ].filter(Boolean).join(' · ')
  const resto = vencidas_qtd - vencidas.length
  return (
    <LardanLayout
      preview={`${hoje_qtd > 0 ? `${nContas(hoje_qtd, 'conta vence', 'contas vencem')} hoje: ${brl(hoje_cents)}` : 'Nenhuma conta a pagar vence hoje'}${fora ? ` · ${fora}` : ''}`}
      selo="Contas a pagar"
      titulo={hoje_qtd > 0 ? `${nContas(hoje_qtd, 'conta vence', 'contas vencem')} hoje` : 'Nenhuma conta vence hoje'}
      botao={{ texto: hoje_qtd > 0 ? 'Abrir as contas de hoje' : 'Abrir contas a pagar', link: linkDia }}
      rodape="Este aviso sai todos os dias às 6h30 com as contas a pagar em aberto no Lardan Cloud. Contas já pagas não aparecem."
    >
      <Paragrafo>{dataLonga(dia)}</Paragrafo>

      <Section style={totalBox}>
        <Text style={totalRotulo}>TOTAL A PAGAR HOJE</Text>
        <Text style={totalValor}>{brl(hoje_cents)}</Text>
      </Section>

      {hoje.map((c, i) => <Linha key={c.title_id ?? `h${i}`} c={c} />)}

      {vencidas_qtd > 0 ? (
        <>
          <Section style={blocoVencidas}>
            <Row>
              <Column><Text style={blocoTitulo}>VENCIDAS EM ABERTO · {vencidas_qtd}</Text></Column>
              <Column style={{ textAlign: 'right' }}><Text style={blocoValor}>{brl(vencidas_cents)}</Text></Column>
            </Row>
          </Section>
          {vencidas.map((c, i) => <Linha key={c.title_id ?? `v${i}`} c={c} comData />)}
          <Text style={verTodas}>
            {resto > 0 ? `E mais ${resto}. ` : ''}
            <Link href={`${base}&situacao=vencido`} style={vencidasLink}>Ver todas as vencidas</Link>
          </Text>
        </>
      ) : null}

      {amanha_qtd > 0 ? (
        <>
          <Section style={blocoAmanha}>
            <Row>
              <Column><Text style={blocoTitulo}>VENCEM AMANHÃ · {amanha_qtd}</Text></Column>
              <Column style={{ textAlign: 'right' }}><Text style={blocoValor}>{brl(amanha_cents)}</Text></Column>
            </Row>
          </Section>
          {amanha.map((c, i) => <Linha key={c.title_id ?? `a${i}`} c={c} />)}
        </>
      ) : null}
    </LardanLayout>
  )
}

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => {
    const n = Number(d['hoje_qtd'] ?? 0)
    const v = Number(d['vencidas_qtd'] ?? 0)
    const a = Number(d['amanha_qtd'] ?? 0)
    const fora = [v > 0 ? `${v} ${v === 1 ? 'vencida' : 'vencidas'}` : null, a > 0 ? `${a} para amanhã` : null].filter(Boolean).join(', ')
    const topo = n > 0
      ? `Contas a pagar hoje: ${n} ${n === 1 ? 'título' : 'títulos'} · ${brl(Number(d['hoje_cents'] ?? 0))}`
      : 'Contas a pagar hoje: nenhuma conta vence hoje'
    return fora ? `${topo} (${fora})` : topo
  },
  displayName: 'Contas a pagar do dia',
  previewData: {
    dia: '2026-12-11',
    hoje_qtd: 3,
    hoje_cents: 842190,
    vencidas_qtd: 2,
    vencidas_cents: 404740,
    vencidas: [
      { title_id: '00000000-0000-0000-0000-000000000004', numero: 'PAG-01190', favorecido: 'Prestador de exemplo', descricao: 'Serviço de limpeza', saldo_cents: 304740, vencimento: '2026-12-05', forma: 'Pix' },
      { title_id: '00000000-0000-0000-0000-000000000005', numero: 'PAG-01201', descricao: 'Internet', saldo_cents: 100000, vencimento: '2026-12-08' },
    ],
    amanha_qtd: 1,
    amanha_cents: 150000,
    amanha: [
      { title_id: '00000000-0000-0000-0000-000000000006', numero: 'PAG-01260', favorecido: 'Fornecedor de exemplo Ltda', descricao: 'Embalagens', saldo_cents: 150000, vencimento: '2026-12-12', forma: 'Boleto' },
    ],
    hoje: [
      { title_id: '00000000-0000-0000-0000-000000000001', numero: 'PAG-01234', favorecido: 'Fornecedor de exemplo Ltda', descricao: 'Compra de peças', parcela: 2, total_parcelas: 3, saldo_cents: 512000, centro: 'Comercial', forma: 'Boleto' },
      { title_id: '00000000-0000-0000-0000-000000000002', numero: 'PAG-01240', favorecido: 'Transportadora de exemplo', descricao: 'Frete da remessa', saldo_cents: 230190, centro: 'Logística', forma: 'Pix' },
      { title_id: '00000000-0000-0000-0000-000000000003', numero: 'PAG-01251', descricao: 'Aluguel', saldo_cents: 100000, centro: 'Administrativo' },
    ],
  },
} satisfies TemplateEntry

const serif = "'Cormorant Garamond', Georgia, 'Times New Roman', serif"
const sans = "Jost, 'Helvetica Neue', Arial, sans-serif"
const tinta = '#4a3530'
const rose = '#b9806f'
const roseClaro = '#e6cfc3'
const creme = '#f7efe8'

const totalBox = { backgroundColor: tinta, borderRadius: '2px', padding: '22px 20px', margin: '10px 0 26px', textAlign: 'center' as const }
const totalRotulo = { fontFamily: sans, fontSize: '10px', letterSpacing: '4px', color: roseClaro, margin: 0 }
const totalValor = { fontFamily: serif, fontSize: '40px', lineHeight: '1.1', color: '#fffdfa', margin: '8px 0 0' }
const linha = { borderTop: `1px solid ${roseClaro}`, padding: '16px 0' }
const favorecido = { fontFamily: sans, fontSize: '15px', fontWeight: 600, color: tinta, margin: 0, lineHeight: '1.4' }
const detalhe = { fontFamily: sans, fontSize: '13px', color: '#6a5750', margin: '2px 0 0', lineHeight: '1.5' }
const miudo = { fontFamily: sans, fontSize: '11px', color: '#a0908a', margin: '6px 0 0', lineHeight: '1.5' }
const valor = { fontFamily: serif, fontSize: '22px', color: tinta, margin: 0, textAlign: 'right' as const, lineHeight: '1.3' }
const abrir = { fontFamily: sans, fontSize: '11px', letterSpacing: '1px', color: rose, textDecoration: 'underline', display: 'block', marginTop: '6px', textAlign: 'right' as const }
const bloco = { borderRadius: '2px', padding: '12px 16px', margin: '30px 0 0' }
const blocoVencidas = { ...bloco, backgroundColor: '#f6e4df', borderLeft: '3px solid #a8483a' }
const blocoAmanha = { ...bloco, backgroundColor: creme, borderLeft: `3px solid ${rose}` }
const blocoTitulo = { fontFamily: sans, fontSize: '11px', letterSpacing: '3px', color: tinta, margin: 0, fontWeight: 600 }
const blocoValor = { fontFamily: serif, fontSize: '20px', color: tinta, margin: 0, textAlign: 'right' as const }
const verTodas = { fontFamily: sans, fontSize: '12px', color: '#6a5750', margin: '4px 0 0', textAlign: 'right' as const }
const vencidasLink = { color: rose, textDecoration: 'underline' }
