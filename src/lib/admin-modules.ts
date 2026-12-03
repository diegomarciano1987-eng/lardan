import type { AppRole } from "@/lib/session";
import type { Capability } from "@/lib/capabilities";
import {
  LayoutDashboard,
  MapPinned,
  MapPin,
  Globe2,
  Tag,
  Boxes,
  BriefcaseBusiness,
  WalletCards,
  UsersRound,
  ContactRound,
  UserRoundSearch,
  CloudUpload,
  BellRing,
  ShieldCheck,
  GraduationCap,
  ChartNoAxesCombined,
  FileClock,
  History,
  SlidersHorizontal,
  Store,
  Plug,
  LifeBuoy,
  Megaphone,
  type LucideIcon,
  FileText,
  ShoppingCart,
  PackageSearch,
} from "lucide-react";

/**
 * Estado real do módulo.
 * ativo         — rota real, dados reais
 * em_construcao — rota informativa com estado vazio honesto
 * em_breve      — sem rota, item desabilitado
 */
export type ModuleState = "ativo" | "em_construcao" | "em_breve";
// Consultoras, Representantes, Clientes e Vendas saíram do menu: já existem em Cadastros, Rede, Maletas, Cobrança e PDV.

export interface AdminModule {
  slug: string;
  /** Ausente quando o módulo ainda não tem rota operacional. */
  path?: string;
  label: string;
  description: string;
  icon: LucideIcon;
  roles: AppRole[];
  /** Permissão única exigida (espelha role_capabilities no banco). */
  capability?: Capability;
  state: ModuleState;
  /** Especificação exibida em módulos não ativos. */
  spec?: string;
}

const ALL_STAFF: AppRole[] = [
  "master",
  "diretoria",
  "marketing",
  "suporte",
  "financeiro",
  "cobranca",
  "estoque",
  "montagem",
  "qualidade",
];

const CONTENT: AppRole[] = ["master", "diretoria", "marketing"];
const STOCK: AppRole[] = ["master", "diretoria", "estoque"];
const FINANCE: AppRole[] = ["master", "diretoria", "financeiro"];

