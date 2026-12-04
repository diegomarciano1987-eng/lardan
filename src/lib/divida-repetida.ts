/**
 * 0469 (Diego/Daniel, 04/12/2026) — fiado antigo que também nasceu como título do Asaas (a mesma dívida duas vezes).
 * O sistema não decide sozinho: o aviso na ficha mostra o caso e o financeiro escolhe.
 * Aqui ficam só as regras puras (quanto ela fica devendo em cada escolha e o motivo registrado).
 */
export type TituloDoCaso = {
  title_id: string; numero: string | null; descricao: string | null; installment_id: string;
  vencimento: string; valor_cents: number; saldo_cents: number;
};
export type DividaRepetida = {
  antigo: TituloDoCaso & { pago_cents: number };
  repetido: TituloDoCaso;
  novo: TituloDoCaso | null;
  outros_abertos_cents: number;
  pode_abater_no_novo: boolean;
  porque_nao: string | null;
};
export type DecisaoDivida = "manter_no_antigo" | "abater_no_novo" | "so_repetida";
export const DECISOES: DecisaoDivida[] = ["manter_no_antigo", "abater_no_novo", "so_repetida"];

const n = (v: unknown) => Number(v ?? 0);
const brl = (c: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(c / 100);
const dataBR = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export type OpcaoDivida = {
  decisao: DecisaoDivida;
  titulo: string;
  explicacao: string;
  /** Quanto ela fica devendo nestes títulos depois da escolha. */
  fica_devendo_cents: number;
  disponivel: boolean;
  porque_nao: string | null;
};

/** As escolhas do aviso, com o valor que fica em aberto em cada uma. */
export function opcoesDividaRepetida(c: DividaRepetida): OpcaoDivida[] {
  const pago = n(c.antigo.pago_cents);
  const novo = c.novo ? n(c.novo.saldo_cents) : 0;
  const semNova = "Não há uma fatura nova única em aberto para esta pessoa.";
  return [
    {
      decisao: "manter_no_antigo",
      titulo: pago > 0 ? `O que ela pagou (${brl(pago)}) fica no fiado antigo` : "A fatura nova substitui o fiado antigo",
      explicacao: `O saldo do fiado antigo e a cobrança repetida saem. ${pago > 0 ? "O pagamento continua registrado onde está. " : ""}Ela fica devendo só a fatura nova.`,
      fica_devendo_cents: novo,
      disponivel: !!c.novo,
      porque_nao: c.novo ? null : semNova,
    },
    {
      decisao: "abater_no_novo",
      titulo: `Abater o que ela pagou (${brl(pago)}) da fatura nova`,
      explicacao: "O pagamento passa para a fatura nova. O fiado antigo e a cobrança repetida saem.",
      fica_devendo_cents: Math.max(novo - pago, 0),
      disponivel: !!c.novo && c.pode_abater_no_novo,
      porque_nao: !c.novo ? semNova : c.pode_abater_no_novo ? null : (c.porque_nao ?? "Não é possível mover o pagamento automaticamente."),
    },
    {
      decisao: "so_repetida",
      titulo: "São dívidas diferentes: tirar só a cobrança repetida",
      explicacao: "Sai apenas o título repetido. O fiado antigo continua em aberto pelo saldo dele, junto com a fatura nova.",
      fica_devendo_cents: n(c.antigo.saldo_cents) + novo,
      disponivel: true,
      porque_nao: null,
    },
  ];
}

/** Motivo gravado nos títulos e no registro de quem fez. */
export function motivoDaDecisao(c: DividaRepetida, decisao: DecisaoDivida, observacao?: string | null): string {
  const antigo = c.antigo.numero ?? "fiado antigo";
  const nova = c.novo ? `${c.novo.numero ?? "fatura nova"} de ${brl(n(c.novo.saldo_cents))} (venc. ${dataBR(c.novo.vencimento)})` : "";
  const pago = n(c.antigo.pago_cents);
  const base =
    decisao === "so_repetida"
      ? `Título ${c.repetido.numero ?? ""} é a mesma dívida do fiado ${antigo} (cobrança repetida do Asaas)`
      : decisao === "abater_no_novo"
        ? `Fiado ${antigo} substituído pela fatura nova ${nova}; pagamento de ${brl(pago)} abatido da fatura nova`
        : `Fiado ${antigo} substituído pela fatura nova ${nova}${pago > 0 ? `; pagamento de ${brl(pago)} fica no fiado antigo` : ""}`;
  const obs = (observacao ?? "").trim();
  return `${base}. Decisão no aviso da ficha${obs ? `: ${obs}` : ""}`.slice(0, 280);
}
