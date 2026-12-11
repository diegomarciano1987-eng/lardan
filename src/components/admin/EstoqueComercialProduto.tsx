/**
 * 0529 — chave "Estoque comercial" no cabeçalho da ficha do produto. Ligada, o produto vira item do Estoque comercial
 * (sacolas, embalagens, brindes) e o saldo dele passa para lá; a equipe da montagem passa a incluir nas maletas.
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { produtoComercialDefinir, produtoComercialLer } from "@/lib/estoque-comercial";

const n = (v: number) => v.toLocaleString("pt-BR");

export function EstoqueComercialProduto({ productId, nome }: { productId: string; nome: string }) {
  const qc = useQueryClient();
  const [pedir, setPedir] = React.useState<boolean | null>(null);
  const q = useQuery({ queryKey: ["estoque-comercial", "produto", productId], queryFn: () => produtoComercialLer(productId), retry: false });
  const mudar = useMutation({
    mutationFn: (ligado: boolean) => produtoComercialDefinir(productId, ligado),
    onSuccess: async (r, ligado) => {
      setPedir(null);
      toast.success(ligado
        ? `Agora está no Estoque comercial${r.trazido ? ` · ${n(r.trazido)} un. passaram para lá` : ""}.`
        : `Saiu do Estoque comercial${r.devolvido ? ` · ${n(r.devolvido)} un. voltaram para o cadastro de produtos` : ""}.`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["estoque-comercial"] }),
        qc.invalidateQueries({ queryKey: ["compras"] }),
      ]);
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const d = q.data;
  if (!d) return null;
  const saldoComercial = d.item?.saldo ?? 0;
  return (
    <>
      <div className="flex items-center gap-3 rounded-full border border-line bg-paper py-1.5 pr-2 pl-3" data-testid="produto-estoque-comercial">
        <Gift aria-hidden className="size-4 text-champagne" />
        <label htmlFor="chave-estoque-comercial" className="text-sm font-semibold text-ledger-text">Estoque comercial</label>
        <Switch id="chave-estoque-comercial" checked={d.ligado} disabled={!d.pode || mudar.isPending} onCheckedChange={(v) => setPedir(v)}
          aria-label="Este produto aparece no Estoque comercial" />
        {d.ligado && d.item ? (
          <Link to="/admin/estoque/comercial" className="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold tabular-nums text-ledger-text hover:underline" data-testid="produto-estoque-comercial-saldo">
            {d.item.codigo} · {n(saldoComercial)} un.
          </Link>
        ) : null}
      </div>
      <Dialog open={pedir !== null} onOpenChange={(o) => { if (!o) setPedir(null); }}>
        <DialogContent data-testid="dialogo-estoque-comercial">
          <DialogHeader>
            <DialogTitle>{pedir ? "Passar para o Estoque comercial" : "Tirar do Estoque comercial"}</DialogTitle>
            <DialogDescription>{nome}</DialogDescription>
          </DialogHeader>
          {pedir ? (
            <ul className="space-y-2 text-sm text-ledger-text">
              <li>O produto passa a aparecer no <strong>Estoque comercial</strong> e na lista de itens que a equipe coloca nas maletas.</li>
              <li>{d.saldo_produto > 0
                ? <>As <strong>{n(d.saldo_produto)} unidades</strong> que estão hoje no cadastro de produtos passam para o Estoque comercial, com o custo do produto.</>
                : "Hoje não há saldo no cadastro de produtos para levar."}</li>
              <li>{d.a_caminho > 0
                ? <>As <strong>{n(d.a_caminho)} unidades a caminho</strong> entram direto no Estoque comercial quando a compra chegar.</>
                : "As próximas chegadas de compra deste produto entram direto no Estoque comercial."}</li>
            </ul>
          ) : (
            <ul className="space-y-2 text-sm text-ledger-text">
              <li>O produto deixa de aparecer no Estoque comercial e na lista das maletas.</li>
              <li>{saldoComercial > 0
                ? <>As <strong>{n(saldoComercial)} unidades</strong> que sobraram voltam para o cadastro de produtos.</>
                : "Não há saldo para devolver."}</li>
              <li>O que já foi enviado em maletas continua registrado.</li>
            </ul>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPedir(null)}>Cancelar</Button>
            <Button disabled={mudar.isPending} onClick={() => { if (pedir !== null) mudar.mutate(pedir); }} data-testid="confirmar-estoque-comercial">
              {mudar.isPending ? "Salvando…" : pedir ? "Passar para o Estoque comercial" : "Tirar do Estoque comercial"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
