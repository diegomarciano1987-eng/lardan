/**
 * 0428 — Dados da candidatura recém-enviada, só para mostrar na página /candidatura-recebida.
 * Ficam no sessionStorage desta aba (nunca na URL, nunca CPF, WhatsApp ou e-mail) e somem ao fechar a aba.
 */
export type CandidaturaRecebida = {
  protocolo: string;
  reenvio: boolean;
  testeToken: string | null;
  primeiroNome: string;
  madrinha: string | null;
};

const CHAVE = "lardan:candidatura-recebida";

/** Número oficial da Lara (WhatsApp Business da Lardan). */
export const LARA_WHATSAPP = { exibicao: "(43) 9834-1449", link: "https://wa.me/554398341449" } as const;

export function guardarCandidaturaRecebida(d: CandidaturaRecebida) {
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify(d));
  } catch {
    // Sem armazenamento (aba anônima bloqueada): a página mostra a orientação geral.
  }
}

export function lerCandidaturaRecebida(): CandidaturaRecebida | null {
  try {
    const bruto = sessionStorage.getItem(CHAVE);
    if (!bruto) return null;
    const d = JSON.parse(bruto) as Partial<CandidaturaRecebida>;
    if (typeof d.protocolo !== "string" || !/^CAP-[0-9A-Z-]{6,40}$/i.test(d.protocolo)) return null;
    return {
      protocolo: d.protocolo,
      reenvio: d.reenvio === true,
      testeToken: typeof d.testeToken === "string" && /^[a-f0-9]{32,80}$/i.test(d.testeToken) ? d.testeToken : null,
      primeiroNome: typeof d.primeiroNome === "string" ? d.primeiroNome.slice(0, 60) : "",
      madrinha: typeof d.madrinha === "string" ? d.madrinha.slice(0, 120) : null,
    };
  } catch {
    return null;
  }
}
