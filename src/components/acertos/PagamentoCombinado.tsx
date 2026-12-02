import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { DateField } from "@/components/premium/DateField";
import { acertoParteRegistrar } from "@/lib/acertos";
import { partePixAcerto, validarDivisaoAcerto } from "@/lib/acerto-misto";
import { imprimirRecibo } from "@/lib/recibo-representante";
import type { Recibo } from "@/lib/representante";
import { brl } from "./ConferidoResumo";

export function PagamentoCombinado({ installment, saldo, custodia, onRegistrado, onPix, gerando, temCobranca }: {
  installment: string; saldo: number; custodia: number; onRegistrado: () => void; onPix: () => void; gerando: boolean; temCobranca: boolean;
}) {
  const [forma, setForma] = React.useState<"dinheiro" | "cheque">("dinheiro");
  const [valor, setValor] = React.useState("");
  const [registro, setRegistro] = React.useState<{ forma: string; valor: number; pix: number } | null>(null);
  const chave = React.useRef(crypto.randomUUID());
  const [dados, setDados] = React.useState({ numero: "", banco: "", agencia: "", conta: "", emitente_nome: "", observacao: "", bom_para: "" });
  const cents = Math.round(Number(valor.replace(/\./g, "").replace(",", ".")) * 100);
  const erro = validarDivisaoAcerto(saldo, custodia, cents);
  const pix = partePixAcerto(saldo, custodia, cents || 0);
  const salvar = useMutation({
    mutationFn: () => acertoParteRegistrar(installment, forma, cents, chave.current, dados),
    onSuccess: (r) => {
      setRegistro({ forma, valor: cents, pix: r.pix_cents ?? pix });
      if (r.quem === "representante" && r.numero) imprimirRecibo(r as unknown as Recibo);
      toast.success(forma === "dinheiro" ? "Parte em dinheiro registrada." : "Cheque registrado em custódia.");
      onRegistrado();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  if (registro) return <div className="space-y-3">
    <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3">
      <div><dt className="text-xs text-muted-foreground">{registro.forma === "dinheiro" ? "Dinheiro recebido" : "Cheque em custódia"}</dt><dd className="font-semibold">{brl(registro.valor)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Parte em Pix</dt><dd className="font-semibold text-asaas">{brl(registro.pix)}</dd></div>
    </dl>
    <Button disabled={gerando} onClick={onPix} className="h-auto w-full whitespace-normal bg-asaas py-3 text-asaas-foreground"><QrCode />{gerando ? "Gerando…" : `Gerar Pix de ${brl(registro.pix)}`}</Button>
    {registro.forma === "cheque" && <p className="text-xs text-muted-foreground">O cheque só baixa quando compensar. O Pix cobra apenas a outra parte.</p>}
  </div>;
  return <div className="space-y-3">
    <SmartSelect value={forma} onChange={(v) => { if (v === "dinheiro" || v === "cheque") setForma(v); }} options={[{ value: "dinheiro", label: "Pix + dinheiro" }, { value: "cheque", label: "Pix + cheque" }]} />
    <label className="block"><span className="text-xs text-muted-foreground">{forma === "dinheiro" ? "Parte recebida em dinheiro (R$)" : "Valor do cheque (R$)"}</span>
      <input aria-label="Valor da outra parte" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 tabular-nums" />
    </label>
    {forma === "cheque" && <div className="grid grid-cols-2 gap-2">
      {([['numero', 'Nº do cheque'], ['banco', 'Banco'], ['agencia', 'Agência'], ['conta', 'Conta'], ['emitente_nome', 'Quem emitiu']] as const).map(([k, rot]) => <label key={k} className={k === "emitente_nome" ? "col-span-2" : ""}><span className="text-xs text-muted-foreground">{rot}</span><input aria-label={rot} value={dados[k]} onChange={(e) => setDados({ ...dados, [k]: e.target.value })} className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3" /></label>)}
      <div className="col-span-2"><span className="text-xs text-muted-foreground">Bom para</span><DateField value={dados.bom_para ? new Date(`${dados.bom_para}T12:00:00`) : undefined} onChange={(d) => setDados({ ...dados, bom_para: d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "" })} /></div>
    </div>}
    <div className="flex justify-between gap-3 rounded-lg bg-asaas/10 p-3"><span>Parte em Pix</span><strong className="text-asaas tabular-nums">{brl(pix)}</strong></div>
    {temCobranca && <p role="alert" className="text-sm text-warning">Já existe cobrança Asaas aberta. O financeiro precisa conferir e cancelar antes de dividir.</p>}
    {valor && erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    <Button disabled={!!erro || temCobranca || salvar.isPending || (forma === "cheque" && (!dados.numero.trim() || !dados.emitente_nome.trim() || !dados.bom_para))} onClick={() => salvar.mutate()} className="h-auto w-full whitespace-normal py-3">
      {salvar.isPending ? "Registrando…" : forma === "dinheiro" ? "Confirmar dinheiro recebido" : "Registrar cheque e separar o Pix"}
    </Button>
  </div>;
}