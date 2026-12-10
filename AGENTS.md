<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Save roles atomically via protected audited RPCs. Full finance grants live in user_financial_access, never Master; preserve MFA. Why: no unrelated grants.
- Balances sum financial_account_movements through America/Sao_Paulo cutoff; never re-add saldo_inicial. All financial RPCs treat future movements as forecast. Why: no double/future cash.
- fin_dre separates unclassified titles, missing cost centers, non-DRE natures, open installments and unreconciled lines; gerencial uses fin_dre_base and matches net profit. Why: one calculation, distinct indicators.
- Installment competencia falls back to title; changes only via fin_installment_competencia_set with reason/event; DRE sums by installment. Why: recurring contracts span months.
- Count transfers once on outgoing side; report is_implantacao transfers separately while showing both movements. Why: no doubling, preserved reconciliation.
- Reconciliation creates titles via fin_title_create (origem conciliacao, id_externo extrato:<line>); fin_mesa_palpite learns only for new titles. Existing links preserve classification. Why: no reclassification/automatic settlement.
- Reconciliation fees are separate movements, never installment adjustments: receipt=line allocation-fee; payment=allocation+fee. Why: fees do not increase debt.
- Asaas PAYMENT_RECEIVED settles linked installments via asaas_baixa_automatica: gross, separate fee, key asaas:baixa:<account>:<charge>. Cash/refunds/disputes stay manual. Why: official idempotency.
- Isolated bench applies supabase/migrations and nonduplicated drizzle/migrations; exclusions: tests/isolado/pular.txt. Why: tools write to drizzle.
- Cheques use fin_cheque_* custody; no cheque status ever posts money (0449). Cash enters only through statement reconciliation settling the linked installment, which flips a depositado cheque to compensado (trigger on financial_allocations). Manual compensado needs a settled installment or a reason; fin_cheque_desfazer reverses legacy loose entries by counter-entry, never delete. fin_caixa_fatias is insert-only. Why: S/N-6 entered Sicoob twice.
- Card purchases hit DRE by purchase date/category; cartao_fatura payable is excluded from competencia; invoice payments split by line category. Why: no double counting.
- Historical fiado: service-only cob_fiado_importar, batch+line idempotency, receivable sistema_origem fiado_historico, FIADO-HIST asset outside DRE, immutable cob_fiado_linhas. Why: traceable debt, no inflated revenue.
- Consultant charges: consultora_pagamento_titulo on owned orders, valid CPF, Asaas actor consultora_cobranca_config.ator_user_id; sales_orders.pay_* offsets kit settlement. Why: no finance permissions.
- Approved cleanup: service-only fin_expurgo_* with fin_expurgo_backup/audit_logs; zero-sum cancelled reversals: fin_expurgo_titulos_estornados. Why: reversible.
- Asaas button/daily cron: /api/public/asaas/sync-matinal. asaas_conciliar_cobranca matches party/CPF/legacy first five externalReference digits only for unique person+value+due date or unique value within 60 days without competing charge; RECEIVED settles, cash manual. Why: no wrong match.
- Settlement reversal reverses its interest/discount; DFC nets reversal in original line; projected flow skips cheques represented by equal open receivable. Why: no residues/doubling.
- Date correction: fin_estorno_data_corrigir, expected date, reason, immutable snapshots, atomic settlement/movement updates; invalidate account/cashflow queries. Why: dated balances/concurrency.
- Merges: party_unificar after preview, atomic; preserve fiado/Asaas stage and moved IDs in party_unificacoes. Why: history/reversal.
- Read nested AGENTS.md (maletas/montagem/pre-baixa/pedido rules: src/components/admin/maletas/AGENTS.md). Glass architecture: src/components/admin/AGENTS.md. Why: isolate public UI.
- Consultant reads are owner-scoped; preserve paid-item after-sale snapshots; review never moves stock/money automatically. Why: privacy/official engines.
- pdv_como validates/audits real actor; no GRANT. Why: traceability.
- Biblioteca type is separate from social format; shared publication/storage policies. Why: preserve arts/privacy.
- Outside portfolio: name/code/status/debt only, restrito=true; blocked/departed cannot move portfolio/reactivate. Why: privacy/finance.
- With asaas_accounts.conta_cartao_receber_id set, settle there; asaas_cartao_creditar transfers to Asaas idempotently on/after credit_date, skipping reversed settlements. Empty preserves old behavior; asaas_baixa_pendentes sweeps lost-webhook credits. Why: accurate cash timing/recovery.
- All installment balances use fin_installment_saldo: amount + interest/fine - discount/abatement - allocations. Never valor minus allocations. Why: one balance.
- Test-kit cleanup: service-only kit_testes_cancelar, seven expected cycles/quantities, official transfers, immutable snapshots; retain history. Why: stock/remessas.
- SmallData rules (legado_*, BI, 0149 cockpit, maleta situation 0127, party code 0129, first montagem links 0136) live in drizzle/AGENTS.md; read it before touching legado_* or SmallData screens.
- Consultant commission tiers apply to the remessa total: UI uses comissaoPorRemessa (src/lib/comissao-maletas.ts) and consultora_ganhos sums every open cycle of the same remessa. Why: splitting kits lowers the tier.
- Product cost display (list column, ficha fields, suggested price) is gated by catalog.cost.view and fetched via product_costs_read, never by selecting cost_price_cents in list queries. Why: cost secrecy per profile.
- Operation-door login by collaborator code (0130): colab_acessos maps a numeric code to an auth user (synthetic e-mail colab-<code>@acesso.lardan.com.br when no real login); entrarPorCodigo signs in server-side with 5-try/15-min lockout and returns the session. Per-collaborator modules live in user_capabilities, written only via service-only colab_modulos_definir (Master, audited, whitelist colab_caps_permitidas — never users./access./finance.; finance only via user_financial_access); has_capability honors them only while the colab_acessos row is active; portaLiberada opens Operação by modules only when meu_acesso_colab() is true (consultora/representante also have capabilities). Login attempts are reserved atomically by colab_login_reservar (5/15 min, uniform error) and reset by colab_login_ok; codes never map to users with staff roles; a real-e-mail profile keeps its own password. Why: shared-floor staff without e-mail, module-level grants without new roles.
- Collaborator reads are representative-scoped before aggregation; writes require manage. Stock stays blocked; private reservation helpers run only inside official kit engines. Why: privacy and preserved montagem.
- Shared-database test suites (tests/security/harness.ts users) are disabled unless LARDAN_PERMITIR_HOMOLOG_BASE_REAL=sim; validate with tests/isolado. Why: official operation, no HOMOLOG rows in production.
- SEO limits live in seo-texts/pageMeta, not visible content; sitemap dates are authoritative and read errors surface. Consolidated guides reuse source content; legacy URLs redirect 301 outside the published registry; indexes omit empty product files. Why: honest signals, preserved content, one guide URL.
- Keep llms.txt generated by public-text with link formatting isolated in llms-format; date is an editorial revision date, not request time. Why: preserve approved prose and reproducible output.
- Gate public GA in analytics and before ERP navigation; disable automatic events on private paths. Why: separate site visits from operation.
- Reconciliation idempotency keys skip estornada rows via fin_reconcile_chave_livre (suffix :refeita:N), so redoing after undo posts again while double clicks stay idempotent. Why: undo must not turn retries into silent no-ops.
- Network city map plots every consultant (no coordinate → city center, dashed); geocoding geo-2 lives in geocode.server (street+city+UF via Nominatim, then CEP, then city center; never names/numbers), queued by geo_fila_proxima and drained by /api/public/rede/localizar every minute; municipality counts group by IBGE code. Why: spellings and missing coordinates hid consultants.
- Order references resolve variant override then product label reference via peca_referencia_etiqueta; printed order phone resolves authenticated user override with global fallback, while montage authorship stays event-based. Consultant acceptance gate reads owner-scoped pending cycles and releases only after official receipt/acceptance or signed finalization; minimum-sales notice is informational. Why: faithful labels, session isolation and no fabricated acceptance or new commercial enforcement.
- Consultant nav: shared query options + optimistic selection synced with Router; progress uses remessa earnings RPC. Why: latency, no duplicate math.
- Data-only fiscal issuer packages use the data execution tool and retain their SQL under db/aplicados; issuer identity lookup excludes officially merged duplicate IDs, not historical documents. Why: preserve migration history and merge traceability.
- Demo/video data is tagged products.tags 'demo-video' (draft products, DEMO-xx codes, kit 'Maleta DEMO vídeos', photos in media/demo-video) and never touches stock or finance; remove it by that tag. Why: keep fictitious recording data isolated and reversible.
- Consultant rep comes from praça only if one active rep serves it (consultora_rep_pela_praca + trigger); shared praças stay manual (rede_auditoria_sem_representante). Why: no guessing.
- Central de Leads: leads INSERT trigger queues frozen payload in service-only central_leads_fila; cron /api/public/central-leads/enviar sends creation only; 401 pauses. Why: CRM save independent; Central is permanent archive.
- Barcodes 5-digit seq (never EAN-13); barcode/ref unique incl. product×variant (codigo_unico_guarda). Why: Argox, scans.
- Signed-document rules: src/lib/zapsign/AGENTS.md. Why: privacy.
- SmallData remessa transfer preview verifies the legacy representative CPF against the destination representative document, without rewriting legacy party links; apply consumes the same preview. A missing-document exception for 924/925 requires an exact representative/remessa audit authorization by the executing Master, a unique active representative name and expires after one day. Why: preserve identity and portfolio scope without permanent bypasses.
- RLS: (SELECT fn(auth.uid())) wrappers. Why: per-row load.
- Collaborator login (0372) accepts code or colab_acessos.usuario (unique, lowercase, set only via audited colab_acesso_usuario_definir); 0485 closes pre-login code↔username lookup. Extra scope lives in service-only colab_escopos (rede_toda/representantes/pracas, Master via colab_escopo_definir); all colab_* scope helpers use colab_reps()/colab_pracas_extra(), never colab_rep() alone. Why: one scope path without exposing identifiers.
- Judicial statement reconciliation uses fin_mesa_alvara_conciliar atomically over the shared official alvará engine and existing-settlement linking; surplus requires explicit interest, excluded from final-discount progress. Undo skips a settlement already reversed and only releases its statement link. Why: no duplicate cash, premature discount or trapped statement line.
- Consultant "ativa" counts treat parties.status ativo and aprovado alike (0391); consultora_ativar_por_movimento also turns em_analise/rascunho into aprovado (0390). Why: approved consultants with a maleta must count as active.
- Captação rules (0395 channels and automatic decision, 0398 approval gate and documents, 0441 only credit holds a site candidate) live in src/lib/captacao/AGENTS.md; read it before touching captacao_* or rep_candidata_*. Why: one place for the funnel rules.

