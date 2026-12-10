/** 0462 — Navegação do Estoque: Saldos · Notas fiscais · Pedidos de compra · Produtos · Estoque comercial (0492). */
import { Link, useRouterState } from "@tanstack/react-router";
import { Boxes, FileText, Gift, PackageSearch, ShoppingCart } from "lucide-react";

const AREAS = [
  { to: "/admin/estoque", rotulo: "Saldos e movimentos", Icone: Boxes },
  { to: "/admin/estoque/notas", rotulo: "Notas fiscais", Icone: FileText },
  { to: "/admin/estoque/compras", rotulo: "Pedidos de compra", Icone: ShoppingCart },
  { to: "/admin/estoque/produtos", rotulo: "Produtos", Icone: PackageSearch },
  { to: "/admin/estoque/comercial", rotulo: "Estoque comercial", Icone: Gift },
] as const;

export function EstoqueNav() {
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav aria-label="Áreas do estoque" className="flex gap-2 overflow-x-auto pb-1">
      {AREAS.map(({ to, rotulo, Icone }) => {
        const ativo = to === "/admin/estoque" ? caminho === to : caminho === to || caminho.startsWith(`${to}/`);
        return (
          <Link key={to} to={to} aria-current={ativo ? "page" : undefined}
            className={ativo
              ? "inline-flex shrink-0 items-center gap-2 rounded-[10px] bg-ink px-4 py-2 text-sm font-semibold text-warm-ivory"
              : "inline-flex shrink-0 items-center gap-2 rounded-[10px] border border-line px-4 py-2 text-sm font-semibold text-ledger-muted hover:bg-surface-muted"}>
            <Icone aria-hidden className="size-4" />{rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
