/**
 * 0455 — Referência do fornecedor na ficha: avisa quando a referência digitada já existe
 * ("quer dar entrada nela?") e lista os cadastros ligados à mesma referência, com o
 * arquivamento do antigo quando o estoque acabou.
 */
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link2, PackagePlus, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/admin/ui";
import { centavosParaTexto, mensagemDeErro } from "@/lib/catalog";
import { despublicarProdutos } from "@/lib/showcase";
import { buscarRefFornecedor, normalizarRefFornecedor, type CadastroLigado } from "@/lib/produto-compras";

const reais = (c: number | null | undefined) => (c == null ? "sem preço" : `R$ ${centavosParaTexto(c)}`);
const nomeCom = (c: CadastroLigado) => `${c.referencia ?? c.codigo_legado ?? "Sem referência"} · ${c.nome}`;

interface Props {
  /** null = ficha nova */
  produtoId: string | null;
  digitada: string;
  salva: string | null;
  podeEditar: boolean;
  podeVerCustos: boolean;
}

export function ProdutoRefFornecedor({ produtoId, digitada, salva, podeEditar, podeVerCustos }: Props) {
  const qc = useQueryClient();
  const atual = normalizarRefFornecedor(digitada);
  const [ref, setRef] = useState(atual);
  useEffect(() => {
    const t = setTimeout(() => setRef(atual), 350);
    return () => clearTimeout(t);
  }, [atual]);
  const [confirmar, setConfirmar] = useState<string | null>(null);

  const ligados = useQuery({
    queryKey: ["produto-ref-fornecedor", ref, produtoId],
    enabled: ref.length >= 2,
    queryFn: () => buscarRefFornecedor(ref, produtoId),
  });

  const arquivar = useMutation({
    mutationFn: async (c: CadastroLigado) => {
      if (!c.sem_estoque) throw new Error("Este cadastro ainda tem peças no estoque.");
      if (c.status === "publicado") {
        await despublicarProdutos([c.id], "arquivado: substituído por cadastro novo da mesma referência do fornecedor", "arquivado");
      } else {
        const { error } = await supabase.from("products").update({ status: "arquivado" }).eq("id", c.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Cadastro antigo arquivado. O histórico continua guardado.");
      setConfirmar(null);
      void qc.invalidateQueries({ queryKey: ["produto-ref-fornecedor"] });
      void qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  });

  if (ref.length < 2 || ref !== atual) return null;
  if (ligados.isError) return <p className="sm:col-span-2 text-sm text-danger">{mensagemDeErro(ligados.error)}</p>;
  const lista = ligados.data ?? [];
  const jaSalva = !!produtoId && normalizarRefFornecedor(salva ?? "") === ref;

  // Referência nova sendo digitada e já usada em outro cadastro: oferece a entrada nela.
  if (!jaSalva) {
    if (lista.length === 0) return null;
    return (
      <div role="status" className="sm:col-span-2 rounded-lg border border-champagne bg-surface-muted px-4 py-3 text-sm text-ledger-text">
        <p className="font-semibold">Esta referência do fornecedor já existe. Quer dar entrada nela?</p>
        <ul className="mt-2 space-y-2">
          {lista.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {nomeCom(c)} <span className="text-ledger-muted">· {reais(c.preco_cents)} · {c.status}</span>
              </span>
              <Link to="/admin/cadastros/produtos/$id" params={{ id: c.id }} search={{ compra: true }} className="admin-btn border-champagne">
                <PackagePlus aria-hidden className="size-4" /> Dar entrada nela
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-ledger-muted">
          Se o preço de venda mudou e esta é uma etiqueta nova, siga com este cadastro: ele fica ligado à mesma referência do fornecedor.
        </p>
      </div>
    );
  }

  return (
    <div className="sm:col-span-2 rounded-lg border border-line-soft bg-surface-muted px-4 py-3 text-sm text-ledger-text">
      <p className="flex items-center gap-2 font-semibold">
        <Link2 aria-hidden className="size-4" /> Cadastros ligados à referência {ref}
      </p>
      {ligados.isPending ? (
        <p className="mt-2 text-ledger-muted">Procurando…</p>
      ) : lista.length === 0 ? (
        <p className="mt-2 text-ledger-muted">Nenhum outro cadastro usa esta referência do fornecedor.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line-soft">
          {lista.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <Link to="/admin/cadastros/produtos/$id" params={{ id: c.id }} className="underline">{nomeCom(c)}</Link>
                <div className="text-xs text-ledger-muted">
                  Venda {reais(c.preco_cents)}
                  {podeVerCustos && c.custo_cents != null ? ` · custo R$ ${centavosParaTexto(c.custo_cents)}` : ""}
                  {c.estoque != null ? ` · ${c.estoque} em estoque` : c.sem_estoque ? " · sem estoque" : " · com estoque"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge tone={c.status === "publicado" ? "success" : c.status === "arquivado" ? "neutral" : "warning"}>{c.status}</StatusBadge>
                {podeEditar && c.status !== "arquivado" ? (
                  c.sem_estoque ? (
                    <button type="button" className="admin-btn" disabled={arquivar.isPending}
                      onClick={() => (confirmar === c.id ? arquivar.mutate(c) : setConfirmar(c.id))}>
                      {confirmar === c.id ? "Confirmar: arquivar" : "Arquivar (estoque acabou)"}
                    </button>
                  ) : (
                    <span className="text-xs text-ledger-muted">Arquivar quando o estoque acabar</span>
                  )
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {podeEditar && produtoId ? (
        <Link to="/admin/cadastros/produtos/novo" search={{ ref, copiar: produtoId }} className="admin-btn mt-3 w-fit">
          <Plus aria-hidden className="size-4" /> Novo cadastro com esta referência (preço novo)
        </Link>
      ) : null}
    </div>
  );
}