- Settlement module lives in src/components/acertos and uses protected acerto_* RPCs over the existing pre-baixa and Asaas engines; never introduce parallel settlement math. Combined payments reserve cheque custody through asaas_saldo_cobravel, never as a settlement. Why: shared totals, portfolio authorization and audited cash.

- Reports use rel_* and print-only branding. Why: one financial source.

- Every closed maleta acerto is a Lardan sale: venda_codigo(kit code, cycle_no) turns MAL-00738 into VEN-00738 (VEN-00738-2 for a reused kit's second cycle). Commissions, acertos and vendas read kit_pre_baixas through vendas_base/acertos_resultado/comissoes_consultoras (0455); the Conta Azul "COMISSÃO CONSULTORAS" account is history only. The sale NF-e is 1/3 of the retail price of each piece sold (src/lib/focus/nfe.ts). Why: one sale code and one commission source from the acerto.

- Purchases (0462): Estoque › Notas fiscais pulls notes issued against the Lardan CNPJ from Focus; Pedido de compra (PC-xxxxx) is the only path from a note to stock, and cost is the order's real cost, never the note's fiscal value; nothing is deleted. Details: src/lib/compras/AGENTS.md. Why: notes arrive at a fraction of the real value, so the order carries the truth.

- Finalized acerto reopening: Master via acerto_reabrir; the cycle's representative only via server fn acertoReabrirComSenha, which re-checks the session's own login and password server-side before the service-only acerto_reabrir_representante (0514). Never grant that RPC to authenticated. Why: the password must be enforced on the server, not by the screen.