export const ADMIN_MODULES: AdminModule[] = [
  {
    slug: "visao-geral",
    path: "/admin",
    label: "Visão Geral",
    description: "Movimentação de estoque, finanças e operações da rede em um só lugar.",
    icon: LayoutDashboard,
    roles: ALL_STAFF,
    state: "ativo",
  },
  {
    slug: "financeiro",
    path: "/admin/financeiro",
    label: "Financeiro",
    description: "Contas, títulos, parcelas, baixas e conciliação.",
    icon: WalletCards,
    roles: FINANCE,
    capability: "finance.view",
    state: "ativo",
    spec: "Contas a pagar e a receber com parcelas, baixas parciais, estorno com motivo, conciliação manual e painéis de aging. Valores sempre em centavos; cancelamento é evento registrado.",
  },
  {
    slug: "produtos",
    path: "/admin/cadastros/produtos",
    label: "Produtos",
    description: "Produtos, variantes, categorias, coleções e galeria de imagens.",
    icon: Tag,
    roles: [...CONTENT, "estoque"],
    capability: "catalog.view",
    state: "ativo",
    spec: "Ficha completa do produto, variantes com SKU único, preço público autorizado item a item, galeria com texto alternativo e fluxo rascunho/publicar. Nada é excluído: tudo vira arquivo.",
  },
  {
    slug: "biblioteca",
    path: "/admin/biblioteca",
    label: "Biblioteca LARDAN",
    description: "Artes da semana para stories, feed e status das consultoras: envio, publicação e arquivo.",
    icon: Megaphone,
    roles: CONTENT,
    state: "ativo",
  },
  {
    slug: "crm-candidaturas",
    path: "/admin/candidaturas",
    label: "Captação",
    description:
      "Captação de consultoras: candidatas do site (Seja Lardan) e as captadas pelos representantes, com teste, consulta de crédito, funil e histórico.",
    icon: UserRoundSearch,
    roles: ["master", "diretoria", "marketing", "suporte"],
    capability: "candidaturas.view",
    state: "ativo",
  },
  {
    slug: "site",
    path: "/admin/site",
    label: "Site",
    description:
      "Central da Vitrine: curadoria, publicação e ações em massa sobre o catálogo do site.",
    icon: Globe2,
    roles: CONTENT,
    capability: "site.manage",
    state: "ativo",
  },
  {
    slug: "ajuda",
    path: "/admin/ajuda",
    label: "Central de Ajuda",
    description: "Artigos de ajuda das consultoras e do público: rascunho, publicação e revisão.",
    icon: LifeBuoy,
    roles: CONTENT,
    state: "ativo",
  },
  {
    slug: "cadastros",
    path: "/admin/cadastros",
    label: "Cadastro",
    description: "Porta única de pessoas, empresas, produtos e estruturas da operação.",
    icon: ContactRound,
    roles: [...CONTENT, "estoque", "financeiro", "suporte"],
    capability: "registry.view",
    state: "ativo",
    spec: "Central de Cadastros: identidade canônica de pessoas e organizações, papéis acumuláveis, busca inteligente no servidor, detecção de duplicidades e conversão de candidata em consultora. Nunca duplica registros dos módulos especializados.",
  },
  {
    slug: "estoque",
    path: "/admin/estoque",
    label: "Estoque",
    description: "Saldos, razão de movimentações, reservas e inventário.",
    icon: Boxes,
    roles: STOCK,
    capability: "stock.view",
    state: "ativo",
    spec: "Razão imutável de movimentações, saldo calculado em transação, recebimento com custo, kardex por item, transferência entre locais, reserva com prazo e inventário com divergência. Nenhum saldo é editado diretamente.",
  },
  {
    slug: "rede",
    path: "/admin/rede",
    label: "Inteligência da Rede",
    description:
      "Mapa territorial da rede: onde a Lardan está, onde concentra e onde ainda não chegou.",
    icon: MapPinned,
    roles: [...CONTENT, "suporte"],
    capability: "partners.view",
    state: "ativo",
    spec: "Mapa por estado e município com dados reais de cadastro, camadas de quantidade, ativas e concentração aproximada, painel de território e leitura de cobertura. Endereço residencial nunca é exibido.",
  },
  {
    slug: "maletas",
    path: "/admin/maletas",
    label: "Remessas",
    description: "Remessas por praça: montagem, conferência, expedição, cadeia de custódia e aceite das maletas.",
    icon: BriefcaseBusiness,
    roles: [...STOCK, "financeiro"],
    capability: "kit.view",
    state: "ativo",
    spec: "Toda transição é transacional no banco: conferência reserva estoque, expedição move para o local da maleta, aceite integral ou parcial registra divergências.",
  },
  {
    slug: "pracas",
    path: "/admin/pracas",
    label: "Praças",
    description: "Praças da operação: cadastro e consultoras por praça, base do BI territorial.",
    icon: MapPin,
    roles: [...STOCK, "montagem"],
    capability: "kit.view",
    state: "ativo",
  },
  {
    slug: "importacao",
    path: "/admin/importacao",
    label: "Importações",
    description:
      "Pessoas, consultoras, representantes, colaboradores, lojas, produtos e títulos, com simulação antes de gravar.",
    icon: CloudUpload,
    roles: STOCK,
    capability: "imports.run",
    state: "ativo",
    spec: "Assistente em etapas: envio, mapa de colunas, validação linha a linha, simulação e execução em lotes transacionais com retomada. Nada entra no catálogo sem homologação com arquivo de prova.",
  },
  {
    slug: "cobranca",
    path: "/admin/cobranca",
    label: "Cobrança",
    description: "Carteira de devedoras, promessas, régua D+1/3/7/15, agenda e BI de recuperação.",
    icon: BellRing,
    roles: ["master", "diretoria", "cobranca", "financeiro", "juridico"],
    state: "ativo",
  },
  // Diego, 13/11/2026: "Trocas e garantias" deixou de ser botão próprio — tudo dele agora fica dentro de Qualidade (abas).
  // Mesmo endereço e mesma permissão de antes, para ninguém perder acesso.
  {
    slug: "qualidade",
    path: "/admin/trocas-garantias",
    label: "Qualidade",
    description: "Conferência das maletas que voltam, trocas e garantias e conferência de peças.",
    icon: ShieldCheck,
    roles: ["master", "qualidade"],
    capability: "quality.view",
    state: "ativo",
  },
  {
    slug: "academy",
    label: "Academy",
    description: "Treinamento e materiais para a rede.",
    icon: GraduationCap,
    roles: ["master", "diretoria", "marketing"],
    capability: "site.manage",
    state: "em_breve",
  },
  {
    slug: "bi",
    label: "BI e Relatórios",
    description: "Relatórios consolidados e exportações autorizadas.",
    icon: ChartNoAxesCombined,
    roles: ["master", "diretoria", "financeiro"],
    capability: "finance.view",
    state: "em_breve",
  },
  {
    slug: "auditoria",
    path: "/admin/auditoria",
    label: "Auditoria",
    description: "Registro imutável de tudo que foi alterado, por quem e quando.",
    icon: FileClock,
    roles: ["master", "diretoria"],
    capability: "audit.view",
    state: "ativo",
  },
  {
    slug: "configuracoes",
    path: "/admin/configuracoes",
    label: "Configurações",
    description: "Usuários e papéis, integrações e parâmetros do sistema.",
    icon: SlidersHorizontal,
    roles: ["master", "diretoria"],
    capability: "audit.view",
    state: "ativo",
  },
  {
    slug: "acessos-consultoras",
    path: "/admin/acessos-consultoras",
    label: "Acessos das consultoras",
    description: "Quem tem login, e-mail, último acesso e definir senha nova.",
    icon: UsersRound,
    roles: ["master", "diretoria"],
    state: "ativo",
  },
  {
    slug: "usuarios",
    path: "/admin/usuarios",
    label: "Usuários e Convites",
    description: "Convites individuais, contas da equipe, papéis e segundo fator.",
    icon: UsersRound,
    roles: ALL_STAFF,
    state: "ativo",
  },
  {
    slug: "integracoes",
    path: "/admin/integracoes",
    label: "Integrações",
    description: "Asaas e demais conectores, preparados e desligados.",
    icon: Plug,
    roles: ["master", "diretoria"],
    capability: "audit.view",
    state: "em_construcao",
    spec: "Integração Asaas preparada com sinalizador desligado: contratos internos, fila de saída e caixa de entrada de webhooks com verificação de assinatura. Nenhuma cobrança é emitida nesta etapa.",
  },
  {
    slug: "pdv",
    path: "/admin/pdv",
    label: "PDV Loja",
    description: "Configuração das lojas: unidade, vendedoras, comissão, metas, maquininhas, preço e estoque.",
    icon: Store,
    roles: ["master", "diretoria"],
    state: "ativo",
  },

];

/** Módulos internos alcançáveis fora do menu inferior. */
export const ADMIN_SUBMODULES: AdminModule[] = [
  {
    slug: "avisos",
    path: "/admin/avisos",
    label: "Central de Avisos",
    description: "Novidades, avisos e promoções para as consultoras, com aviso crítico e lista de quem confirmou ciência.",
    icon: Megaphone,
    roles: CONTENT,
    state: "ativo",
  },
  {
    slug: "candidaturas-site",
    path: "/admin/candidaturas",
    label: "Captação",
    description:
      "Captação de consultoras: candidatas do site (Seja Lardan) e as captadas pelos representantes, com teste, consulta de crédito, funil e histórico.",
    icon: UserRoundSearch,
    roles: ["master", "diretoria", "marketing", "suporte"],
    capability: "candidaturas.view",
    state: "ativo",
  },
  {
    slug: "candidaturas",
    path: "/admin/leads",
    label: "Candidaturas e contatos (legado)",
    description: "Leads do Seja Lardan e mensagens do Contato, com protocolo.",
    icon: ContactRound,
    roles: ["master", "diretoria", "marketing", "suporte"],
    capability: "leads.view",
    state: "ativo",
  },
  {
    slug: "estoque-notas",
    path: "/admin/estoque/notas",
    label: "Notas fiscais de compra",
    description: "Notas emitidas contra o CNPJ da Lardan, puxadas da SEFAZ: conferir itens no XML e criar o pedido de compra.",
    icon: FileText,
    roles: STOCK,
    capability: "stock.view",
    state: "ativo",
  },
  {
    slug: "estoque-compras",
    path: "/admin/estoque/compras",
    label: "Pedidos de compra",
    description: "Pedido com o custo real; ao conferir a chegada, conclui e dá entrada no estoque.",
    icon: ShoppingCart,
    roles: STOCK,
    capability: "stock.view",
    state: "ativo",
  },
  {
    slug: "estoque-produtos",
    path: "/admin/estoque/produtos",
    label: "Produtos em estoque",
    description: "Saldo, a caminho, custo, preço e última compra de cada produto; botão Novo produto.",
    icon: PackageSearch,
    roles: STOCK,
    capability: "stock.view",
    state: "ativo",
  },
  {
    slug: "historico-jflex",
    path: "/admin/historico-jflex",
    label: "Histórico SmallData",
    description: "Importação e leitura do histórico antigo da rede. Somente leitura; só o Master importa.",
    icon: History,
    roles: ["master"],
    state: "ativo",
  },
];

export const ALL_MODULES = [...ADMIN_MODULES, ...ADMIN_SUBMODULES];

/** Módulo visível: a permissão do banco decide; papéis são só o desenho antigo. */
export function moduleAllowed(m: AdminModule, caps: string[], roles: AppRole[]): boolean {
  if (m.slug === "visao-geral") return roles.some((r) => ["master", "diretoria", "marketing", "suporte", "financeiro", "cobranca", "estoque", "montagem", "qualidade"].includes(r));
  if (m.capability) return caps.includes(m.capability);
  return m.roles.some((r) => roles.includes(r));
}

export function findModule(slug: string) {
  return ALL_MODULES.find((m) => m.slug === slug);
}

export const STATE_LABEL: Record<ModuleState, string> = {
  ativo: "Ativo",
  em_construcao: "Em construção",
  em_breve: "Em breve",
};
