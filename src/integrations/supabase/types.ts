export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      access_grantable_roles: {
        Row: {
          created_at: string
          created_by: string | null
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      access_invite_events: {
        Row: {
          actor_id: string | null
          created_at: string
          evento: string
          id: string
          invite_id: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          evento: string
          id?: string
          invite_id: string
          payload?: NonNullable<Json>
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          evento?: string
          id?: string
          invite_id?: string
          payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "access_invite_events_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "access_invites"
            referencedColumns: ["id"]
          },
        ]
      }
      access_invites: {
        Row: {
          aceito_at: string | null
          aceito_por: string | null
          created_at: string
          created_by: string | null
          email: string
          envios: number
          expires_at: string
          id: string
          party_id: string
          revogado_at: string | null
          revogado_por: string | null
          roles: Database["public"]["Enums"]["app_role"][]
          status: string
          tentativas: number
          token_hash: string
          ultimo_envio_at: string | null
          ultimo_erro: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aceito_at?: string | null
          aceito_por?: string | null
          created_at?: string
          created_by?: string | null
          email: string
          envios?: number
          expires_at?: string
          id?: string
          party_id: string
          revogado_at?: string | null
          revogado_por?: string | null
          roles: Database["public"]["Enums"]["app_role"][]
          status?: string
          tentativas?: number
          token_hash: string
          ultimo_envio_at?: string | null
          ultimo_erro?: string | null
          updated_at?: string
        }
        Update: {
          aceito_at?: string | null
          aceito_por?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          envios?: number
          expires_at?: string
          id?: string
          party_id?: string
          revogado_at?: string | null
          revogado_por?: string | null
          roles?: Database["public"]["Enums"]["app_role"][]
          status?: string
          tentativas?: number
          token_hash?: string
          ultimo_envio_at?: string | null
          ultimo_erro?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_invites_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_invites_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_invites_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      access_security_settings: {
        Row: {
          id: boolean
          mfa_obrigatorio: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          mfa_obrigatorio?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          mfa_obrigatorio?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      acerto_cartao_baixas: {
        Row: {
          cartao_id: string
          created_at: string
          id: string
          settlement_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          cartao_id: string
          created_at?: string
          id?: string
          settlement_id: string
          valor_cents: number
        }
        Update: {
          cartao_id?: string
          created_at?: string
          id?: string
          settlement_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "acerto_cartao_baixas_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "acerto_cartoes"
            referencedColumns: ["id"]
          },
        ]
      }
      acerto_cartoes: {
        Row: {
          cancelado_em: string | null
          cancelado_motivo: string | null
          cancelado_por: string | null
          chave: string
          comprovante: string | null
          conciliado_cents: number
          created_at: string
          created_by: string | null
          cycle_id: string
          id: string
          installment_id: string
          observacao: string | null
          parcelas: number
          party_id: string | null
          status: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          cancelado_em?: string | null
          cancelado_motivo?: string | null
          cancelado_por?: string | null
          chave: string
          comprovante?: string | null
          conciliado_cents?: number
          created_at?: string
          created_by?: string | null
          cycle_id: string
          id?: string
          installment_id: string
          observacao?: string | null
          parcelas: number
          party_id?: string | null
          status?: string
          valor_cents: number
        }
        Update: {
          cancelado_em?: string | null
          cancelado_motivo?: string | null
          cancelado_por?: string | null
          chave?: string
          comprovante?: string | null
          conciliado_cents?: number
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          id?: string
          installment_id?: string
          observacao?: string | null
          parcelas?: number
          party_id?: string | null
          status?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "acerto_cartoes_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "acerto_cartoes_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
        ]
      }
      acerto_contabil: {
        Row: {
          a_pagar_cents: number | null
          adiantado_cents: number | null
          app_cents: number | null
          atualizado_em: string
          chave: string
          comissao_cents: number | null
          comissao_title_id: string | null
          comp_pag_id: string | null
          comp_rec_id: string | null
          compensado_cents: number | null
          competencia: string | null
          erro: string | null
          pre_baixas: string[]
          retida_cents: number | null
          retida_title_id: string | null
          situacao: string
          titulos_cents: number | null
          vendido_cents: number | null
          versao: number
        }
        ComputedFields: never
        Insert: {
          a_pagar_cents?: number | null
          adiantado_cents?: number | null
          app_cents?: number | null
          atualizado_em?: string
          chave: string
          comissao_cents?: number | null
          comissao_title_id?: string | null
          comp_pag_id?: string | null
          comp_rec_id?: string | null
          compensado_cents?: number | null
          competencia?: string | null
          erro?: string | null
          pre_baixas: string[]
          retida_cents?: number | null
          retida_title_id?: string | null
          situacao?: string
          titulos_cents?: number | null
          vendido_cents?: number | null
          versao?: number
        }
        Update: {
          a_pagar_cents?: number | null
          adiantado_cents?: number | null
          app_cents?: number | null
          atualizado_em?: string
          chave?: string
          comissao_cents?: number | null
          comissao_title_id?: string | null
          comp_pag_id?: string | null
          comp_rec_id?: string | null
          compensado_cents?: number | null
          competencia?: string | null
          erro?: string | null
          pre_baixas?: string[]
          retida_cents?: number | null
          retida_title_id?: string | null
          situacao?: string
          titulos_cents?: number | null
          vendido_cents?: number | null
          versao?: number
        }
        Relationships: []
      }
      acerto_juntos: {
        Row: {
          acerto_cents: number
          acerto_installment_id: string | null
          chave: string
          cobrancas_canceladas: NonNullable<Json>
          created_at: string
          criado_por: string
          cycle_id: string
          dinheiro_cents: number
          encargos_cents: number
          forma: string | null
          id: string
          installment_ids: string[]
          itens: NonNullable<Json>
          party_id: string
          principal_cents: number
          recibo_numero: number | null
          restante_cents: number
          settlement_id: string | null
          simulacao_id: string | null
          total_cents: number
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          acerto_cents: number
          acerto_installment_id?: string | null
          chave: string
          cobrancas_canceladas?: NonNullable<Json>
          created_at?: string
          criado_por: string
          cycle_id: string
          dinheiro_cents?: number
          encargos_cents: number
          forma?: string | null
          id?: string
          installment_ids: string[]
          itens: NonNullable<Json>
          party_id: string
          principal_cents: number
          recibo_numero?: number | null
          restante_cents?: number
          settlement_id?: string | null
          simulacao_id?: string | null
          total_cents: number
          vencimento?: string | null
        }
        Update: {
          acerto_cents?: number
          acerto_installment_id?: string | null
          chave?: string
          cobrancas_canceladas?: NonNullable<Json>
          created_at?: string
          criado_por?: string
          cycle_id?: string
          dinheiro_cents?: number
          encargos_cents?: number
          forma?: string | null
          id?: string
          installment_ids?: string[]
          itens?: NonNullable<Json>
          party_id?: string
          principal_cents?: number
          recibo_numero?: number | null
          restante_cents?: number
          settlement_id?: string | null
          simulacao_id?: string | null
          total_cents?: number
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acerto_juntos_acerto_installment_id_fkey"
            columns: ["acerto_installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "acerto_juntos_acerto_installment_id_fkey"
            columns: ["acerto_installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acerto_juntos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acerto_juntos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acerto_juntos_simulacao_id_fkey"
            columns: ["simulacao_id"]
            isOneToOne: false
            referencedRelation: "cob_simulacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      acerto_rascunhos: {
        Row: {
          cycle_id: string
          leituras: NonNullable<Json>
          pecas: number
          salvo_em: string
          salvo_por: string | null
        }
        ComputedFields: never
        Insert: {
          cycle_id: string
          leituras: NonNullable<Json>
          pecas?: number
          salvo_em?: string
          salvo_por?: string | null
        }
        Update: {
          cycle_id?: string
          leituras?: NonNullable<Json>
          pecas?: number
          salvo_em?: string
          salvo_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acerto_rascunhos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acerto_rascunhos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      acerto_remarcacao_respostas: {
        Row: {
          cycle_id: string
          pecas: number
          respondido_em: string
          respondido_por: string | null
          resposta: string
        }
        ComputedFields: never
        Insert: {
          cycle_id: string
          pecas?: number
          respondido_em?: string
          respondido_por?: string | null
          resposta: string
        }
        Update: {
          cycle_id?: string
          pecas?: number
          respondido_em?: string
          respondido_por?: string | null
          resposta?: string
        }
        Relationships: [
          {
            foreignKeyName: "acerto_remarcacao_respostas_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acerto_remarcacao_respostas_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_accounts: {
        Row: {
          ambiente_provedor: string | null
          billing_default: boolean
          config_status: string
          config_version: number
          conta_cartao_receber_id: string | null
          created_at: string
          cutover_date: string | null
          environment: string
          external_account_id: string | null
          financial_account_id: string | null
          id: string
          invoice_host_confirmed: boolean
          is_active: boolean
          label: string
          last_error: string | null
          last_error_at: string | null
          last_success_at: string | null
          last_sync_at: string | null
          last_sync_cursor: string | null
          modo_execucao: string
          note: string | null
          opening_balance_handled: boolean
          opening_balance_strategy: string
          owner_entity_id: string | null
          secret_ref: string | null
          state: string
          updated_at: string
          webhook_secret_ref: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente_provedor?: string | null
          billing_default?: boolean
          config_status?: string
          config_version?: number
          conta_cartao_receber_id?: string | null
          created_at?: string
          cutover_date?: string | null
          environment: string
          external_account_id?: string | null
          financial_account_id?: string | null
          id?: string
          invoice_host_confirmed?: boolean
          is_active?: boolean
          label: string
          last_error?: string | null
          last_error_at?: string | null
          last_success_at?: string | null
          last_sync_at?: string | null
          last_sync_cursor?: string | null
          modo_execucao?: string
          note?: string | null
          opening_balance_handled?: boolean
          opening_balance_strategy?: string
          owner_entity_id?: string | null
          secret_ref?: string | null
          state?: string
          updated_at?: string
          webhook_secret_ref?: string | null
        }
        Update: {
          ambiente_provedor?: string | null
          billing_default?: boolean
          config_status?: string
          config_version?: number
          conta_cartao_receber_id?: string | null
          created_at?: string
          cutover_date?: string | null
          environment?: string
          external_account_id?: string | null
          financial_account_id?: string | null
          id?: string
          invoice_host_confirmed?: boolean
          is_active?: boolean
          label?: string
          last_error?: string | null
          last_error_at?: string | null
          last_success_at?: string | null
          last_sync_at?: string | null
          last_sync_cursor?: string | null
          modo_execucao?: string
          note?: string | null
          opening_balance_handled?: boolean
          opening_balance_strategy?: string
          owner_entity_id?: string | null
          secret_ref?: string | null
          state?: string
          updated_at?: string
          webhook_secret_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_accounts_conta_cartao_receber_id_fkey"
            columns: ["conta_cartao_receber_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_accounts_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_accounts_owner_entity_id_fkey"
            columns: ["owner_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_adiantamento_usos: {
        Row: {
          adiantamento_id: string
          criado_em: string
          criado_por: string | null
          id: string
          momento: string
          pre_baixa_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          adiantamento_id: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          momento: string
          pre_baixa_id: string
          valor_cents: number
        }
        Update: {
          adiantamento_id?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          momento?: string
          pre_baixa_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "asaas_adiantamento_usos_adiantamento_id_fkey"
            columns: ["adiantamento_id"]
            isOneToOne: false
            referencedRelation: "asaas_maleta_adiantamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_adiantamento_usos_pre_baixa_id_fkey"
            columns: ["pre_baixa_id"]
            isOneToOne: false
            referencedRelation: "kit_pre_baixas"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_auto_config: {
        Row: {
          boleto_chart_id: string | null
          corte: string
          extrato_ligado: boolean
          favorecido_party_id: string | null
          id: boolean
          judicial_chart_id: string | null
          judicial_cost_center_id: string | null
          juros_max_cents: number
          juros_max_pct: number
          ligado: boolean
          negativacao_chart_id: string | null
          notificacao_chart_id: string | null
          notificacao_cost_center_id: string | null
          tarifa_chart_id: string | null
          tarifa_cost_center_id: string | null
          transferencias_ligado: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          boleto_chart_id?: string | null
          corte?: string
          extrato_ligado?: boolean
          favorecido_party_id?: string | null
          id?: boolean
          judicial_chart_id?: string | null
          judicial_cost_center_id?: string | null
          juros_max_cents?: number
          juros_max_pct?: number
          ligado?: boolean
          negativacao_chart_id?: string | null
          notificacao_chart_id?: string | null
          notificacao_cost_center_id?: string | null
          tarifa_chart_id?: string | null
          tarifa_cost_center_id?: string | null
          transferencias_ligado?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          boleto_chart_id?: string | null
          corte?: string
          extrato_ligado?: boolean
          favorecido_party_id?: string | null
          id?: boolean
          judicial_chart_id?: string | null
          judicial_cost_center_id?: string | null
          juros_max_cents?: number
          juros_max_pct?: number
          ligado?: boolean
          negativacao_chart_id?: string | null
          notificacao_chart_id?: string | null
          notificacao_cost_center_id?: string | null
          tarifa_chart_id?: string | null
          tarifa_cost_center_id?: string | null
          transferencias_ligado?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      asaas_auto_decisoes: {
        Row: {
          acao: string
          actor_id: string | null
          atualizado_em: string
          charge_id: string
          criado_em: string
          desfeito_em: string | null
          desfeito_motivo: string | null
          desfeito_por: string | null
          detalhe: NonNullable<Json>
          id: string
          installment_id: string | null
          juros_cents: number
          motivo: string
          party_id: string | null
          settlement_id: string | null
          tentativas: number
          title_id: string | null
          valor_cents: number | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          actor_id?: string | null
          atualizado_em?: string
          charge_id: string
          criado_em?: string
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          detalhe?: NonNullable<Json>
          id?: string
          installment_id?: string | null
          juros_cents?: number
          motivo: string
          party_id?: string | null
          settlement_id?: string | null
          tentativas?: number
          title_id?: string | null
          valor_cents?: number | null
        }
        Update: {
          acao?: string
          actor_id?: string | null
          atualizado_em?: string
          charge_id?: string
          criado_em?: string
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          detalhe?: NonNullable<Json>
          id?: string
          installment_id?: string | null
          juros_cents?: number
          motivo?: string
          party_id?: string | null
          settlement_id?: string | null
          tentativas?: number
          title_id?: string | null
          valor_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_auto_decisoes_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_auto_extrato: {
        Row: {
          actor_id: string | null
          charge_id: string | null
          chave: string
          criado_em: string
          desfeito_em: string | null
          desfeito_motivo: string | null
          desfeito_por: string | null
          detalhe: NonNullable<Json>
          financial_account_id: string | null
          id: string
          line_ids: string[]
          motivo: string
          reconciliation_id: string | null
          tipo: string
          title_id: string | null
          transfer_id: string | null
          valor_cents: number | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          charge_id?: string | null
          chave: string
          criado_em?: string
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          detalhe?: NonNullable<Json>
          financial_account_id?: string | null
          id?: string
          line_ids?: string[]
          motivo: string
          reconciliation_id?: string | null
          tipo: string
          title_id?: string | null
          transfer_id?: string | null
          valor_cents?: number | null
        }
        Update: {
          actor_id?: string | null
          charge_id?: string | null
          chave?: string
          criado_em?: string
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          detalhe?: NonNullable<Json>
          financial_account_id?: string | null
          id?: string
          line_ids?: string[]
          motivo?: string
          reconciliation_id?: string | null
          tipo?: string
          title_id?: string | null
          transfer_id?: string | null
          valor_cents?: number | null
        }
        Relationships: []
      }
      asaas_baixas_outra_forma: {
        Row: {
          actor_id: string
          cancel_erro: string | null
          cancel_status: string
          cancel_tentativas: number
          charge_id: string
          comprovante_path: string | null
          created_at: string
          data: string
          financial_account_id: string
          forma: string
          id: string
          installment_id: string
          observacao: string | null
          settlement_id: string | null
          updated_at: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          cancel_erro?: string | null
          cancel_status?: string
          cancel_tentativas?: number
          charge_id: string
          comprovante_path?: string | null
          created_at?: string
          data: string
          financial_account_id: string
          forma: string
          id?: string
          installment_id: string
          observacao?: string | null
          settlement_id?: string | null
          updated_at?: string
          valor_cents: number
        }
        Update: {
          actor_id?: string
          cancel_erro?: string | null
          cancel_status?: string
          cancel_tentativas?: number
          charge_id?: string
          comprovante_path?: string | null
          created_at?: string
          data?: string
          financial_account_id?: string
          forma?: string
          id?: string
          installment_id?: string
          observacao?: string | null
          settlement_id?: string | null
          updated_at?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "asaas_baixas_outra_forma_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: true
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_cartao_varredura_log: {
        Row: {
          created_at: string
          id: string
          resultado: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          resultado: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          resultado?: NonNullable<Json>
        }
        Relationships: []
      }
      asaas_charge_changes: {
        Row: {
          actor_user_id: string | null
          campo: string
          charge_id: string
          created_at: string
          de: string | null
          id: string
          origem: string
          para: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          campo: string
          charge_id: string
          created_at?: string
          de?: string | null
          id?: string
          origem?: string
          para?: string | null
        }
        Update: {
          actor_user_id?: string | null
          campo?: string
          charge_id?: string
          created_at?: string
          de?: string | null
          id?: string
          origem?: string
          para?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_charge_changes_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_charge_intent_events: {
        Row: {
          actor_id: string | null
          created_at: string
          de: string | null
          detalhe: NonNullable<Json>
          id: string
          intent_id: string
          para: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          de?: string | null
          detalhe?: NonNullable<Json>
          id?: string
          intent_id: string
          para?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          de?: string | null
          detalhe?: NonNullable<Json>
          id?: string
          intent_id?: string
          para?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_charge_intent_events_intent_id_fkey"
            columns: ["intent_id"]
            isOneToOne: false
            referencedRelation: "asaas_charge_intents"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_charge_intents: {
        Row: {
          account_id: string
          acordo_parcela: number | null
          acordo_simulacao_id: string | null
          acrescimo_cartao_cents: number
          attempts: number
          billing_type: string
          charge_id: string | null
          content_hash: string
          created_at: string
          created_by: string | null
          criar_cliente: boolean
          customer_external_id: string | null
          due_date: string
          external_id: string | null
          failure_class: string | null
          failure_codes: string[] | null
          id: string
          idempotency_key: string
          installment_id: string
          internal_reference: string
          invoice_url: string | null
          last_error: string | null
          lease_until: string | null
          next_attempt_at: string | null
          parcelas_cartao: number | null
          party_id: string
          processing_at: string | null
          recuperacoes: number
          rejeicao_fase: string | null
          request_timeout_s: number
          resolved_at: string | null
          retomar_modo: string | null
          simulado: boolean
          state: string
          title_id: string
          updated_at: string
          value_cents: number
          worker: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          acordo_parcela?: number | null
          acordo_simulacao_id?: string | null
          acrescimo_cartao_cents?: number
          attempts?: number
          billing_type: string
          charge_id?: string | null
          content_hash: string
          created_at?: string
          created_by?: string | null
          criar_cliente?: boolean
          customer_external_id?: string | null
          due_date: string
          external_id?: string | null
          failure_class?: string | null
          failure_codes?: string[] | null
          id?: string
          idempotency_key: string
          installment_id: string
          internal_reference: string
          invoice_url?: string | null
          last_error?: string | null
          lease_until?: string | null
          next_attempt_at?: string | null
          parcelas_cartao?: number | null
          party_id: string
          processing_at?: string | null
          recuperacoes?: number
          rejeicao_fase?: string | null
          request_timeout_s?: number
          resolved_at?: string | null
          retomar_modo?: string | null
          simulado?: boolean
          state?: string
          title_id: string
          updated_at?: string
          value_cents: number
          worker?: string | null
        }
        Update: {
          account_id?: string
          acordo_parcela?: number | null
          acordo_simulacao_id?: string | null
          acrescimo_cartao_cents?: number
          attempts?: number
          billing_type?: string
          charge_id?: string | null
          content_hash?: string
          created_at?: string
          created_by?: string | null
          criar_cliente?: boolean
          customer_external_id?: string | null
          due_date?: string
          external_id?: string | null
          failure_class?: string | null
          failure_codes?: string[] | null
          id?: string
          idempotency_key?: string
          installment_id?: string
          internal_reference?: string
          invoice_url?: string | null
          last_error?: string | null
          lease_until?: string | null
          next_attempt_at?: string | null
          parcelas_cartao?: number | null
          party_id?: string
          processing_at?: string | null
          recuperacoes?: number
          rejeicao_fase?: string | null
          request_timeout_s?: number
          resolved_at?: string | null
          retomar_modo?: string | null
          simulado?: boolean
          state?: string
          title_id?: string
          updated_at?: string
          value_cents?: number
          worker?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_charge_intents_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charge_intents_acordo_simulacao_id_fkey"
            columns: ["acordo_simulacao_id"]
            isOneToOne: false
            referencedRelation: "cob_simulacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charge_intents_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charge_intents_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "asaas_charge_intents_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charge_intents_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charge_intents_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charge_intents_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "asaas_charge_intents_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_charge_matches: {
        Row: {
          charge_id: string
          created_at: string
          decidido_em: string | null
          decidido_por: string | null
          evidencia: NonNullable<Json>
          id: string
          installment_id: string
          motivo: string | null
          regra: string
          status: string
          title_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          charge_id: string
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          evidencia?: NonNullable<Json>
          id?: string
          installment_id: string
          motivo?: string | null
          regra: string
          status: string
          title_id: string
          updated_at?: string
        }
        Update: {
          charge_id?: string
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          evidencia?: NonNullable<Json>
          id?: string
          installment_id?: string
          motivo?: string | null
          regra?: string
          status?: string
          title_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_charge_matches_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charge_matches_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "asaas_charge_matches_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charge_matches_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_charge_sync_runs: {
        Row: {
          account_id: string
          ate: string
          atualizadas: number
          concluido_em: string | null
          cursor: Json | null
          de: string
          erro: string | null
          filtro: string
          id: string
          iniciado_em: string
          iniciado_por: string | null
          inseridas: number
          paginas: number
          recebidas: number
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          ate: string
          atualizadas?: number
          concluido_em?: string | null
          cursor?: Json | null
          de: string
          erro?: string | null
          filtro: string
          id?: string
          iniciado_em?: string
          iniciado_por?: string | null
          inseridas?: number
          paginas?: number
          recebidas?: number
          status?: string
        }
        Update: {
          account_id?: string
          ate?: string
          atualizadas?: number
          concluido_em?: string | null
          cursor?: Json | null
          de?: string
          erro?: string | null
          filtro?: string
          id?: string
          iniciado_em?: string
          iniciado_por?: string | null
          inseridas?: number
          paginas?: number
          recebidas?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_charge_sync_runs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_charges: {
        Row: {
          account_id: string
          acrescimo_cartao_cents: number
          billing_type: string | null
          confirmed_date: string | null
          credit_date: string | null
          customer_external_id: string | null
          discount_cents: number | null
          due_date: string | null
          external_id: string
          external_status: string | null
          fee_cents: number | null
          fine_cents: number | null
          id: string
          imported_at: string
          installment_count: number | null
          installment_external_id: string | null
          installment_id: string | null
          installment_number: number | null
          interest_cents: number | null
          invoice_url: string | null
          linked_at: string | null
          linked_by: string | null
          net_value_cents: number | null
          party_id: string | null
          payment_date: string | null
          raw: NonNullable<Json>
          received_cents: number | null
          reconcile_note: string | null
          reconcile_status: string
          refunded_cents: number | null
          title_id: string | null
          updated_at: string
          value_cents: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          acrescimo_cartao_cents?: number
          billing_type?: string | null
          confirmed_date?: string | null
          credit_date?: string | null
          customer_external_id?: string | null
          discount_cents?: number | null
          due_date?: string | null
          external_id: string
          external_status?: string | null
          fee_cents?: number | null
          fine_cents?: number | null
          id?: string
          imported_at?: string
          installment_count?: number | null
          installment_external_id?: string | null
          installment_id?: string | null
          installment_number?: number | null
          interest_cents?: number | null
          invoice_url?: string | null
          linked_at?: string | null
          linked_by?: string | null
          net_value_cents?: number | null
          party_id?: string | null
          payment_date?: string | null
          raw?: NonNullable<Json>
          received_cents?: number | null
          reconcile_note?: string | null
          reconcile_status?: string
          refunded_cents?: number | null
          title_id?: string | null
          updated_at?: string
          value_cents?: number
        }
        Update: {
          account_id?: string
          acrescimo_cartao_cents?: number
          billing_type?: string | null
          confirmed_date?: string | null
          credit_date?: string | null
          customer_external_id?: string | null
          discount_cents?: number | null
          due_date?: string | null
          external_id?: string
          external_status?: string | null
          fee_cents?: number | null
          fine_cents?: number | null
          id?: string
          imported_at?: string
          installment_count?: number | null
          installment_external_id?: string | null
          installment_id?: string | null
          installment_number?: number | null
          interest_cents?: number | null
          invoice_url?: string | null
          linked_at?: string | null
          linked_by?: string | null
          net_value_cents?: number | null
          party_id?: string | null
          payment_date?: string | null
          raw?: NonNullable<Json>
          received_cents?: number | null
          reconcile_note?: string | null
          reconcile_status?: string
          refunded_cents?: number | null
          title_id?: string | null
          updated_at?: string
          value_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "asaas_charges_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charges_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "asaas_charges_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charges_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charges_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_charges_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "asaas_charges_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_cliente_espelho: {
        Row: {
          account_id: string
          atualizado_em: string
          conferido_em: string | null
          customer_id: string
          diferencas: NonNullable<Json>
          enviado_em: string | null
          erro: string | null
          estado: string
          forcado_por: string | null
          forcar: boolean
          motivo: string | null
          party_id: string
          pedido_em: string
          reservado_em: string | null
          tentativas: number
          worker: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          atualizado_em?: string
          conferido_em?: string | null
          customer_id: string
          diferencas?: NonNullable<Json>
          enviado_em?: string | null
          erro?: string | null
          estado?: string
          forcado_por?: string | null
          forcar?: boolean
          motivo?: string | null
          party_id: string
          pedido_em?: string
          reservado_em?: string | null
          tentativas?: number
          worker?: string | null
        }
        Update: {
          account_id?: string
          atualizado_em?: string
          conferido_em?: string | null
          customer_id?: string
          diferencas?: NonNullable<Json>
          enviado_em?: string | null
          erro?: string | null
          estado?: string
          forcado_por?: string | null
          forcar?: boolean
          motivo?: string | null
          party_id?: string
          pedido_em?: string
          reservado_em?: string | null
          tentativas?: number
          worker?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_cliente_espelho_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "asaas_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_cliente_espelho_log: {
        Row: {
          actor_id: string | null
          campos: NonNullable<Json>
          criado_em: string
          customer_id: string
          external_id: string
          id: string
          origem: string
          party_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          campos: NonNullable<Json>
          criado_em?: string
          customer_id: string
          external_id: string
          id?: string
          origem?: string
          party_id: string
        }
        Update: {
          actor_id?: string | null
          campos?: NonNullable<Json>
          criado_em?: string
          customer_id?: string
          external_id?: string
          id?: string
          origem?: string
          party_id?: string
        }
        Relationships: []
      }
      asaas_cobranca_cancelamentos: {
        Row: {
          actor_id: string
          charge_id: string
          created_at: string
          erro: string | null
          external_id: string
          id: string
          installment_id: string | null
          motivo: string
          resultado: string
          status_remoto: string | null
          valor_cents: number | null
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          charge_id: string
          created_at?: string
          erro?: string | null
          external_id: string
          id?: string
          installment_id?: string | null
          motivo: string
          resultado: string
          status_remoto?: string | null
          valor_cents?: number | null
          vencimento?: string | null
        }
        Update: {
          actor_id?: string
          charge_id?: string
          created_at?: string
          erro?: string | null
          external_id?: string
          id?: string
          installment_id?: string | null
          motivo?: string
          resultado?: string
          status_remoto?: string | null
          valor_cents?: number | null
          vencimento?: string | null
        }
        Relationships: []
      }
      asaas_customer_leases: {
        Row: {
          account_id: string
          attempt: number
          last_error: string | null
          lease_token: string
          lease_until: string
          party_id: string
          request_timeout_s: number
          state: string
          updated_at: string
          worker: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          attempt?: number
          last_error?: string | null
          lease_token?: string
          lease_until: string
          party_id: string
          request_timeout_s?: number
          state?: string
          updated_at?: string
          worker: string
        }
        Update: {
          account_id?: string
          attempt?: number
          last_error?: string | null
          lease_token?: string
          lease_until?: string
          party_id?: string
          request_timeout_s?: number
          state?: string
          updated_at?: string
          worker?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_customer_leases_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_customer_leases_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_customer_leases_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_customer_leases_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      asaas_customers: {
        Row: {
          account_id: string
          created_at: string
          doc: string | null
          email: string | null
          external_id: string
          id: string
          match_note: string | null
          match_status: string
          name: string | null
          party_id: string | null
          principal: boolean
          raw: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          doc?: string | null
          email?: string | null
          external_id: string
          id?: string
          match_note?: string | null
          match_status?: string
          name?: string | null
          party_id?: string | null
          principal?: boolean
          raw?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          doc?: string | null
          email?: string | null
          external_id?: string
          id?: string
          match_note?: string | null
          match_status?: string
          name?: string | null
          party_id?: string | null
          principal?: boolean
          raw?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_customers_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_customers_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_customers_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_customers_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      asaas_dinheiro_encerradas: {
        Row: {
          account_id: string
          charge_id: string
          due_date: string | null
          encerrada_em: string
          encerrada_por: string | null
          external_id: string
          id: string
          lote: string | null
          motivo: string
          origem: string
          party_id: string | null
          payment_date: string | null
          reaberta_em: string | null
          reaberta_motivo: string | null
          reaberta_por: string | null
          sugestoes_recusadas: string[]
          value_cents: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          charge_id: string
          due_date?: string | null
          encerrada_em?: string
          encerrada_por?: string | null
          external_id: string
          id?: string
          lote?: string | null
          motivo: string
          origem: string
          party_id?: string | null
          payment_date?: string | null
          reaberta_em?: string | null
          reaberta_motivo?: string | null
          reaberta_por?: string | null
          sugestoes_recusadas?: string[]
          value_cents: number
        }
        Update: {
          account_id?: string
          charge_id?: string
          due_date?: string | null
          encerrada_em?: string
          encerrada_por?: string | null
          external_id?: string
          id?: string
          lote?: string | null
          motivo?: string
          origem?: string
          party_id?: string | null
          payment_date?: string | null
          reaberta_em?: string | null
          reaberta_motivo?: string | null
          reaberta_por?: string | null
          sugestoes_recusadas?: string[]
          value_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "asaas_dinheiro_encerradas_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_divergencia_alertas: {
        Row: {
          antes: NonNullable<Json>
          charge_id: string
          criado_em: string
          depois: NonNullable<Json>
          id: string
          installment_id: string | null
          party_id: string | null
          resolucao: string | null
          resolvido_em: string | null
          resolvido_por: string | null
          saldo_cents: number | null
          tipo: string
          title_id: string | null
        }
        ComputedFields: never
        Insert: {
          antes?: NonNullable<Json>
          charge_id: string
          criado_em?: string
          depois?: NonNullable<Json>
          id?: string
          installment_id?: string | null
          party_id?: string | null
          resolucao?: string | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          saldo_cents?: number | null
          tipo: string
          title_id?: string | null
        }
        Update: {
          antes?: NonNullable<Json>
          charge_id?: string
          criado_em?: string
          depois?: NonNullable<Json>
          id?: string
          installment_id?: string | null
          party_id?: string | null
          resolucao?: string | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          saldo_cents?: number | null
          tipo?: string
          title_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_divergencia_alertas_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_divergencia_alertas_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "asaas_divergencia_alertas_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_divergencia_alertas_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_espelho_pedidos: {
        Row: {
          actor_id: string | null
          antes: Json | null
          atendido_em: string | null
          created_at: string
          depois: Json | null
          id: string
          installment_id: string
          job_id: string | null
          motivo: string | null
          origem: string
          resultado: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          antes?: Json | null
          atendido_em?: string | null
          created_at?: string
          depois?: Json | null
          id?: string
          installment_id: string
          job_id?: string | null
          motivo?: string | null
          origem: string
          resultado?: string | null
          updated_at?: string
        }
        Update: {
          actor_id?: string | null
          antes?: Json | null
          atendido_em?: string | null
          created_at?: string
          depois?: Json | null
          id?: string
          installment_id?: string
          job_id?: string | null
          motivo?: string | null
          origem?: string
          resultado?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_espelho_pedidos_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "asaas_espelho_pedidos_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_espelho_pedidos_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "asaas_saldo_sync"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_event_types: {
        Row: {
          ajuste_ou_tarifa: string
          cria_baixa: boolean
          efeito_caixa: string
          efeito_preparatorio: string
          efeito_recebivel: string
          estado_externo: string | null
          estorno: string
          event: string
          familia: string
          nota: string | null
          revisao_manual: boolean
        }
        ComputedFields: never
        Insert: {
          ajuste_ou_tarifa?: string
          cria_baixa?: boolean
          efeito_caixa?: string
          efeito_preparatorio: string
          efeito_recebivel?: string
          estado_externo?: string | null
          estorno?: string
          event: string
          familia: string
          nota?: string | null
          revisao_manual?: boolean
        }
        Update: {
          ajuste_ou_tarifa?: string
          cria_baixa?: boolean
          efeito_caixa?: string
          efeito_preparatorio?: string
          efeito_recebivel?: string
          estado_externo?: string | null
          estorno?: string
          event?: string
          familia?: string
          nota?: string | null
          revisao_manual?: boolean
        }
        Relationships: []
      }
      asaas_events: {
        Row: {
          account_id: string
          attempts: number
          charge_external_id: string | null
          classification: string
          event: string
          event_at: string | null
          external_id: string
          id: string
          last_error: string | null
          locked_at: string | null
          locked_by: string | null
          next_attempt_at: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          received_at: string
          sequence_hint: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          attempts?: number
          charge_external_id?: string | null
          classification?: string
          event: string
          event_at?: string | null
          external_id: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          locked_by?: string | null
          next_attempt_at?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          sequence_hint?: string | null
          status?: string
        }
        Update: {
          account_id?: string
          attempts?: number
          charge_external_id?: string | null
          classification?: string
          event?: string
          event_at?: string | null
          external_id?: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          locked_by?: string | null
          next_attempt_at?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          sequence_hint?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_events_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_fantasmas: {
        Row: {
          actor_id: string | null
          charge_ids: string[]
          criado_em: string
          desfeito_em: string | null
          desfeito_motivo: string | null
          desfeito_por: string | null
          id: string
          installment_id: string
          motivo: string
          party_id: string | null
          saldo_cents: number
          title_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          charge_ids: string[]
          criado_em?: string
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          id?: string
          installment_id: string
          motivo: string
          party_id?: string | null
          saldo_cents: number
          title_id: string
          valor_cents: number
        }
        Update: {
          actor_id?: string | null
          charge_ids?: string[]
          criado_em?: string
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          id?: string
          installment_id?: string
          motivo?: string
          party_id?: string | null
          saldo_cents?: number
          title_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "asaas_fantasmas_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "asaas_fantasmas_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_fantasmas_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_import_findings: {
        Row: {
          charge_external_id: string | null
          created_at: string
          customer_external_id: string | null
          detalhe: NonNullable<Json>
          id: string
          resolvido: boolean
          run_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          charge_external_id?: string | null
          created_at?: string
          customer_external_id?: string | null
          detalhe?: NonNullable<Json>
          id?: string
          resolvido?: boolean
          run_id: string
          tipo: string
        }
        Update: {
          charge_external_id?: string | null
          created_at?: string
          customer_external_id?: string | null
          detalhe?: NonNullable<Json>
          id?: string
          resolvido?: boolean
          run_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_import_findings_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "asaas_import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_import_pages: {
        Row: {
          created_at: string
          has_more: boolean
          kept_count: number
          next_offset: number
          page_hash: string
          raw_count: number
          requested_limit: number
          requested_offset: number
          run_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          has_more: boolean
          kept_count: number
          next_offset: number
          page_hash: string
          raw_count: number
          requested_limit: number
          requested_offset: number
          run_id: string
        }
        Update: {
          created_at?: string
          has_more?: boolean
          kept_count?: number
          next_offset?: number
          page_hash?: string
          raw_count?: number
          requested_limit?: number
          requested_offset?: number
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_import_pages_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "asaas_import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_import_runs: {
        Row: {
          account_id: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          cursor: string | null
          duplicated: number
          failed: number
          finished_at: string | null
          has_more: boolean
          id: string
          imported: number
          kind: string
          last_page_hash: string | null
          last_page_next_offset: number | null
          last_page_offset: number | null
          last_page_raw_count: number | null
          mode: string
          offset_atual: number
          page: number
          page_size: number
          report: NonNullable<Json>
          simulado: boolean
          started_at: string | null
          status: string
          updated_at: string
          window_end: string | null
          window_start: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          cursor?: string | null
          duplicated?: number
          failed?: number
          finished_at?: string | null
          has_more?: boolean
          id?: string
          imported?: number
          kind?: string
          last_page_hash?: string | null
          last_page_next_offset?: number | null
          last_page_offset?: number | null
          last_page_raw_count?: number | null
          mode?: string
          offset_atual?: number
          page?: number
          page_size?: number
          report?: NonNullable<Json>
          simulado?: boolean
          started_at?: string | null
          status?: string
          updated_at?: string
          window_end?: string | null
          window_start?: string | null
        }
        Update: {
          account_id?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          cursor?: string | null
          duplicated?: number
          failed?: number
          finished_at?: string | null
          has_more?: boolean
          id?: string
          imported?: number
          kind?: string
          last_page_hash?: string | null
          last_page_next_offset?: number | null
          last_page_offset?: number | null
          last_page_raw_count?: number | null
          mode?: string
          offset_atual?: number
          page?: number
          page_size?: number
          report?: NonNullable<Json>
          simulado?: boolean
          started_at?: string | null
          status?: string
          updated_at?: string
          window_end?: string | null
          window_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_import_runs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_import_stage: {
        Row: {
          acao: string
          account_id: string
          charge_id: string | null
          classificacao: string
          created_at: string
          efetivado_at: string | null
          external_id: string
          id: string
          installment_id: string | null
          motivo: string | null
          party_id: string | null
          payload: NonNullable<Json>
          run_id: string
          tipo: string
          title_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acao?: string
          account_id: string
          charge_id?: string | null
          classificacao?: string
          created_at?: string
          efetivado_at?: string | null
          external_id: string
          id?: string
          installment_id?: string | null
          motivo?: string | null
          party_id?: string | null
          payload?: NonNullable<Json>
          run_id: string
          tipo: string
          title_id?: string | null
          updated_at?: string
        }
        Update: {
          acao?: string
          account_id?: string
          charge_id?: string | null
          classificacao?: string
          created_at?: string
          efetivado_at?: string | null
          external_id?: string
          id?: string
          installment_id?: string | null
          motivo?: string | null
          party_id?: string | null
          payload?: NonNullable<Json>
          run_id?: string
          tipo?: string
          title_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_import_stage_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_import_stage_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_import_stage_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "asaas_import_stage_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_import_stage_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_import_stage_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_import_stage_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "asaas_import_stage_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "asaas_import_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_import_stage_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_maleta_adiantamentos: {
        Row: {
          charge_id: string
          criado_em: string
          decisao_id: string | null
          desfeito_em: string | null
          desfeito_motivo: string | null
          id: string
          installment_id: string | null
          maletas: string[]
          party_id: string
          settlement_id: string | null
          title_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          charge_id: string
          criado_em?: string
          decisao_id?: string | null
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          id?: string
          installment_id?: string | null
          maletas?: string[]
          party_id: string
          settlement_id?: string | null
          title_id: string
          valor_cents: number
        }
        Update: {
          charge_id?: string
          criado_em?: string
          decisao_id?: string | null
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          id?: string
          installment_id?: string | null
          maletas?: string[]
          party_id?: string
          settlement_id?: string | null
          title_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "asaas_maleta_adiantamentos_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_saldo_sync: {
        Row: {
          aberto_cents: number
          acao: string
          account_id: string | null
          cobrancas: NonNullable<Json>
          concluida_em: string | null
          created_at: string
          decidido_por: string | null
          decisao_motivo: string | null
          erro: string | null
          estado: string
          forcar: boolean
          id: string
          impressao: string
          installment_id: string
          intent_id: string | null
          lease_until: string | null
          motivo: string
          nova_charge_id: string | null
          novo_billing_type: string | null
          novo_valor_cents: number | null
          novo_vencimento: string | null
          party_id: string | null
          progresso: boolean
          proxima_em: string | null
          saldo_cents: number
          tentativas: number
          title_id: string
          updated_at: string
          worker: string | null
        }
        ComputedFields: never
        Insert: {
          aberto_cents: number
          acao: string
          account_id?: string | null
          cobrancas?: NonNullable<Json>
          concluida_em?: string | null
          created_at?: string
          decidido_por?: string | null
          decisao_motivo?: string | null
          erro?: string | null
          estado?: string
          forcar?: boolean
          id?: string
          impressao: string
          installment_id: string
          intent_id?: string | null
          lease_until?: string | null
          motivo: string
          nova_charge_id?: string | null
          novo_billing_type?: string | null
          novo_valor_cents?: number | null
          novo_vencimento?: string | null
          party_id?: string | null
          progresso?: boolean
          proxima_em?: string | null
          saldo_cents: number
          tentativas?: number
          title_id: string
          updated_at?: string
          worker?: string | null
        }
        Update: {
          aberto_cents?: number
          acao?: string
          account_id?: string | null
          cobrancas?: NonNullable<Json>
          concluida_em?: string | null
          created_at?: string
          decidido_por?: string | null
          decisao_motivo?: string | null
          erro?: string | null
          estado?: string
          forcar?: boolean
          id?: string
          impressao?: string
          installment_id?: string
          intent_id?: string | null
          lease_until?: string | null
          motivo?: string
          nova_charge_id?: string | null
          novo_billing_type?: string | null
          novo_valor_cents?: number | null
          novo_vencimento?: string | null
          party_id?: string | null
          progresso?: boolean
          proxima_em?: string | null
          saldo_cents?: number
          tentativas?: number
          title_id?: string
          updated_at?: string
          worker?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asaas_saldo_sync_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "asaas_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_saldo_sync_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "asaas_saldo_sync_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_saldo_sync_intent_id_fkey"
            columns: ["intent_id"]
            isOneToOne: false
            referencedRelation: "asaas_charge_intents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_saldo_sync_nova_charge_id_fkey"
            columns: ["nova_charge_id"]
            isOneToOne: false
            referencedRelation: "asaas_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asaas_saldo_sync_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      asaas_smalldata_substituicoes: {
        Row: {
          acao: string
          actor_id: string | null
          antigo_cents: number
          antigos_titulos: string[]
          charge_ids: string[]
          cobertura_cents: number
          criado_em: string
          data_referencia: string | null
          desfeito_em: string | null
          desfeito_motivo: string | null
          desfeito_por: string | null
          detalhe: NonNullable<Json>
          id: string
          ligado_installment_id: string | null
          lote: string
          novos_titulos: string[]
          party_id: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          actor_id?: string | null
          antigo_cents?: number
          antigos_titulos?: string[]
          charge_ids: string[]
          cobertura_cents?: number
          criado_em?: string
          data_referencia?: string | null
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          detalhe?: NonNullable<Json>
          id?: string
          ligado_installment_id?: string | null
          lote: string
          novos_titulos?: string[]
          party_id: string
        }
        Update: {
          acao?: string
          actor_id?: string | null
          antigo_cents?: number
          antigos_titulos?: string[]
          charge_ids?: string[]
          cobertura_cents?: number
          criado_em?: string
          data_referencia?: string | null
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          detalhe?: NonNullable<Json>
          id?: string
          ligado_installment_id?: string | null
          lote?: string
          novos_titulos?: string[]
          party_id?: string
        }
        Relationships: []
      }
      asaas_sync_vistas: {
        Row: {
          external_id: string
          run_id: string
        }
        ComputedFields: never
        Insert: {
          external_id: string
          run_id: string
        }
        Update: {
          external_id?: string
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asaas_sync_vistas_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "asaas_charge_sync_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      assinatura_modelos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          revisado: boolean
          texto: string
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          revisado?: boolean
          texto: string
          tipo: string
          titulo: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          revisado?: boolean
          texto?: string
          tipo?: string
          titulo?: string
        }
        Relationships: []
      }
      assinaturas_digitais: {
        Row: {
          ambiente: string
          arquivo_path: string | null
          arquivo_sha256: string | null
          assinado_em: string | null
          assinante_nome: string | null
          assinantes: Json | null
          atualizado_em: string
          conferido_em: string | null
          criado_em: string
          criado_por: string | null
          cycle_id: string | null
          doc_token: string | null
          enviado_whatsapp: boolean
          erro: string | null
          id: string
          invalidada_em: string | null
          invalidada_motivo: string | null
          judicial_acordo_id: string | null
          judicial_doc_id: string | null
          origem: string
          party_id: string
          provedor: string
          representante_party_id: string | null
          sign_url: string | null
          signer_token: string | null
          simulacao_id: string | null
          status: string
          texto_hash: string
          tipo: string
          titulo: string
          valor_cents: number | null
          zapsign_cancelado_em: string | null
          zapsign_cancelar_em: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente: string
          arquivo_path?: string | null
          arquivo_sha256?: string | null
          assinado_em?: string | null
          assinante_nome?: string | null
          assinantes?: Json | null
          atualizado_em?: string
          conferido_em?: string | null
          criado_em?: string
          criado_por?: string | null
          cycle_id?: string | null
          doc_token?: string | null
          enviado_whatsapp?: boolean
          erro?: string | null
          id?: string
          invalidada_em?: string | null
          invalidada_motivo?: string | null
          judicial_acordo_id?: string | null
          judicial_doc_id?: string | null
          origem?: string
          party_id: string
          provedor?: string
          representante_party_id?: string | null
          sign_url?: string | null
          signer_token?: string | null
          simulacao_id?: string | null
          status?: string
          texto_hash: string
          tipo: string
          titulo: string
          valor_cents?: number | null
          zapsign_cancelado_em?: string | null
          zapsign_cancelar_em?: string | null
        }
        Update: {
          ambiente?: string
          arquivo_path?: string | null
          arquivo_sha256?: string | null
          assinado_em?: string | null
          assinante_nome?: string | null
          assinantes?: Json | null
          atualizado_em?: string
          conferido_em?: string | null
          criado_em?: string
          criado_por?: string | null
          cycle_id?: string | null
          doc_token?: string | null
          enviado_whatsapp?: boolean
          erro?: string | null
          id?: string
          invalidada_em?: string | null
          invalidada_motivo?: string | null
          judicial_acordo_id?: string | null
          judicial_doc_id?: string | null
          origem?: string
          party_id?: string
          provedor?: string
          representante_party_id?: string | null
          sign_url?: string | null
          signer_token?: string | null
          simulacao_id?: string | null
          status?: string
          texto_hash?: string
          tipo?: string
          titulo?: string
          valor_cents?: number | null
          zapsign_cancelado_em?: string | null
          zapsign_cancelar_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assinaturas_digitais_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_judicial_acordo_id_fkey"
            columns: ["judicial_acordo_id"]
            isOneToOne: false
            referencedRelation: "cob_judicial_acordos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_judicial_doc_id_fkey"
            columns: ["judicial_doc_id"]
            isOneToOne: false
            referencedRelation: "cob_judicial_docs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "assinaturas_digitais_simulacao_id_fkey"
            columns: ["simulacao_id"]
            isOneToOne: false
            referencedRelation: "cob_simulacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          payload?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      award_campaigns: {
        Row: {
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          media_id: string | null
          nome: string
          periodo_fim: string | null
          periodo_inicio: string | null
          program_id: string | null
          regulamento: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          media_id?: string | null
          nome: string
          periodo_fim?: string | null
          periodo_inicio?: string | null
          program_id?: string | null
          regulamento?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          media_id?: string | null
          nome?: string
          periodo_fim?: string | null
          periodo_inicio?: string | null
          program_id?: string | null
          regulamento?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "award_campaigns_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "ranking_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      award_grants: {
        Row: {
          aceito_em: string | null
          aprovado_em: string | null
          aprovado_por: string | null
          created_at: string
          created_by: string | null
          entregue_em: string | null
          id: string
          motivo: string | null
          party_id: string
          prize_id: string
          snapshot_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aceito_em?: string | null
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          created_by?: string | null
          entregue_em?: string | null
          id?: string
          motivo?: string | null
          party_id: string
          prize_id: string
          snapshot_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          aceito_em?: string | null
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          created_by?: string | null
          entregue_em?: string | null
          id?: string
          motivo?: string | null
          party_id?: string
          prize_id?: string
          snapshot_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "award_grants_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "award_grants_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "award_grants_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "award_grants_prize_id_fkey"
            columns: ["prize_id"]
            isOneToOne: false
            referencedRelation: "award_prizes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "award_grants_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "ranking_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      award_prizes: {
        Row: {
          campaign_id: string
          created_at: string
          descricao: string | null
          faixa: string | null
          id: string
          nome: string
          posicao_fim: number | null
          posicao_inicio: number | null
          quantidade: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          descricao?: string | null
          faixa?: string | null
          id?: string
          nome: string
          posicao_fim?: number | null
          posicao_inicio?: number | null
          quantidade?: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          descricao?: string | null
          faixa?: string | null
          id?: string
          nome?: string
          posicao_fim?: number | null
          posicao_inicio?: number | null
          quantidade?: number
        }
        Relationships: [
          {
            foreignKeyName: "award_prizes_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "award_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      biblioteca_artes: {
        Row: {
          created_at: string
          created_by: string | null
          formato: string
          id: string
          legenda: string
          path: string
          publicado: boolean
          semana: string
          tipo: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          formato?: string
          id?: string
          legenda?: string
          path: string
          publicado?: boolean
          semana?: string
          tipo?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          formato?: string
          id?: string
          legenda?: string
          path?: string
          publicado?: boolean
          semana?: string
          tipo?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      business_entities: {
        Row: {
          busca_txt: string | null
          city: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          legal_name: string
          notes: string | null
          party_id: string | null
          state_registration: string | null
          tax_id: string | null
          trade_name: string | null
          uf: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          busca_txt?: never
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          legal_name: string
          notes?: string | null
          party_id?: string | null
          state_registration?: string | null
          tax_id?: string | null
          trade_name?: string | null
          uf?: string | null
          updated_at?: string
        }
        Update: {
          busca_txt?: never
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          legal_name?: string
          notes?: string | null
          party_id?: string | null
          state_registration?: string | null
          tax_id?: string | null
          trade_name?: string | null
          uf?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_entities_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_entities_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_entities_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      candidatura_assessments: {
        Row: {
          assessment_type: string
          completed_at: string | null
          created_at: string
          id: string
          lead_id: string
          metadata: NonNullable<Json>
          result_reference: string | null
          sent_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_type: string
          completed_at?: string | null
          created_at?: string
          id?: string
          lead_id: string
          metadata?: NonNullable<Json>
          result_reference?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assessment_type?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          lead_id?: string
          metadata?: NonNullable<Json>
          result_reference?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_assessments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_credito_consultas: {
        Row: {
          classe: string | null
          consultado_em: string
          consultado_por: string | null
          debitos_qtd: number | null
          debitos_valor: number | null
          faixa: string | null
          http: number | null
          id: string
          idade: number | null
          lead_id: string
          motivo: string
          origem: string
          protestos_qtd: number | null
          protestos_valor: number | null
          protocolo: string | null
          renda_presumida: number | null
          resposta: NonNullable<Json>
          resultado: string
          score: number | null
          score_minimo: number | null
          situacao: string
        }
        ComputedFields: never
        Insert: {
          classe?: string | null
          consultado_em?: string
          consultado_por?: string | null
          debitos_qtd?: number | null
          debitos_valor?: number | null
          faixa?: string | null
          http?: number | null
          id?: string
          idade?: number | null
          lead_id: string
          motivo: string
          origem: string
          protestos_qtd?: number | null
          protestos_valor?: number | null
          protocolo?: string | null
          renda_presumida?: number | null
          resposta?: NonNullable<Json>
          resultado: string
          score?: number | null
          score_minimo?: number | null
          situacao: string
        }
        Update: {
          classe?: string | null
          consultado_em?: string
          consultado_por?: string | null
          debitos_qtd?: number | null
          debitos_valor?: number | null
          faixa?: string | null
          http?: number | null
          id?: string
          idade?: number | null
          lead_id?: string
          motivo?: string
          origem?: string
          protestos_qtd?: number | null
          protestos_valor?: number | null
          protocolo?: string | null
          renda_presumida?: number | null
          resposta?: NonNullable<Json>
          resultado?: string
          score?: number | null
          score_minimo?: number | null
          situacao?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_credito_consultas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_credito_regras: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          id: number
          idade_max: number
          idade_min: number
          score_min: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          id?: number
          idade_max: number
          idade_min: number
          score_min: number
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          id?: number
          idade_max?: number
          idade_min?: number
          score_min?: number
        }
        Relationships: []
      }
      candidatura_documentos: {
        Row: {
          arquivo_path: string
          bytes: number
          conferido_em: string | null
          conferido_por: string | null
          enviado_em: string
          id: string
          lead_id: string
          mime: string
          motivo: string | null
          situacao: string
          substituido_em: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          arquivo_path: string
          bytes: number
          conferido_em?: string | null
          conferido_por?: string | null
          enviado_em?: string
          id?: string
          lead_id: string
          mime: string
          motivo?: string | null
          situacao?: string
          substituido_em?: string | null
          tipo: string
        }
        Update: {
          arquivo_path?: string
          bytes?: number
          conferido_em?: string | null
          conferido_por?: string | null
          enviado_em?: string
          id?: string
          lead_id?: string
          mime?: string
          motivo?: string | null
          situacao?: string
          substituido_em?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_documentos_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_documentos_link: {
        Row: {
          criado_em: string
          criado_por: string | null
          expira_em: string
          finalizado_em: string | null
          lead_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          expira_em: string
          finalizado_em?: string | null
          lead_id: string
          token: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          expira_em?: string
          finalizado_em?: string | null
          lead_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_documentos_link_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_followups: {
        Row: {
          assigned_to: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          due_at: string
          id: string
          kind: string
          lead_id: string
          note: string | null
          outcome_note: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          due_at: string
          id?: string
          kind?: string
          lead_id: string
          note?: string | null
          outcome_note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          due_at?: string
          id?: string
          kind?: string
          lead_id?: string
          note?: string | null
          outcome_note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_followups_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_lost_reasons: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          key: string
          label: string
          requires_note: boolean
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          key: string
          label: string
          requires_note?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          key?: string
          label?: string
          requires_note?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      candidatura_note_revisions: {
        Row: {
          edited_at: string
          edited_by: string
          id: string
          note_id: string
          previous_body: string
        }
        ComputedFields: never
        Insert: {
          edited_at?: string
          edited_by: string
          id?: string
          note_id: string
          previous_body: string
        }
        Update: {
          edited_at?: string
          edited_by?: string
          id?: string
          note_id?: string
          previous_body?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_note_revisions_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "candidatura_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          edits_count: number
          id: string
          lead_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          edits_count?: number
          id?: string
          lead_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          edits_count?: number
          id?: string
          lead_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_stage_history: {
        Row: {
          actor_id: string | null
          created_at: string
          from_stage_id: string | null
          id: string
          lead_id: string
          note: string | null
          to_stage_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          from_stage_id?: string | null
          id?: string
          lead_id: string
          note?: string | null
          to_stage_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          from_stage_id?: string | null
          id?: string
          lead_id?: string
          note?: string | null
          to_stage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_stage_history_from_stage_id_fkey"
            columns: ["from_stage_id"]
            isOneToOne: false
            referencedRelation: "candidatura_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidatura_stage_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidatura_stage_history_to_stage_id_fkey"
            columns: ["to_stage_id"]
            isOneToOne: false
            referencedRelation: "candidatura_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_stages: {
        Row: {
          color: string
          created_at: string
          id: string
          is_active: boolean
          is_initial: boolean
          key: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_initial?: boolean
          key: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_initial?: boolean
          key?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      candidatura_submissions: {
        Row: {
          created_at: string
          id: string
          ip: unknown
          is_duplicate: boolean
          lead_id: string
          payload: NonNullable<Json>
          protocol: string
          tracking: NonNullable<Json>
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip?: unknown
          is_duplicate?: boolean
          lead_id: string
          payload?: NonNullable<Json>
          protocol: string
          tracking?: NonNullable<Json>
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ip?: unknown
          is_duplicate?: boolean
          lead_id?: string
          payload?: NonNullable<Json>
          protocol?: string
          tracking?: NonNullable<Json>
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_submissions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_tag_links: {
        Row: {
          created_at: string
          created_by: string | null
          lead_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          lead_id: string
          tag_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          lead_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_tag_links_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidatura_tag_links_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "candidatura_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_tags: {
        Row: {
          color: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      candidatura_teste_config: {
        Row: {
          criado_em: string
          criado_por: string | null
          params: NonNullable<Json>
          versao: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          params: NonNullable<Json>
          versao: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          params?: NonNullable<Json>
          versao?: string
        }
        Relationships: []
      }
      candidatura_testes: {
        Row: {
          aceite_em: string | null
          aceite_texto: string | null
          atualizado_em: string
          cancelado_em: string | null
          concluido_em: string | null
          criado_em: string
          criado_por: string | null
          disc_fim: string | null
          disc_inicio: string | null
          disc_ordem: Json | null
          disc_rascunhos: NonNullable<Json>
          disc_respostas: NonNullable<Json>
          expira_em: string
          id: string
          lead_id: string
          origem: string
          parte: number
          respostas: NonNullable<Json>
          resultado: Json | null
          rp_ajuste: boolean
          rp_ajuste_em: string | null
          rp_ajuste_motivo: string | null
          rp_ajuste_por: string | null
          serasa_confere: string | null
          token: string
          versao_teste: string | null
        }
        ComputedFields: never
        Insert: {
          aceite_em?: string | null
          aceite_texto?: string | null
          atualizado_em?: string
          cancelado_em?: string | null
          concluido_em?: string | null
          criado_em?: string
          criado_por?: string | null
          disc_fim?: string | null
          disc_inicio?: string | null
          disc_ordem?: Json | null
          disc_rascunhos?: NonNullable<Json>
          disc_respostas?: NonNullable<Json>
          expira_em: string
          id?: string
          lead_id: string
          origem: string
          parte?: number
          respostas?: NonNullable<Json>
          resultado?: Json | null
          rp_ajuste?: boolean
          rp_ajuste_em?: string | null
          rp_ajuste_motivo?: string | null
          rp_ajuste_por?: string | null
          serasa_confere?: string | null
          token: string
          versao_teste?: string | null
        }
        Update: {
          aceite_em?: string | null
          aceite_texto?: string | null
          atualizado_em?: string
          cancelado_em?: string | null
          concluido_em?: string | null
          criado_em?: string
          criado_por?: string | null
          disc_fim?: string | null
          disc_inicio?: string | null
          disc_ordem?: Json | null
          disc_rascunhos?: NonNullable<Json>
          disc_respostas?: NonNullable<Json>
          expira_em?: string
          id?: string
          lead_id?: string
          origem?: string
          parte?: number
          respostas?: NonNullable<Json>
          resultado?: Json | null
          rp_ajuste?: boolean
          rp_ajuste_em?: string | null
          rp_ajuste_motivo?: string | null
          rp_ajuste_por?: string | null
          serasa_confere?: string | null
          token?: string
          versao_teste?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidatura_testes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      candidatura_views: {
        Row: {
          created_at: string
          filters: NonNullable<Json>
          id: string
          is_shared: boolean
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          filters?: NonNullable<Json>
          id?: string
          is_shared?: boolean
          name: string
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          filters?: NonNullable<Json>
          id?: string
          is_shared?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      captacao_alertas: {
        Row: {
          chave: string
          criado_em: string
          lead_id: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          criado_em?: string
          lead_id: string
        }
        Update: {
          chave?: string
          criado_em?: string
          lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "captacao_alertas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      captacao_config: {
        Row: {
          atualizado_em: string
          chave: string
          valor: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          chave: string
          valor: NonNullable<Json>
        }
        Update: {
          atualizado_em?: string
          chave?: string
          valor?: NonNullable<Json>
        }
        Relationships: []
      }
      captacao_decisoes: {
        Row: {
          credito_id: string | null
          decidido_em: string
          decisao: string
          id: string
          lead_id: string
          motivos: string[]
          score: number | null
          score_minimo: number | null
          semaforo: string | null
          teste_id: string | null
        }
        ComputedFields: never
        Insert: {
          credito_id?: string | null
          decidido_em?: string
          decisao: string
          id?: string
          lead_id: string
          motivos?: string[]
          score?: number | null
          score_minimo?: number | null
          semaforo?: string | null
          teste_id?: string | null
        }
        Update: {
          credito_id?: string | null
          decidido_em?: string
          decisao?: string
          id?: string
          lead_id?: string
          motivos?: string[]
          score?: number | null
          score_minimo?: number | null
          semaforo?: string | null
          teste_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "captacao_decisoes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      captacao_envios: {
        Row: {
          definido_em: string
          definido_por: string | null
          lead_id: string
          modo: string
          nota: string | null
          representante_party_id: string | null
        }
        ComputedFields: never
        Insert: {
          definido_em?: string
          definido_por?: string | null
          lead_id: string
          modo: string
          nota?: string | null
          representante_party_id?: string | null
        }
        Update: {
          definido_em?: string
          definido_por?: string | null
          lead_id?: string
          modo?: string
          nota?: string | null
          representante_party_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "captacao_envios_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captacao_envios_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captacao_envios_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captacao_envios_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      captacao_esteira: {
        Row: {
          assinatura_id: string | null
          atualizado_em: string
          contrato_assinado_em: string | null
          contrato_enviado_em: string | null
          convite_em: string | null
          convite_erro: string | null
          criado_em: string
          erro: string | null
          etapa: string
          ia: Json | null
          ia_em: string | null
          ia_modelo: string | null
          ia_resultado: string | null
          lara_em: string | null
          lara_tentar_em: string | null
          lead_id: string
          pos_assinatura_em: string | null
          proxima_em: string
          tentativas: number
        }
        ComputedFields: never
        Insert: {
          assinatura_id?: string | null
          atualizado_em?: string
          contrato_assinado_em?: string | null
          contrato_enviado_em?: string | null
          convite_em?: string | null
          convite_erro?: string | null
          criado_em?: string
          erro?: string | null
          etapa?: string
          ia?: Json | null
          ia_em?: string | null
          ia_modelo?: string | null
          ia_resultado?: string | null
          lara_em?: string | null
          lara_tentar_em?: string | null
          lead_id: string
          pos_assinatura_em?: string | null
          proxima_em?: string
          tentativas?: number
        }
        Update: {
          assinatura_id?: string | null
          atualizado_em?: string
          contrato_assinado_em?: string | null
          contrato_enviado_em?: string | null
          convite_em?: string | null
          convite_erro?: string | null
          criado_em?: string
          erro?: string | null
          etapa?: string
          ia?: Json | null
          ia_em?: string | null
          ia_modelo?: string | null
          ia_resultado?: string | null
          lara_em?: string | null
          lara_tentar_em?: string | null
          lead_id?: string
          pos_assinatura_em?: string | null
          proxima_em?: string
          tentativas?: number
        }
        Relationships: [
          {
            foreignKeyName: "captacao_esteira_assinatura_id_fkey"
            columns: ["assinatura_id"]
            isOneToOne: false
            referencedRelation: "assinaturas_digitais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "captacao_esteira_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      captacao_fila: {
        Row: {
          criado_em: string
          erro: string | null
          feito_em: string | null
          lead_id: string
          proxima_em: string
          tentativas: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          erro?: string | null
          feito_em?: string | null
          lead_id: string
          proxima_em?: string
          tentativas?: number
        }
        Update: {
          criado_em?: string
          erro?: string | null
          feito_em?: string | null
          lead_id?: string
          proxima_em?: string
          tentativas?: number
        }
        Relationships: [
          {
            foreignKeyName: "captacao_fila_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      captacao_gate_isentas: {
        Row: {
          criado_em: string
          lead_id: string
          motivo: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          lead_id: string
          motivo: string
        }
        Update: {
          criado_em?: string
          lead_id?: string
          motivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "captacao_gate_isentas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      captacao_revisao_pedidos: {
        Row: {
          id: string
          lead_id: string
          pedido_em: string
          resolvido_em: string | null
          resolvido_por: string | null
          texto: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          lead_id: string
          pedido_em?: string
          resolvido_em?: string | null
          resolvido_por?: string | null
          texto?: string | null
        }
        Update: {
          id?: string
          lead_id?: string
          pedido_em?: string
          resolvido_em?: string | null
          resolvido_por?: string | null
          texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "captacao_revisao_pedidos_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_defaults: {
        Row: {
          care_instructions: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          seo_description_template: string | null
          seo_title_template: string | null
          version: number
          warranty_text: string | null
        }
        ComputedFields: never
        Insert: {
          care_instructions?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          seo_description_template?: string | null
          seo_title_template?: string | null
          version: number
          warranty_text?: string | null
        }
        Update: {
          care_instructions?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          seo_description_template?: string | null
          seo_title_template?: string | null
          version?: number
          warranty_text?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          code_abbrev: string | null
          created_at: string
          created_by: string | null
          description: string | null
          hero_media_id: string | null
          id: string
          name: string
          parent_id: string | null
          position: number
          published_at: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          status: Database["public"]["Enums"]["content_status"]
          updated_at: string
          busca_txt: string | null
        }
        ComputedFields: "busca_txt"
        Insert: {
          code_abbrev?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          hero_media_id?: string | null
          id?: string
          name: string
          parent_id?: string | null
          position?: number
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          status?: Database["public"]["Enums"]["content_status"]
          updated_at?: string
        }
        Update: {
          code_abbrev?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          hero_media_id?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          position?: number
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["content_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_hero_media_id_fkey"
            columns: ["hero_media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      central_avisos: {
        Row: {
          atualizado_em: string
          capability: string | null
          categoria: string
          chave: string
          criado_em: string
          dados: NonNullable<Json>
          encerrado_em: string | null
          gravidade: string
          id: string
          link: string | null
          medida: number | null
          texto: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          capability?: string | null
          categoria: string
          chave: string
          criado_em?: string
          dados?: NonNullable<Json>
          encerrado_em?: string | null
          gravidade?: string
          id?: string
          link?: string | null
          medida?: number | null
          texto?: string
          titulo: string
        }
        Update: {
          atualizado_em?: string
          capability?: string | null
          categoria?: string
          chave?: string
          criado_em?: string
          dados?: NonNullable<Json>
          encerrado_em?: string | null
          gravidade?: string
          id?: string
          link?: string | null
          medida?: number | null
          texto?: string
          titulo?: string
        }
        Relationships: []
      }
      central_avisos_estado: {
        Row: {
          gerado_em: string | null
          id: boolean
          ultimo_erro: string | null
        }
        ComputedFields: never
        Insert: {
          gerado_em?: string | null
          id?: boolean
          ultimo_erro?: string | null
        }
        Update: {
          gerado_em?: string | null
          id?: boolean
          ultimo_erro?: string | null
        }
        Relationships: []
      }
      central_avisos_lidos: {
        Row: {
          aviso_id: string
          lido_em: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aviso_id: string
          lido_em?: string
          user_id: string
        }
        Update: {
          aviso_id?: string
          lido_em?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "central_avisos_lidos_aviso_id_fkey"
            columns: ["aviso_id"]
            isOneToOne: false
            referencedRelation: "central_avisos"
            referencedColumns: ["id"]
          },
        ]
      }
      central_emails: {
        Row: {
          destinatario: string
          ligado: boolean
          tipo: string
          ultimo_dia: string | null
          ultimo_envio_em: string | null
          ultimo_erro: string | null
        }
        ComputedFields: never
        Insert: {
          destinatario: string
          ligado?: boolean
          tipo: string
          ultimo_dia?: string | null
          ultimo_envio_em?: string | null
          ultimo_erro?: string | null
        }
        Update: {
          destinatario?: string
          ligado?: boolean
          tipo?: string
          ultimo_dia?: string | null
          ultimo_envio_em?: string | null
          ultimo_erro?: string | null
        }
        Relationships: []
      }
      central_leads_estado: {
        Row: {
          atualizado_em: string
          id: boolean
          pausado_conexao: boolean
          pausado_motivo: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          id?: boolean
          pausado_conexao?: boolean
          pausado_motivo?: string | null
        }
        Update: {
          atualizado_em?: string
          id?: boolean
          pausado_conexao?: boolean
          pausado_motivo?: string | null
        }
        Relationships: []
      }
      central_leads_fila: {
        Row: {
          criado_em: string
          duplicado: boolean | null
          enviado_em: string | null
          evento_id: string
          id: number
          lead_id: string
          ocorrido_em: string
          payload: NonNullable<Json>
          proxima_em: string
          status: string
          tentativas: number
          ultimo_erro: string | null
          ultimo_status_http: number | null
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          duplicado?: boolean | null
          enviado_em?: string | null
          evento_id: string
          id?: number
          lead_id: string
          ocorrido_em: string
          payload: NonNullable<Json>
          proxima_em?: string
          status?: string
          tentativas?: number
          ultimo_erro?: string | null
          ultimo_status_http?: number | null
        }
        Update: {
          criado_em?: string
          duplicado?: boolean | null
          enviado_em?: string | null
          evento_id?: string
          id?: number
          lead_id?: string
          ocorrido_em?: string
          payload?: NonNullable<Json>
          proxima_em?: string
          status?: string
          tentativas?: number
          ultimo_erro?: string | null
          ultimo_status_http?: number | null
        }
        Relationships: []
      }
      cep_cidades: {
        Row: {
          atualizado_em: string
          cep: string
          cidade: string
          fonte: string
          uf: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cep: string
          cidade: string
          fonte?: string
          uf: string
        }
        Update: {
          atualizado_em?: string
          cep?: string
          cidade?: string
          fonte?: string
          uf?: string
        }
        Relationships: []
      }
      chart_of_accounts: {
        Row: {
          aceita_lancamento: boolean
          business_entity_id: string | null
          codigo: string
          created_at: string
          dfc_atividade: string | null
          id: string
          is_active: boolean
          natureza: Database["public"]["Enums"]["fin_account_nature"]
          nome: string
          parent_id: string | null
          updated_at: string
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          aceita_lancamento?: boolean
          business_entity_id?: string | null
          codigo: string
          created_at?: string
          dfc_atividade?: string | null
          id?: string
          is_active?: boolean
          natureza: Database["public"]["Enums"]["fin_account_nature"]
          nome: string
          parent_id?: string | null
          updated_at?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          aceita_lancamento?: boolean
          business_entity_id?: string | null
          codigo?: string
          created_at?: string
          dfc_atividade?: string | null
          id?: string
          is_active?: boolean
          natureza?: Database["public"]["Enums"]["fin_account_nature"]
          nome?: string
          parent_id?: string | null
          updated_at?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chart_of_accounts_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chart_of_accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      clicksign_events: {
        Row: {
          dedupe_key: string
          envelope_id: string | null
          evento: string
          id: string
          recebido_em: string
          request_id: string | null
          resultado: string | null
        }
        ComputedFields: never
        Insert: {
          dedupe_key: string
          envelope_id?: string | null
          evento: string
          id?: string
          recebido_em?: string
          request_id?: string | null
          resultado?: string | null
        }
        Update: {
          dedupe_key?: string
          envelope_id?: string | null
          evento?: string
          id?: string
          recebido_em?: string
          request_id?: string | null
          resultado?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clicksign_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "kit_signature_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      clicksign_settings: {
        Row: {
          autenticacao: string
          id: number
          modo: string
          termo_aprovado: boolean
          termo_versao: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          autenticacao?: string
          id?: number
          modo?: string
          termo_aprovado?: boolean
          termo_versao?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          autenticacao?: string
          id?: number
          modo?: string
          termo_aprovado?: boolean
          termo_versao?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cob_casos: {
        Row: {
          created_at: string
          etapa: string
          party_id: string
          pausa_ate: string | null
          pausa_motivo: string | null
          prorrogacao_em: string | null
          prorrogacao_motivo: string | null
          prorrogacao_por: string | null
          responsavel_id: string | null
          suspensa: boolean
          suspensa_em: string | null
          suspensa_motivo: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          etapa?: string
          party_id: string
          pausa_ate?: string | null
          pausa_motivo?: string | null
          prorrogacao_em?: string | null
          prorrogacao_motivo?: string | null
          prorrogacao_por?: string | null
          responsavel_id?: string | null
          suspensa?: boolean
          suspensa_em?: string | null
          suspensa_motivo?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          etapa?: string
          party_id?: string
          pausa_ate?: string | null
          pausa_motivo?: string | null
          prorrogacao_em?: string | null
          prorrogacao_motivo?: string | null
          prorrogacao_por?: string | null
          responsavel_id?: string | null
          suspensa?: boolean
          suspensa_em?: string | null
          suspensa_motivo?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cob_casos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_casos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_casos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_comprovantes: {
        Row: {
          autor_id: string | null
          banco: string | null
          content_type: string | null
          created_at: string
          data_pagamento: string
          file_name: string
          id: string
          installment_id: string | null
          observacao: string | null
          party_id: string
          referente: string
          simulacao_id: string | null
          status: string
          storage_path: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          banco?: string | null
          content_type?: string | null
          created_at?: string
          data_pagamento: string
          file_name: string
          id?: string
          installment_id?: string | null
          observacao?: string | null
          party_id: string
          referente?: string
          simulacao_id?: string | null
          status?: string
          storage_path: string
          valor_cents: number
        }
        Update: {
          autor_id?: string | null
          banco?: string | null
          content_type?: string | null
          created_at?: string
          data_pagamento?: string
          file_name?: string
          id?: string
          installment_id?: string | null
          observacao?: string | null
          party_id?: string
          referente?: string
          simulacao_id?: string | null
          status?: string
          storage_path?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "cob_comprovantes_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "cob_comprovantes_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_comprovantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_comprovantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_comprovantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "cob_comprovantes_simulacao_id_fkey"
            columns: ["simulacao_id"]
            isOneToOne: false
            referencedRelation: "cob_simulacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      cob_config: {
        Row: {
          carencia_dias: number
          id: boolean
          juros_mes_pct: number
          multa_pct: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          carencia_dias?: number
          id?: boolean
          juros_mes_pct?: number
          multa_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          carencia_dias?: number
          id?: boolean
          juros_mes_pct?: number
          multa_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cob_fiado_linhas: {
        Row: {
          created_at: string
          data_cobranca: string | null
          id: string
          linha: number
          lote: string
          motivo: string | null
          parcela: number | null
          party_id: string | null
          payload: NonNullable<Json>
          praca_id: string | null
          representante_party_id: string | null
          situacao: string
          title_id: string | null
          valor_cents: number
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_cobranca?: string | null
          id?: string
          linha: number
          lote: string
          motivo?: string | null
          parcela?: number | null
          party_id?: string | null
          payload: NonNullable<Json>
          praca_id?: string | null
          representante_party_id?: string | null
          situacao: string
          title_id?: string | null
          valor_cents: number
          vencimento: string
        }
        Update: {
          created_at?: string
          data_cobranca?: string | null
          id?: string
          linha?: number
          lote?: string
          motivo?: string | null
          parcela?: number | null
          party_id?: string | null
          payload?: NonNullable<Json>
          praca_id?: string | null
          representante_party_id?: string | null
          situacao?: string
          title_id?: string | null
          valor_cents?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "cob_fiado_linhas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_fiado_linhas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_fiado_linhas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "cob_fiado_linhas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_fiado_linhas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_fiado_linhas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_fiado_linhas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_fiado_linhas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "cob_fiado_linhas_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      cob_interacoes: {
        Row: {
          autor_id: string
          corrige_id: string | null
          created_at: string
          id: string
          installment_ids: string[]
          observacao: string | null
          party_id: string
          resultado: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          corrige_id?: string | null
          created_at?: string
          id?: string
          installment_ids?: string[]
          observacao?: string | null
          party_id: string
          resultado?: string | null
          tipo: string
        }
        Update: {
          autor_id?: string
          corrige_id?: string | null
          created_at?: string
          id?: string
          installment_ids?: string[]
          observacao?: string | null
          party_id?: string
          resultado?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "cob_interacoes_corrige_id_fkey"
            columns: ["corrige_id"]
            isOneToOne: false
            referencedRelation: "cob_interacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_interacoes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_interacoes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_interacoes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_judicial: {
        Row: {
          advogado: string | null
          comarca: string | null
          data_ajuizamento: string | null
          encaminhado_em: string
          encaminhado_por: string | null
          encerrado_em: string | null
          encerrado_motivo: string | null
          encerrado_por: string | null
          encerrado_tipo: string | null
          observacao: string | null
          party_id: string
          processo: string | null
          updated_at: string
          updated_by: string | null
          vara: string | null
        }
        ComputedFields: never
        Insert: {
          advogado?: string | null
          comarca?: string | null
          data_ajuizamento?: string | null
          encaminhado_em?: string
          encaminhado_por?: string | null
          encerrado_em?: string | null
          encerrado_motivo?: string | null
          encerrado_por?: string | null
          encerrado_tipo?: string | null
          observacao?: string | null
          party_id: string
          processo?: string | null
          updated_at?: string
          updated_by?: string | null
          vara?: string | null
        }
        Update: {
          advogado?: string | null
          comarca?: string | null
          data_ajuizamento?: string | null
          encaminhado_em?: string
          encaminhado_por?: string | null
          encerrado_em?: string | null
          encerrado_motivo?: string | null
          encerrado_por?: string | null
          encerrado_tipo?: string | null
          observacao?: string | null
          party_id?: string
          processo?: string | null
          updated_at?: string
          updated_by?: string | null
          vara?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cob_judicial_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_judicial_acordos: {
        Row: {
          autor_id: string
          cartorio_cents: number
          created_at: string
          custas_cents: number
          data_acordo: string
          desconto_cents: number
          honorarios_cents: number
          id: string
          installment_ids: string[]
          observacao: string | null
          outros_cents: number
          outros_descricao: string | null
          party_id: string
          plano: NonNullable<Json>
          principal_cents: number
          simulacao_id: string | null
          status: string
          status_motivo: string | null
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          cartorio_cents?: number
          created_at?: string
          custas_cents?: number
          data_acordo: string
          desconto_cents?: number
          honorarios_cents?: number
          id?: string
          installment_ids?: string[]
          observacao?: string | null
          outros_cents?: number
          outros_descricao?: string | null
          party_id: string
          plano?: NonNullable<Json>
          principal_cents?: number
          simulacao_id?: string | null
          status?: string
          status_motivo?: string | null
          total_cents: number
          updated_at?: string
        }
        Update: {
          autor_id?: string
          cartorio_cents?: number
          created_at?: string
          custas_cents?: number
          data_acordo?: string
          desconto_cents?: number
          honorarios_cents?: number
          id?: string
          installment_ids?: string[]
          observacao?: string | null
          outros_cents?: number
          outros_descricao?: string | null
          party_id?: string
          plano?: NonNullable<Json>
          principal_cents?: number
          simulacao_id?: string | null
          status?: string
          status_motivo?: string | null
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cob_judicial_acordos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_acordos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_acordos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_judicial_alvara_recebimentos: {
        Row: {
          acordo_id: string
          autor_id: string
          conta_id: string
          created_at: string
          data: string
          id: string
          parcela_numero: number
          referencia: string
          settlement_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          acordo_id: string
          autor_id: string
          conta_id: string
          created_at?: string
          data: string
          id?: string
          parcela_numero: number
          referencia: string
          settlement_id: string
          valor_cents: number
        }
        Update: {
          acordo_id?: string
          autor_id?: string
          conta_id?: string
          created_at?: string
          data?: string
          id?: string
          parcela_numero?: number
          referencia?: string
          settlement_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "cob_judicial_alvara_recebimentos_acordo_id_fkey"
            columns: ["acordo_id"]
            isOneToOne: false
            referencedRelation: "cob_judicial_acordos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_alvara_recebimentos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_alvara_recebimentos_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_alvara_recebimentos_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: true
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      cob_judicial_docs: {
        Row: {
          autor_id: string
          content_type: string
          created_at: string
          file_name: string
          id: string
          party_id: string
          storage_path: string
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          content_type: string
          created_at?: string
          file_name: string
          id?: string
          party_id: string
          storage_path: string
          tipo: string
          titulo: string
        }
        Update: {
          autor_id?: string
          content_type?: string
          created_at?: string
          file_name?: string
          id?: string
          party_id?: string
          storage_path?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "cob_judicial_docs_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_docs_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_docs_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_judicial_processos: {
        Row: {
          cidade: string | null
          cpf: string | null
          created_at: string
          fase: string | null
          id: string
          importado_por: string | null
          link_pasta: string | null
          lote: string
          nome: string | null
          numero_processo: string | null
          origem_chave: string
          party_id: string | null
          planilha_id: number | null
          praca: string | null
          proxima_acao: string | null
          responsavel: string | null
          status: string | null
          status_citacao: string | null
          tipo: string | null
          ultima_atualizacao: string | null
          updated_at: string
          valor_bloqueado_cents: number | null
          valor_causa_cents: number | null
        }
        ComputedFields: never
        Insert: {
          cidade?: string | null
          cpf?: string | null
          created_at?: string
          fase?: string | null
          id?: string
          importado_por?: string | null
          link_pasta?: string | null
          lote: string
          nome?: string | null
          numero_processo?: string | null
          origem_chave: string
          party_id?: string | null
          planilha_id?: number | null
          praca?: string | null
          proxima_acao?: string | null
          responsavel?: string | null
          status?: string | null
          status_citacao?: string | null
          tipo?: string | null
          ultima_atualizacao?: string | null
          updated_at?: string
          valor_bloqueado_cents?: number | null
          valor_causa_cents?: number | null
        }
        Update: {
          cidade?: string | null
          cpf?: string | null
          created_at?: string
          fase?: string | null
          id?: string
          importado_por?: string | null
          link_pasta?: string | null
          lote?: string
          nome?: string | null
          numero_processo?: string | null
          origem_chave?: string
          party_id?: string | null
          planilha_id?: number | null
          praca?: string | null
          proxima_acao?: string | null
          responsavel?: string | null
          status?: string | null
          status_citacao?: string | null
          tipo?: string | null
          ultima_atualizacao?: string | null
          updated_at?: string
          valor_bloqueado_cents?: number | null
          valor_causa_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cob_judicial_processos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_processos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_judicial_processos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_numeros: {
        Row: {
          created_at: string
          numero: number
          party_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          numero?: number
          party_id: string
        }
        Update: {
          created_at?: string
          numero?: number
          party_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cob_numeros_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_numeros_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_numeros_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_pracas: {
        Row: {
          ativo: boolean
          codigo: number
          created_at: string
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          codigo: number
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          codigo?: number
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      cob_promessas: {
        Row: {
          autor_id: string
          avaliada_em: string | null
          cancel_motivo: string | null
          created_at: string
          data_prometida: string
          id: string
          installment_ids: string[]
          observacao: string | null
          party_id: string
          responsavel_id: string | null
          saldo_inicial_cents: number
          status: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          avaliada_em?: string | null
          cancel_motivo?: string | null
          created_at?: string
          data_prometida: string
          id?: string
          installment_ids: string[]
          observacao?: string | null
          party_id: string
          responsavel_id?: string | null
          saldo_inicial_cents: number
          status?: string
          valor_cents: number
        }
        Update: {
          autor_id?: string
          avaliada_em?: string | null
          cancel_motivo?: string | null
          created_at?: string
          data_prometida?: string
          id?: string
          installment_ids?: string[]
          observacao?: string | null
          party_id?: string
          responsavel_id?: string | null
          saldo_inicial_cents?: number
          status?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "cob_promessas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_promessas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_promessas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_regua_etapas: {
        Row: {
          acao: string
          ativo: boolean
          dias: number
          id: string
          mensagem: string
          prazo_dias: number
          responsavel_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          ativo?: boolean
          dias: number
          id?: string
          mensagem?: string
          prazo_dias?: number
          responsavel_id?: string | null
          updated_at?: string
        }
        Update: {
          acao?: string
          ativo?: boolean
          dias?: number
          id?: string
          mensagem?: string
          prazo_dias?: number
          responsavel_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      cob_simulacoes: {
        Row: {
          autor_id: string | null
          created_at: string
          data_base: string
          desconto_cents: number
          encargos_cents: number
          entrada_cents: number
          entrada_data: string | null
          excluida_em: string | null
          excluida_motivo: string | null
          excluida_por: string | null
          id: string
          installment_ids: string[]
          judicial_acordo_id: string | null
          juros_mes_pct: number
          multa_pct: number
          observacao: string | null
          origem: string
          parcelas: number
          party_id: string
          plano: NonNullable<Json>
          primeira_data: string | null
          principal_cents: number
          promessa_id: string | null
          status: string
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          created_at?: string
          data_base: string
          desconto_cents?: number
          encargos_cents: number
          entrada_cents?: number
          entrada_data?: string | null
          excluida_em?: string | null
          excluida_motivo?: string | null
          excluida_por?: string | null
          id?: string
          installment_ids: string[]
          judicial_acordo_id?: string | null
          juros_mes_pct: number
          multa_pct: number
          observacao?: string | null
          origem?: string
          parcelas?: number
          party_id: string
          plano?: NonNullable<Json>
          primeira_data?: string | null
          principal_cents: number
          promessa_id?: string | null
          status?: string
          total_cents: number
          updated_at?: string
        }
        Update: {
          autor_id?: string | null
          created_at?: string
          data_base?: string
          desconto_cents?: number
          encargos_cents?: number
          entrada_cents?: number
          entrada_data?: string | null
          excluida_em?: string | null
          excluida_motivo?: string | null
          excluida_por?: string | null
          id?: string
          installment_ids?: string[]
          judicial_acordo_id?: string | null
          juros_mes_pct?: number
          multa_pct?: number
          observacao?: string | null
          origem?: string
          parcelas?: number
          party_id?: string
          plano?: NonNullable<Json>
          primeira_data?: string | null
          principal_cents?: number
          promessa_id?: string | null
          status?: string
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cob_simulacoes_judicial_acordo_id_fkey"
            columns: ["judicial_acordo_id"]
            isOneToOne: false
            referencedRelation: "cob_judicial_acordos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_simulacoes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_simulacoes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_simulacoes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      cob_tarefas: {
        Row: {
          autor_id: string | null
          chave: string | null
          concluida_em: string | null
          concluida_por: string | null
          created_at: string
          id: string
          installment_ids: string[]
          motivo_fim: string | null
          origem: string
          party_id: string
          regua_dias: number | null
          responsavel_id: string | null
          status: string
          titulo: string
          vence_em: string
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          chave?: string | null
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          id?: string
          installment_ids?: string[]
          motivo_fim?: string | null
          origem?: string
          party_id: string
          regua_dias?: number | null
          responsavel_id?: string | null
          status?: string
          titulo: string
          vence_em: string
        }
        Update: {
          autor_id?: string | null
          chave?: string | null
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          id?: string
          installment_ids?: string[]
          motivo_fim?: string | null
          origem?: string
          party_id?: string
          regua_dias?: number | null
          responsavel_id?: string | null
          status?: string
          titulo?: string
          vence_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "cob_tarefas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_tarefas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cob_tarefas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_acessos: {
        Row: {
          ativo: boolean
          bloqueado_ate: string | null
          codigo: string
          created_at: string
          criado_por: string | null
          falhas: number
          party_id: string
          updated_at: string
          user_id: string
          usuario: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          bloqueado_ate?: string | null
          codigo: string
          created_at?: string
          criado_por?: string | null
          falhas?: number
          party_id: string
          updated_at?: string
          user_id: string
          usuario?: string | null
        }
        Update: {
          ativo?: boolean
          bloqueado_ate?: string | null
          codigo?: string
          created_at?: string
          criado_por?: string | null
          falhas?: number
          party_id?: string
          updated_at?: string
          user_id?: string
          usuario?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "colab_acessos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "colab_acessos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "colab_acessos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "colab_acessos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "colab_acessos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      colab_escopos: {
        Row: {
          atualizado_por: string | null
          pracas: string[]
          rede_toda: boolean
          representantes: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          pracas?: string[]
          rede_toda?: boolean
          representantes?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          atualizado_por?: string | null
          pracas?: string[]
          rede_toda?: boolean
          representantes?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      collections: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          hero_media_id: string | null
          id: string
          name: string
          position: number
          published_at: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          status: Database["public"]["Enums"]["content_status"]
          updated_at: string
          busca_txt: string | null
        }
        ComputedFields: "busca_txt"
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          hero_media_id?: string | null
          id?: string
          name: string
          position?: number
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          status?: Database["public"]["Enums"]["content_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          hero_media_id?: string | null
          id?: string
          name?: string
          position?: number
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["content_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collections_hero_media_id_fkey"
            columns: ["hero_media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      comercial_itens: {
        Row: {
          ativo: boolean
          codigo: string
          created_at: string
          created_by: string | null
          custo_medio_cents: number
          id: string
          local_id: string | null
          minimo: number
          nome: string
          observacao: string | null
          product_id: string | null
          saldo: number
          tipo: string
          unidade: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          codigo: string
          created_at?: string
          created_by?: string | null
          custo_medio_cents?: number
          id?: string
          local_id?: string | null
          minimo?: number
          nome: string
          observacao?: string | null
          product_id?: string | null
          saldo?: number
          tipo?: string
          unidade?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ativo?: boolean
          codigo?: string
          created_at?: string
          created_by?: string | null
          custo_medio_cents?: number
          id?: string
          local_id?: string | null
          minimo?: number
          nome?: string
          observacao?: string | null
          product_id?: string | null
          saldo?: number
          tipo?: string
          unidade?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comercial_itens_local_id_fkey"
            columns: ["local_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comercial_itens_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      comercial_movimentos: {
        Row: {
          actor_user_id: string | null
          created_at: string
          custo_unit_cents: number
          cycle_id: string | null
          documento: string | null
          estorno_de: string | null
          fornecedor: string | null
          id: string
          idempotency_key: string | null
          item_id: string
          observacao: string | null
          party_id: string | null
          quantidade: number
          saldo_apos: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          custo_unit_cents?: number
          cycle_id?: string | null
          documento?: string | null
          estorno_de?: string | null
          fornecedor?: string | null
          id?: string
          idempotency_key?: string | null
          item_id: string
          observacao?: string | null
          party_id?: string | null
          quantidade: number
          saldo_apos: number
          tipo: string
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          custo_unit_cents?: number
          cycle_id?: string | null
          documento?: string | null
          estorno_de?: string | null
          fornecedor?: string | null
          id?: string
          idempotency_key?: string | null
          item_id?: string
          observacao?: string | null
          party_id?: string | null
          quantidade?: number
          saldo_apos?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "comercial_movimentos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comercial_movimentos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comercial_movimentos_estorno_de_fkey"
            columns: ["estorno_de"]
            isOneToOne: false
            referencedRelation: "comercial_movimentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comercial_movimentos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "comercial_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comercial_movimentos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comercial_movimentos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comercial_movimentos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      consultant_announcement_reads: {
        Row: {
          announcement_id: string
          ciente_em: string | null
          dispositivo: string | null
          id: string
          lido_em: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          ciente_em?: string | null
          dispositivo?: string | null
          id?: string
          lido_em?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          ciente_em?: string | null
          dispositivo?: string | null
          id?: string
          lido_em?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_announcement_reads_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "consultant_announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_announcements: {
        Row: {
          corpo: string
          created_at: string
          created_by: string | null
          critico: boolean
          fim_em: string | null
          id: string
          imagem_path: string | null
          inicio_em: string
          link_rotulo: string | null
          link_url: string | null
          status: string
          tipo: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          corpo?: string
          created_at?: string
          created_by?: string | null
          critico?: boolean
          fim_em?: string | null
          id?: string
          imagem_path?: string | null
          inicio_em?: string
          link_rotulo?: string | null
          link_url?: string | null
          status?: string
          tipo?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          corpo?: string
          created_at?: string
          created_by?: string | null
          critico?: boolean
          fim_em?: string | null
          id?: string
          imagem_path?: string | null
          inicio_em?: string
          link_rotulo?: string | null
          link_url?: string | null
          status?: string
          tipo?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      consultant_client_contacts: {
        Row: {
          canal: string
          client_id: string
          consultora_party_id: string
          created_at: string
          id: string
          nota: string
        }
        ComputedFields: never
        Insert: {
          canal: string
          client_id: string
          consultora_party_id: string
          created_at?: string
          id?: string
          nota?: string
        }
        Update: {
          canal?: string
          client_id?: string
          consultora_party_id?: string
          created_at?: string
          id?: string
          nota?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_client_contacts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "consultant_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_client_contacts_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_client_contacts_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_client_contacts_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      consultant_client_stage_events: {
        Row: {
          autor: string | null
          client_id: string
          consultora_party_id: string
          created_at: string
          de: string | null
          id: string
          motivo: string | null
          para: string
        }
        ComputedFields: never
        Insert: {
          autor?: string | null
          client_id: string
          consultora_party_id: string
          created_at?: string
          de?: string | null
          id?: string
          motivo?: string | null
          para: string
        }
        Update: {
          autor?: string | null
          client_id?: string
          consultora_party_id?: string
          created_at?: string
          de?: string | null
          id?: string
          motivo?: string | null
          para?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_client_stage_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "consultant_clients"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_clients: {
        Row: {
          aniversario: string | null
          consultora_party_id: string
          created_at: string
          email: string | null
          encerrada: boolean
          encerrada_motivo: string | null
          etapa: string
          id: string
          instagram: string | null
          nome: string
          observacoes: string
          origem: string
          party_id: string | null
          preferencias: string
          proximo_retorno: string | null
          telefone: string
          ultima_interacao: string | null
          updated_at: string
          busca_txt: string | null
        }
        ComputedFields: "busca_txt"
        Insert: {
          aniversario?: string | null
          consultora_party_id: string
          created_at?: string
          email?: string | null
          encerrada?: boolean
          encerrada_motivo?: string | null
          etapa?: string
          id?: string
          instagram?: string | null
          nome: string
          observacoes?: string
          origem?: string
          party_id?: string | null
          preferencias?: string
          proximo_retorno?: string | null
          telefone?: string
          ultima_interacao?: string | null
          updated_at?: string
        }
        Update: {
          aniversario?: string | null
          consultora_party_id?: string
          created_at?: string
          email?: string | null
          encerrada?: boolean
          encerrada_motivo?: string | null
          etapa?: string
          id?: string
          instagram?: string | null
          nome?: string
          observacoes?: string
          origem?: string
          party_id?: string | null
          preferencias?: string
          proximo_retorno?: string | null
          telefone?: string
          ultima_interacao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_clients_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_clients_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_clients_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "consultant_clients_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_clients_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_clients_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      consultant_profiles: {
        Row: {
          audience: string | null
          availability: string | null
          bank_info: string | null
          block_reason: string | null
          created_at: string
          credit_limit_cents: number | null
          cycle: string | null
          experience: string | null
          financial_status: string | null
          goal_cents: number | null
          joined_at: string | null
          level: string | null
          origin: string | null
          party_id: string
          pix_holder: string | null
          pix_holder_doc: string | null
          pix_key: string | null
          pix_key_type: string | null
          praca_id: string | null
          referral_code: string | null
          region: string | null
          representative_party_id: string | null
          restricted_notes: string | null
          sale_profile: string | null
          sponsor_origin: string | null
          sponsor_party_id: string | null
          sponsor_set_at: string | null
          updated_at: string
          wallet: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string | null
          availability?: string | null
          bank_info?: string | null
          block_reason?: string | null
          created_at?: string
          credit_limit_cents?: number | null
          cycle?: string | null
          experience?: string | null
          financial_status?: string | null
          goal_cents?: number | null
          joined_at?: string | null
          level?: string | null
          origin?: string | null
          party_id: string
          pix_holder?: string | null
          pix_holder_doc?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          praca_id?: string | null
          referral_code?: string | null
          region?: string | null
          representative_party_id?: string | null
          restricted_notes?: string | null
          sale_profile?: string | null
          sponsor_origin?: string | null
          sponsor_party_id?: string | null
          sponsor_set_at?: string | null
          updated_at?: string
          wallet?: string | null
        }
        Update: {
          audience?: string | null
          availability?: string | null
          bank_info?: string | null
          block_reason?: string | null
          created_at?: string
          credit_limit_cents?: number | null
          cycle?: string | null
          experience?: string | null
          financial_status?: string | null
          goal_cents?: number | null
          joined_at?: string | null
          level?: string | null
          origin?: string | null
          party_id?: string
          pix_holder?: string | null
          pix_holder_doc?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          praca_id?: string | null
          referral_code?: string | null
          region?: string | null
          representative_party_id?: string | null
          restricted_notes?: string | null
          sale_profile?: string | null
          sponsor_origin?: string | null
          sponsor_party_id?: string | null
          sponsor_set_at?: string | null
          updated_at?: string
          wallet?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consultant_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "consultant_profiles_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "consultant_profiles_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      consultant_showcases: {
        Row: {
          avatar_media_id: string | null
          bio: string | null
          created_at: string
          design_draft: NonNullable<Json>
          design_published: Json | null
          design_published_at: string | null
          design_revision: number
          headline: string | null
          is_public: boolean
          party_id: string
          slug: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_media_id?: string | null
          bio?: string | null
          created_at?: string
          design_draft?: NonNullable<Json>
          design_published?: Json | null
          design_published_at?: string | null
          design_revision?: number
          headline?: string | null
          is_public?: boolean
          party_id: string
          slug: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          avatar_media_id?: string | null
          bio?: string | null
          created_at?: string
          design_draft?: NonNullable<Json>
          design_published?: Json | null
          design_published_at?: string | null
          design_revision?: number
          headline?: string | null
          is_public?: boolean
          party_id?: string
          slug?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consultant_showcases_avatar_media_id_fkey"
            columns: ["avatar_media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_showcases_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_showcases_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_showcases_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      consultora_acerto_ajustes: {
        Row: {
          abatido_cents: number
          compensado_cents: number
          consultora_party_id: string
          created_at: string
          cycle_id: string
          id: string
          motivo: string
          order_id: string
          pre_baixa_id: string
          tipo: string
          title_id: string | null
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          abatido_cents?: number
          compensado_cents?: number
          consultora_party_id: string
          created_at?: string
          cycle_id: string
          id?: string
          motivo: string
          order_id: string
          pre_baixa_id: string
          tipo: string
          title_id?: string | null
          valor_cents: number
        }
        Update: {
          abatido_cents?: number
          compensado_cents?: number
          consultora_party_id?: string
          created_at?: string
          cycle_id?: string
          id?: string
          motivo?: string
          order_id?: string
          pre_baixa_id?: string
          tipo?: string
          title_id?: string | null
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "consultora_acerto_ajustes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_acerto_ajustes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_acerto_ajustes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "consultora_acerto_ajustes_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_acerto_ajustes_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_acerto_ajustes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_acerto_ajustes_pre_baixa_id_fkey"
            columns: ["pre_baixa_id"]
            isOneToOne: false
            referencedRelation: "kit_pre_baixas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_acerto_ajustes_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      consultora_cobranca_config: {
        Row: {
          ator_user_id: string
          business_entity_id: string
          financial_account_id: string
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ator_user_id: string
          business_entity_id: string
          financial_account_id: string
          id?: boolean
          updated_at?: string
        }
        Update: {
          ator_user_id?: string
          business_entity_id?: string
          financial_account_id?: string
          id?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultora_cobranca_config_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_cobranca_config_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      consultora_comissao_faixas: {
        Row: {
          created_at: string
          id: string
          meta_cents: number | null
          min_vendido_cents: number
          percentual: number
          titulo: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          meta_cents?: number | null
          min_vendido_cents: number
          percentual: number
          titulo?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          meta_cents?: number | null
          min_vendido_cents?: number
          percentual?: number
          titulo?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      consultora_historico_vinculos: {
        Row: {
          criado_em: string
          criado_por: string | null
          desfeito_em: string | null
          desfeito_por: string | null
          destino_party_id: string
          id: string
          motivo: string
          origem_party_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          desfeito_em?: string | null
          desfeito_por?: string | null
          destino_party_id: string
          id?: string
          motivo: string
          origem_party_id: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          desfeito_em?: string | null
          desfeito_por?: string | null
          destino_party_id?: string
          id?: string
          motivo?: string
          origem_party_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultora_historico_vinculos_destino_party_id_fkey"
            columns: ["destino_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_historico_vinculos_destino_party_id_fkey"
            columns: ["destino_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_historico_vinculos_destino_party_id_fkey"
            columns: ["destino_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "consultora_historico_vinculos_origem_party_id_fkey"
            columns: ["origem_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_historico_vinculos_origem_party_id_fkey"
            columns: ["origem_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_historico_vinculos_origem_party_id_fkey"
            columns: ["origem_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      consultora_pos_venda: {
        Row: {
          compra_em: string
          consultora_party_id: string
          created_at: string
          created_by: string
          excecao: boolean
          fotos: NonNullable<Json>
          id: string
          idempotency_key: string
          item_id: string
          motivo: string
          observacao: string | null
          order_id: string
          protocolo: number
          resposta: string | null
          snapshot: NonNullable<Json>
          solucao: string
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          compra_em: string
          consultora_party_id: string
          created_at?: string
          created_by: string
          excecao?: boolean
          fotos?: NonNullable<Json>
          id?: string
          idempotency_key: string
          item_id: string
          motivo: string
          observacao?: string | null
          order_id: string
          protocolo?: never
          resposta?: string | null
          snapshot: NonNullable<Json>
          solucao: string
          status?: string
          tipo: string
          updated_at?: string
        }
        Update: {
          compra_em?: string
          consultora_party_id?: string
          created_at?: string
          created_by?: string
          excecao?: boolean
          fotos?: NonNullable<Json>
          id?: string
          idempotency_key?: string
          item_id?: string
          motivo?: string
          observacao?: string | null
          order_id?: string
          protocolo?: never
          resposta?: string | null
          snapshot?: NonNullable<Json>
          solucao?: string
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultora_pos_venda_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_pos_venda_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_pos_venda_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "consultora_pos_venda_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "sales_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultora_pos_venda_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      consultora_pos_venda_eventos: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          request_id: string
          resposta: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          request_id: string
          resposta?: string | null
          status: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          request_id?: string
          resposta?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultora_pos_venda_eventos_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "consultora_pos_venda"
            referencedColumns: ["id"]
          },
        ]
      }
      consultora_status_ajuste_0390: {
        Row: {
          acao: string
          created_at: string
          is_active_anterior: boolean
          papel_status_anterior: string | null
          party_id: string
          status_anterior: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          is_active_anterior: boolean
          papel_status_anterior?: string | null
          party_id: string
          status_anterior: string
        }
        Update: {
          acao?: string
          created_at?: string
          is_active_anterior?: boolean
          papel_status_anterior?: string | null
          party_id?: string
          status_anterior?: string
        }
        Relationships: []
      }
      consultoras_vinculo_log: {
        Row: {
          antes: string | null
          ator: string | null
          campo: string
          criado_em: string
          depois: string | null
          desfeito_em: string | null
          id: number
          lote: string
          party_id: string
        }
        ComputedFields: never
        Insert: {
          antes?: string | null
          ator?: string | null
          campo: string
          criado_em?: string
          depois?: string | null
          desfeito_em?: string | null
          id?: number
          lote: string
          party_id: string
        }
        Update: {
          antes?: string | null
          ator?: string | null
          campo?: string
          criado_em?: string
          depois?: string | null
          desfeito_em?: string | null
          id?: number
          lote?: string
          party_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultoras_vinculo_log_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultoras_vinculo_log_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultoras_vinculo_log_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      contact_points: {
        Row: {
          created_at: string
          id: string
          is_primary: boolean
          kind: Database["public"]["Enums"]["contact_kind"]
          label: string | null
          party_id: string
          updated_at: string
          value: string
          value_norm: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_primary?: boolean
          kind: Database["public"]["Enums"]["contact_kind"]
          label?: string | null
          party_id: string
          updated_at?: string
          value: string
          value_norm?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_primary?: boolean
          kind?: Database["public"]["Enums"]["contact_kind"]
          label?: string | null
          party_id?: string
          updated_at?: string
          value?: string
          value_norm?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contact_points_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_points_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_points_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      contact_points_duplicados_log: {
        Row: {
          contato: NonNullable<Json>
          desfeito_em: string | null
          id: number
          lote: string
          mantido_id: string
          removido_em: string
          removido_por: string
        }
        ComputedFields: never
        Insert: {
          contato: NonNullable<Json>
          desfeito_em?: string | null
          id?: number
          lote: string
          mantido_id: string
          removido_em?: string
          removido_por: string
        }
        Update: {
          contato?: NonNullable<Json>
          desfeito_em?: string | null
          id?: number
          lote?: string
          mantido_id?: string
          removido_em?: string
          removido_por?: string
        }
        Relationships: []
      }
      contact_requests: {
        Row: {
          contact_channel: string
          contact_value: string
          created_at: string
          entry_url: string | null
          full_name: string
          id: string
          marketing_consent: boolean
          message: string
          privacy_version: string
          protocol: string
          source: string | null
          status: Database["public"]["Enums"]["request_status"]
          subject: string
          updated_at: string
          utm: NonNullable<Json>
          busca_txt: string | null
        }
        ComputedFields: "busca_txt"
        Insert: {
          contact_channel: string
          contact_value: string
          created_at?: string
          entry_url?: string | null
          full_name: string
          id?: string
          marketing_consent?: boolean
          message: string
          privacy_version: string
          protocol?: string
          source?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          subject: string
          updated_at?: string
          utm?: NonNullable<Json>
        }
        Update: {
          contact_channel?: string
          contact_value?: string
          created_at?: string
          entry_url?: string | null
          full_name?: string
          id?: string
          marketing_consent?: boolean
          message?: string
          privacy_version?: string
          protocol?: string
          source?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          subject?: string
          updated_at?: string
          utm?: NonNullable<Json>
        }
        Relationships: []
      }
      correios_envios: {
        Row: {
          ambiente: string
          auto_entregue_em: string | null
          auto_erro: string | null
          auto_expedida_em: string | null
          codigo_enviado_em: string | null
          codigo_objeto: string | null
          created_at: string
          criado_por: string | null
          cycle_id: string
          debito_cents: number | null
          debito_liberado_motivo: string | null
          direcao: string
          entrega_manual_em: string | null
          entrega_manual_motivo: string | null
          entrega_manual_por: string | null
          entregue_em: string | null
          erro: string | null
          eventos: NonNullable<Json>
          frete_cents: number | null
          id: string
          limite_postagem: string | null
          payload: NonNullable<Json>
          postado_em: string | null
          prazo_dias: number | null
          prepostagem_id: string | null
          previsto_entrega: string | null
          rastreado_em: string | null
          resposta: Json | null
          rotulo_path: string | null
          servico: string
          status: string
          updated_at: string
          valor_declarado_cents: number
        }
        ComputedFields: never
        Insert: {
          ambiente: string
          auto_entregue_em?: string | null
          auto_erro?: string | null
          auto_expedida_em?: string | null
          codigo_enviado_em?: string | null
          codigo_objeto?: string | null
          created_at?: string
          criado_por?: string | null
          cycle_id: string
          debito_cents?: number | null
          debito_liberado_motivo?: string | null
          direcao: string
          entrega_manual_em?: string | null
          entrega_manual_motivo?: string | null
          entrega_manual_por?: string | null
          entregue_em?: string | null
          erro?: string | null
          eventos?: NonNullable<Json>
          frete_cents?: number | null
          id?: string
          limite_postagem?: string | null
          payload?: NonNullable<Json>
          postado_em?: string | null
          prazo_dias?: number | null
          prepostagem_id?: string | null
          previsto_entrega?: string | null
          rastreado_em?: string | null
          resposta?: Json | null
          rotulo_path?: string | null
          servico: string
          status?: string
          updated_at?: string
          valor_declarado_cents?: number
        }
        Update: {
          ambiente?: string
          auto_entregue_em?: string | null
          auto_erro?: string | null
          auto_expedida_em?: string | null
          codigo_enviado_em?: string | null
          codigo_objeto?: string | null
          created_at?: string
          criado_por?: string | null
          cycle_id?: string
          debito_cents?: number | null
          debito_liberado_motivo?: string | null
          direcao?: string
          entrega_manual_em?: string | null
          entrega_manual_motivo?: string | null
          entrega_manual_por?: string | null
          entregue_em?: string | null
          erro?: string | null
          eventos?: NonNullable<Json>
          frete_cents?: number | null
          id?: string
          limite_postagem?: string | null
          payload?: NonNullable<Json>
          postado_em?: string | null
          prazo_dias?: number | null
          prepostagem_id?: string | null
          previsto_entrega?: string | null
          rastreado_em?: string | null
          resposta?: Json | null
          rotulo_path?: string | null
          servico?: string
          status?: string
          updated_at?: string
          valor_declarado_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "correios_envios_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "correios_envios_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_centers: {
        Row: {
          business_entity_id: string | null
          codigo: string
          created_at: string
          id: string
          is_active: boolean
          nome: string
          parent_id: string | null
          responsavel_party_id: string | null
          updated_at: string
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          business_entity_id?: string | null
          codigo: string
          created_at?: string
          id?: string
          is_active?: boolean
          nome: string
          parent_id?: string | null
          responsavel_party_id?: string | null
          updated_at?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          business_entity_id?: string | null
          codigo?: string
          created_at?: string
          id?: string
          is_active?: boolean
          nome?: string
          parent_id?: string | null
          responsavel_party_id?: string | null
          updated_at?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_centers_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_centers_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_centers_responsavel_party_id_fkey"
            columns: ["responsavel_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_centers_responsavel_party_id_fkey"
            columns: ["responsavel_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_centers_responsavel_party_id_fkey"
            columns: ["responsavel_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      crm_lead_maleta_vinculos: {
        Row: {
          criado_em: string
          criado_por: string | null
          cycle_id: string | null
          lead_id: string
          lote: string | null
          motivo: string
          party_id: string
          referencia: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          cycle_id?: string | null
          lead_id: string
          lote?: string | null
          motivo: string
          party_id: string
          referencia: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          cycle_id?: string | null
          lead_id?: string
          lote?: string | null
          motivo?: string
          party_id?: string
          referencia?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_lead_maleta_vinculos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_lead_maleta_vinculos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_lead_maleta_vinculos_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_lead_maleta_vinculos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_lead_maleta_vinculos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_lead_maleta_vinculos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      dossie_links: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string
          last_opened_at: string | null
          lead_id: string
          opened_count: number
          representante_id: string | null
          revoked_at: string | null
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          last_opened_at?: string | null
          lead_id: string
          opened_count?: number
          representante_id?: string | null
          revoked_at?: string | null
          storage_path: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          last_opened_at?: string | null
          lead_id?: string
          opened_count?: number
          representante_id?: string | null
          revoked_at?: string | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "dossie_links_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      external_data_applications: {
        Row: {
          applied_at: string
          applied_by: string | null
          applied_fields: NonNullable<Json>
          id: string
          identifier: string
          mapping_version: string
          party_id: string | null
          provider: string
          response_hash: string | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          applied_by?: string | null
          applied_fields?: NonNullable<Json>
          id?: string
          identifier: string
          mapping_version?: string
          party_id?: string | null
          provider: string
          response_hash?: string | null
        }
        Update: {
          applied_at?: string
          applied_by?: string | null
          applied_fields?: NonNullable<Json>
          id?: string
          identifier?: string
          mapping_version?: string
          party_id?: string | null
          provider?: string
          response_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "external_data_applications_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_data_applications_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_data_applications_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      extras_correios_envios: {
        Row: {
          ambiente: string
          codigo_objeto: string | null
          created_at: string
          criado_por: string | null
          cycle_id: string
          entregue_em: string | null
          erro: string | null
          eventos: NonNullable<Json>
          frete_cents: number | null
          id: string
          movement_id: string
          payload: NonNullable<Json>
          postado_em: string | null
          prazo_dias: number | null
          prepostagem_id: string | null
          previsto_entrega: string | null
          rastreado_em: string | null
          resposta: Json | null
          rotulo_path: string | null
          servico: string
          status: string
          updated_at: string
          valor_declarado_cents: number
        }
        ComputedFields: never
        Insert: {
          ambiente: string
          codigo_objeto?: string | null
          created_at?: string
          criado_por?: string | null
          cycle_id: string
          entregue_em?: string | null
          erro?: string | null
          eventos?: NonNullable<Json>
          frete_cents?: number | null
          id?: string
          movement_id: string
          payload?: NonNullable<Json>
          postado_em?: string | null
          prazo_dias?: number | null
          prepostagem_id?: string | null
          previsto_entrega?: string | null
          rastreado_em?: string | null
          resposta?: Json | null
          rotulo_path?: string | null
          servico: string
          status?: string
          updated_at?: string
          valor_declarado_cents?: number
        }
        Update: {
          ambiente?: string
          codigo_objeto?: string | null
          created_at?: string
          criado_por?: string | null
          cycle_id?: string
          entregue_em?: string | null
          erro?: string | null
          eventos?: NonNullable<Json>
          frete_cents?: number | null
          id?: string
          movement_id?: string
          payload?: NonNullable<Json>
          postado_em?: string | null
          prazo_dias?: number | null
          prepostagem_id?: string | null
          previsto_entrega?: string | null
          rastreado_em?: string | null
          resposta?: Json | null
          rotulo_path?: string | null
          servico?: string
          status?: string
          updated_at?: string
          valor_declarado_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "extras_correios_envios_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extras_correios_envios_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extras_correios_envios_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "kit_movements"
            referencedColumns: ["id"]
          },
        ]
      }
      familia_categorias: {
        Row: {
          cor: string
          created_at: string
          id: string
          nome: string
          ordem: number
          tipo: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cor?: string
          created_at?: string
          id?: string
          nome: string
          ordem?: number
          tipo: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          cor?: string
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      familia_contas: {
        Row: {
          ativa: boolean
          cor: string
          created_at: string
          id: string
          instituicao: string | null
          nome: string
          tipo: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativa?: boolean
          cor?: string
          created_at?: string
          id?: string
          instituicao?: string | null
          nome: string
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          ativa?: boolean
          cor?: string
          created_at?: string
          id?: string
          instituicao?: string | null
          nome?: string
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      familia_despesas_fixas: {
        Row: {
          categoria_id: string | null
          conta_id: string | null
          created_at: string
          dia_vencimento: number
          encerrada_em: string | null
          forma_pagamento: string
          id: string
          mes_inicio: string
          nome: string
          observacoes: string | null
          parcelado: boolean
          parcelas_total: number | null
          projeto_id: string | null
          recorrencia: string
          updated_at: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          conta_id?: string | null
          created_at?: string
          dia_vencimento: number
          encerrada_em?: string | null
          forma_pagamento?: string
          id?: string
          mes_inicio: string
          nome: string
          observacoes?: string | null
          parcelado?: boolean
          parcelas_total?: number | null
          projeto_id?: string | null
          recorrencia?: string
          updated_at?: string
          user_id?: string
          valor: number
        }
        Update: {
          categoria_id?: string | null
          conta_id?: string | null
          created_at?: string
          dia_vencimento?: number
          encerrada_em?: string | null
          forma_pagamento?: string
          id?: string
          mes_inicio?: string
          nome?: string
          observacoes?: string | null
          parcelado?: boolean
          parcelas_total?: number | null
          projeto_id?: string | null
          recorrencia?: string
          updated_at?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "familia_despesas_fixas_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "familia_categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "familia_despesas_fixas_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "familia_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "familia_despesas_fixas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "familia_projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      familia_despesas_variaveis: {
        Row: {
          categoria_id: string | null
          conta_id: string | null
          created_at: string
          data: string
          data_pagamento: string | null
          descricao: string
          forma_pagamento: string
          grupo_id: string | null
          id: string
          observacoes: string | null
          ocorrencia_numero: number | null
          ocorrencias_total: number | null
          projeto_id: string | null
          recorrente: boolean
          updated_at: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          conta_id?: string | null
          created_at?: string
          data: string
          data_pagamento?: string | null
          descricao: string
          forma_pagamento?: string
          grupo_id?: string | null
          id?: string
          observacoes?: string | null
          ocorrencia_numero?: number | null
          ocorrencias_total?: number | null
          projeto_id?: string | null
          recorrente?: boolean
          updated_at?: string
          user_id?: string
          valor: number
        }
        Update: {
          categoria_id?: string | null
          conta_id?: string | null
          created_at?: string
          data?: string
          data_pagamento?: string | null
          descricao?: string
          forma_pagamento?: string
          grupo_id?: string | null
          id?: string
          observacoes?: string | null
          ocorrencia_numero?: number | null
          ocorrencias_total?: number | null
          projeto_id?: string | null
          recorrente?: boolean
          updated_at?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "familia_despesas_variaveis_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "familia_categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "familia_despesas_variaveis_conta_id_fkey"
            columns: ["conta_id"]
            isOneToOne: false
            referencedRelation: "familia_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "familia_despesas_variaveis_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "familia_projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      familia_fixas_ocorrencias: {
        Row: {
          competencia: string
          created_at: string
          data_pagamento: string | null
          fixa_id: string
          id: string
          status: string
          updated_at: string
          user_id: string
          valor_pago: number | null
        }
        ComputedFields: never
        Insert: {
          competencia: string
          created_at?: string
          data_pagamento?: string | null
          fixa_id: string
          id?: string
          status: string
          updated_at?: string
          user_id?: string
          valor_pago?: number | null
        }
        Update: {
          competencia?: string
          created_at?: string
          data_pagamento?: string | null
          fixa_id?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
          valor_pago?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "familia_fixas_ocorrencias_fixa_id_fkey"
            columns: ["fixa_id"]
            isOneToOne: false
            referencedRelation: "familia_despesas_fixas"
            referencedColumns: ["id"]
          },
        ]
      }
      familia_projetos: {
        Row: {
          ativo: boolean
          cor: string
          created_at: string
          id: string
          nome: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cor?: string
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          ativo?: boolean
          cor?: string
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      familia_receitas: {
        Row: {
          categoria_id: string | null
          created_at: string
          data: string
          fonte: string
          forma_pagamento: string
          grupo_id: string | null
          id: string
          observacoes: string | null
          ocorrencia_numero: number | null
          ocorrencias_total: number | null
          recorrente: boolean
          updated_at: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          created_at?: string
          data: string
          fonte: string
          forma_pagamento?: string
          grupo_id?: string | null
          id?: string
          observacoes?: string | null
          ocorrencia_numero?: number | null
          ocorrencias_total?: number | null
          recorrente?: boolean
          updated_at?: string
          user_id?: string
          valor: number
        }
        Update: {
          categoria_id?: string | null
          created_at?: string
          data?: string
          fonte?: string
          forma_pagamento?: string
          grupo_id?: string | null
          id?: string
          observacoes?: string | null
          ocorrencia_numero?: number | null
          ocorrencias_total?: number | null
          recorrente?: boolean
          updated_at?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "familia_receitas_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "familia_categorias"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_caixa_fatias: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          financial_account_id: string
          id: string
          motivo: string
          party_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          financial_account_id: string
          id?: string
          motivo: string
          party_id: string
          valor_cents: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          financial_account_id?: string
          id?: string
          motivo?: string
          party_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_caixa_fatias_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_caixa_fatias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_caixa_fatias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_caixa_fatias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      fin_cartao_faturas: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          fechada_em: string | null
          fechada_por: string | null
          id: string
          referencia: string
          status: string
          title_id: string | null
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          fechada_em?: string | null
          fechada_por?: string | null
          id?: string
          referencia: string
          status?: string
          title_id?: string | null
          vencimento: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          fechada_em?: string | null
          fechada_por?: string | null
          id?: string
          referencia?: string
          status?: string
          title_id?: string | null
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_cartao_faturas_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cartao_faturas_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_cartao_lancamentos: {
        Row: {
          account_id: string
          chart_account_id: string | null
          classificado_por: string | null
          cost_center_id: string | null
          created_at: string
          created_by: string | null
          data: string
          descricao: string
          fatura_id: string
          hash: string
          ia_confianca: number | null
          ia_motivo: string | null
          id: string
          parcela: string | null
          updated_at: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          chart_account_id?: string | null
          classificado_por?: string | null
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          data: string
          descricao: string
          fatura_id: string
          hash: string
          ia_confianca?: number | null
          ia_motivo?: string | null
          id?: string
          parcela?: string | null
          updated_at?: string
          valor_cents: number
        }
        Update: {
          account_id?: string
          chart_account_id?: string | null
          classificado_por?: string | null
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          data?: string
          descricao?: string
          fatura_id?: string
          hash?: string
          ia_confianca?: number | null
          ia_motivo?: string | null
          id?: string
          parcela?: string | null
          updated_at?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_cartao_lancamentos_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cartao_lancamentos_chart_account_id_fkey"
            columns: ["chart_account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cartao_lancamentos_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cartao_lancamentos_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "fin_cartao_faturas"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_cartoes: {
        Row: {
          account_id: string
          bandeira: string | null
          conta_pagamento_id: string | null
          created_at: string
          dia_fechamento: number | null
          dia_vencimento: number
          emissor_party_id: string | null
          final_cartao: string | null
          limite_cents: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          bandeira?: string | null
          conta_pagamento_id?: string | null
          created_at?: string
          dia_fechamento?: number | null
          dia_vencimento: number
          emissor_party_id?: string | null
          final_cartao?: string | null
          limite_cents?: number | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          bandeira?: string | null
          conta_pagamento_id?: string | null
          created_at?: string
          dia_fechamento?: number | null
          dia_vencimento?: number
          emissor_party_id?: string | null
          final_cartao?: string | null
          limite_cents?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_cartoes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cartoes_conta_pagamento_id_fkey"
            columns: ["conta_pagamento_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cartoes_emissor_party_id_fkey"
            columns: ["emissor_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cartoes_emissor_party_id_fkey"
            columns: ["emissor_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cartoes_emissor_party_id_fkey"
            columns: ["emissor_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      fin_cheque_eventos: {
        Row: {
          cheque_id: string
          created_at: string
          created_by: string | null
          de: string | null
          detalhe: Json | null
          id: string
          motivo: string | null
          para: string
        }
        ComputedFields: never
        Insert: {
          cheque_id: string
          created_at?: string
          created_by?: string | null
          de?: string | null
          detalhe?: Json | null
          id?: string
          motivo?: string | null
          para: string
        }
        Update: {
          cheque_id?: string
          created_at?: string
          created_by?: string | null
          de?: string | null
          detalhe?: Json | null
          id?: string
          motivo?: string | null
          para?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_cheque_eventos_cheque_id_fkey"
            columns: ["cheque_id"]
            isOneToOne: false
            referencedRelation: "fin_cheques"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_cheques: {
        Row: {
          agencia: string | null
          banco: string | null
          bom_para: string
          conta: string | null
          created_at: string
          created_by: string | null
          deposito_account_id: string | null
          emitente_doc: string | null
          emitente_nome: string
          id: string
          installment_id: string | null
          numero: string
          observacao: string | null
          recebido_de_party_id: string | null
          recebido_em: string
          repassado_para_nome: string | null
          repassado_para_party_id: string | null
          status: string
          updated_at: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          agencia?: string | null
          banco?: string | null
          bom_para: string
          conta?: string | null
          created_at?: string
          created_by?: string | null
          deposito_account_id?: string | null
          emitente_doc?: string | null
          emitente_nome: string
          id?: string
          installment_id?: string | null
          numero: string
          observacao?: string | null
          recebido_de_party_id?: string | null
          recebido_em?: string
          repassado_para_nome?: string | null
          repassado_para_party_id?: string | null
          status?: string
          updated_at?: string
          valor_cents: number
        }
        Update: {
          agencia?: string | null
          banco?: string | null
          bom_para?: string
          conta?: string | null
          created_at?: string
          created_by?: string | null
          deposito_account_id?: string | null
          emitente_doc?: string | null
          emitente_nome?: string
          id?: string
          installment_id?: string | null
          numero?: string
          observacao?: string | null
          recebido_de_party_id?: string | null
          recebido_em?: string
          repassado_para_nome?: string | null
          repassado_para_party_id?: string | null
          status?: string
          updated_at?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_cheques_deposito_account_id_fkey"
            columns: ["deposito_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cheques_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "fin_cheques_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cheques_recebido_de_party_id_fkey"
            columns: ["recebido_de_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cheques_recebido_de_party_id_fkey"
            columns: ["recebido_de_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cheques_recebido_de_party_id_fkey"
            columns: ["recebido_de_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "fin_cheques_repassado_para_party_id_fkey"
            columns: ["repassado_para_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cheques_repassado_para_party_id_fkey"
            columns: ["repassado_para_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_cheques_repassado_para_party_id_fkey"
            columns: ["repassado_para_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      fin_dre_estrutura: {
        Row: {
          ativo: boolean
          codigo: string
          created_at: string
          formula: string | null
          id: string
          ordem: number
          rotulo: string
          sinal: number
          tipo: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          codigo: string
          created_at?: string
          formula?: string | null
          id?: string
          ordem: number
          rotulo: string
          sinal?: number
          tipo: string
          versao?: number
        }
        Update: {
          ativo?: boolean
          codigo?: string
          created_at?: string
          formula?: string | null
          id?: string
          ordem?: number
          rotulo?: string
          sinal?: number
          tipo?: string
          versao?: number
        }
        Relationships: []
      }
      fin_dre_mapa: {
        Row: {
          chart_id: string
          estrutura_codigo: string
          id: string
          proposta: boolean
          updated_at: string
          updated_by: string | null
          versao: number
        }
        ComputedFields: never
        Insert: {
          chart_id: string
          estrutura_codigo: string
          id?: string
          proposta?: boolean
          updated_at?: string
          updated_by?: string | null
          versao?: number
        }
        Update: {
          chart_id?: string
          estrutura_codigo?: string
          id?: string
          proposta?: boolean
          updated_at?: string
          updated_by?: string | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_dre_mapa_chart_id_fkey"
            columns: ["chart_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_estorno_data_correcoes: {
        Row: {
          actor_id: string
          antes_movements: NonNullable<Json>
          antes_settlement: NonNullable<Json>
          created_at: string
          data_anterior: string
          data_nova: string
          id: string
          motivo: string
          settlement_id: string
          transaction_id: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          antes_movements: NonNullable<Json>
          antes_settlement: NonNullable<Json>
          created_at?: string
          data_anterior: string
          data_nova: string
          id?: string
          motivo: string
          settlement_id: string
          transaction_id: number
        }
        Update: {
          actor_id?: string
          antes_movements?: NonNullable<Json>
          antes_settlement?: NonNullable<Json>
          created_at?: string
          data_anterior?: string
          data_nova?: string
          id?: string
          motivo?: string
          settlement_id?: string
          transaction_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_estorno_data_correcoes_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_expurgo_backup: {
        Row: {
          created_at: string
          id: string
          lote: string
          motivo: string
          registro: NonNullable<Json>
          registro_id: string
          tabela: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lote: string
          motivo: string
          registro: NonNullable<Json>
          registro_id: string
          tabela: string
        }
        Update: {
          created_at?: string
          id?: string
          lote?: string
          motivo?: string
          registro?: NonNullable<Json>
          registro_id?: string
          tabela?: string
        }
        Relationships: []
      }
      fin_extrato_transferencias: {
        Row: {
          criado_em: string
          criado_por: string | null
          desfeito_em: string | null
          desfeito_motivo: string | null
          desfeito_por: string | null
          financial_account_id: string
          id: string
          line_id: string
          observacao: string | null
          transfer_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          financial_account_id: string
          id?: string
          line_id: string
          observacao?: string | null
          transfer_id: string
          valor_cents: number
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          financial_account_id?: string
          id?: string
          line_id?: string
          observacao?: string | null
          transfer_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_extrato_transferencias_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "financial_statement_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_extrato_transferencias_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "financial_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_orcamento: {
        Row: {
          chart_id: string | null
          cost_center_id: string | null
          estrutura_codigo: string
          id: string
          mes: string
          origem: string
          updated_at: string
          updated_by: string | null
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          chart_id?: string | null
          cost_center_id?: string | null
          estrutura_codigo: string
          id?: string
          mes: string
          origem?: string
          updated_at?: string
          updated_by?: string | null
          valor_cents: number
        }
        Update: {
          chart_id?: string | null
          cost_center_id?: string | null
          estrutura_codigo?: string
          id?: string
          mes?: string
          origem?: string
          updated_at?: string
          updated_by?: string | null
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_orcamento_chart_id_fkey"
            columns: ["chart_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_orcamento_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_periodos: {
        Row: {
          business_entity_id: string | null
          fechado_em: string | null
          fechado_por: string | null
          id: string
          mes: string
          motivo: string | null
          situacao: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_entity_id?: string | null
          fechado_em?: string | null
          fechado_por?: string | null
          id?: string
          mes: string
          motivo?: string | null
          situacao?: string
          updated_at?: string
        }
        Update: {
          business_entity_id?: string | null
          fechado_em?: string | null
          fechado_por?: string | null
          id?: string
          mes?: string
          motivo?: string | null
          situacao?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fin_periodos_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_transferencias_extrato: {
        Row: {
          actor_id: string | null
          criado_em: string
          desfeito_em: string | null
          desfeito_motivo: string | null
          desfeito_por: string | null
          estorno_transfer_id: string | null
          id: string
          line_entrada: string | null
          line_saida: string | null
          modo: string
          motivo: string
          origem: string
          transfer_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          criado_em?: string
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          estorno_transfer_id?: string | null
          id?: string
          line_entrada?: string | null
          line_saida?: string | null
          modo: string
          motivo: string
          origem: string
          transfer_id: string
          valor_cents: number
        }
        Update: {
          actor_id?: string | null
          criado_em?: string
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          estorno_transfer_id?: string | null
          id?: string
          line_entrada?: string | null
          line_saida?: string | null
          modo?: string
          motivo?: string
          origem?: string
          transfer_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "fin_transferencias_extrato_estorno_transfer_id_fkey"
            columns: ["estorno_transfer_id"]
            isOneToOne: false
            referencedRelation: "financial_transfers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_transferencias_extrato_line_entrada_fkey"
            columns: ["line_entrada"]
            isOneToOne: false
            referencedRelation: "financial_statement_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_transferencias_extrato_line_saida_fkey"
            columns: ["line_saida"]
            isOneToOne: false
            referencedRelation: "financial_statement_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fin_transferencias_extrato_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "financial_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_account_movements: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          descricao: string | null
          financial_account_id: string
          id: string
          kind: Database["public"]["Enums"]["fin_movement_kind"]
          settlement_id: string | null
          transfer_id: string | null
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          descricao?: string | null
          financial_account_id: string
          id?: string
          kind: Database["public"]["Enums"]["fin_movement_kind"]
          settlement_id?: string | null
          transfer_id?: string | null
          valor_cents: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          descricao?: string | null
          financial_account_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["fin_movement_kind"]
          settlement_id?: string | null
          transfer_id?: string | null
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_account_movements_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_account_movements_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_account_movements_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "financial_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_accounts: {
        Row: {
          agencia_cidade: string | null
          agencia_endereco: string | null
          agencia_masked: string | null
          apelido: string | null
          banco: string | null
          banco_codigo: string | null
          business_entity_id: string | null
          conta_digito: string | null
          conta_masked: string | null
          conta_principal_id: string | null
          created_at: string
          created_by: string | null
          data_corte: string | null
          excluida_em: string | null
          excluida_motivo: string | null
          excluida_por: string | null
          gerente: string | null
          gerente_contato: string | null
          id: string
          is_active: boolean
          is_homologacao: boolean
          is_implantacao: boolean
          kind: Database["public"]["Enums"]["fin_account_kind"]
          moeda: string
          nome: string
          notes: string | null
          pix_chave: string | null
          saldo_inicial_cents: number
          sem_caixa: boolean
          titular: string | null
          titular_documento: string | null
          updated_at: string
          busca_txt: string | null
        }
        ComputedFields: "busca_txt"
        Insert: {
          agencia_cidade?: string | null
          agencia_endereco?: string | null
          agencia_masked?: string | null
          apelido?: string | null
          banco?: string | null
          banco_codigo?: string | null
          business_entity_id?: string | null
          conta_digito?: string | null
          conta_masked?: string | null
          conta_principal_id?: string | null
          created_at?: string
          created_by?: string | null
          data_corte?: string | null
          excluida_em?: string | null
          excluida_motivo?: string | null
          excluida_por?: string | null
          gerente?: string | null
          gerente_contato?: string | null
          id?: string
          is_active?: boolean
          is_homologacao?: boolean
          is_implantacao?: boolean
          kind: Database["public"]["Enums"]["fin_account_kind"]
          moeda?: string
          nome: string
          notes?: string | null
          pix_chave?: string | null
          saldo_inicial_cents?: number
          sem_caixa?: boolean
          titular?: string | null
          titular_documento?: string | null
          updated_at?: string
        }
        Update: {
          agencia_cidade?: string | null
          agencia_endereco?: string | null
          agencia_masked?: string | null
          apelido?: string | null
          banco?: string | null
          banco_codigo?: string | null
          business_entity_id?: string | null
          conta_digito?: string | null
          conta_masked?: string | null
          conta_principal_id?: string | null
          created_at?: string
          created_by?: string | null
          data_corte?: string | null
          excluida_em?: string | null
          excluida_motivo?: string | null
          excluida_por?: string | null
          gerente?: string | null
          gerente_contato?: string | null
          id?: string
          is_active?: boolean
          is_homologacao?: boolean
          is_implantacao?: boolean
          kind?: Database["public"]["Enums"]["fin_account_kind"]
          moeda?: string
          nome?: string
          notes?: string | null
          pix_chave?: string | null
          saldo_inicial_cents?: number
          sem_caixa?: boolean
          titular?: string | null
          titular_documento?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_accounts_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_accounts_conta_principal_id_fkey"
            columns: ["conta_principal_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_acknowledgements: {
        Row: {
          approved_by: string | null
          contestado_cents: number
          created_at: string
          created_by: string | null
          evidencia: string | null
          id: string
          motivo: string | null
          reconhecido_cents: number
          title_id: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          contestado_cents?: number
          created_at?: string
          created_by?: string | null
          evidencia?: string | null
          id?: string
          motivo?: string | null
          reconhecido_cents?: number
          title_id: string
        }
        Update: {
          approved_by?: string | null
          contestado_cents?: number
          created_at?: string
          created_by?: string | null
          evidencia?: string | null
          id?: string
          motivo?: string | null
          reconhecido_cents?: number
          title_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_acknowledgements_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_adjustments: {
        Row: {
          approved_by: string | null
          created_at: string
          created_by: string | null
          id: string
          installment_id: string | null
          kind: Database["public"]["Enums"]["fin_adjustment_kind"]
          motivo: string | null
          settlement_id: string | null
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          installment_id?: string | null
          kind: Database["public"]["Enums"]["fin_adjustment_kind"]
          motivo?: string | null
          settlement_id?: string | null
          valor_cents: number
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          installment_id?: string | null
          kind?: Database["public"]["Enums"]["fin_adjustment_kind"]
          motivo?: string | null
          settlement_id?: string | null
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_adjustments_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "financial_adjustments_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_adjustments_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_allocation_targets: {
        Row: {
          chart_account_id: string | null
          cost_center_id: string | null
          created_at: string
          id: string
          installment_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          chart_account_id?: string | null
          cost_center_id?: string | null
          created_at?: string
          id?: string
          installment_id: string
          valor_cents: number
        }
        Update: {
          chart_account_id?: string | null
          cost_center_id?: string | null
          created_at?: string
          id?: string
          installment_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_allocation_targets_chart_account_id_fkey"
            columns: ["chart_account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_allocation_targets_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_allocation_targets_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "financial_allocation_targets_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_allocations: {
        Row: {
          created_at: string
          id: string
          installment_id: string
          settlement_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          installment_id: string
          settlement_id: string
          valor_cents: number
        }
        Update: {
          created_at?: string
          id?: string
          installment_id?: string
          settlement_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_allocations_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "financial_allocations_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_allocations_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_attachments: {
        Row: {
          byte_size: number | null
          content_type: string | null
          created_at: string
          created_by: string | null
          file_name: string
          id: string
          settlement_id: string | null
          storage_path: string
          title_id: string | null
        }
        ComputedFields: never
        Insert: {
          byte_size?: number | null
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          file_name: string
          id?: string
          settlement_id?: string | null
          storage_path: string
          title_id?: string | null
        }
        Update: {
          byte_size?: number | null
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          file_name?: string
          id?: string
          settlement_id?: string | null
          storage_path?: string
          title_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_attachments_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_attachments_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_import_ap_stage: {
        Row: {
          categoria: string | null
          centro: string | null
          competencia: string | null
          conta: string | null
          created_at: string
          descricao: string
          erro: string | null
          forma: string | null
          fornecedor: string | null
          grupo: string
          id: string
          installment_id: string | null
          linha: number
          lote: string
          pago_cents: number | null
          parcela_num: number
          parcela_total: number
          processed_at: string | null
          recorrente: boolean
          situacao: string | null
          title_id: string | null
          valor_cents: number
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          categoria?: string | null
          centro?: string | null
          competencia?: string | null
          conta?: string | null
          created_at?: string
          descricao: string
          erro?: string | null
          forma?: string | null
          fornecedor?: string | null
          grupo: string
          id?: string
          installment_id?: string | null
          linha: number
          lote: string
          pago_cents?: number | null
          parcela_num?: number
          parcela_total?: number
          processed_at?: string | null
          recorrente?: boolean
          situacao?: string | null
          title_id?: string | null
          valor_cents: number
          vencimento: string
        }
        Update: {
          categoria?: string | null
          centro?: string | null
          competencia?: string | null
          conta?: string | null
          created_at?: string
          descricao?: string
          erro?: string | null
          forma?: string | null
          fornecedor?: string | null
          grupo?: string
          id?: string
          installment_id?: string | null
          linha?: number
          lote?: string
          pago_cents?: number | null
          parcela_num?: number
          parcela_total?: number
          processed_at?: string | null
          recorrente?: boolean
          situacao?: string | null
          title_id?: string | null
          valor_cents?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_import_ap_stage_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "financial_import_ap_stage_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_import_ap_stage_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_import_ar_stage: {
        Row: {
          categoria: string | null
          centro: string | null
          chave: string
          competencia: string | null
          conta: string | null
          contraparte: string | null
          created_at: string
          descricao: string
          forma: string | null
          id: string
          linha: number
          lote: string
          pago_em: string | null
          processed_at: string | null
          recebido_cents: number | null
          situacao: string | null
          title_id: string | null
          valor_cents: number
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          categoria?: string | null
          centro?: string | null
          chave: string
          competencia?: string | null
          conta?: string | null
          contraparte?: string | null
          created_at?: string
          descricao: string
          forma?: string | null
          id?: string
          linha: number
          lote: string
          pago_em?: string | null
          processed_at?: string | null
          recebido_cents?: number | null
          situacao?: string | null
          title_id?: string | null
          valor_cents: number
          vencimento: string
        }
        Update: {
          categoria?: string | null
          centro?: string | null
          chave?: string
          competencia?: string | null
          conta?: string | null
          contraparte?: string | null
          created_at?: string
          descricao?: string
          forma?: string | null
          id?: string
          linha?: number
          lote?: string
          pago_em?: string | null
          processed_at?: string | null
          recebido_cents?: number | null
          situacao?: string | null
          title_id?: string | null
          valor_cents?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_import_ar_stage_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_installments: {
        Row: {
          competencia: string | null
          created_at: string
          id: string
          numero: number
          reconcile_status: Database["public"]["Enums"]["fin_reconcile_status"]
          settlement_status: Database["public"]["Enums"]["fin_settlement_status"]
          title_id: string
          total_parcelas: number
          updated_at: string
          valor_cents: number
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          competencia?: string | null
          created_at?: string
          id?: string
          numero: number
          reconcile_status?: Database["public"]["Enums"]["fin_reconcile_status"]
          settlement_status?: Database["public"]["Enums"]["fin_settlement_status"]
          title_id: string
          total_parcelas?: number
          updated_at?: string
          valor_cents: number
          vencimento: string
        }
        Update: {
          competencia?: string | null
          created_at?: string
          id?: string
          numero?: number
          reconcile_status?: Database["public"]["Enums"]["fin_reconcile_status"]
          settlement_status?: Database["public"]["Enums"]["fin_settlement_status"]
          title_id?: string
          total_parcelas?: number
          updated_at?: string
          valor_cents?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_installments_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_match_suggestions: {
        Row: {
          created_at: string
          id: string
          installment_id: string
          line_id: string
          reasons: NonNullable<Json>
          score: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          installment_id: string
          line_id: string
          reasons?: NonNullable<Json>
          score?: number
        }
        Update: {
          created_at?: string
          id?: string
          installment_id?: string
          line_id?: string
          reasons?: NonNullable<Json>
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_match_suggestions_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "financial_match_suggestions_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_match_suggestions_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "financial_statement_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_reconciliation_allocations: {
        Row: {
          created_at: string
          id: string
          installment_id: string | null
          line_id: string
          reconciliation_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          installment_id?: string | null
          line_id: string
          reconciliation_id: string
          valor_cents: number
        }
        Update: {
          created_at?: string
          id?: string
          installment_id?: string | null
          line_id?: string
          reconciliation_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_reconciliation_allocations_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "financial_reconciliation_allocations_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_reconciliation_allocations_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "financial_statement_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_reconciliation_allocations_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "financial_reconciliations"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_reconciliation_events: {
        Row: {
          actor_id: string | null
          created_at: string
          evento: string
          id: string
          import_id: string | null
          line_id: string | null
          motivo: string | null
          payload: NonNullable<Json>
          reconciliation_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          evento: string
          id?: string
          import_id?: string | null
          line_id?: string | null
          motivo?: string | null
          payload?: NonNullable<Json>
          reconciliation_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          evento?: string
          id?: string
          import_id?: string | null
          line_id?: string | null
          motivo?: string | null
          payload?: NonNullable<Json>
          reconciliation_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_reconciliation_events_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "financial_statement_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_reconciliation_events_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "financial_statement_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_reconciliation_events_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "financial_reconciliations"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_reconciliations: {
        Row: {
          created_at: string
          created_by: string | null
          financial_account_id: string
          id: string
          idempotency_key: string | null
          is_reversal: boolean
          motivo: string | null
          observacao: string | null
          payload_fingerprint: string | null
          reversed_of: string | null
          settlement_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          financial_account_id: string
          id?: string
          idempotency_key?: string | null
          is_reversal?: boolean
          motivo?: string | null
          observacao?: string | null
          payload_fingerprint?: string | null
          reversed_of?: string | null
          settlement_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          financial_account_id?: string
          id?: string
          idempotency_key?: string | null
          is_reversal?: boolean
          motivo?: string | null
          observacao?: string | null
          payload_fingerprint?: string | null
          reversed_of?: string | null
          settlement_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_reconciliations_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_reconciliations_reversed_of_fkey"
            columns: ["reversed_of"]
            isOneToOne: false
            referencedRelation: "financial_reconciliations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_reconciliations_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_settlements: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          direction: Database["public"]["Enums"]["fin_direction"]
          financial_account_id: string
          id: string
          idempotency_key: string | null
          is_reversal: boolean
          observacao: string | null
          payload_fingerprint: string | null
          payment_method_id: string | null
          referencia: string | null
          reversal_reason: string | null
          reversed_of: string | null
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          direction: Database["public"]["Enums"]["fin_direction"]
          financial_account_id: string
          id?: string
          idempotency_key?: string | null
          is_reversal?: boolean
          observacao?: string | null
          payload_fingerprint?: string | null
          payment_method_id?: string | null
          referencia?: string | null
          reversal_reason?: string | null
          reversed_of?: string | null
          valor_cents: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          direction?: Database["public"]["Enums"]["fin_direction"]
          financial_account_id?: string
          id?: string
          idempotency_key?: string | null
          is_reversal?: boolean
          observacao?: string | null
          payload_fingerprint?: string | null
          payment_method_id?: string | null
          referencia?: string | null
          reversal_reason?: string | null
          reversed_of?: string | null
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_settlements_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_settlements_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_settlements_reversed_of_fkey"
            columns: ["reversed_of"]
            isOneToOne: false
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_statement_files: {
        Row: {
          created_at: string
          created_by: string | null
          financial_account_id: string
          format: Database["public"]["Enums"]["fin_statement_format"]
          id: string
          original_name: string
          sha256: string
          size_bytes: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          financial_account_id: string
          format: Database["public"]["Enums"]["fin_statement_format"]
          id?: string
          original_name: string
          sha256: string
          size_bytes?: number
          storage_path: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          financial_account_id?: string
          format?: Database["public"]["Enums"]["fin_statement_format"]
          id?: string
          original_name?: string
          sha256?: string
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_statement_files_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_statement_imports: {
        Row: {
          created_at: string
          created_by: string | null
          diagnostico: NonNullable<Json>
          file_id: string
          financial_account_id: string
          id: string
          invalidas: number
          pendentes: number
          repetidas: number
          status: string
          total_linhas: number
          updated_at: string
          validas: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          diagnostico?: NonNullable<Json>
          file_id: string
          financial_account_id: string
          id?: string
          invalidas?: number
          pendentes?: number
          repetidas?: number
          status?: string
          total_linhas?: number
          updated_at?: string
          validas?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          diagnostico?: NonNullable<Json>
          file_id?: string
          financial_account_id?: string
          id?: string
          invalidas?: number
          pendentes?: number
          repetidas?: number
          status?: string
          total_linhas?: number
          updated_at?: string
          validas?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_statement_imports_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "financial_statement_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_statement_imports_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_statement_lines: {
        Row: {
          bank_id: string | null
          conciliado_cents: number
          created_at: string
          created_by: string | null
          data: string | null
          documento: string | null
          error_reason: string | null
          file_id: string
          financial_account_id: string
          flag_reason: string | null
          hash: string | null
          historico: string | null
          id: string
          import_id: string
          kind: string | null
          line_no: number
          raw: NonNullable<Json>
          raw_text: string | null
          status: Database["public"]["Enums"]["fin_statement_line_status"]
          updated_at: string
          valor_cents: number | null
        }
        ComputedFields: never
        Insert: {
          bank_id?: string | null
          conciliado_cents?: number
          created_at?: string
          created_by?: string | null
          data?: string | null
          documento?: string | null
          error_reason?: string | null
          file_id: string
          financial_account_id: string
          flag_reason?: string | null
          hash?: string | null
          historico?: string | null
          id?: string
          import_id: string
          kind?: string | null
          line_no: number
          raw?: NonNullable<Json>
          raw_text?: string | null
          status?: Database["public"]["Enums"]["fin_statement_line_status"]
          updated_at?: string
          valor_cents?: number | null
        }
        Update: {
          bank_id?: string | null
          conciliado_cents?: number
          created_at?: string
          created_by?: string | null
          data?: string | null
          documento?: string | null
          error_reason?: string | null
          file_id?: string
          financial_account_id?: string
          flag_reason?: string | null
          hash?: string | null
          historico?: string | null
          id?: string
          import_id?: string
          kind?: string | null
          line_no?: number
          raw?: NonNullable<Json>
          raw_text?: string | null
          status?: Database["public"]["Enums"]["fin_statement_line_status"]
          updated_at?: string
          valor_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_statement_lines_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "financial_statement_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_statement_lines_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_statement_lines_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "financial_statement_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_title_events: {
        Row: {
          actor_id: string | null
          created_at: string
          evento: string
          id: string
          motivo: string | null
          payload: NonNullable<Json>
          title_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          evento: string
          id?: string
          motivo?: string | null
          payload?: NonNullable<Json>
          title_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          evento?: string
          id?: string
          motivo?: string | null
          payload?: NonNullable<Json>
          title_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_title_events_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_titles: {
        Row: {
          approval_status: Database["public"]["Enums"]["fin_approval_status"]
          business_entity_id: string | null
          cancel_reason: string | null
          chart_account_id: string | null
          competencia: string | null
          cost_center_id: string | null
          created_at: string
          created_by: string | null
          descricao: string
          direction: Database["public"]["Enums"]["fin_direction"]
          documento: string | null
          emissao: string
          financial_account_id: string | null
          fora_dre_em: string | null
          fora_dre_motivo: string | null
          id: string
          id_externo: string | null
          moeda: string
          numero: string | null
          observacao: string | null
          origem: string
          origem_id: string | null
          pagador_party_id: string | null
          party_id: string
          payment_method_id: string | null
          sistema_origem: string | null
          status: Database["public"]["Enums"]["fin_title_status"]
          updated_at: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          approval_status?: Database["public"]["Enums"]["fin_approval_status"]
          business_entity_id?: string | null
          cancel_reason?: string | null
          chart_account_id?: string | null
          competencia?: string | null
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          descricao: string
          direction: Database["public"]["Enums"]["fin_direction"]
          documento?: string | null
          emissao?: string
          financial_account_id?: string | null
          fora_dre_em?: string | null
          fora_dre_motivo?: string | null
          id?: string
          id_externo?: string | null
          moeda?: string
          numero?: string | null
          observacao?: string | null
          origem?: string
          origem_id?: string | null
          pagador_party_id?: string | null
          party_id: string
          payment_method_id?: string | null
          sistema_origem?: string | null
          status?: Database["public"]["Enums"]["fin_title_status"]
          updated_at?: string
          valor_cents: number
        }
        Update: {
          approval_status?: Database["public"]["Enums"]["fin_approval_status"]
          business_entity_id?: string | null
          cancel_reason?: string | null
          chart_account_id?: string | null
          competencia?: string | null
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string
          direction?: Database["public"]["Enums"]["fin_direction"]
          documento?: string | null
          emissao?: string
          financial_account_id?: string | null
          fora_dre_em?: string | null
          fora_dre_motivo?: string | null
          id?: string
          id_externo?: string | null
          moeda?: string
          numero?: string | null
          observacao?: string | null
          origem?: string
          origem_id?: string | null
          pagador_party_id?: string | null
          party_id?: string
          payment_method_id?: string | null
          sistema_origem?: string | null
          status?: Database["public"]["Enums"]["fin_title_status"]
          updated_at?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_titles_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_titles_chart_account_id_fkey"
            columns: ["chart_account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_titles_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_titles_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_titles_pagador_party_id_fkey"
            columns: ["pagador_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_titles_pagador_party_id_fkey"
            columns: ["pagador_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_titles_pagador_party_id_fkey"
            columns: ["pagador_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "financial_titles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_titles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_titles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "financial_titles_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_transfers: {
        Row: {
          created_at: string
          created_by: string | null
          data: string
          from_account_id: string
          id: string
          idempotency_key: string | null
          is_reversal: boolean
          motivo: string | null
          payload_fingerprint: string | null
          referencia: string | null
          reversed_of: string | null
          to_account_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: string
          from_account_id: string
          id?: string
          idempotency_key?: string | null
          is_reversal?: boolean
          motivo?: string | null
          payload_fingerprint?: string | null
          referencia?: string | null
          reversed_of?: string | null
          to_account_id: string
          valor_cents: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: string
          from_account_id?: string
          id?: string
          idempotency_key?: string | null
          is_reversal?: boolean
          motivo?: string | null
          payload_fingerprint?: string | null
          referencia?: string | null
          reversed_of?: string | null
          to_account_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "financial_transfers_from_account_id_fkey"
            columns: ["from_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_transfers_reversed_of_fkey"
            columns: ["reversed_of"]
            isOneToOne: false
            referencedRelation: "financial_transfers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_transfers_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_document_items: {
        Row: {
          cfop: string | null
          composition_item_id: string | null
          created_at: string
          document_id: string
          id: string
          movement_item_id: string | null
          natureza: string | null
          quantity: number
          tax_regime: string | null
          unit_value_cents: number | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          cfop?: string | null
          composition_item_id?: string | null
          created_at?: string
          document_id: string
          id?: string
          movement_item_id?: string | null
          natureza?: string | null
          quantity: number
          tax_regime?: string | null
          unit_value_cents?: number | null
          variant_id: string
        }
        Update: {
          cfop?: string | null
          composition_item_id?: string | null
          created_at?: string
          document_id?: string
          id?: string
          movement_item_id?: string | null
          natureza?: string | null
          quantity?: number
          tax_regime?: string | null
          unit_value_cents?: number | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_document_items_composition_item_id_fkey"
            columns: ["composition_item_id"]
            isOneToOne: false
            referencedRelation: "kit_composition_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_document_items_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "fiscal_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_document_items_movement_item_id_fkey"
            columns: ["movement_item_id"]
            isOneToOne: false
            referencedRelation: "kit_movement_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_document_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_documents: {
        Row: {
          access_key: string | null
          authorized_at: string | null
          created_at: string
          created_by: string | null
          custodian_party_id: string | null
          cycle_id: string | null
          debtor_party_id: string | null
          emitter_entity_id: string | null
          id: string
          issued_at: string | null
          kind: string
          movement_id: string | null
          moves_physical_stock: boolean
          number: string | null
          order_id: string | null
          pdf_path: string | null
          protocol: string | null
          provider: string | null
          provider_request_id: string | null
          recipient_party_id: string | null
          references_document_id: string | null
          rejected_reason: string | null
          series: string | null
          status: string
          total_cents: number
          updated_at: string
          xml_path: string | null
        }
        ComputedFields: never
        Insert: {
          access_key?: string | null
          authorized_at?: string | null
          created_at?: string
          created_by?: string | null
          custodian_party_id?: string | null
          cycle_id?: string | null
          debtor_party_id?: string | null
          emitter_entity_id?: string | null
          id?: string
          issued_at?: string | null
          kind: string
          movement_id?: string | null
          moves_physical_stock?: boolean
          number?: string | null
          order_id?: string | null
          pdf_path?: string | null
          protocol?: string | null
          provider?: string | null
          provider_request_id?: string | null
          recipient_party_id?: string | null
          references_document_id?: string | null
          rejected_reason?: string | null
          series?: string | null
          status?: string
          total_cents?: number
          updated_at?: string
          xml_path?: string | null
        }
        Update: {
          access_key?: string | null
          authorized_at?: string | null
          created_at?: string
          created_by?: string | null
          custodian_party_id?: string | null
          cycle_id?: string | null
          debtor_party_id?: string | null
          emitter_entity_id?: string | null
          id?: string
          issued_at?: string | null
          kind?: string
          movement_id?: string | null
          moves_physical_stock?: boolean
          number?: string | null
          order_id?: string | null
          pdf_path?: string | null
          protocol?: string | null
          provider?: string | null
          provider_request_id?: string | null
          recipient_party_id?: string | null
          references_document_id?: string | null
          rejected_reason?: string | null
          series?: string | null
          status?: string
          total_cents?: number
          updated_at?: string
          xml_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_documents_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "fiscal_documents_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_debtor_party_id_fkey"
            columns: ["debtor_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_debtor_party_id_fkey"
            columns: ["debtor_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_debtor_party_id_fkey"
            columns: ["debtor_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "fiscal_documents_emitter_entity_id_fkey"
            columns: ["emitter_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "kit_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_recipient_party_id_fkey"
            columns: ["recipient_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_recipient_party_id_fkey"
            columns: ["recipient_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_documents_recipient_party_id_fkey"
            columns: ["recipient_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "fiscal_documents_references_document_id_fkey"
            columns: ["references_document_id"]
            isOneToOne: false
            referencedRelation: "fiscal_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_fila: {
        Row: {
          atualizado_em: string
          criado_em: string
          cycle_id: string
          erro: string | null
          etapa: string
          id: number
          proxima_em: string
          status: string
          tentativas: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          cycle_id: string
          erro?: string | null
          etapa: string
          id?: number
          proxima_em?: string
          status?: string
          tentativas?: number
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          cycle_id?: string
          erro?: string | null
          etapa?: string
          id?: number
          proxima_em?: string
          status?: string
          tentativas?: number
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_fila_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_fila_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_focus_envios: {
        Row: {
          ambiente: string
          anulada_em: string | null
          anulada_por_ref: string | null
          caminho_danfe: string | null
          caminho_xml: string | null
          caminho_xml_cancelamento: string | null
          chave_nfe: string | null
          composicao_versao: number | null
          created_at: string
          criado_por: string | null
          cycle_id: string | null
          email_enviado_em: string | null
          email_tentativas: number
          erros: Json | null
          id: string
          itens_variantes: string[] | null
          mensagem_sefaz: string | null
          numero: string | null
          operacao: string
          party_id: string | null
          payload: NonNullable<Json>
          ref: string
          ref_origem: string | null
          serie: string | null
          status: string
          status_sefaz: string | null
          tentativas: number
          teste: boolean
          troca_pendencia_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ambiente: string
          anulada_em?: string | null
          anulada_por_ref?: string | null
          caminho_danfe?: string | null
          caminho_xml?: string | null
          caminho_xml_cancelamento?: string | null
          chave_nfe?: string | null
          composicao_versao?: number | null
          created_at?: string
          criado_por?: string | null
          cycle_id?: string | null
          email_enviado_em?: string | null
          email_tentativas?: number
          erros?: Json | null
          id?: string
          itens_variantes?: string[] | null
          mensagem_sefaz?: string | null
          numero?: string | null
          operacao: string
          party_id?: string | null
          payload: NonNullable<Json>
          ref: string
          ref_origem?: string | null
          serie?: string | null
          status?: string
          status_sefaz?: string | null
          tentativas?: number
          teste?: boolean
          troca_pendencia_id?: string | null
          updated_at?: string
        }
        Update: {
          ambiente?: string
          anulada_em?: string | null
          anulada_por_ref?: string | null
          caminho_danfe?: string | null
          caminho_xml?: string | null
          caminho_xml_cancelamento?: string | null
          chave_nfe?: string | null
          composicao_versao?: number | null
          created_at?: string
          criado_por?: string | null
          cycle_id?: string | null
          email_enviado_em?: string | null
          email_tentativas?: number
          erros?: Json | null
          id?: string
          itens_variantes?: string[] | null
          mensagem_sefaz?: string | null
          numero?: string | null
          operacao?: string
          party_id?: string | null
          payload?: NonNullable<Json>
          ref?: string
          ref_origem?: string | null
          serie?: string | null
          status?: string
          status_sefaz?: string | null
          tentativas?: number
          teste?: boolean
          troca_pendencia_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_focus_envios_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_focus_envios_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_focus_envios_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_focus_envios_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_focus_envios_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "fiscal_focus_envios_ref_origem_fkey"
            columns: ["ref_origem"]
            isOneToOne: false
            referencedRelation: "fiscal_focus_envios"
            referencedColumns: ["ref"]
          },
          {
            foreignKeyName: "fiscal_focus_envios_troca_pendencia_id_fkey"
            columns: ["troca_pendencia_id"]
            isOneToOne: false
            referencedRelation: "maleta_troca_pendencias"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_focus_eventos: {
        Row: {
          created_at: string
          dedupe: string | null
          fonte: string
          id: number
          ref: string
          resposta: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe?: string | null
          fonte: string
          id?: number
          ref: string
          resposta: NonNullable<Json>
        }
        Update: {
          created_at?: string
          dedupe?: string | null
          fonte?: string
          id?: number
          ref?: string
          resposta?: NonNullable<Json>
        }
        Relationships: []
      }
      fiscal_inutilizacoes: {
        Row: {
          ambiente: string
          caminho_xml: string | null
          created_at: string
          id: string
          justificativa: string
          mensagem_sefaz: string | null
          numero_final: number
          numero_inicial: number
          ok: boolean
          pedido_por: string
          protocolo: string | null
          refs: string[]
          resposta: NonNullable<Json>
          resultado: string
          serie: string
          status: string | null
          status_sefaz: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente: string
          caminho_xml?: string | null
          created_at?: string
          id?: string
          justificativa: string
          mensagem_sefaz?: string | null
          numero_final: number
          numero_inicial: number
          ok?: boolean
          pedido_por: string
          protocolo?: string | null
          refs?: string[]
          resposta?: NonNullable<Json>
          resultado: string
          serie: string
          status?: string | null
          status_sefaz?: string | null
        }
        Update: {
          ambiente?: string
          caminho_xml?: string | null
          created_at?: string
          id?: string
          justificativa?: string
          mensagem_sefaz?: string | null
          numero_final?: number
          numero_inicial?: number
          ok?: boolean
          pedido_por?: string
          protocolo?: string | null
          refs?: string[]
          resposta?: NonNullable<Json>
          resultado?: string
          serie?: string
          status?: string | null
          status_sefaz?: string | null
        }
        Relationships: []
      }
      fiscal_pendencias: {
        Row: {
          created_at: string
          descricao: string
          escopo: string
          id: string
          responsavel: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao: string
          escopo: string
          id?: string
          responsavel?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          escopo?: string
          id?: string
          responsavel?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      fiscal_recusas_conferidas: {
        Row: {
          conferido_em: string
          conferido_por: string
          numero_autorizado: string | null
          observacao: string | null
          ref: string
          resultado: string
        }
        ComputedFields: never
        Insert: {
          conferido_em?: string
          conferido_por: string
          numero_autorizado?: string | null
          observacao?: string | null
          ref: string
          resultado: string
        }
        Update: {
          conferido_em?: string
          conferido_por?: string
          numero_autorizado?: string | null
          observacao?: string | null
          ref?: string
          resultado?: string
        }
        Relationships: []
      }
      fiscal_roteiro_referencia: {
        Row: {
          cfop_interestadual: string | null
          cfop_interno: string
          cofins_cst: string | null
          csosn: string | null
          finalidade: string
          fonte: string
          mod_frete: string | null
          natureza: string
          ncm_padrao: string | null
          observacao: string | null
          operacao: string
          origem: string | null
          pis_cst: string | null
          referencia_obrigatoria: boolean
          texto_complementar: string | null
          tipo_documento: string
          unidade: string | null
          valor_base: string | null
        }
        ComputedFields: never
        Insert: {
          cfop_interestadual?: string | null
          cfop_interno: string
          cofins_cst?: string | null
          csosn?: string | null
          finalidade: string
          fonte: string
          mod_frete?: string | null
          natureza: string
          ncm_padrao?: string | null
          observacao?: string | null
          operacao: string
          origem?: string | null
          pis_cst?: string | null
          referencia_obrigatoria?: boolean
          texto_complementar?: string | null
          tipo_documento: string
          unidade?: string | null
          valor_base?: string | null
        }
        Update: {
          cfop_interestadual?: string | null
          cfop_interno?: string
          cofins_cst?: string | null
          csosn?: string | null
          finalidade?: string
          fonte?: string
          mod_frete?: string | null
          natureza?: string
          ncm_padrao?: string | null
          observacao?: string | null
          operacao?: string
          origem?: string | null
          pis_cst?: string | null
          referencia_obrigatoria?: boolean
          texto_complementar?: string | null
          tipo_documento?: string
          unidade?: string | null
          valor_base?: string | null
        }
        Relationships: []
      }
      fiscal_settings: {
        Row: {
          email_copia_xml: string | null
          emission_active: boolean
          emitter_entity_id: string | null
          environment: string
          id: boolean
          note: string | null
          producao_automatico: boolean
          producao_piloto_cycle_id: string | null
          producao_todas: boolean
          provider: string | null
          serie_producao: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          email_copia_xml?: string | null
          emission_active?: boolean
          emitter_entity_id?: string | null
          environment?: string
          id?: boolean
          note?: string | null
          producao_automatico?: boolean
          producao_piloto_cycle_id?: string | null
          producao_todas?: boolean
          provider?: string | null
          serie_producao?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          email_copia_xml?: string | null
          emission_active?: boolean
          emitter_entity_id?: string | null
          environment?: string
          id?: boolean
          note?: string | null
          producao_automatico?: boolean
          producao_piloto_cycle_id?: string | null
          producao_todas?: boolean
          provider?: string | null
          serie_producao?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_settings_emitter_entity_id_fkey"
            columns: ["emitter_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_settings_producao_piloto_cycle_id_fkey"
            columns: ["producao_piloto_cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_settings_producao_piloto_cycle_id_fkey"
            columns: ["producao_piloto_cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      geocode_batches: {
        Row: {
          aproximados: number
          checkpoint: string | null
          created_at: string
          created_by: string | null
          escopo: NonNullable<Json>
          falhas: number
          finished_at: string | null
          id: string
          localizados: number
          mensagem: string | null
          processados: number
          started_at: string | null
          status: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aproximados?: number
          checkpoint?: string | null
          created_at?: string
          created_by?: string | null
          escopo?: NonNullable<Json>
          falhas?: number
          finished_at?: string | null
          id?: string
          localizados?: number
          mensagem?: string | null
          processados?: number
          started_at?: string | null
          status?: string
          total?: number
          updated_at?: string
        }
        Update: {
          aproximados?: number
          checkpoint?: string | null
          created_at?: string
          created_by?: string | null
          escopo?: NonNullable<Json>
          falhas?: number
          finished_at?: string | null
          id?: string
          localizados?: number
          mensagem?: string | null
          processados?: number
          started_at?: string | null
          status?: string
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
      geocode_cache: {
        Row: {
          expires_at: string
          fetched_at: string
          geo_hash: string
          ibge_city_code: string | null
          latitude: number | null
          longitude: number | null
          postal_digits: string | null
          precision: string
          source: string
          uf: string | null
        }
        ComputedFields: never
        Insert: {
          expires_at?: string
          fetched_at?: string
          geo_hash: string
          ibge_city_code?: string | null
          latitude?: number | null
          longitude?: number | null
          postal_digits?: string | null
          precision: string
          source: string
          uf?: string | null
        }
        Update: {
          expires_at?: string
          fetched_at?: string
          geo_hash?: string
          ibge_city_code?: string | null
          latitude?: number | null
          longitude?: number | null
          postal_digits?: string | null
          precision?: string
          source?: string
          uf?: string | null
        }
        Relationships: []
      }
      help_articles: {
        Row: {
          categoria: string
          corpo: string
          created_at: string
          id: string
          ordem: number
          publico: string
          resumo: string
          revisado_em: string
          slug: string
          status: string
          tela: string | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categoria: string
          corpo?: string
          created_at?: string
          id?: string
          ordem?: number
          publico?: string
          resumo?: string
          revisado_em?: string
          slug: string
          status?: string
          tela?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          categoria?: string
          corpo?: string
          created_at?: string
          id?: string
          ordem?: number
          publico?: string
          resumo?: string
          revisado_em?: string
          slug?: string
          status?: string
          tela?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      homolog_purge_runs: {
        Row: {
          antes: NonNullable<Json>
          ator: string | null
          depois: NonNullable<Json>
          finished_at: string | null
          id: string
          idempotency_key: string
          modo: string
          motivo: string | null
          prefixo: string
          resultado: NonNullable<Json>
          rollback_id: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          antes?: NonNullable<Json>
          ator?: string | null
          depois?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          idempotency_key: string
          modo: string
          motivo?: string | null
          prefixo: string
          resultado?: NonNullable<Json>
          rollback_id: string
          started_at?: string
        }
        Update: {
          antes?: NonNullable<Json>
          ator?: string | null
          depois?: NonNullable<Json>
          finished_at?: string | null
          id?: string
          idempotency_key?: string
          modo?: string
          motivo?: string | null
          prefixo?: string
          resultado?: NonNullable<Json>
          rollback_id?: string
          started_at?: string
        }
        Relationships: []
      }
      homolog_purge_scope: {
        Row: {
          created_at: string
          movement_id: string
          run_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          movement_id: string
          run_id: string
        }
        Update: {
          created_at?: string
          movement_id?: string
          run_id?: string
        }
        Relationships: []
      }
      ibge_municipios: {
        Row: {
          codigo_ibge: string
          nome: string
          nome_norm: string | null
          synced_at: string
          uf: string
        }
        ComputedFields: never
        Insert: {
          codigo_ibge: string
          nome: string
          nome_norm?: never
          synced_at?: string
          uf: string
        }
        Update: {
          codigo_ibge?: string
          nome?: string
          nome_norm?: never
          synced_at?: string
          uf?: string
        }
        Relationships: []
      }
      import_files: {
        Row: {
          byte_size: number
          column_count: number
          content_type: string | null
          created_at: string
          created_by: string | null
          file_name: string
          header_hash: string | null
          headers: NonNullable<Json>
          id: string
          parser_version: string
          row_count: number
          sha256: string
        }
        ComputedFields: never
        Insert: {
          byte_size?: number
          column_count?: number
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          file_name: string
          header_hash?: string | null
          headers?: NonNullable<Json>
          id?: string
          parser_version?: string
          row_count?: number
          sha256: string
        }
        Update: {
          byte_size?: number
          column_count?: number
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          file_name?: string
          header_hash?: string | null
          headers?: NonNullable<Json>
          id?: string
          parser_version?: string
          row_count?: number
          sha256?: string
        }
        Relationships: []
      }
      import_jobs: {
        Row: {
          base_fingerprint: string | null
          cancel_reason: string | null
          checkpoint_line: number
          correction_of: string | null
          created_at: string
          created_by: string | null
          defaults: NonNullable<Json>
          dry_run: boolean
          entry_key: string | null
          error_rows: number
          file_id: string | null
          file_name: string
          file_size: number | null
          finished_at: string | null
          id: string
          job_key: string
          last_error: string | null
          lease_until: string | null
          location_id: string | null
          mapping: NonNullable<Json>
          mode: string
          ok_rows: number
          operation_date: string | null
          paused_at: string | null
          processed_rows: number
          products_created: number
          products_updated: number
          reason_code: string | null
          reference: string | null
          responsible_user_id: string | null
          rules_version: string
          sealed_at: string | null
          simulated_at: string | null
          simulation_of: string | null
          started_at: string | null
          status: string
          stock_entries: number
          template_id: string | null
          template_version: number | null
          total_rows: number
          units_in: number
          updated_at: string
          variants_created: number
          variants_updated: number
          warn_rows: number
          worker_token: string | null
        }
        ComputedFields: never
        Insert: {
          base_fingerprint?: string | null
          cancel_reason?: string | null
          checkpoint_line?: number
          correction_of?: string | null
          created_at?: string
          created_by?: string | null
          defaults?: NonNullable<Json>
          dry_run?: boolean
          entry_key?: string | null
          error_rows?: number
          file_id?: string | null
          file_name: string
          file_size?: number | null
          finished_at?: string | null
          id?: string
          job_key: string
          last_error?: string | null
          lease_until?: string | null
          location_id?: string | null
          mapping?: NonNullable<Json>
          mode?: string
          ok_rows?: number
          operation_date?: string | null
          paused_at?: string | null
          processed_rows?: number
          products_created?: number
          products_updated?: number
          reason_code?: string | null
          reference?: string | null
          responsible_user_id?: string | null
          rules_version?: string
          sealed_at?: string | null
          simulated_at?: string | null
          simulation_of?: string | null
          started_at?: string | null
          status?: string
          stock_entries?: number
          template_id?: string | null
          template_version?: number | null
          total_rows?: number
          units_in?: number
          updated_at?: string
          variants_created?: number
          variants_updated?: number
          warn_rows?: number
          worker_token?: string | null
        }
        Update: {
          base_fingerprint?: string | null
          cancel_reason?: string | null
          checkpoint_line?: number
          correction_of?: string | null
          created_at?: string
          created_by?: string | null
          defaults?: NonNullable<Json>
          dry_run?: boolean
          entry_key?: string | null
          error_rows?: number
          file_id?: string | null
          file_name?: string
          file_size?: number | null
          finished_at?: string | null
          id?: string
          job_key?: string
          last_error?: string | null
          lease_until?: string | null
          location_id?: string | null
          mapping?: NonNullable<Json>
          mode?: string
          ok_rows?: number
          operation_date?: string | null
          paused_at?: string | null
          processed_rows?: number
          products_created?: number
          products_updated?: number
          reason_code?: string | null
          reference?: string | null
          responsible_user_id?: string | null
          rules_version?: string
          sealed_at?: string | null
          simulated_at?: string | null
          simulation_of?: string | null
          started_at?: string | null
          status?: string
          stock_entries?: number
          template_id?: string | null
          template_version?: number | null
          total_rows?: number
          units_in?: number
          updated_at?: string
          variants_created?: number
          variants_updated?: number
          warn_rows?: number
          worker_token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "import_jobs_correction_of_fkey"
            columns: ["correction_of"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_jobs_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "import_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_jobs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_jobs_simulation_of_fkey"
            columns: ["simulation_of"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_jobs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "import_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      import_rows: {
        Row: {
          attempts: number
          claim_until: string | null
          claimed_by: string | null
          created_at: string
          effects: NonNullable<Json>
          error_code: string | null
          id: string
          job_id: string
          line_no: number
          messages: NonNullable<Json>
          movement_id: string | null
          parsed: Json | null
          processed_at: string | null
          product_id: string | null
          publish_status: string | null
          raw: NonNullable<Json>
          status: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claim_until?: string | null
          claimed_by?: string | null
          created_at?: string
          effects?: NonNullable<Json>
          error_code?: string | null
          id?: string
          job_id: string
          line_no: number
          messages?: NonNullable<Json>
          movement_id?: string | null
          parsed?: Json | null
          processed_at?: string | null
          product_id?: string | null
          publish_status?: string | null
          raw: NonNullable<Json>
          status?: string
          variant_id?: string | null
        }
        Update: {
          attempts?: number
          claim_until?: string | null
          claimed_by?: string | null
          created_at?: string
          effects?: NonNullable<Json>
          error_code?: string | null
          id?: string
          job_id?: string
          line_no?: number
          messages?: NonNullable<Json>
          movement_id?: string | null
          parsed?: Json | null
          processed_at?: string | null
          product_id?: string | null
          publish_status?: string | null
          raw?: NonNullable<Json>
          status?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "import_rows_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_rows_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_rows_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      import_templates: {
        Row: {
          created_at: string
          created_by: string | null
          defaults: NonNullable<Json>
          id: string
          mapping: NonNullable<Json>
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          defaults?: NonNullable<Json>
          id?: string
          mapping?: NonNullable<Json>
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          defaults?: NonNullable<Json>
          id?: string
          mapping?: NonNullable<Json>
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      integration_cache: {
        Row: {
          chave: string
          expires_at: string
          fetched_at: string
          payload: NonNullable<Json>
          provider: string
          response_hash: string | null
        }
        ComputedFields: never
        Insert: {
          chave: string
          expires_at: string
          fetched_at?: string
          payload: NonNullable<Json>
          provider: string
          response_hash?: string | null
        }
        Update: {
          chave?: string
          expires_at?: string
          fetched_at?: string
          payload?: NonNullable<Json>
          provider?: string
          response_hash?: string | null
        }
        Relationships: []
      }
      integration_lookups: {
        Row: {
          cache_hit: boolean
          created_at: string
          error_code: string | null
          http_status: number | null
          id: string
          kind: string
          latency_ms: number | null
          provider: string
          referencia: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cache_hit?: boolean
          created_at?: string
          error_code?: string | null
          http_status?: number | null
          id?: string
          kind: string
          latency_ms?: number | null
          provider: string
          referencia?: string | null
          status: string
          user_id?: string | null
        }
        Update: {
          cache_hit?: boolean
          created_at?: string
          error_code?: string | null
          http_status?: number | null
          id?: string
          kind?: string
          latency_ms?: number | null
          provider?: string
          referencia?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      kit_acceptance_items: {
        Row: {
          acceptance_id: string
          divergence_kind: string | null
          divergence_reason: string | null
          id: string
          photos: NonNullable<Json>
          qty_accepted: number
          qty_divergent: number
          qty_expected: number
          resolution: string | null
          resolved_at: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          acceptance_id: string
          divergence_kind?: string | null
          divergence_reason?: string | null
          id?: string
          photos?: NonNullable<Json>
          qty_accepted: number
          qty_divergent?: number
          qty_expected: number
          resolution?: string | null
          resolved_at?: string | null
          variant_id: string
        }
        Update: {
          acceptance_id?: string
          divergence_kind?: string | null
          divergence_reason?: string | null
          id?: string
          photos?: NonNullable<Json>
          qty_accepted?: number
          qty_divergent?: number
          qty_expected?: number
          resolution?: string | null
          resolved_at?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_acceptance_items_acceptance_id_fkey"
            columns: ["acceptance_id"]
            isOneToOne: false
            referencedRelation: "kit_acceptances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_acceptance_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_acceptances: {
        Row: {
          accepted_at: string
          actor_user_id: string | null
          composition_id: string
          context: NonNullable<Json>
          cycle_id: string
          id: string
          idempotency_key: string | null
          kind: Database["public"]["Enums"]["kit_acceptance_kind"]
          party_id: string | null
          payload_hash: string | null
          terms_version: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          actor_user_id?: string | null
          composition_id: string
          context?: NonNullable<Json>
          cycle_id: string
          id?: string
          idempotency_key?: string | null
          kind: Database["public"]["Enums"]["kit_acceptance_kind"]
          party_id?: string | null
          payload_hash?: string | null
          terms_version?: string
        }
        Update: {
          accepted_at?: string
          actor_user_id?: string | null
          composition_id?: string
          context?: NonNullable<Json>
          cycle_id?: string
          id?: string
          idempotency_key?: string | null
          kind?: Database["public"]["Enums"]["kit_acceptance_kind"]
          party_id?: string | null
          payload_hash?: string | null
          terms_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_acceptances_composition_id_fkey"
            columns: ["composition_id"]
            isOneToOne: false
            referencedRelation: "kit_compositions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_acceptances_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_acceptances_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_acceptances_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_acceptances_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_acceptances_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      kit_balances: {
        Row: {
          cycle_id: string
          id: string
          is_published: boolean
          qty_accepted: number
          qty_allocated: number
          qty_available: number | null
          qty_divergent: number
          qty_incoming: number
          qty_lost: number
          qty_reserved: number
          qty_retained: number
          qty_return_divergent: number
          qty_return_transit: number
          qty_returned: number
          qty_sold: number
          qty_warranty: number
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          cycle_id: string
          id?: string
          is_published?: boolean
          qty_accepted?: number
          qty_allocated?: number
          qty_available?: never
          qty_divergent?: number
          qty_incoming?: number
          qty_lost?: number
          qty_reserved?: number
          qty_retained?: number
          qty_return_divergent?: number
          qty_return_transit?: number
          qty_returned?: number
          qty_sold?: number
          qty_warranty?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          cycle_id?: string
          id?: string
          is_published?: boolean
          qty_accepted?: number
          qty_allocated?: number
          qty_available?: never
          qty_divergent?: number
          qty_incoming?: number
          qty_lost?: number
          qty_reserved?: number
          qty_retained?: number
          qty_return_divergent?: number
          qty_return_transit?: number
          qty_returned?: number
          qty_sold?: number
          qty_warranty?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_balances_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_balances_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_balances_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_composition_items: {
        Row: {
          composition_id: string
          created_at: string
          id: string
          quantity: number
          reservation_id: string | null
          unit_reference_cents: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          composition_id: string
          created_at?: string
          id?: string
          quantity: number
          reservation_id?: string | null
          unit_reference_cents?: number
          variant_id: string
        }
        Update: {
          composition_id?: string
          created_at?: string
          id?: string
          quantity?: number
          reservation_id?: string | null
          unit_reference_cents?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_composition_items_composition_id_fkey"
            columns: ["composition_id"]
            isOneToOne: false
            referencedRelation: "kit_compositions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_composition_items_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "stock_reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_composition_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_compositions: {
        Row: {
          created_at: string
          created_by: string | null
          cycle_id: string
          frozen_at: string | null
          frozen_by: string | null
          id: string
          note: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          cycle_id: string
          frozen_at?: string | null
          frozen_by?: string | null
          id?: string
          note?: string | null
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          frozen_at?: string | null
          frozen_by?: string | null
          id?: string
          note?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "kit_compositions_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_compositions_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_cycles: {
        Row: {
          abertura_numero: number | null
          acerto_data_manual: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          closed_at: string | null
          consultora_location_id: string | null
          consultora_party_id: string | null
          created_at: string
          created_by: string | null
          current_location_id: string | null
          custodian_party_id: string | null
          cycle_no: number
          due_at: string | null
          id: string
          kit_id: string
          montagem_metas_modo: string | null
          montagem_total_pecas: number | null
          notes: string | null
          objetivo_cents: number | null
          objetivo_em: string | null
          objetivo_memoria: Json | null
          origin_location_id: string | null
          quantity_total: number
          received_at: string | null
          reference_total_cents: number
          remessa_id: string | null
          representante_party_id: string | null
          segunda_maleta_motivo: string | null
          settlement_started_at: string | null
          shipped_at: string | null
          status: Database["public"]["Enums"]["kit_status"]
          updated_at: string
          updated_by: string | null
          kit_data_acerto: string | null
          maleta_devolucao_checar: undefined | null
        }
        ComputedFields: "kit_data_acerto" | "maleta_devolucao_checar"
        Insert: {
          abertura_numero?: number | null
          acerto_data_manual?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          closed_at?: string | null
          consultora_location_id?: string | null
          consultora_party_id?: string | null
          created_at?: string
          created_by?: string | null
          current_location_id?: string | null
          custodian_party_id?: string | null
          cycle_no: number
          due_at?: string | null
          id?: string
          kit_id: string
          montagem_metas_modo?: string | null
          montagem_total_pecas?: number | null
          notes?: string | null
          objetivo_cents?: number | null
          objetivo_em?: string | null
          objetivo_memoria?: Json | null
          origin_location_id?: string | null
          quantity_total?: number
          received_at?: string | null
          reference_total_cents?: number
          remessa_id?: string | null
          representante_party_id?: string | null
          segunda_maleta_motivo?: string | null
          settlement_started_at?: string | null
          shipped_at?: string | null
          status?: Database["public"]["Enums"]["kit_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          abertura_numero?: number | null
          acerto_data_manual?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          closed_at?: string | null
          consultora_location_id?: string | null
          consultora_party_id?: string | null
          created_at?: string
          created_by?: string | null
          current_location_id?: string | null
          custodian_party_id?: string | null
          cycle_no?: number
          due_at?: string | null
          id?: string
          kit_id?: string
          montagem_metas_modo?: string | null
          montagem_total_pecas?: number | null
          notes?: string | null
          objetivo_cents?: number | null
          objetivo_em?: string | null
          objetivo_memoria?: Json | null
          origin_location_id?: string | null
          quantity_total?: number
          received_at?: string | null
          reference_total_cents?: number
          remessa_id?: string | null
          representante_party_id?: string | null
          segunda_maleta_motivo?: string | null
          settlement_started_at?: string | null
          shipped_at?: string | null
          status?: Database["public"]["Enums"]["kit_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kit_cycles_consultora_location_id_fkey"
            columns: ["consultora_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_cycles_current_location_id_fkey"
            columns: ["current_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_cycles_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_origin_location_id_fkey"
            columns: ["origin_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      kit_divergencia_fotos: {
        Row: {
          created_at: string
          cycle_id: string
          enviado_por: string
          id: string
          path: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cycle_id: string
          enviado_por: string
          id?: string
          path: string
          variant_id: string
        }
        Update: {
          created_at?: string
          cycle_id?: string
          enviado_por?: string
          id?: string
          path?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_divergencia_fotos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_divergencia_fotos_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_divergencia_fotos_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_entrada_itens: {
        Row: {
          chave: string
          codigo_lido: string
          created_at: string
          created_by: string
          entrada_id: string
          estornado_em: string | null
          estornado_por: string | null
          estorno_movement_id: string | null
          id: string
          stock_movement_id: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          codigo_lido: string
          created_at?: string
          created_by: string
          entrada_id: string
          estornado_em?: string | null
          estornado_por?: string | null
          estorno_movement_id?: string | null
          id?: string
          stock_movement_id: string
          variant_id: string
        }
        Update: {
          chave?: string
          codigo_lido?: string
          created_at?: string
          created_by?: string
          entrada_id?: string
          estornado_em?: string | null
          estornado_por?: string | null
          estorno_movement_id?: string | null
          id?: string
          stock_movement_id?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_entrada_itens_entrada_id_fkey"
            columns: ["entrada_id"]
            isOneToOne: false
            referencedRelation: "kit_entradas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_entrada_itens_estorno_movement_id_fkey"
            columns: ["estorno_movement_id"]
            isOneToOne: true
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_entrada_itens_stock_movement_id_fkey"
            columns: ["stock_movement_id"]
            isOneToOne: true
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_entrada_itens_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_entradas: {
        Row: {
          code: string
          concluded_at: string | null
          concluded_by: string | null
          consultora_ativada: boolean
          consultora_party_id: string
          consultora_status_anterior: string | null
          created_at: string
          created_by: string
          id: string
          location_id: string
          nota: string | null
          referencia: string
          status: string
          total_pecas: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          concluded_at?: string | null
          concluded_by?: string | null
          consultora_ativada?: boolean
          consultora_party_id: string
          consultora_status_anterior?: string | null
          created_at?: string
          created_by: string
          id?: string
          location_id: string
          nota?: string | null
          referencia: string
          status?: string
          total_pecas?: number
          updated_at?: string
        }
        Update: {
          code?: string
          concluded_at?: string | null
          concluded_by?: string | null
          consultora_ativada?: boolean
          consultora_party_id?: string
          consultora_status_anterior?: string | null
          created_at?: string
          created_by?: string
          id?: string
          location_id?: string
          nota?: string | null
          referencia?: string
          status?: string
          total_pecas?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_entradas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_entradas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_entradas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_entradas_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          cycle_id: string
          from_status: Database["public"]["Enums"]["kit_status"] | null
          id: string
          kind: string
          payload: NonNullable<Json>
          reason: string | null
          to_status: Database["public"]["Enums"]["kit_status"] | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          cycle_id: string
          from_status?: Database["public"]["Enums"]["kit_status"] | null
          id?: string
          kind: string
          payload?: NonNullable<Json>
          reason?: string | null
          to_status?: Database["public"]["Enums"]["kit_status"] | null
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          cycle_id?: string
          from_status?: Database["public"]["Enums"]["kit_status"] | null
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          reason?: string | null
          to_status?: Database["public"]["Enums"]["kit_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "kit_events_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_events_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_movement_items: {
        Row: {
          conference_reason: string | null
          created_at: string
          destino: string | null
          id: string
          movement_id: string
          qty_approved: number | null
          qty_conf_divergent: number | null
          qty_received: number | null
          quantity: number
          reason: string | null
          unit_reference_cents: number | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          conference_reason?: string | null
          created_at?: string
          destino?: string | null
          id?: string
          movement_id: string
          qty_approved?: number | null
          qty_conf_divergent?: number | null
          qty_received?: number | null
          quantity: number
          reason?: string | null
          unit_reference_cents?: number | null
          variant_id: string
        }
        Update: {
          conference_reason?: string | null
          created_at?: string
          destino?: string | null
          id?: string
          movement_id?: string
          qty_approved?: number | null
          qty_conf_divergent?: number | null
          qty_received?: number | null
          quantity?: number
          reason?: string | null
          unit_reference_cents?: number | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_movement_items_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "kit_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movement_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_movements: {
        Row: {
          actor_user_id: string | null
          composition_id: string | null
          confirmed_as: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_party_id: string | null
          created_at: string
          cycle_id: string
          entrega_via: string | null
          from_location_id: string | null
          from_party_id: string | null
          id: string
          idempotency_key: string | null
          kind: string
          kit_id: string
          note: string | null
          occurred_at: string
          payload_hash: string | null
          seq: number
          status: string
          to_location_id: string | null
          to_party_id: string | null
          transfer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          composition_id?: string | null
          confirmed_as?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_party_id?: string | null
          created_at?: string
          cycle_id: string
          entrega_via?: string | null
          from_location_id?: string | null
          from_party_id?: string | null
          id?: string
          idempotency_key?: string | null
          kind: string
          kit_id: string
          note?: string | null
          occurred_at?: string
          payload_hash?: string | null
          seq: number
          status?: string
          to_location_id?: string | null
          to_party_id?: string | null
          transfer_id?: string | null
          updated_at?: string
        }
        Update: {
          actor_user_id?: string | null
          composition_id?: string | null
          confirmed_as?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_party_id?: string | null
          created_at?: string
          cycle_id?: string
          entrega_via?: string | null
          from_location_id?: string | null
          from_party_id?: string | null
          id?: string
          idempotency_key?: string | null
          kind?: string
          kit_id?: string
          note?: string | null
          occurred_at?: string
          payload_hash?: string | null
          seq?: number
          status?: string
          to_location_id?: string | null
          to_party_id?: string | null
          transfer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_movements_composition_id_fkey"
            columns: ["composition_id"]
            isOneToOne: false
            referencedRelation: "kit_compositions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_from_party_id_fkey"
            columns: ["from_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_from_party_id_fkey"
            columns: ["from_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_from_party_id_fkey"
            columns: ["from_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_movements_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_to_party_id_fkey"
            columns: ["to_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_to_party_id_fkey"
            columns: ["to_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_movements_to_party_id_fkey"
            columns: ["to_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_movements_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "kit_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_pre_baixa_itens: {
        Row: {
          etiqueta_atualizada: boolean
          pre_baixa_id: string
          preco_cents: number
          qtd_app: number
          qtd_devolvida_campo: number | null
          qtd_enviada: number
          qtd_faltando: number
          qtd_lida: number | null
          qtd_vendida: number
          qtd_voltou_vendida: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          etiqueta_atualizada?: boolean
          pre_baixa_id: string
          preco_cents: number
          qtd_app?: number
          qtd_devolvida_campo?: number | null
          qtd_enviada: number
          qtd_faltando?: number
          qtd_lida?: number | null
          qtd_vendida?: number
          qtd_voltou_vendida?: number
          variant_id: string
        }
        Update: {
          etiqueta_atualizada?: boolean
          pre_baixa_id?: string
          preco_cents?: number
          qtd_app?: number
          qtd_devolvida_campo?: number | null
          qtd_enviada?: number
          qtd_faltando?: number
          qtd_lida?: number | null
          qtd_vendida?: number
          qtd_voltou_vendida?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_pre_baixa_itens_pre_baixa_id_fkey"
            columns: ["pre_baixa_id"]
            isOneToOne: false
            referencedRelation: "kit_pre_baixas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixa_itens_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_pre_baixa_liberacoes: {
        Row: {
          ator: string
          consultora_party_id: string
          criado_em: string
          id: string
          motivo: string
          usada_em: string | null
          usada_no_ciclo: string | null
        }
        ComputedFields: never
        Insert: {
          ator: string
          consultora_party_id: string
          criado_em?: string
          id?: string
          motivo: string
          usada_em?: string | null
          usada_no_ciclo?: string | null
        }
        Update: {
          ator?: string
          consultora_party_id?: string
          criado_em?: string
          id?: string
          motivo?: string
          usada_em?: string | null
          usada_no_ciclo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kit_pre_baixa_liberacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixa_liberacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixa_liberacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      kit_pre_baixas: {
        Row: {
          adiantado_cents: number
          base_faixa_cents: number
          campo_em: string | null
          campo_por: string | null
          comissao_cents: number
          comissao_pct: number
          conferida_em: string | null
          conferida_por: string | null
          consultora_party_id: string
          created_at: string
          cycle_id: string
          diferenca_cents: number | null
          encerrada_em: string | null
          fechada_em: string | null
          fechada_por: string | null
          finalizado_em: string | null
          finalizado_por: string | null
          grupo_id: string | null
          id: string
          installment_id: string | null
          origem: string
          pendencia_motivo: string | null
          pendencia_resolvida_em: string | null
          pendencia_title_id: string | null
          prazo: string | null
          recebido_lardan_cents: number
          remessa_id: string | null
          status: string
          title_id: string | null
          total_vendido_cents: number
          updated_at: string
          valor_final_cents: number | null
          valor_pagar_cents: number
          vendido_final_cents: number | null
          pre_baixa_comissao_final: number | null
          pre_baixa_pago: boolean | null
          pre_baixa_situacao: string | null
          rep_acerto_valores: Json | null
        }
        ComputedFields:
          | "pre_baixa_comissao_final"
          | "pre_baixa_pago"
          | "pre_baixa_situacao"
          | "rep_acerto_valores"
        Insert: {
          adiantado_cents?: number
          base_faixa_cents?: number
          campo_em?: string | null
          campo_por?: string | null
          comissao_cents?: number
          comissao_pct?: number
          conferida_em?: string | null
          conferida_por?: string | null
          consultora_party_id: string
          created_at?: string
          cycle_id: string
          diferenca_cents?: number | null
          encerrada_em?: string | null
          fechada_em?: string | null
          fechada_por?: string | null
          finalizado_em?: string | null
          finalizado_por?: string | null
          grupo_id?: string | null
          id?: string
          installment_id?: string | null
          origem?: string
          pendencia_motivo?: string | null
          pendencia_resolvida_em?: string | null
          pendencia_title_id?: string | null
          prazo?: string | null
          recebido_lardan_cents?: number
          remessa_id?: string | null
          status?: string
          title_id?: string | null
          total_vendido_cents?: number
          updated_at?: string
          valor_final_cents?: number | null
          valor_pagar_cents?: number
          vendido_final_cents?: number | null
        }
        Update: {
          adiantado_cents?: number
          base_faixa_cents?: number
          campo_em?: string | null
          campo_por?: string | null
          comissao_cents?: number
          comissao_pct?: number
          conferida_em?: string | null
          conferida_por?: string | null
          consultora_party_id?: string
          created_at?: string
          cycle_id?: string
          diferenca_cents?: number | null
          encerrada_em?: string | null
          fechada_em?: string | null
          fechada_por?: string | null
          finalizado_em?: string | null
          finalizado_por?: string | null
          grupo_id?: string | null
          id?: string
          installment_id?: string | null
          origem?: string
          pendencia_motivo?: string | null
          pendencia_resolvida_em?: string | null
          pendencia_title_id?: string | null
          prazo?: string | null
          recebido_lardan_cents?: number
          remessa_id?: string | null
          status?: string
          title_id?: string | null
          total_vendido_cents?: number
          updated_at?: string
          valor_final_cents?: number | null
          valor_pagar_cents?: number
          vendido_final_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "kit_pre_baixas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_pendencia_title_id_fkey"
            columns: ["pendencia_title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_pre_baixas_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_remarcacoes: {
        Row: {
          aplicada_em: string | null
          cancelada_em: string | null
          cancelada_motivo: string | null
          cancelada_por: string | null
          consultora_party_id: string
          created_at: string
          criado_por: string | null
          destino_cycle_id: string | null
          id: string
          lote: string
          movement_id: string | null
          observacao: string | null
          origem_cycle_id: string
          pre_baixa_id: string
          preco_cents: number
          quantidade: number
          status: string
          ultimo_erro: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          aplicada_em?: string | null
          cancelada_em?: string | null
          cancelada_motivo?: string | null
          cancelada_por?: string | null
          consultora_party_id: string
          created_at?: string
          criado_por?: string | null
          destino_cycle_id?: string | null
          id?: string
          lote: string
          movement_id?: string | null
          observacao?: string | null
          origem_cycle_id: string
          pre_baixa_id: string
          preco_cents: number
          quantidade: number
          status?: string
          ultimo_erro?: string | null
          variant_id: string
        }
        Update: {
          aplicada_em?: string | null
          cancelada_em?: string | null
          cancelada_motivo?: string | null
          cancelada_por?: string | null
          consultora_party_id?: string
          created_at?: string
          criado_por?: string | null
          destino_cycle_id?: string | null
          id?: string
          lote?: string
          movement_id?: string | null
          observacao?: string | null
          origem_cycle_id?: string
          pre_baixa_id?: string
          preco_cents?: number
          quantidade?: number
          status?: string
          ultimo_erro?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_remarcacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_destino_cycle_id_fkey"
            columns: ["destino_cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_destino_cycle_id_fkey"
            columns: ["destino_cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "kit_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_origem_cycle_id_fkey"
            columns: ["origem_cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_origem_cycle_id_fkey"
            columns: ["origem_cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_pre_baixa_id_fkey"
            columns: ["pre_baixa_id"]
            isOneToOne: false
            referencedRelation: "kit_pre_baixas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_remarcacoes_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_signature_requests: {
        Row: {
          acceptance_id: string | null
          assinado_em: string | null
          consultora_party_id: string
          created_at: string
          cycle_id: string
          document_id: string | null
          envelope_id: string | null
          enviado_em: string | null
          estado: string
          finalizado_em: string | null
          id: string
          idempotency_key: string
          modo: string
          motivo: string | null
          pdf_path: string | null
          pdf_sha256: string | null
          signed_path: string | null
          signed_sha256: string | null
          signer_id: string | null
          signer_user_id: string
          snapshot: NonNullable<Json>
          snapshot_sha256: string
          tentativas_download: number
          termo_versao: string
        }
        ComputedFields: never
        Insert: {
          acceptance_id?: string | null
          assinado_em?: string | null
          consultora_party_id: string
          created_at?: string
          cycle_id: string
          document_id?: string | null
          envelope_id?: string | null
          enviado_em?: string | null
          estado?: string
          finalizado_em?: string | null
          id?: string
          idempotency_key: string
          modo: string
          motivo?: string | null
          pdf_path?: string | null
          pdf_sha256?: string | null
          signed_path?: string | null
          signed_sha256?: string | null
          signer_id?: string | null
          signer_user_id: string
          snapshot: NonNullable<Json>
          snapshot_sha256: string
          tentativas_download?: number
          termo_versao: string
        }
        Update: {
          acceptance_id?: string | null
          assinado_em?: string | null
          consultora_party_id?: string
          created_at?: string
          cycle_id?: string
          document_id?: string | null
          envelope_id?: string | null
          enviado_em?: string | null
          estado?: string
          finalizado_em?: string | null
          id?: string
          idempotency_key?: string
          modo?: string
          motivo?: string | null
          pdf_path?: string | null
          pdf_sha256?: string | null
          signed_path?: string | null
          signed_sha256?: string | null
          signer_id?: string | null
          signer_user_id?: string
          snapshot?: NonNullable<Json>
          snapshot_sha256?: string
          tentativas_download?: number
          termo_versao?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_signature_requests_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_signature_requests_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_signature_requests_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_signature_requests_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_signature_requests_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_transfers: {
        Row: {
          carrier: string | null
          created_at: string
          created_by: string | null
          cycle_id: string
          delivered_at: string | null
          evidence: NonNullable<Json>
          from_location_id: string | null
          from_party_id: string | null
          id: string
          note: string | null
          refusal_reason: string | null
          refused_at: string | null
          seq: number
          shipped_at: string | null
          shipping_cost_cents: number | null
          status: Database["public"]["Enums"]["kit_transfer_status"]
          to_location_id: string | null
          to_party_id: string | null
          tracking_code: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          created_at?: string
          created_by?: string | null
          cycle_id: string
          delivered_at?: string | null
          evidence?: NonNullable<Json>
          from_location_id?: string | null
          from_party_id?: string | null
          id?: string
          note?: string | null
          refusal_reason?: string | null
          refused_at?: string | null
          seq: number
          shipped_at?: string | null
          shipping_cost_cents?: number | null
          status?: Database["public"]["Enums"]["kit_transfer_status"]
          to_location_id?: string | null
          to_party_id?: string | null
          tracking_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          carrier?: string | null
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          delivered_at?: string | null
          evidence?: NonNullable<Json>
          from_location_id?: string | null
          from_party_id?: string | null
          id?: string
          note?: string | null
          refusal_reason?: string | null
          refused_at?: string | null
          seq?: number
          shipped_at?: string | null
          shipping_cost_cents?: number | null
          status?: Database["public"]["Enums"]["kit_transfer_status"]
          to_location_id?: string | null
          to_party_id?: string | null
          tracking_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kit_transfers_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_transfers_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_transfers_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_transfers_from_party_id_fkey"
            columns: ["from_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_transfers_from_party_id_fkey"
            columns: ["from_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_transfers_from_party_id_fkey"
            columns: ["from_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_transfers_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_transfers_to_party_id_fkey"
            columns: ["to_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_transfers_to_party_id_fkey"
            columns: ["to_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_transfers_to_party_id_fkey"
            columns: ["to_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      kits: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          label: string | null
          notes: string | null
          qr_token: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          label?: string | null
          notes?: string | null
          qr_token?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          label?: string | null
          notes?: string | null
          qr_token?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      lara_conversas: {
        Row: {
          atualizado_em: string
          criado_em: string
          estado: string
          followup_desde: string
          followup_em: string | null
          followup_n: number
          humano: boolean
          humano_desde: string | null
          humano_motivo: string | null
          humano_por: string | null
          lead_id: string
          nao_lidas: number
          opt_out: boolean
          proxima_acao_em: string | null
          ultima_entrada_em: string | null
          ultima_saida_em: string | null
          wa_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          estado?: string
          followup_desde?: string
          followup_em?: string | null
          followup_n?: number
          humano?: boolean
          humano_desde?: string | null
          humano_motivo?: string | null
          humano_por?: string | null
          lead_id: string
          nao_lidas?: number
          opt_out?: boolean
          proxima_acao_em?: string | null
          ultima_entrada_em?: string | null
          ultima_saida_em?: string | null
          wa_id: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          estado?: string
          followup_desde?: string
          followup_em?: string | null
          followup_n?: number
          humano?: boolean
          humano_desde?: string | null
          humano_motivo?: string | null
          humano_por?: string | null
          lead_id?: string
          nao_lidas?: number
          opt_out?: boolean
          proxima_acao_em?: string | null
          ultima_entrada_em?: string | null
          ultima_saida_em?: string | null
          wa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lara_conversas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lara_cpf_pedidos: {
        Row: {
          consulta_id: string | null
          corrigido_em: string | null
          cpf_antes: string | null
          cpf_depois: string | null
          lead_id: string
          pedido_em: string
          respondido_em: string | null
          resultado: string
          tentativas: number
          via: string
        }
        ComputedFields: never
        Insert: {
          consulta_id?: string | null
          corrigido_em?: string | null
          cpf_antes?: string | null
          cpf_depois?: string | null
          lead_id: string
          pedido_em?: string
          respondido_em?: string | null
          resultado?: string
          tentativas?: number
          via: string
        }
        Update: {
          consulta_id?: string | null
          corrigido_em?: string | null
          cpf_antes?: string | null
          cpf_depois?: string | null
          lead_id?: string
          pedido_em?: string
          respondido_em?: string | null
          resultado?: string
          tentativas?: number
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "lara_cpf_pedidos_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lara_fila: {
        Row: {
          autor: string
          autor_id: string | null
          cancelado_em: string | null
          chave: string | null
          conteudo: NonNullable<Json>
          criado_em: string
          enviado_em: string | null
          erro: string | null
          id: string
          lead_id: string | null
          proxima_em: string
          registro: string
          tentativas: number
          tipo: string
          wa_id: string
        }
        ComputedFields: never
        Insert: {
          autor?: string
          autor_id?: string | null
          cancelado_em?: string | null
          chave?: string | null
          conteudo: NonNullable<Json>
          criado_em?: string
          enviado_em?: string | null
          erro?: string | null
          id?: string
          lead_id?: string | null
          proxima_em?: string
          registro: string
          tentativas?: number
          tipo: string
          wa_id: string
        }
        Update: {
          autor?: string
          autor_id?: string | null
          cancelado_em?: string | null
          chave?: string | null
          conteudo?: NonNullable<Json>
          criado_em?: string
          enviado_em?: string | null
          erro?: string | null
          id?: string
          lead_id?: string | null
          proxima_em?: string
          registro?: string
          tentativas?: number
          tipo?: string
          wa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lara_fila_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lara_mensagens: {
        Row: {
          audio_erro: string | null
          audio_feito_em: string | null
          audio_proxima_em: string | null
          audio_tentativas: number
          autor: string
          autor_id: string | null
          criado_em: string
          direcao: string
          erro: string | null
          id: string
          lead_id: string | null
          midia_id: string | null
          status: string
          template: string | null
          texto: string | null
          tipo: string
          wa_id: string
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          audio_erro?: string | null
          audio_feito_em?: string | null
          audio_proxima_em?: string | null
          audio_tentativas?: number
          autor: string
          autor_id?: string | null
          criado_em?: string
          direcao: string
          erro?: string | null
          id?: string
          lead_id?: string | null
          midia_id?: string | null
          status?: string
          template?: string | null
          texto?: string | null
          tipo: string
          wa_id: string
          wa_message_id?: string | null
        }
        Update: {
          audio_erro?: string | null
          audio_feito_em?: string | null
          audio_proxima_em?: string | null
          audio_tentativas?: number
          autor?: string
          autor_id?: string | null
          criado_em?: string
          direcao?: string
          erro?: string | null
          id?: string
          lead_id?: string | null
          midia_id?: string | null
          status?: string
          template?: string | null
          texto?: string | null
          tipo?: string
          wa_id?: string
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lara_mensagens_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lara_nascimento_pedidos: {
        Row: {
          lead_id: string
          pedido_em: string
          respondido_em: string | null
          resultado: string
          tentativas: number
          via: string
        }
        ComputedFields: never
        Insert: {
          lead_id: string
          pedido_em?: string
          respondido_em?: string | null
          resultado?: string
          tentativas?: number
          via: string
        }
        Update: {
          lead_id?: string
          pedido_em?: string
          respondido_em?: string | null
          resultado?: string
          tentativas?: number
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "lara_nascimento_pedidos_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          id: string
          lead_id: string
          metadata: NonNullable<Json>
          note: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          lead_id: string
          metadata?: NonNullable<Json>
          note?: string | null
          title?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          lead_id?: string
          metadata?: NonNullable<Json>
          note?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          assigned_to: string | null
          audience: string | null
          availability: string | null
          browser: string | null
          city: string
          como_conheceu: string | null
          cpf: string | null
          cpf_digits: string | null
          created_at: string
          data_nascimento: string | null
          device_type: string | null
          dream: string | null
          dream_value_cents: number | null
          email: string | null
          email_norm: string | null
          entry_url: string | null
          experience: string | null
          fbclid: string | null
          financial_goal: string | null
          first_name: string | null
          first_referrer: string | null
          first_response_at: string | null
          first_touch: NonNullable<Json>
          full_name: string
          gclid: string | null
          id: string
          indicado_por_texto: string | null
          ip: unknown
          landing_page: string | null
          language: string | null
          last_contact_at: string | null
          last_name: string | null
          last_touch: NonNullable<Json>
          lost_at: string | null
          lost_by: string | null
          lost_notes: string | null
          lost_reason_id: string | null
          maior_18_declaracao: string | null
          maior_18_declarado_em: string | null
          marketing_consent: boolean
          motivation: string | null
          msclkid: string | null
          next_followup_at: string | null
          no_number: boolean
          os: string | null
          outcome: string
          party_id: string | null
          postal_code: string | null
          priority: string
          privacy_version: string
          protocol: string
          referred_at: string | null
          referred_by_party_id: string | null
          referrer: string | null
          representante_origem: string | null
          representante_party_id: string | null
          source: string | null
          source_normalized: string
          stage_entered_at: string
          stage_id: string
          status: Database["public"]["Enums"]["lead_status"]
          street: string | null
          street_number: string | null
          submissions_count: number
          uf: string
          updated_at: string
          user_agent: string | null
          utm: NonNullable<Json>
          whatsapp: string
          whatsapp_norm: string | null
          won_at: string | null
          won_by: string | null
          won_notes: string | null
          busca_txt: string | null
          captacao_canal: string | null
          central_leads_payload: Json | null
          crm_card: Json | null
          crm_lead_maleta: Json | null
          indicada_situacao: string | null
          lara_primeiro_nome: string | null
          rep_crm_coluna_sistema: string | null
        }
        ComputedFields:
          | "busca_txt"
          | "captacao_canal"
          | "central_leads_payload"
          | "crm_card"
          | "crm_lead_maleta"
          | "indicada_situacao"
          | "lara_primeiro_nome"
          | "rep_crm_coluna_sistema"
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          assigned_to?: string | null
          audience?: string | null
          availability?: string | null
          browser?: string | null
          city: string
          como_conheceu?: string | null
          cpf?: string | null
          cpf_digits?: string | null
          created_at?: string
          data_nascimento?: string | null
          device_type?: string | null
          dream?: string | null
          dream_value_cents?: number | null
          email?: string | null
          email_norm?: never
          entry_url?: string | null
          experience?: string | null
          fbclid?: string | null
          financial_goal?: string | null
          first_name?: string | null
          first_referrer?: string | null
          first_response_at?: string | null
          first_touch?: NonNullable<Json>
          full_name: string
          gclid?: string | null
          id?: string
          indicado_por_texto?: string | null
          ip?: unknown
          landing_page?: string | null
          language?: string | null
          last_contact_at?: string | null
          last_name?: string | null
          last_touch?: NonNullable<Json>
          lost_at?: string | null
          lost_by?: string | null
          lost_notes?: string | null
          lost_reason_id?: string | null
          maior_18_declaracao?: string | null
          maior_18_declarado_em?: string | null
          marketing_consent?: boolean
          motivation?: string | null
          msclkid?: string | null
          next_followup_at?: string | null
          no_number?: boolean
          os?: string | null
          outcome?: string
          party_id?: string | null
          postal_code?: string | null
          priority?: string
          privacy_version: string
          protocol?: string
          referred_at?: string | null
          referred_by_party_id?: string | null
          referrer?: string | null
          representante_origem?: string | null
          representante_party_id?: string | null
          source?: string | null
          source_normalized?: string
          stage_entered_at?: string
          stage_id: string
          status?: Database["public"]["Enums"]["lead_status"]
          street?: string | null
          street_number?: string | null
          submissions_count?: number
          uf: string
          updated_at?: string
          user_agent?: string | null
          utm?: NonNullable<Json>
          whatsapp: string
          whatsapp_norm?: never
          won_at?: string | null
          won_by?: string | null
          won_notes?: string | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          assigned_to?: string | null
          audience?: string | null
          availability?: string | null
          browser?: string | null
          city?: string
          como_conheceu?: string | null
          cpf?: string | null
          cpf_digits?: string | null
          created_at?: string
          data_nascimento?: string | null
          device_type?: string | null
          dream?: string | null
          dream_value_cents?: number | null
          email?: string | null
          email_norm?: never
          entry_url?: string | null
          experience?: string | null
          fbclid?: string | null
          financial_goal?: string | null
          first_name?: string | null
          first_referrer?: string | null
          first_response_at?: string | null
          first_touch?: NonNullable<Json>
          full_name?: string
          gclid?: string | null
          id?: string
          indicado_por_texto?: string | null
          ip?: unknown
          landing_page?: string | null
          language?: string | null
          last_contact_at?: string | null
          last_name?: string | null
          last_touch?: NonNullable<Json>
          lost_at?: string | null
          lost_by?: string | null
          lost_notes?: string | null
          lost_reason_id?: string | null
          maior_18_declaracao?: string | null
          maior_18_declarado_em?: string | null
          marketing_consent?: boolean
          motivation?: string | null
          msclkid?: string | null
          next_followup_at?: string | null
          no_number?: boolean
          os?: string | null
          outcome?: string
          party_id?: string | null
          postal_code?: string | null
          priority?: string
          privacy_version?: string
          protocol?: string
          referred_at?: string | null
          referred_by_party_id?: string | null
          referrer?: string | null
          representante_origem?: string | null
          representante_party_id?: string | null
          source?: string | null
          source_normalized?: string
          stage_entered_at?: string
          stage_id?: string
          status?: Database["public"]["Enums"]["lead_status"]
          street?: string | null
          street_number?: string | null
          submissions_count?: number
          uf?: string
          updated_at?: string
          user_agent?: string | null
          utm?: NonNullable<Json>
          whatsapp?: string
          whatsapp_norm?: never
          won_at?: string | null
          won_by?: string | null
          won_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_lost_reason_id_fkey"
            columns: ["lost_reason_id"]
            isOneToOne: false
            referencedRelation: "candidatura_lost_reasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "leads_referred_by_party_id_fkey"
            columns: ["referred_by_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_referred_by_party_id_fkey"
            columns: ["referred_by_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_referred_by_party_id_fkey"
            columns: ["referred_by_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "leads_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "leads_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "candidatura_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      legado_acertos_consultora: {
        Row: {
          atualizado_em: string
          boleto_cents: number | null
          cartao_cents: number | null
          cheque_cents: number | null
          codcli: number
          data: string | null
          dinheiro_cents: number | null
          fonte: string
          prazo_cents: number | null
          remessa: number
          tipo: string
          valor_cents: number
          legado_comissao_confiavel: boolean | null
        }
        ComputedFields: "legado_comissao_confiavel"
        Insert: {
          atualizado_em?: string
          boleto_cents?: number | null
          cartao_cents?: number | null
          cheque_cents?: number | null
          codcli: number
          data?: string | null
          dinheiro_cents?: number | null
          fonte?: string
          prazo_cents?: number | null
          remessa: number
          tipo?: string
          valor_cents?: number
        }
        Update: {
          atualizado_em?: string
          boleto_cents?: number | null
          cartao_cents?: number | null
          cheque_cents?: number | null
          codcli?: number
          data?: string | null
          dinheiro_cents?: number | null
          fonte?: string
          prazo_cents?: number | null
          remessa?: number
          tipo?: string
          valor_cents?: number
        }
        Relationships: []
      }
      legado_acertos_praca: {
        Row: {
          boleto_cents: number | null
          cartao_cents: number | null
          cheque_cents: number | null
          codigo: number
          comissao_pct: number | null
          consultoras_fiado: number | null
          consultoras_venda: number | null
          data: string | null
          deposito_cents: number | null
          dinheiro_cents: number | null
          encerrado_em: string | null
          praca: number | null
          representante: number | null
          status: string | null
          total_desconto_cents: number | null
          total_fiado_cents: number | null
          total_remessa_cents: number | null
          total_venda_cents: number | null
        }
        ComputedFields: never
        Insert: {
          boleto_cents?: number | null
          cartao_cents?: number | null
          cheque_cents?: number | null
          codigo: number
          comissao_pct?: number | null
          consultoras_fiado?: number | null
          consultoras_venda?: number | null
          data?: string | null
          deposito_cents?: number | null
          dinheiro_cents?: number | null
          encerrado_em?: string | null
          praca?: number | null
          representante?: number | null
          status?: string | null
          total_desconto_cents?: number | null
          total_fiado_cents?: number | null
          total_remessa_cents?: number | null
          total_venda_cents?: number | null
        }
        Update: {
          boleto_cents?: number | null
          cartao_cents?: number | null
          cheque_cents?: number | null
          codigo?: number
          comissao_pct?: number | null
          consultoras_fiado?: number | null
          consultoras_venda?: number | null
          data?: string | null
          deposito_cents?: number | null
          dinheiro_cents?: number | null
          encerrado_em?: string | null
          praca?: number | null
          representante?: number | null
          status?: string | null
          total_desconto_cents?: number | null
          total_fiado_cents?: number | null
          total_remessa_cents?: number | null
          total_venda_cents?: number | null
        }
        Relationships: []
      }
      legado_categoria_tipo: {
        Row: {
          atualizado_em: string
          categoria: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          categoria: string
          tipo: string
        }
        Update: {
          atualizado_em?: string
          categoria?: string
          tipo?: string
        }
        Relationships: []
      }
      legado_cobrancas: {
        Row: {
          atualizado_em: string
          boleto_cents: number
          cartao_cents: number
          chave: string
          cheque_cents: number
          cheque_devolvido_cents: number
          codcli: number
          credito_cartao_cents: number
          data: string | null
          deposito_cents: number
          desconto_cents: number
          dinheiro_cents: number
          encerramento: number | null
          fiado_anterior_cents: number
          fiado_novo_cents: number
          fiado_pago_cents: number
          fiado_pendente_cents: number
          juros_cents: number
          multa_cents: number
          praca: number | null
          remessa: number | null
          tipo: number | null
          total_pago_cents: number
          valor_remessa_cents: number
          venda_bruta_cents: number
          venda_fiado_cents: number
          venda_liquida_cents: number
          venda_pago_cents: number
          vendedor: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          boleto_cents?: number
          cartao_cents?: number
          chave: string
          cheque_cents?: number
          cheque_devolvido_cents?: number
          codcli: number
          credito_cartao_cents?: number
          data?: string | null
          deposito_cents?: number
          desconto_cents?: number
          dinheiro_cents?: number
          encerramento?: number | null
          fiado_anterior_cents?: number
          fiado_novo_cents?: number
          fiado_pago_cents?: number
          fiado_pendente_cents?: number
          juros_cents?: number
          multa_cents?: number
          praca?: number | null
          remessa?: number | null
          tipo?: number | null
          total_pago_cents?: number
          valor_remessa_cents?: number
          venda_bruta_cents?: number
          venda_fiado_cents?: number
          venda_liquida_cents?: number
          venda_pago_cents?: number
          vendedor?: number | null
        }
        Update: {
          atualizado_em?: string
          boleto_cents?: number
          cartao_cents?: number
          chave?: string
          cheque_cents?: number
          cheque_devolvido_cents?: number
          codcli?: number
          credito_cartao_cents?: number
          data?: string | null
          deposito_cents?: number
          desconto_cents?: number
          dinheiro_cents?: number
          encerramento?: number | null
          fiado_anterior_cents?: number
          fiado_novo_cents?: number
          fiado_pago_cents?: number
          fiado_pendente_cents?: number
          juros_cents?: number
          multa_cents?: number
          praca?: number | null
          remessa?: number | null
          tipo?: number | null
          total_pago_cents?: number
          valor_remessa_cents?: number
          venda_bruta_cents?: number
          venda_fiado_cents?: number
          venda_liquida_cents?: number
          venda_pago_cents?: number
          vendedor?: number | null
        }
        Relationships: []
      }
      legado_consultoras: {
        Row: {
          apelido: string | null
          asaas_id: string | null
          ativo: boolean | null
          atualizado_em: string
          bairro: string | null
          cadastro_em: string | null
          celular: string | null
          cep: string | null
          cidade: string | null
          codcli: number
          complemento: string | null
          cpf: string | null
          email: string | null
          ibge: string | null
          interna: boolean | null
          limite_venda: number | null
          motivo_inativacao: string | null
          nascimento: string | null
          nome: string | null
          numero: string | null
          party_id: string | null
          praca: number | null
          representante: number | null
          rua: string | null
          sexo: string | null
          telefone: string | null
          uf: string | null
          vinculado_em: string | null
          vinculo: string | null
        }
        ComputedFields: never
        Insert: {
          apelido?: string | null
          asaas_id?: string | null
          ativo?: boolean | null
          atualizado_em?: string
          bairro?: string | null
          cadastro_em?: string | null
          celular?: string | null
          cep?: string | null
          cidade?: string | null
          codcli: number
          complemento?: string | null
          cpf?: string | null
          email?: string | null
          ibge?: string | null
          interna?: never
          limite_venda?: number | null
          motivo_inativacao?: string | null
          nascimento?: string | null
          nome?: string | null
          numero?: string | null
          party_id?: string | null
          praca?: number | null
          representante?: number | null
          rua?: string | null
          sexo?: string | null
          telefone?: string | null
          uf?: string | null
          vinculado_em?: string | null
          vinculo?: string | null
        }
        Update: {
          apelido?: string | null
          asaas_id?: string | null
          ativo?: boolean | null
          atualizado_em?: string
          bairro?: string | null
          cadastro_em?: string | null
          celular?: string | null
          cep?: string | null
          cidade?: string | null
          codcli?: number
          complemento?: string | null
          cpf?: string | null
          email?: string | null
          ibge?: string | null
          interna?: never
          limite_venda?: number | null
          motivo_inativacao?: string | null
          nascimento?: string | null
          nome?: string | null
          numero?: string | null
          party_id?: string | null
          praca?: number | null
          representante?: number | null
          rua?: string | null
          sexo?: string | null
          telefone?: string | null
          uf?: string | null
          vinculado_em?: string | null
          vinculo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legado_consultoras_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_consultoras_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_consultoras_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      legado_fiado_vinculo: {
        Row: {
          ator: string | null
          como: string
          criado_em: string
          fiado_id: number
          linha_id: string
          lote: string
          party_id: string | null
          title_id: string | null
        }
        ComputedFields: never
        Insert: {
          ator?: string | null
          como: string
          criado_em?: string
          fiado_id: number
          linha_id: string
          lote: string
          party_id?: string | null
          title_id?: string | null
        }
        Update: {
          ator?: string | null
          como?: string
          criado_em?: string
          fiado_id?: number
          linha_id?: string
          lote?: string
          party_id?: string | null
          title_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legado_fiado_vinculo_fiado_id_fkey"
            columns: ["fiado_id"]
            isOneToOne: true
            referencedRelation: "legado_fiados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_fiado_vinculo_linha_id_fkey"
            columns: ["linha_id"]
            isOneToOne: true
            referencedRelation: "cob_fiado_linhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_fiado_vinculo_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_fiado_vinculo_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_fiado_vinculo_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      legado_fiados: {
        Row: {
          atualizado_em: string
          chave_baixa: string | null
          chave_cob: string | null
          codcli: number
          data_cob: string | null
          data_pgto: string | null
          data_status: string | null
          desconto_cents: number
          forma: string | null
          id: number
          juros_cents: number
          multa_cents: number
          parcela: number | null
          status: string | null
          valor_cents: number
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          chave_baixa?: string | null
          chave_cob?: string | null
          codcli: number
          data_cob?: string | null
          data_pgto?: string | null
          data_status?: string | null
          desconto_cents?: number
          forma?: string | null
          id: number
          juros_cents?: number
          multa_cents?: number
          parcela?: number | null
          status?: string | null
          valor_cents?: number
          vencimento?: string | null
        }
        Update: {
          atualizado_em?: string
          chave_baixa?: string | null
          chave_cob?: string | null
          codcli?: number
          data_cob?: string | null
          data_pgto?: string | null
          data_status?: string | null
          desconto_cents?: number
          forma?: string | null
          id?: number
          juros_cents?: number
          multa_cents?: number
          parcela?: number | null
          status?: string | null
          valor_cents?: number
          vencimento?: string | null
        }
        Relationships: []
      }
      legado_importacoes: {
        Row: {
          ator_id: string | null
          created_at: string
          id: string
          linhas: number
          lote: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          ator_id?: string | null
          created_at?: string
          id?: string
          linhas: number
          lote: string
          tipo: string
        }
        Update: {
          ator_id?: string | null
          created_at?: string
          id?: string
          linhas?: number
          lote?: string
          tipo?: string
        }
        Relationships: []
      }
      legado_maleta_categorias: {
        Row: {
          categoria: string
          codcli: number
          kit: number
          pecas_devolvidas: number
          pecas_enviadas: number
          remessa: number
          valor_devolvido_cents: number
          valor_enviado_cents: number
        }
        ComputedFields: never
        Insert: {
          categoria: string
          codcli: number
          kit: number
          pecas_devolvidas?: number
          pecas_enviadas?: number
          remessa: number
          valor_devolvido_cents?: number
          valor_enviado_cents?: number
        }
        Update: {
          categoria?: string
          codcli?: number
          kit?: number
          pecas_devolvidas?: number
          pecas_enviadas?: number
          remessa?: number
          valor_devolvido_cents?: number
          valor_enviado_cents?: number
        }
        Relationships: []
      }
      legado_maleta_situacoes: {
        Row: {
          atualizado_em: string
          codigo: number
          na_rua: boolean
          nome: string
          ordem: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          codigo: number
          na_rua?: boolean
          nome: string
          ordem?: number
        }
        Update: {
          atualizado_em?: string
          codigo?: number
          na_rua?: boolean
          nome?: string
          ordem?: number
        }
        Relationships: []
      }
      legado_maleta_status: {
        Row: {
          atualizado_em: string
          codcli: number
          data: string | null
          remessa: number
          status: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          codcli: number
          data?: string | null
          remessa: number
          status: number
        }
        Update: {
          atualizado_em?: string
          codcli?: number
          data?: string | null
          remessa?: number
          status?: number
        }
        Relationships: []
      }
      legado_maleta_vencimento: {
        Row: {
          autor: string | null
          codcli: number
          criado_em: string
          motivo: string
          remessa: number
          vencimento: string
          vencimento_original: string | null
        }
        ComputedFields: never
        Insert: {
          autor?: string | null
          codcli: number
          criado_em?: string
          motivo: string
          remessa: number
          vencimento: string
          vencimento_original?: string | null
        }
        Update: {
          autor?: string | null
          codcli?: number
          criado_em?: string
          motivo?: string
          remessa?: number
          vencimento?: string
          vencimento_original?: string | null
        }
        Relationships: []
      }
      legado_maleta_vendidos: {
        Row: {
          codcli: number
          kit: number
          produto: number
          quantidade: number
          remessa: number
          tamanho: string
          valor_unitario_cents: number
        }
        ComputedFields: never
        Insert: {
          codcli: number
          kit: number
          produto: number
          quantidade: number
          remessa: number
          tamanho?: string
          valor_unitario_cents?: number
        }
        Update: {
          codcli?: number
          kit?: number
          produto?: number
          quantidade?: number
          remessa?: number
          tamanho?: string
          valor_unitario_cents?: number
        }
        Relationships: []
      }
      legado_maletas: {
        Row: {
          acerto_divergente: boolean
          atualizado_em: string
          codcli: number
          emissao: string | null
          fechamento: string | null
          fechamento_smalldata: string | null
          kit: number
          nf_devolucao: string | null
          nf_perda: string | null
          nf_remessa: string | null
          nf_venda: string | null
          pecas_defeito: number
          pecas_devolvidas: number
          pecas_enviadas: number
          pecas_vendidas: number | null
          remessa: number
          sem_cobranca: boolean
          tipo: string
          valor_acerto_cents: number | null
          valor_devolvido_cents: number
          valor_enviado_cents: number
          valor_venda_cents: number | null
          valor_vendido_cents: number | null
        }
        ComputedFields: never
        Insert: {
          acerto_divergente?: boolean
          atualizado_em?: string
          codcli: number
          emissao?: string | null
          fechamento?: string | null
          fechamento_smalldata?: string | null
          kit: number
          nf_devolucao?: string | null
          nf_perda?: string | null
          nf_remessa?: string | null
          nf_venda?: string | null
          pecas_defeito?: number
          pecas_devolvidas?: number
          pecas_enviadas?: number
          pecas_vendidas?: never
          remessa: number
          sem_cobranca?: boolean
          tipo?: string
          valor_acerto_cents?: number | null
          valor_devolvido_cents?: number
          valor_enviado_cents?: number
          valor_venda_cents?: never
          valor_vendido_cents?: never
        }
        Update: {
          acerto_divergente?: boolean
          atualizado_em?: string
          codcli?: number
          emissao?: string | null
          fechamento?: string | null
          fechamento_smalldata?: string | null
          kit?: number
          nf_devolucao?: string | null
          nf_perda?: string | null
          nf_remessa?: string | null
          nf_venda?: string | null
          pecas_defeito?: number
          pecas_devolvidas?: number
          pecas_enviadas?: number
          pecas_vendidas?: never
          remessa?: number
          sem_cobranca?: boolean
          tipo?: string
          valor_acerto_cents?: number | null
          valor_devolvido_cents?: number
          valor_enviado_cents?: number
          valor_venda_cents?: never
          valor_vendido_cents?: never
        }
        Relationships: []
      }
      legado_notas: {
        Row: {
          cfop: string | null
          chave: string | null
          codcli: number | null
          emitida_em: string | null
          kit: number | null
          natureza: string | null
          nf_id: number
          numero: number
          operacao: string | null
          pecas: number | null
          remessa: number | null
          serie: number
          situacao: string | null
          tipo: string | null
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          cfop?: string | null
          chave?: string | null
          codcli?: number | null
          emitida_em?: string | null
          kit?: number | null
          natureza?: string | null
          nf_id: number
          numero: number
          operacao?: string | null
          pecas?: number | null
          remessa?: number | null
          serie: number
          situacao?: string | null
          tipo?: string | null
          valor_cents?: number
        }
        Update: {
          cfop?: string | null
          chave?: string | null
          codcli?: number | null
          emitida_em?: string | null
          kit?: number | null
          natureza?: string | null
          nf_id?: number
          numero?: number
          operacao?: string | null
          pecas?: number | null
          remessa?: number | null
          serie?: number
          situacao?: string | null
          tipo?: string | null
          valor_cents?: number
        }
        Relationships: []
      }
      legado_pagamentos: {
        Row: {
          atualizado_em: string
          chave_cob: string | null
          codcli: number
          data: string | null
          data_devolucao: string | null
          data_pgto: string | null
          detalhe: string | null
          id: number
          origem: string
          parcela: number | null
          parcelas: number | null
          situacao: string | null
          taxa_cents: number
          valor_cents: number
          valor_pago_cents: number
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          chave_cob?: string | null
          codcli: number
          data?: string | null
          data_devolucao?: string | null
          data_pgto?: string | null
          detalhe?: string | null
          id: number
          origem: string
          parcela?: number | null
          parcelas?: number | null
          situacao?: string | null
          taxa_cents?: number
          valor_cents?: number
          valor_pago_cents?: number
          vencimento?: string | null
        }
        Update: {
          atualizado_em?: string
          chave_cob?: string | null
          codcli?: number
          data?: string | null
          data_devolucao?: string | null
          data_pgto?: string | null
          detalhe?: string | null
          id?: number
          origem?: string
          parcela?: number | null
          parcelas?: number | null
          situacao?: string | null
          taxa_cents?: number
          valor_cents?: number
          valor_pago_cents?: number
          vencimento?: string | null
        }
        Relationships: []
      }
      legado_pracas: {
        Row: {
          atualizado_em: string
          cidades: string | null
          codigo: number
          dias: number | null
          nome: string
          praca_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cidades?: string | null
          codigo: number
          dias?: number | null
          nome: string
          praca_id?: string | null
        }
        Update: {
          atualizado_em?: string
          cidades?: string | null
          codigo?: number
          dias?: number | null
          nome?: string
          praca_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legado_pracas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_pracas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
        ]
      }
      legado_produtos: {
        Row: {
          ativo: boolean | null
          atualizado_em: string
          cadastro_em: string | null
          categoria: string | null
          codigo: number
          codigo_barras: string | null
          nome: string | null
          preco_venda_cents: number | null
          product_id: string | null
          referencia: string | null
          subcategoria: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          atualizado_em?: string
          cadastro_em?: string | null
          categoria?: string | null
          codigo: number
          codigo_barras?: string | null
          nome?: string | null
          preco_venda_cents?: number | null
          product_id?: string | null
          referencia?: string | null
          subcategoria?: string | null
          variant_id?: string | null
        }
        Update: {
          ativo?: boolean | null
          atualizado_em?: string
          cadastro_em?: string | null
          categoria?: string | null
          codigo?: number
          codigo_barras?: string | null
          nome?: string | null
          preco_venda_cents?: number | null
          product_id?: string | null
          referencia?: string | null
          subcategoria?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legado_produtos_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_produtos_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      legado_remessas: {
        Row: {
          atualizado_em: string
          emissao: string | null
          numero: number
          praca: number | null
          representante: number | null
          status: string
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          emissao?: string | null
          numero: number
          praca?: number | null
          representante?: number | null
          status: string
          vencimento?: string | null
        }
        Update: {
          atualizado_em?: string
          emissao?: string | null
          numero?: number
          praca?: number | null
          representante?: number | null
          status?: string
          vencimento?: string | null
        }
        Relationships: []
      }
      legado_representantes: {
        Row: {
          ativo: boolean | null
          atualizado_em: string
          codigo: number
          comissao_pct: number | null
          cpf: string | null
          nome: string | null
          party_id: string | null
          pracas: number[] | null
          vinculo: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          atualizado_em?: string
          codigo: number
          comissao_pct?: number | null
          cpf?: string | null
          nome?: string | null
          party_id?: string | null
          pracas?: number[] | null
          vinculo?: string | null
        }
        Update: {
          ativo?: boolean | null
          atualizado_em?: string
          codigo?: number
          comissao_pct?: number | null
          cpf?: string | null
          nome?: string | null
          party_id?: string | null
          pracas?: number[] | null
          vinculo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legado_representantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_representantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_representantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      legado_transferencia_maletas: {
        Row: {
          codcli: number
          cycle_id: string | null
          feito_em: string | null
          feito_por: string | null
          kit: number
          legado_remessa: number
          pecas_legado: number
          remessa_id: string | null
          situacao: string
          valor_legado_cents: number
        }
        ComputedFields: never
        Insert: {
          codcli: number
          cycle_id?: string | null
          feito_em?: string | null
          feito_por?: string | null
          kit: number
          legado_remessa: number
          pecas_legado?: number
          remessa_id?: string | null
          situacao?: string
          valor_legado_cents?: number
        }
        Update: {
          codcli?: number
          cycle_id?: string | null
          feito_em?: string | null
          feito_por?: string | null
          kit?: number
          legado_remessa?: number
          pecas_legado?: number
          remessa_id?: string | null
          situacao?: string
          valor_legado_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "legado_transferencia_maletas_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_transferencia_maletas_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_transferencia_maletas_legado_remessa_fkey"
            columns: ["legado_remessa"]
            isOneToOne: false
            referencedRelation: "legado_transferencia_remessas"
            referencedColumns: ["legado_remessa"]
          },
          {
            foreignKeyName: "legado_transferencia_maletas_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_transferencia_maletas_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
        ]
      }
      legado_transferencia_pecas: {
        Row: {
          codcli: number
          conferida: number
          kit: number
          legado_remessa: number
          nome: string | null
          produto: number
          quantidade: number
          referencia: string | null
          tamanho: string
        }
        ComputedFields: never
        Insert: {
          codcli: number
          conferida?: number
          kit: number
          legado_remessa: number
          nome?: string | null
          produto: number
          quantidade: number
          referencia?: string | null
          tamanho?: string
        }
        Update: {
          codcli?: number
          conferida?: number
          kit?: number
          legado_remessa?: number
          nome?: string | null
          produto?: number
          quantidade?: number
          referencia?: string | null
          tamanho?: string
        }
        Relationships: [
          {
            foreignKeyName: "legado_transferencia_pecas_legado_remessa_codcli_kit_fkey"
            columns: ["legado_remessa", "codcli", "kit"]
            isOneToOne: false
            referencedRelation: "legado_transferencia_maletas"
            referencedColumns: ["legado_remessa", "codcli", "kit"]
          },
        ]
      }
      legado_transferencia_remessas: {
        Row: {
          criado_em: string
          emissao: string | null
          legado_remessa: number
          praca: number | null
          remessa_destino: number
          representante: number
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          emissao?: string | null
          legado_remessa: number
          praca?: number | null
          remessa_destino: number
          representante: number
          vencimento?: string | null
        }
        Update: {
          criado_em?: string
          emissao?: string | null
          legado_remessa?: number
          praca?: number | null
          remessa_destino?: number
          representante?: number
          vencimento?: string | null
        }
        Relationships: []
      }
      lider_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          comissao_ativa: boolean
          comissao_pct: number
          id: boolean
          indicadas_ativas_min: number
          venda_ciclo_min_cents: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          comissao_ativa?: boolean
          comissao_pct?: number
          id?: boolean
          indicadas_ativas_min?: number
          venda_ciclo_min_cents?: number
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          comissao_ativa?: boolean
          comissao_pct?: number
          id?: boolean
          indicadas_ativas_min?: number
          venda_ciclo_min_cents?: number
        }
        Relationships: []
      }
      lideres: {
        Row: {
          decidido_em: string | null
          decidido_por: string | null
          motivo: string | null
          party_id: string
          solicitado_em: string
          status: string
        }
        ComputedFields: never
        Insert: {
          decidido_em?: string | null
          decidido_por?: string | null
          motivo?: string | null
          party_id: string
          solicitado_em?: string
          status: string
        }
        Update: {
          decidido_em?: string | null
          decidido_por?: string | null
          motivo?: string | null
          party_id?: string
          solicitado_em?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "lideres_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lideres_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lideres_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      liga_niveis: {
        Row: {
          ciclos_min: number
          nome: string
          ordem: number
          venda_min_cents: number
        }
        ComputedFields: never
        Insert: {
          ciclos_min: number
          nome: string
          ordem: number
          venda_min_cents: number
        }
        Update: {
          ciclos_min?: number
          nome?: string
          ordem?: number
          venda_min_cents?: number
        }
        Relationships: []
      }
      locations: {
        Row: {
          address: string | null
          business_entity_id: string | null
          city: string | null
          code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_blocked: boolean
          kind: Database["public"]["Enums"]["location_type"]
          name: string
          notes: string | null
          responsible_user_id: string | null
          uf: string | null
          updated_at: string
          busca_txt: string | null
        }
        ComputedFields: "busca_txt"
        Insert: {
          address?: string | null
          business_entity_id?: string | null
          city?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_blocked?: boolean
          kind?: Database["public"]["Enums"]["location_type"]
          name: string
          notes?: string | null
          responsible_user_id?: string | null
          uf?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          business_entity_id?: string | null
          city?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_blocked?: boolean
          kind?: Database["public"]["Enums"]["location_type"]
          name?: string
          notes?: string | null
          responsible_user_id?: string | null
          uf?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
        ]
      }
      maleta_devolucoes: {
        Row: {
          cancelado_em: string | null
          cancelado_motivo: string | null
          cancelado_por: string | null
          cycle_id: string
          id: string
          motivo: string
          origem: string
          pecas: number | null
          pedido_em: string
          pedido_por: string | null
          recebido_em: string | null
          recebido_por: string | null
          representante_party_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          cancelado_em?: string | null
          cancelado_motivo?: string | null
          cancelado_por?: string | null
          cycle_id: string
          id?: string
          motivo: string
          origem: string
          pecas?: number | null
          pedido_em?: string
          pedido_por?: string | null
          recebido_em?: string | null
          recebido_por?: string | null
          representante_party_id?: string | null
          status?: string
        }
        Update: {
          cancelado_em?: string | null
          cancelado_motivo?: string | null
          cancelado_por?: string | null
          cycle_id?: string
          id?: string
          motivo?: string
          origem?: string
          pecas?: number | null
          pedido_em?: string
          pedido_por?: string | null
          recebido_em?: string | null
          recebido_por?: string | null
          representante_party_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "maleta_devolucoes_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maleta_devolucoes_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      maleta_movimentos_desfeitos: {
        Row: {
          aceite_desfeito: boolean
          copia: NonNullable<Json>
          cycle_id: string
          de_party_id: string | null
          desfeito_em: string
          desfeito_por: string
          evento_id: string
          id: string
          maleta: string | null
          motivo: string
          para_party_id: string | null
          representante_party_id: string | null
          resultado: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          aceite_desfeito?: boolean
          copia?: NonNullable<Json>
          cycle_id: string
          de_party_id?: string | null
          desfeito_em?: string
          desfeito_por: string
          evento_id: string
          id?: string
          maleta?: string | null
          motivo: string
          para_party_id?: string | null
          representante_party_id?: string | null
          resultado?: NonNullable<Json>
        }
        Update: {
          aceite_desfeito?: boolean
          copia?: NonNullable<Json>
          cycle_id?: string
          de_party_id?: string | null
          desfeito_em?: string
          desfeito_por?: string
          evento_id?: string
          id?: string
          maleta?: string | null
          motivo?: string
          para_party_id?: string | null
          representante_party_id?: string | null
          resultado?: NonNullable<Json>
        }
        Relationships: []
      }
      maleta_troca_pendencias: {
        Row: {
          atualizado_em: string
          auto_acao: string | null
          auto_cancelar_falhou: boolean
          auto_erro: string | null
          auto_proxima_em: string
          auto_ref: string | null
          auto_status: string
          auto_tentativas: number
          consultora_anterior_nome: string | null
          consultora_anterior_party_id: string | null
          consultora_nova_nome: string | null
          consultora_nova_party_id: string | null
          criado_em: string
          criado_por: string | null
          cycle_id: string
          id: string
          maleta: string | null
          motivo: string | null
          nota_chave: string | null
          nota_numero: string | null
          nota_ref: string | null
          observacao: string | null
          origem: string
          remessa_id: string | null
          resolvido_em: string | null
          resolvido_por: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          auto_acao?: string | null
          auto_cancelar_falhou?: boolean
          auto_erro?: string | null
          auto_proxima_em?: string
          auto_ref?: string | null
          auto_status?: string
          auto_tentativas?: number
          consultora_anterior_nome?: string | null
          consultora_anterior_party_id?: string | null
          consultora_nova_nome?: string | null
          consultora_nova_party_id?: string | null
          criado_em?: string
          criado_por?: string | null
          cycle_id: string
          id?: string
          maleta?: string | null
          motivo?: string | null
          nota_chave?: string | null
          nota_numero?: string | null
          nota_ref?: string | null
          observacao?: string | null
          origem?: string
          remessa_id?: string | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          status?: string
        }
        Update: {
          atualizado_em?: string
          auto_acao?: string | null
          auto_cancelar_falhou?: boolean
          auto_erro?: string | null
          auto_proxima_em?: string
          auto_ref?: string | null
          auto_status?: string
          auto_tentativas?: number
          consultora_anterior_nome?: string | null
          consultora_anterior_party_id?: string | null
          consultora_nova_nome?: string | null
          consultora_nova_party_id?: string | null
          criado_em?: string
          criado_por?: string | null
          cycle_id?: string
          id?: string
          maleta?: string | null
          motivo?: string | null
          nota_chave?: string | null
          nota_numero?: string | null
          nota_ref?: string | null
          observacao?: string | null
          origem?: string
          remessa_id?: string | null
          resolvido_em?: string | null
          resolvido_por?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "maleta_troca_pendencias_consultora_anterior_party_id_fkey"
            columns: ["consultora_anterior_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_consultora_anterior_party_id_fkey"
            columns: ["consultora_anterior_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_consultora_anterior_party_id_fkey"
            columns: ["consultora_anterior_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_consultora_nova_party_id_fkey"
            columns: ["consultora_nova_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_consultora_nova_party_id_fkey"
            columns: ["consultora_nova_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_consultora_nova_party_id_fkey"
            columns: ["consultora_nova_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maleta_troca_pendencias_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
        ]
      }
      maletas_perdidas: {
        Row: {
          atualizado_em: string
          autor: string | null
          codcli: number | null
          criado_em: string
          cycle_id: string | null
          data_perda: string
          id: string
          ja_tinha_fiado: boolean
          motivo: string | null
          origem: string
          party_id: string | null
          pecas: number
          remessa: number | null
          situacao: string
          title_id: string | null
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          autor?: string | null
          codcli?: number | null
          criado_em?: string
          cycle_id?: string | null
          data_perda: string
          id?: string
          ja_tinha_fiado?: boolean
          motivo?: string | null
          origem: string
          party_id?: string | null
          pecas?: number
          remessa?: number | null
          situacao: string
          title_id?: string | null
          valor_cents?: number
        }
        Update: {
          atualizado_em?: string
          autor?: string | null
          codcli?: number | null
          criado_em?: string
          cycle_id?: string | null
          data_perda?: string
          id?: string
          ja_tinha_fiado?: boolean
          motivo?: string | null
          origem?: string
          party_id?: string | null
          pecas?: number
          remessa?: number | null
          situacao?: string
          title_id?: string | null
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "maletas_perdidas_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maletas_perdidas_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maletas_perdidas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maletas_perdidas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maletas_perdidas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "maletas_perdidas_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          alt: string
          byte_size: number | null
          content_type: string | null
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          is_archived: boolean
          storage_path: string | null
          updated_at: string
          url: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          alt?: string
          byte_size?: number | null
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          is_archived?: boolean
          storage_path?: string | null
          updated_at?: string
          url: string
          width?: number | null
        }
        Update: {
          alt?: string
          byte_size?: number | null
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          is_archived?: boolean
          storage_path?: string | null
          updated_at?: string
          url?: string
          width?: number | null
        }
        Relationships: []
      }
      montagem_operacoes: {
        Row: {
          actor_user_id: string
          created_at: string
          cycle_id: string
          delta: number
          id: string
          origem: string
          quantidade: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          created_at?: string
          cycle_id: string
          delta: number
          id: string
          origem: string
          quantidade: number
          variant_id: string
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          cycle_id?: string
          delta?: number
          id?: string
          origem?: string
          quantidade?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "montagem_operacoes_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "montagem_operacoes_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "montagem_operacoes_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      nfe_item_vinculos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          codigo: string
          descricao: string | null
          emitente_cnpj: string
          usos: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          codigo: string
          descricao?: string | null
          emitente_cnpj: string
          usos?: number
          variant_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          codigo?: string
          descricao?: string | null
          emitente_cnpj?: string
          usos?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nfe_item_vinculos_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      nfe_manifestacoes: {
        Row: {
          chave: string
          created_at: string
          id: string
          por: string | null
          protocolo: string | null
          resposta: Json | null
          status: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          created_at?: string
          id?: string
          por?: string | null
          protocolo?: string | null
          resposta?: Json | null
          status: string
          tipo?: string
        }
        Update: {
          chave?: string
          created_at?: string
          id?: string
          por?: string | null
          protocolo?: string | null
          resposta?: Json | null
          status?: string
          tipo?: string
        }
        Relationships: []
      }
      nfe_recebidas: {
        Row: {
          chave: string
          completa: boolean
          created_at: string
          data_emissao: string | null
          destinatario_cnpj: string | null
          duplicatas: Json | null
          emitente: Json | null
          emitente_cnpj: string | null
          emitente_nome: string | null
          id: string
          ignorada_em: string | null
          ignorada_motivo: string | null
          ignorada_por: string | null
          importada_por: string | null
          itens: NonNullable<Json>
          manifestacao: string | null
          nsu: number | null
          numero: string | null
          origem: string
          pedido_id: string | null
          serie: string | null
          situacao: string
          status: string
          supplier_id: string | null
          totais: Json | null
          updated_at: string
          valor_cents: number
          xml: string | null
          xml_sha256: string | null
        }
        ComputedFields: never
        Insert: {
          chave: string
          completa?: boolean
          created_at?: string
          data_emissao?: string | null
          destinatario_cnpj?: string | null
          duplicatas?: Json | null
          emitente?: Json | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          id?: string
          ignorada_em?: string | null
          ignorada_motivo?: string | null
          ignorada_por?: string | null
          importada_por?: string | null
          itens?: NonNullable<Json>
          manifestacao?: string | null
          nsu?: number | null
          numero?: string | null
          origem?: string
          pedido_id?: string | null
          serie?: string | null
          situacao?: string
          status?: string
          supplier_id?: string | null
          totais?: Json | null
          updated_at?: string
          valor_cents?: number
          xml?: string | null
          xml_sha256?: string | null
        }
        Update: {
          chave?: string
          completa?: boolean
          created_at?: string
          data_emissao?: string | null
          destinatario_cnpj?: string | null
          duplicatas?: Json | null
          emitente?: Json | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          id?: string
          ignorada_em?: string | null
          ignorada_motivo?: string | null
          ignorada_por?: string | null
          importada_por?: string | null
          itens?: NonNullable<Json>
          manifestacao?: string | null
          nsu?: number | null
          numero?: string | null
          origem?: string
          pedido_id?: string | null
          serie?: string | null
          situacao?: string
          status?: string
          supplier_id?: string | null
          totais?: Json | null
          updated_at?: string
          valor_cents?: number
          xml?: string | null
          xml_sha256?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nfe_recebidas_pedido_fk"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nfe_recebidas_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      nfe_sync_estado: {
        Row: {
          data_corte: string | null
          executando_desde: string | null
          id: boolean
          log_id: string | null
          nonce: string | null
          ult_versao: number
          ultima_mensagem: string | null
          ultimo_status: string | null
          ultimo_sync_em: string | null
        }
        ComputedFields: never
        Insert: {
          data_corte?: string | null
          executando_desde?: string | null
          id?: boolean
          log_id?: string | null
          nonce?: string | null
          ult_versao?: number
          ultima_mensagem?: string | null
          ultimo_status?: string | null
          ultimo_sync_em?: string | null
        }
        Update: {
          data_corte?: string | null
          executando_desde?: string | null
          id?: boolean
          log_id?: string | null
          nonce?: string | null
          ult_versao?: number
          ultima_mensagem?: string | null
          ultimo_status?: string | null
          ultimo_sync_em?: string | null
        }
        Relationships: []
      }
      nfe_sync_log: {
        Row: {
          completadas: number
          encerrado_em: string | null
          encontrados: number
          erro: string | null
          id: string
          importados: number
          iniciado_em: string
          manifestadas: number
          mensagem: string | null
          por: string | null
          resumos: number
          status: string
          versao_fim: number | null
          versao_inicio: number | null
        }
        ComputedFields: never
        Insert: {
          completadas?: number
          encerrado_em?: string | null
          encontrados?: number
          erro?: string | null
          id?: string
          importados?: number
          iniciado_em?: string
          manifestadas?: number
          mensagem?: string | null
          por?: string | null
          resumos?: number
          status?: string
          versao_fim?: number | null
          versao_inicio?: number | null
        }
        Update: {
          completadas?: number
          encerrado_em?: string | null
          encontrados?: number
          erro?: string | null
          id?: string
          importados?: number
          iniciado_em?: string
          manifestadas?: number
          mensagem?: string | null
          por?: string | null
          resumos?: number
          status?: string
          versao_fim?: number | null
          versao_inicio?: number | null
        }
        Relationships: []
      }
      page_versions: {
        Row: {
          blocks: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          page_id: string
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          blocks?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          page_id: string
          title: string
          version: number
        }
        Update: {
          blocks?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          page_id?: string
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "page_versions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      pages: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          published_at: string | null
          published_version: number | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          status: Database["public"]["Enums"]["content_status"]
          title: string
          updated_at: string
          busca_txt: string | null
        }
        ComputedFields: "busca_txt"
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          published_at?: string | null
          published_version?: number | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          status?: Database["public"]["Enums"]["content_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          published_at?: string | null
          published_version?: number | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["content_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      parties: {
        Row: {
          avatar_url: string | null
          birth_date: string | null
          busca_txt: string | null
          code: string
          created_at: string
          created_by: string | null
          display_name: string | null
          doc: string | null
          doc_canon: string | null
          doc_checked_at: string | null
          doc_digits: string | null
          doc_masked: string | null
          doc_source: string | null
          doc_verified_at: string | null
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["party_kind"]
          legal_name: string | null
          marital_status: string | null
          notes: string | null
          profession: string | null
          rg: string | null
          rg_issuer: string | null
          social_name: string | null
          status: Database["public"]["Enums"]["party_status"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          birth_date?: string | null
          busca_txt?: never
          code?: string
          created_at?: string
          created_by?: string | null
          display_name?: string | null
          doc?: string | null
          doc_canon?: string | null
          doc_checked_at?: string | null
          doc_digits?: string | null
          doc_masked?: string | null
          doc_source?: string | null
          doc_verified_at?: string | null
          id?: string
          is_active?: boolean
          kind: Database["public"]["Enums"]["party_kind"]
          legal_name?: string | null
          marital_status?: string | null
          notes?: string | null
          profession?: string | null
          rg?: string | null
          rg_issuer?: string | null
          social_name?: string | null
          status?: Database["public"]["Enums"]["party_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          avatar_url?: string | null
          birth_date?: string | null
          busca_txt?: never
          code?: string
          created_at?: string
          created_by?: string | null
          display_name?: string | null
          doc?: string | null
          doc_canon?: string | null
          doc_checked_at?: string | null
          doc_digits?: string | null
          doc_masked?: string | null
          doc_source?: string | null
          doc_verified_at?: string | null
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["party_kind"]
          legal_name?: string | null
          marital_status?: string | null
          notes?: string | null
          profession?: string | null
          rg?: string | null
          rg_issuer?: string | null
          social_name?: string | null
          status?: Database["public"]["Enums"]["party_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      party_addresses: {
        Row: {
          address_source: string | null
          city: string | null
          complement: string | null
          country: string
          created_at: string
          ddd: string | null
          district: string | null
          geo_attempted_at: string | null
          geo_error: string | null
          geo_hash: string | null
          geo_located_at: string | null
          geo_normalizer_version: string | null
          geo_precision: string | null
          geo_source: string | null
          geo_status: string
          ibge_city_code: string | null
          id: string
          is_primary: boolean
          label: string | null
          latitude: number | null
          longitude: number | null
          no_number: boolean
          party_id: string
          postal_code: string | null
          reference: string | null
          street: string | null
          street_number: string | null
          uf: string | null
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          address_source?: string | null
          city?: string | null
          complement?: string | null
          country?: string
          created_at?: string
          ddd?: string | null
          district?: string | null
          geo_attempted_at?: string | null
          geo_error?: string | null
          geo_hash?: string | null
          geo_located_at?: string | null
          geo_normalizer_version?: string | null
          geo_precision?: string | null
          geo_source?: string | null
          geo_status?: string
          ibge_city_code?: string | null
          id?: string
          is_primary?: boolean
          label?: string | null
          latitude?: number | null
          longitude?: number | null
          no_number?: boolean
          party_id: string
          postal_code?: string | null
          reference?: string | null
          street?: string | null
          street_number?: string | null
          uf?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          address_source?: string | null
          city?: string | null
          complement?: string | null
          country?: string
          created_at?: string
          ddd?: string | null
          district?: string | null
          geo_attempted_at?: string | null
          geo_error?: string | null
          geo_hash?: string | null
          geo_located_at?: string | null
          geo_normalizer_version?: string | null
          geo_precision?: string | null
          geo_source?: string | null
          geo_status?: string
          ibge_city_code?: string | null
          id?: string
          is_primary?: boolean
          label?: string | null
          latitude?: number | null
          longitude?: number | null
          no_number?: boolean
          party_id?: string
          postal_code?: string | null
          reference?: string | null
          street?: string | null
          street_number?: string | null
          uf?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "party_addresses_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_addresses_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_addresses_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      party_codigo_historico: {
        Row: {
          autor: string | null
          code_antigo: string
          code_novo: string
          criado_em: string
          id: number
          motivo: string
          party_id: string
        }
        ComputedFields: never
        Insert: {
          autor?: string | null
          code_antigo: string
          code_novo: string
          criado_em?: string
          id?: number
          motivo: string
          party_id: string
        }
        Update: {
          autor?: string | null
          code_antigo?: string
          code_novo?: string
          criado_em?: string
          id?: number
          motivo?: string
          party_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_codigo_historico_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_codigo_historico_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_codigo_historico_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      party_codigos_legados: {
        Row: {
          codigo: string
          created_at: string
          id: string
          party_id: string
          sistema: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          created_at?: string
          id?: string
          party_id: string
          sistema: string
        }
        Update: {
          codigo?: string
          created_at?: string
          id?: string
          party_id?: string
          sistema?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_codigos_legados_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_codigos_legados_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_codigos_legados_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      party_links: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          party_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          party_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          party_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_links_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_links_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_links_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      party_referencias: {
        Row: {
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          id: string
          nome: string | null
          parentesco: string | null
          party_id: string
          telefone: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome?: string | null
          parentesco?: string | null
          party_id: string
          telefone?: string | null
          tipo: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome?: string | null
          parentesco?: string | null
          party_id?: string
          telefone?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_referencias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_referencias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_referencias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      party_roles: {
        Row: {
          created_at: string
          created_by: string | null
          ended_at: string | null
          id: string
          notes: string | null
          party_id: string
          role: Database["public"]["Enums"]["party_role_kind"]
          started_at: string | null
          status: Database["public"]["Enums"]["party_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          notes?: string | null
          party_id: string
          role: Database["public"]["Enums"]["party_role_kind"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["party_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          notes?: string | null
          party_id?: string
          role?: Database["public"]["Enums"]["party_role_kind"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["party_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_roles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_roles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_roles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      party_unificacoes: {
        Row: {
          antes_duplicada: Json | null
          autor_id: string | null
          canonica_id: string
          created_at: string
          duplicada_id: string
          id: string
          motivo: string
          movidos: NonNullable<Json>
          removidos: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          antes_duplicada?: Json | null
          autor_id?: string | null
          canonica_id: string
          created_at?: string
          duplicada_id: string
          id?: string
          motivo: string
          movidos?: NonNullable<Json>
          removidos?: NonNullable<Json>
        }
        Update: {
          antes_duplicada?: Json | null
          autor_id?: string | null
          canonica_id?: string
          created_at?: string
          duplicada_id?: string
          id?: string
          motivo?: string
          movidos?: NonNullable<Json>
          removidos?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "party_unificacoes_canonica_id_fkey"
            columns: ["canonica_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_unificacoes_canonica_id_fkey"
            columns: ["canonica_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_unificacoes_canonica_id_fkey"
            columns: ["canonica_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "party_unificacoes_duplicada_id_fkey"
            columns: ["duplicada_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_unificacoes_duplicada_id_fkey"
            columns: ["duplicada_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_unificacoes_duplicada_id_fkey"
            columns: ["duplicada_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          codigo: string
          created_at: string
          id: string
          is_active: boolean
          nome: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          created_at?: string
          id?: string
          is_active?: boolean
          nome: string
        }
        Update: {
          codigo?: string
          created_at?: string
          id?: string
          is_active?: boolean
          nome?: string
        }
        Relationships: []
      }
      pdv_caixa_movs: {
        Row: {
          caixa_id: string
          created_at: string
          id: string
          membro_id: string
          motivo: string
          tipo: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          caixa_id: string
          created_at?: string
          id?: string
          membro_id: string
          motivo: string
          tipo: string
          valor_cents: number
        }
        Update: {
          caixa_id?: string
          created_at?: string
          id?: string
          membro_id?: string
          motivo?: string
          tipo?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "pdv_caixa_movs_caixa_id_fkey"
            columns: ["caixa_id"]
            isOneToOne: false
            referencedRelation: "pdv_caixas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_caixa_movs_membro_id_fkey"
            columns: ["membro_id"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_caixas: {
        Row: {
          aberto_em: string
          aberto_por: string
          contado_cents: number | null
          esperado_cents: number | null
          fechado_em: string | null
          fechado_por: string | null
          fundo_cents: number
          id: string
          observacao: string | null
          status: string
          unidade_id: string
        }
        ComputedFields: never
        Insert: {
          aberto_em?: string
          aberto_por: string
          contado_cents?: number | null
          esperado_cents?: number | null
          fechado_em?: string | null
          fechado_por?: string | null
          fundo_cents: number
          id?: string
          observacao?: string | null
          status?: string
          unidade_id: string
        }
        Update: {
          aberto_em?: string
          aberto_por?: string
          contado_cents?: number | null
          esperado_cents?: number | null
          fechado_em?: string | null
          fechado_por?: string | null
          fundo_cents?: number
          id?: string
          observacao?: string | null
          status?: string
          unidade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_caixas_aberto_por_fkey"
            columns: ["aberto_por"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_caixas_fechado_por_fkey"
            columns: ["fechado_por"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_caixas_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_clientes: {
        Row: {
          created_at: string
          criado_por: string | null
          email: string | null
          id: string
          instagram: string | null
          observacoes: string | null
          party_id: string
          unidade_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string | null
          email?: string | null
          id?: string
          instagram?: string | null
          observacoes?: string | null
          party_id: string
          unidade_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          email?: string | null
          id?: string
          instagram?: string | null
          observacoes?: string | null
          party_id?: string
          unidade_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_clientes_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_clientes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_clientes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_clientes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "pdv_clientes_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_comissoes: {
        Row: {
          base: string
          created_at: string
          created_by: string | null
          id: string
          membro_id: string
          percentual: number
          vigente_ate: string | null
          vigente_de: string
        }
        ComputedFields: never
        Insert: {
          base?: string
          created_at?: string
          created_by?: string | null
          id?: string
          membro_id: string
          percentual: number
          vigente_ate?: string | null
          vigente_de: string
        }
        Update: {
          base?: string
          created_at?: string
          created_by?: string | null
          id?: string
          membro_id?: string
          percentual?: number
          vigente_ate?: string | null
          vigente_de?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_comissoes_membro_id_fkey"
            columns: ["membro_id"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_config_eventos: {
        Row: {
          acao: string
          autor_id: string | null
          created_at: string
          dados: Json | null
          id: string
          registro_id: string | null
          tabela: string
          unidade_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          autor_id?: string | null
          created_at?: string
          dados?: Json | null
          id?: string
          registro_id?: string | null
          tabela: string
          unidade_id?: string | null
        }
        Update: {
          acao?: string
          autor_id?: string | null
          created_at?: string
          dados?: Json | null
          id?: string
          registro_id?: string | null
          tabela?: string
          unidade_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdv_config_eventos_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_login_codigos: {
        Row: {
          codigo_hash: string
          created_at: string
          expira_em: string
          id: string
          membro_id: string
          tentativas: number
          unidade_id: string
          usado_em: string | null
        }
        ComputedFields: never
        Insert: {
          codigo_hash: string
          created_at?: string
          expira_em?: string
          id?: string
          membro_id: string
          tentativas?: number
          unidade_id: string
          usado_em?: string | null
        }
        Update: {
          codigo_hash?: string
          created_at?: string
          expira_em?: string
          id?: string
          membro_id?: string
          tentativas?: number
          unidade_id?: string
          usado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdv_login_codigos_membro_id_fkey"
            columns: ["membro_id"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_login_codigos_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_login_tentativas: {
        Row: {
          created_at: string
          id: string
          numero: string
          ok: boolean
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          numero: string
          ok: boolean
          tipo?: string
        }
        Update: {
          created_at?: string
          id?: string
          numero?: string
          ok?: boolean
          tipo?: string
        }
        Relationships: []
      }
      pdv_maquininhas: {
        Row: {
          adquirente: string
          ativo: boolean
          created_at: string
          id: string
          max_parcelas: number
          nome: string
          taxa_credito_pct: number | null
          taxa_debito_pct: number | null
          unidade_id: string
        }
        ComputedFields: never
        Insert: {
          adquirente: string
          ativo?: boolean
          created_at?: string
          id?: string
          max_parcelas?: number
          nome: string
          taxa_credito_pct?: number | null
          taxa_debito_pct?: number | null
          unidade_id: string
        }
        Update: {
          adquirente?: string
          ativo?: boolean
          created_at?: string
          id?: string
          max_parcelas?: number
          nome?: string
          taxa_credito_pct?: number | null
          taxa_debito_pct?: number | null
          unidade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_maquininhas_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_membros: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string | null
          id: string
          papel: string
          pin_hash: string | null
          unidade_id: string
          updated_at: string
          user_id: string
          vende: boolean
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          papel: string
          pin_hash?: string | null
          unidade_id: string
          updated_at?: string
          user_id: string
          vende?: boolean
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          papel?: string
          pin_hash?: string | null
          unidade_id?: string
          updated_at?: string
          user_id?: string
          vende?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "pdv_membros_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_metas: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          membro_id: string
          meta_cents: number
          periodo_ate: string
          periodo_de: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          membro_id: string
          meta_cents: number
          periodo_ate: string
          periodo_de: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          membro_id?: string
          meta_cents?: number
          periodo_ate?: string
          periodo_de?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_metas_membro_id_fkey"
            columns: ["membro_id"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_pagamentos: {
        Row: {
          created_at: string
          forma: string
          id: string
          maquininha_id: string | null
          nsu: string | null
          parcelas: number | null
          recebido_cents: number | null
          status: string
          troco_cents: number
          valor_cents: number
          venda_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          forma: string
          id?: string
          maquininha_id?: string | null
          nsu?: string | null
          parcelas?: number | null
          recebido_cents?: number | null
          status?: string
          troco_cents?: number
          valor_cents: number
          venda_id: string
        }
        Update: {
          created_at?: string
          forma?: string
          id?: string
          maquininha_id?: string | null
          nsu?: string | null
          parcelas?: number | null
          recebido_cents?: number | null
          status?: string
          troco_cents?: number
          valor_cents?: number
          venda_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_pagamentos_maquininha_id_fkey"
            columns: ["maquininha_id"]
            isOneToOne: false
            referencedRelation: "pdv_maquininhas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_pagamentos_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: false
            referencedRelation: "pdv_vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_sessoes: {
        Row: {
          created_at: string
          expira_em: string
          id: string
          login_membro_id: string | null
          membro_id: string | null
          revogada_em: string | null
          token_hash: string
          ultimo_uso: string
          unidade_id: string
          user_agent: string | null
          pdv_exigir_operadora: {
            ativo: boolean
            created_at: string
            created_by: string | null
            id: string
            papel: string
            pin_hash: string | null
            unidade_id: string
            updated_at: string
            user_id: string
            vende: boolean
          } | null
        }
        ComputedFields: "pdv_exigir_operadora"
        Insert: {
          created_at?: string
          expira_em?: string
          id?: string
          login_membro_id?: string | null
          membro_id?: string | null
          revogada_em?: string | null
          token_hash: string
          ultimo_uso?: string
          unidade_id: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          expira_em?: string
          id?: string
          login_membro_id?: string | null
          membro_id?: string | null
          revogada_em?: string | null
          token_hash?: string
          ultimo_uso?: string
          unidade_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdv_sessoes_login_membro_id_fkey"
            columns: ["login_membro_id"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_sessoes_membro_id_fkey"
            columns: ["membro_id"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_sessoes_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_terminais: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          unidade_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          unidade_id: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          unidade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_terminais_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_unidades: {
        Row: {
          acesso_colaboradoras: boolean
          ativo: boolean
          business_entity_id: string | null
          comissao_libera_em: string
          conta_cartao_id: string | null
          conta_dinheiro_id: string | null
          conta_pix_id: string | null
          created_at: string
          desconto_max_operadora_pct: number
          desconto_max_supervisora_pct: number
          id: string
          location_id: string
          nome: string
          numero: string | null
          pix_responsavel_user_id: string | null
          regra_preco: string
          reserva_minutos: number
          senha_alterada_em: string | null
          senha_hash: string | null
          texto_comprovante: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          acesso_colaboradoras?: boolean
          ativo?: boolean
          business_entity_id?: string | null
          comissao_libera_em?: string
          conta_cartao_id?: string | null
          conta_dinheiro_id?: string | null
          conta_pix_id?: string | null
          created_at?: string
          desconto_max_operadora_pct?: number
          desconto_max_supervisora_pct?: number
          id?: string
          location_id: string
          nome: string
          numero?: string | null
          pix_responsavel_user_id?: string | null
          regra_preco?: string
          reserva_minutos?: number
          senha_alterada_em?: string | null
          senha_hash?: string | null
          texto_comprovante?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          acesso_colaboradoras?: boolean
          ativo?: boolean
          business_entity_id?: string | null
          comissao_libera_em?: string
          conta_cartao_id?: string | null
          conta_dinheiro_id?: string | null
          conta_pix_id?: string | null
          created_at?: string
          desconto_max_operadora_pct?: number
          desconto_max_supervisora_pct?: number
          id?: string
          location_id?: string
          nome?: string
          numero?: string | null
          pix_responsavel_user_id?: string | null
          regra_preco?: string
          reserva_minutos?: number
          senha_alterada_em?: string | null
          senha_hash?: string | null
          texto_comprovante?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdv_unidades_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_unidades_conta_cartao_id_fkey"
            columns: ["conta_cartao_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_unidades_conta_dinheiro_id_fkey"
            columns: ["conta_dinheiro_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_unidades_conta_pix_id_fkey"
            columns: ["conta_pix_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_unidades_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: true
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_venda_itens: {
        Row: {
          id: string
          nome: string
          preco_unit_cents: number
          qtd: number
          sku: string | null
          total_cents: number
          variant_id: string
          venda_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nome: string
          preco_unit_cents: number
          qtd: number
          sku?: string | null
          total_cents: number
          variant_id: string
          venda_id: string
        }
        Update: {
          id?: string
          nome?: string
          preco_unit_cents?: number
          qtd?: number
          sku?: string | null
          total_cents?: number
          variant_id?: string
          venda_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_venda_itens_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_venda_itens_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: false
            referencedRelation: "pdv_vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_vendas: {
        Row: {
          caixa_id: string
          cancel_motivo: string | null
          cancelada_por: string | null
          cliente_doc: string | null
          cliente_nome: string | null
          cliente_telefone: string | null
          codigo: number
          comissao_cents: number | null
          comissao_pct: number | null
          concluida_em: string | null
          created_at: string
          desconto_cents: number
          id: string
          idempotency_key: string | null
          installment_id: string | null
          membro_id: string
          party_id: string | null
          pix_charge_id: string | null
          pix_url: string | null
          status: string
          subtotal_cents: number
          title_id: string | null
          total_cents: number
          unidade_id: string
        }
        ComputedFields: never
        Insert: {
          caixa_id: string
          cancel_motivo?: string | null
          cancelada_por?: string | null
          cliente_doc?: string | null
          cliente_nome?: string | null
          cliente_telefone?: string | null
          codigo?: number
          comissao_cents?: number | null
          comissao_pct?: number | null
          concluida_em?: string | null
          created_at?: string
          desconto_cents?: number
          id?: string
          idempotency_key?: string | null
          installment_id?: string | null
          membro_id: string
          party_id?: string | null
          pix_charge_id?: string | null
          pix_url?: string | null
          status: string
          subtotal_cents: number
          title_id?: string | null
          total_cents: number
          unidade_id: string
        }
        Update: {
          caixa_id?: string
          cancel_motivo?: string | null
          cancelada_por?: string | null
          cliente_doc?: string | null
          cliente_nome?: string | null
          cliente_telefone?: string | null
          codigo?: number
          comissao_cents?: number | null
          comissao_pct?: number | null
          concluida_em?: string | null
          created_at?: string
          desconto_cents?: number
          id?: string
          idempotency_key?: string | null
          installment_id?: string | null
          membro_id?: string
          party_id?: string | null
          pix_charge_id?: string | null
          pix_url?: string | null
          status?: string
          subtotal_cents?: number
          title_id?: string | null
          total_cents?: number
          unidade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_vendas_caixa_id_fkey"
            columns: ["caixa_id"]
            isOneToOne: false
            referencedRelation: "pdv_caixas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_vendas_membro_id_fkey"
            columns: ["membro_id"]
            isOneToOne: false
            referencedRelation: "pdv_membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_vendas_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_cobranca_cancelamentos: {
        Row: {
          erro: string | null
          order_id: string
          situacao: string
          tentativas: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          erro?: string | null
          order_id: string
          situacao: string
          tentativas?: number
          updated_at?: string
        }
        Update: {
          erro?: string | null
          order_id?: string
          situacao?: string
          tentativas?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedido_cobranca_cancelamentos_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_colaboradora_telefones: {
        Row: {
          atualizado_em: string
          atualizado_por: string
          telefone: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por: string
          telefone: string
          user_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string
          telefone?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedido_colaboradora_telefones_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_compra_itens: {
        Row: {
          ativo: boolean
          created_at: string
          custo_unit_cents: number | null
          descricao: string
          id: string
          nfe_codigo: string | null
          nfe_descricao: string | null
          nfe_ean: string | null
          nfe_item: number | null
          nfe_ncm: string | null
          nfe_quantidade: number | null
          nfe_unidade: string | null
          nfe_valor_unit_cents: number | null
          observacao: string | null
          pedido_id: string
          posicao: number
          qtd_recebida: number
          quantidade: number
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          custo_unit_cents?: number | null
          descricao: string
          id?: string
          nfe_codigo?: string | null
          nfe_descricao?: string | null
          nfe_ean?: string | null
          nfe_item?: number | null
          nfe_ncm?: string | null
          nfe_quantidade?: number | null
          nfe_unidade?: string | null
          nfe_valor_unit_cents?: number | null
          observacao?: string | null
          pedido_id: string
          posicao?: number
          qtd_recebida?: number
          quantidade: number
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          ativo?: boolean
          created_at?: string
          custo_unit_cents?: number | null
          descricao?: string
          id?: string
          nfe_codigo?: string | null
          nfe_descricao?: string | null
          nfe_ean?: string | null
          nfe_item?: number | null
          nfe_ncm?: string | null
          nfe_quantidade?: number | null
          nfe_unidade?: string | null
          nfe_valor_unit_cents?: number | null
          observacao?: string | null
          pedido_id?: string
          posicao?: number
          qtd_recebida?: number
          quantidade?: number
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pedido_compra_itens_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_compra_itens_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_compra_recebimentos: {
        Row: {
          created_at: string
          id: string
          itens: NonNullable<Json>
          local_id: string
          nota: string | null
          pecas: number
          pedido_id: string
          por: string | null
          valor_cents: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          itens: NonNullable<Json>
          local_id: string
          nota?: string | null
          pecas: number
          pedido_id: string
          por?: string | null
          valor_cents?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          itens?: NonNullable<Json>
          local_id?: string
          nota?: string | null
          pecas?: number
          pedido_id?: string
          por?: string | null
          valor_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pedido_compra_recebimentos_local_id_fkey"
            columns: ["local_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_compra_recebimentos_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          endereco_linha: string
          envio_garantia_texto: string
          etiqueta_calibracao: Json | null
          exigir_pre_baixa: boolean
          garantia_exclusoes: string
          garantia_texto: string
          garantia_titulo: string
          id: boolean
          montagem_texto: string
          pagamento_texto: string
          pedidos_email: string
          pedidos_telefone: string
          pix_chave: string
          pix_favorecido: string
          pix_tipo: string
          prazo_correio_dias: number
          preco_virada_em: string | null
          proxima_maleta_minimo_cents: number | null
          proxima_maleta_texto: string
          rodape_texto: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          endereco_linha?: string
          envio_garantia_texto?: string
          etiqueta_calibracao?: Json | null
          exigir_pre_baixa?: boolean
          garantia_exclusoes?: string
          garantia_texto?: string
          garantia_titulo?: string
          id?: boolean
          montagem_texto?: string
          pagamento_texto?: string
          pedidos_email?: string
          pedidos_telefone?: string
          pix_chave?: string
          pix_favorecido?: string
          pix_tipo?: string
          prazo_correio_dias?: number
          preco_virada_em?: string | null
          proxima_maleta_minimo_cents?: number | null
          proxima_maleta_texto?: string
          rodape_texto?: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          endereco_linha?: string
          envio_garantia_texto?: string
          etiqueta_calibracao?: Json | null
          exigir_pre_baixa?: boolean
          garantia_exclusoes?: string
          garantia_texto?: string
          garantia_titulo?: string
          id?: boolean
          montagem_texto?: string
          pagamento_texto?: string
          pedidos_email?: string
          pedidos_telefone?: string
          pix_chave?: string
          pix_favorecido?: string
          pix_tipo?: string
          prazo_correio_dias?: number
          preco_virada_em?: string | null
          proxima_maleta_minimo_cents?: number | null
          proxima_maleta_texto?: string
          rodape_texto?: string
        }
        Relationships: []
      }
      pedido_pix_asaas: {
        Row: {
          account_id: string
          atualizado_em: string
          atualizado_por: string
          chave: string
          id: boolean
          payload: string
          qr_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          atualizado_em?: string
          atualizado_por: string
          chave: string
          id?: boolean
          payload: string
          qr_id: string
        }
        Update: {
          account_id?: string
          atualizado_em?: string
          atualizado_por?: string
          chave?: string
          id?: boolean
          payload?: string
          qr_id?: string
        }
        Relationships: []
      }
      pedidos_compra: {
        Row: {
          cancelado_em: string | null
          cancelado_motivo: string | null
          cancelado_por: string | null
          concluido_com_faltas: boolean
          concluido_em: string | null
          concluido_por: string | null
          confirmado_em: string | null
          confirmado_por: string | null
          created_at: string
          criado_por: string | null
          id: string
          local_id: string | null
          nfe_id: string | null
          numero: number
          observacao: string | null
          previsao: string | null
          status: string
          supplier_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelado_em?: string | null
          cancelado_motivo?: string | null
          cancelado_por?: string | null
          concluido_com_faltas?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          confirmado_em?: string | null
          confirmado_por?: string | null
          created_at?: string
          criado_por?: string | null
          id?: string
          local_id?: string | null
          nfe_id?: string | null
          numero?: number
          observacao?: string | null
          previsao?: string | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          cancelado_em?: string | null
          cancelado_motivo?: string | null
          cancelado_por?: string | null
          concluido_com_faltas?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          confirmado_em?: string | null
          confirmado_por?: string | null
          created_at?: string
          criado_por?: string | null
          id?: string
          local_id?: string | null
          nfe_id?: string | null
          numero?: number
          observacao?: string | null
          previsao?: string | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_compra_local_id_fkey"
            columns: ["local_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_compra_nfe_id_fkey"
            columns: ["nfe_id"]
            isOneToOne: false
            referencedRelation: "nfe_recebidas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_compra_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      plating_types: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          position: number
          sku_token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          position?: number
          sku_token: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          position?: number
          sku_token?: string
          updated_at?: string
        }
        Relationships: []
      }
      praca_transferencia_log: {
        Row: {
          antes: string | null
          coluna: string
          criado_em: string
          depois: string | null
          desfeito_em: string | null
          id: string
          lote: string
          registro_id: string
          tabela: string
        }
        ComputedFields: never
        Insert: {
          antes?: string | null
          coluna: string
          criado_em?: string
          depois?: string | null
          desfeito_em?: string | null
          id?: string
          lote: string
          registro_id: string
          tabela: string
        }
        Update: {
          antes?: string | null
          coluna?: string
          criado_em?: string
          depois?: string | null
          desfeito_em?: string | null
          id?: string
          lote?: string
          registro_id?: string
          tabela?: string
        }
        Relationships: []
      }
      praca_unificacoes: {
        Row: {
          criado_em: string
          desfeita_em: string | null
          destino_praca_id: string
          id: string
          lote: string
          motivo: string
          origem_praca_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          desfeita_em?: string | null
          destino_praca_id: string
          id?: string
          lote: string
          motivo: string
          origem_praca_id: string
        }
        Update: {
          criado_em?: string
          desfeita_em?: string | null
          destino_praca_id?: string
          id?: string
          lote?: string
          motivo?: string
          origem_praca_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "praca_unificacoes_destino_praca_id_fkey"
            columns: ["destino_praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "praca_unificacoes_destino_praca_id_fkey"
            columns: ["destino_praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "praca_unificacoes_origem_praca_id_fkey"
            columns: ["origem_praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "praca_unificacoes_origem_praca_id_fkey"
            columns: ["origem_praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
        ]
      }
      preco_reajustes: {
        Row: {
          antes_cents: number
          ator: string | null
          criado_em: string
          depois_cents: number
          desfeito_em: string | null
          id: number
          lote: string
          onde: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          antes_cents: number
          ator?: string | null
          criado_em?: string
          depois_cents: number
          desfeito_em?: string | null
          id?: number
          lote: string
          onde: string
          variant_id: string
        }
        Update: {
          antes_cents?: number
          ator?: string | null
          criado_em?: string
          depois_cents?: number
          desfeito_em?: string | null
          id?: number
          lote?: string
          onde?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "preco_reajustes_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_policies: {
        Row: {
          basis: string | null
          created_at: string
          fundamento: string | null
          id: string
          name: string
          pending_reason: string | null
          percent: number | null
          precision_digits: number
          responsible_user_id: string | null
          rounding: string
          scope: string
          status: string
          updated_at: string
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          basis?: string | null
          created_at?: string
          fundamento?: string | null
          id?: string
          name: string
          pending_reason?: string | null
          percent?: number | null
          precision_digits?: number
          responsible_user_id?: string | null
          rounding?: string
          scope: string
          status?: string
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          basis?: string | null
          created_at?: string
          fundamento?: string | null
          id?: string
          name?: string
          pending_reason?: string | null
          percent?: number | null
          precision_digits?: number
          responsible_user_id?: string | null
          rounding?: string
          scope?: string
          status?: string
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: []
      }
      product_code_counters: {
        Row: {
          last_value: number
          prefix: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          last_value?: number
          prefix: string
          updated_at?: string
        }
        Update: {
          last_value?: number
          prefix?: string
          updated_at?: string
        }
        Relationships: []
      }
      product_import_stage: {
        Row: {
          barcode: string | null
          created_at: string
          custo_cents: number | null
          erro: string | null
          linha: number
          lote: string
          ncm: string | null
          nome: string | null
          product_id: string | null
          referencia: string | null
          status: string
          updated_at: string
          variant_id: string | null
          venda_cents: number | null
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          created_at?: string
          custo_cents?: number | null
          erro?: string | null
          linha: number
          lote: string
          ncm?: string | null
          nome?: string | null
          product_id?: string | null
          referencia?: string | null
          status?: string
          updated_at?: string
          variant_id?: string | null
          venda_cents?: number | null
        }
        Update: {
          barcode?: string | null
          created_at?: string
          custo_cents?: number | null
          erro?: string | null
          linha?: number
          lote?: string
          ncm?: string | null
          nome?: string | null
          product_id?: string | null
          referencia?: string | null
          status?: string
          updated_at?: string
          variant_id?: string | null
          venda_cents?: number | null
        }
        Relationships: []
      }
      product_media: {
        Row: {
          created_at: string
          id: string
          media_id: string
          position: number
          product_id: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          media_id: string
          position?: number
          product_id: string
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          media_id?: string
          position?: number
          product_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_media_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_media_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_media_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_slug_history: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          new_slug: string
          old_slug: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          new_slug: string
          old_slug: string
          product_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          new_slug?: string
          old_slug?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_slug_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          barcode: string | null
          busca_txt: string | null
          color: string | null
          created_at: string
          final_weight_grams: number | null
          finished_piece_cost_cents: number | null
          id: string
          is_active: boolean
          is_default: boolean
          label: string
          legacy_code: string | null
          ncm: string | null
          plating_material_cost_cents: number | null
          plating_supplier_id: string | null
          plating_type_id: string | null
          position: number
          price_cents: number | null
          product_id: string
          reference_code: string | null
          size: string | null
          sku: string | null
          updated_at: string
          varnish_cost_cents: number | null
          varnish_name: string | null
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          busca_txt?: never
          color?: string | null
          created_at?: string
          final_weight_grams?: number | null
          finished_piece_cost_cents?: number | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          label: string
          legacy_code?: string | null
          ncm?: string | null
          plating_material_cost_cents?: number | null
          plating_supplier_id?: string | null
          plating_type_id?: string | null
          position?: number
          price_cents?: number | null
          product_id: string
          reference_code?: string | null
          size?: string | null
          sku?: string | null
          updated_at?: string
          varnish_cost_cents?: number | null
          varnish_name?: string | null
        }
        Update: {
          barcode?: string | null
          busca_txt?: never
          color?: string | null
          created_at?: string
          final_weight_grams?: number | null
          finished_piece_cost_cents?: number | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          label?: string
          legacy_code?: string | null
          ncm?: string | null
          plating_material_cost_cents?: number | null
          plating_supplier_id?: string | null
          plating_type_id?: string | null
          position?: number
          price_cents?: number | null
          product_id?: string
          reference_code?: string | null
          size?: string | null
          sku?: string | null
          updated_at?: string
          varnish_cost_cents?: number | null
          varnish_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_plating_supplier_id_fkey"
            columns: ["plating_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_plating_type_id_fkey"
            columns: ["plating_type_id"]
            isOneToOne: false
            referencedRelation: "plating_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          banho_camada: number | null
          banho_origem: string | null
          banho_tipo: string | null
          banho_valor_grama_cents: number | null
          barcode: string | null
          busca_txt: string | null
          business_entity_id: string | null
          care_instructions: string | null
          catalog_defaults_version: number | null
          category_id: string | null
          collection_id: string | null
          cost_price_cents: number | null
          created_at: string
          created_by: string | null
          custo_pelo_banho: boolean
          description: string | null
          estoque_comercial: boolean
          id: string
          internal_code: string | null
          is_featured: boolean
          is_legacy: boolean
          is_new_arrival: boolean
          legacy_code: string | null
          markup_percent: number | null
          material: string | null
          measurements: string | null
          name: string
          ncm: string | null
          peca_pronta: boolean
          plating: string | null
          position: number
          price_cents: number | null
          price_is_public: boolean
          published_at: string | null
          raw_material: string | null
          raw_piece_cost_cents: number | null
          raw_supplier_id: string | null
          raw_weight_grams: number | null
          reference_code: string | null
          requires_catalog_review: boolean
          scheduled_publish_at: string | null
          seo_description: string | null
          seo_title: string | null
          short_description: string | null
          slug: string
          status: Database["public"]["Enums"]["content_status"]
          stock_visibility: string
          subcategory_id: string | null
          supplier_id: string | null
          supplier_reference: string | null
          tags: string[]
          updated_at: string
          warranty_text: string | null
          weight_grams: number | null
        }
        ComputedFields: never
        Insert: {
          banho_camada?: number | null
          banho_origem?: string | null
          banho_tipo?: string | null
          banho_valor_grama_cents?: number | null
          barcode?: string | null
          busca_txt?: never
          business_entity_id?: string | null
          care_instructions?: string | null
          catalog_defaults_version?: number | null
          category_id?: string | null
          collection_id?: string | null
          cost_price_cents?: number | null
          created_at?: string
          created_by?: string | null
          custo_pelo_banho?: boolean
          description?: string | null
          estoque_comercial?: boolean
          id?: string
          internal_code?: string | null
          is_featured?: boolean
          is_legacy?: boolean
          is_new_arrival?: boolean
          legacy_code?: string | null
          markup_percent?: number | null
          material?: string | null
          measurements?: string | null
          name: string
          ncm?: string | null
          peca_pronta?: boolean
          plating?: string | null
          position?: number
          price_cents?: number | null
          price_is_public?: boolean
          published_at?: string | null
          raw_material?: string | null
          raw_piece_cost_cents?: number | null
          raw_supplier_id?: string | null
          raw_weight_grams?: number | null
          reference_code?: string | null
          requires_catalog_review?: boolean
          scheduled_publish_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          short_description?: string | null
          slug: string
          status?: Database["public"]["Enums"]["content_status"]
          stock_visibility?: string
          subcategory_id?: string | null
          supplier_id?: string | null
          supplier_reference?: string | null
          tags?: string[]
          updated_at?: string
          warranty_text?: string | null
          weight_grams?: number | null
        }
        Update: {
          banho_camada?: number | null
          banho_origem?: string | null
          banho_tipo?: string | null
          banho_valor_grama_cents?: number | null
          barcode?: string | null
          busca_txt?: never
          business_entity_id?: string | null
          care_instructions?: string | null
          catalog_defaults_version?: number | null
          category_id?: string | null
          collection_id?: string | null
          cost_price_cents?: number | null
          created_at?: string
          created_by?: string | null
          custo_pelo_banho?: boolean
          description?: string | null
          estoque_comercial?: boolean
          id?: string
          internal_code?: string | null
          is_featured?: boolean
          is_legacy?: boolean
          is_new_arrival?: boolean
          legacy_code?: string | null
          markup_percent?: number | null
          material?: string | null
          measurements?: string | null
          name?: string
          ncm?: string | null
          peca_pronta?: boolean
          plating?: string | null
          position?: number
          price_cents?: number | null
          price_is_public?: boolean
          published_at?: string | null
          raw_material?: string | null
          raw_piece_cost_cents?: number | null
          raw_supplier_id?: string | null
          raw_weight_grams?: number | null
          reference_code?: string | null
          requires_catalog_review?: boolean
          scheduled_publish_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          short_description?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["content_status"]
          stock_visibility?: string
          subcategory_id?: string | null
          supplier_id?: string | null
          supplier_reference?: string | null
          tags?: string[]
          updated_at?: string
          warranty_text?: string | null
          weight_grams?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_business_entity_id_fkey"
            columns: ["business_entity_id"]
            isOneToOne: false
            referencedRelation: "business_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_raw_supplier_id_fkey"
            columns: ["raw_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      produto_compras: {
        Row: {
          abaixo_da_margem: boolean
          created_at: string
          created_by: string | null
          custo_antes_cents: number | null
          custo_base_cents: number | null
          custo_depois_cents: number | null
          custo_pelo_banho_base: boolean | null
          custo_unit_cents: number
          data_compra: string
          estornada_em: string | null
          estornada_por: string | null
          estorno_motivo: string | null
          id: string
          margem_depois: number | null
          margem_minima: number | null
          nota_numero: string | null
          observacao: string | null
          preco_venda_cents: number | null
          product_id: string
          quantidade: number
          supplier_id: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          abaixo_da_margem?: boolean
          created_at?: string
          created_by?: string | null
          custo_antes_cents?: number | null
          custo_base_cents?: number | null
          custo_depois_cents?: number | null
          custo_pelo_banho_base?: boolean | null
          custo_unit_cents: number
          data_compra: string
          estornada_em?: string | null
          estornada_por?: string | null
          estorno_motivo?: string | null
          id?: string
          margem_depois?: number | null
          margem_minima?: number | null
          nota_numero?: string | null
          observacao?: string | null
          preco_venda_cents?: number | null
          product_id: string
          quantidade: number
          supplier_id?: string | null
          tipo?: string
        }
        Update: {
          abaixo_da_margem?: boolean
          created_at?: string
          created_by?: string | null
          custo_antes_cents?: number | null
          custo_base_cents?: number | null
          custo_depois_cents?: number | null
          custo_pelo_banho_base?: boolean | null
          custo_unit_cents?: number
          data_compra?: string
          estornada_em?: string | null
          estornada_por?: string | null
          estorno_motivo?: string | null
          id?: string
          margem_depois?: number | null
          margem_minima?: number | null
          nota_numero?: string | null
          observacao?: string | null
          preco_venda_cents?: number | null
          product_id?: string
          quantidade?: number
          supplier_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "produto_compras_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produto_compras_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      produto_reclassificacao: {
        Row: {
          antes: string | null
          autor: string | null
          campo: string
          category_id: string | null
          criado_em: string
          depois: string | null
          desfeito_em: string | null
          id: number
          lote: string
          product_id: string | null
          regra: string | null
        }
        ComputedFields: never
        Insert: {
          antes?: string | null
          autor?: string | null
          campo: string
          category_id?: string | null
          criado_em?: string
          depois?: string | null
          desfeito_em?: string | null
          id?: number
          lote: string
          product_id?: string | null
          regra?: string | null
        }
        Update: {
          antes?: string | null
          autor?: string | null
          campo?: string
          category_id?: string | null
          criado_em?: string
          depois?: string | null
          desfeito_em?: string | null
          id?: number
          lote?: string
          product_id?: string | null
          regra?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          full_name: string | null
          id: string
          is_active: boolean
          job_title: string | null
          party_id: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          is_active?: boolean
          job_title?: string | null
          party_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          job_title?: string | null
          party_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      promissorias_papel: {
        Row: {
          cancelada_em: string | null
          cancelada_motivo: string | null
          cancelada_por: string | null
          cycle_id: string
          foto_path: string | null
          id: string
          observacao: string | null
          party_id: string
          registrado_em: string
          registrado_por: string
          representante_party_id: string | null
          valor_cents: number | null
        }
        ComputedFields: never
        Insert: {
          cancelada_em?: string | null
          cancelada_motivo?: string | null
          cancelada_por?: string | null
          cycle_id: string
          foto_path?: string | null
          id?: string
          observacao?: string | null
          party_id: string
          registrado_em?: string
          registrado_por: string
          representante_party_id?: string | null
          valor_cents?: number | null
        }
        Update: {
          cancelada_em?: string | null
          cancelada_motivo?: string | null
          cancelada_por?: string | null
          cycle_id?: string
          foto_path?: string | null
          id?: string
          observacao?: string | null
          party_id?: string
          registrado_em?: string
          registrado_por?: string
          representante_party_id?: string | null
          valor_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "promissorias_papel_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promissorias_papel_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promissorias_papel_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promissorias_papel_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promissorias_papel_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "promissorias_papel_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promissorias_papel_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promissorias_papel_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      public_price_list: {
        Row: {
          id: string
          price_cents: number
          product_id: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          price_cents: number
          product_id: string
          variant_id?: string | null
        }
        Update: {
          id?: string
          price_cents?: number
          product_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "public_price_list_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_price_list_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      qualidade_correios_envios: {
        Row: {
          agrupado_com: string | null
          ambiente: string
          codigo_objeto: string | null
          created_at: string
          criado_por: string | null
          direcao: string
          entregue_em: string | null
          erro: string | null
          eventos: Json | null
          frete_cents: number | null
          id: string
          payload: NonNullable<Json>
          postado_em: string | null
          prepostagem_id: string | null
          rastreado_em: string | null
          resposta: Json | null
          rotulo_path: string | null
          servico: string
          status: string
          troca_id: string
          updated_at: string
          valor_declarado_cents: number
        }
        ComputedFields: never
        Insert: {
          agrupado_com?: string | null
          ambiente: string
          codigo_objeto?: string | null
          created_at?: string
          criado_por?: string | null
          direcao: string
          entregue_em?: string | null
          erro?: string | null
          eventos?: Json | null
          frete_cents?: number | null
          id?: string
          payload?: NonNullable<Json>
          postado_em?: string | null
          prepostagem_id?: string | null
          rastreado_em?: string | null
          resposta?: Json | null
          rotulo_path?: string | null
          servico: string
          status?: string
          troca_id: string
          updated_at?: string
          valor_declarado_cents?: number
        }
        Update: {
          agrupado_com?: string | null
          ambiente?: string
          codigo_objeto?: string | null
          created_at?: string
          criado_por?: string | null
          direcao?: string
          entregue_em?: string | null
          erro?: string | null
          eventos?: Json | null
          frete_cents?: number | null
          id?: string
          payload?: NonNullable<Json>
          postado_em?: string | null
          prepostagem_id?: string | null
          rastreado_em?: string | null
          resposta?: Json | null
          rotulo_path?: string | null
          servico?: string
          status?: string
          troca_id?: string
          updated_at?: string
          valor_declarado_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "qualidade_correios_envios_troca_id_fkey"
            columns: ["troca_id"]
            isOneToOne: false
            referencedRelation: "qualidade_trocas"
            referencedColumns: ["id"]
          },
        ]
      }
      qualidade_trocas: {
        Row: {
          aberto_em: string
          aberto_por: string | null
          aberto_por_nome: string | null
          consultora_codigo: string | null
          consultora_nome: string | null
          consultora_party_id: string
          created_at: string
          dev_nome: string | null
          dev_produto_legado: number | null
          dev_referencia: string | null
          dev_tamanho: string | null
          dev_valor_cents: number | null
          dev_variant_id: string | null
          diferenca_cents: number | null
          finalizado_em: string | null
          finalizado_por: string | null
          finalizado_por_nome: string | null
          fotos: NonNullable<Json>
          id: string
          idempotency_key: string | null
          importado_em: string | null
          importado_por_nome: string | null
          legado_id: number | null
          motivo: string | null
          novidade_consultora: boolean
          novidade_lardan: boolean
          observacao: string | null
          origem: string
          parecer: string | null
          praca_codigo: number | null
          praca_nome: string | null
          protocolo: number
          rep_nome: string | null
          rep_produto_legado: number | null
          rep_referencia: string | null
          rep_tamanho: string | null
          rep_valor_cents: number | null
          rep_variant_id: string | null
          solucao: string | null
          status: string
          tipo: string
          transmissao_em: string | null
          transmissao_por_nome: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aberto_em?: string
          aberto_por?: string | null
          aberto_por_nome?: string | null
          consultora_codigo?: string | null
          consultora_nome?: string | null
          consultora_party_id: string
          created_at?: string
          dev_nome?: string | null
          dev_produto_legado?: number | null
          dev_referencia?: string | null
          dev_tamanho?: string | null
          dev_valor_cents?: number | null
          dev_variant_id?: string | null
          diferenca_cents?: number | null
          finalizado_em?: string | null
          finalizado_por?: string | null
          finalizado_por_nome?: string | null
          fotos?: NonNullable<Json>
          id?: string
          idempotency_key?: string | null
          importado_em?: string | null
          importado_por_nome?: string | null
          legado_id?: number | null
          motivo?: string | null
          novidade_consultora?: boolean
          novidade_lardan?: boolean
          observacao?: string | null
          origem: string
          parecer?: string | null
          praca_codigo?: number | null
          praca_nome?: string | null
          protocolo?: never
          rep_nome?: string | null
          rep_produto_legado?: number | null
          rep_referencia?: string | null
          rep_tamanho?: string | null
          rep_valor_cents?: number | null
          rep_variant_id?: string | null
          solucao?: string | null
          status?: string
          tipo?: string
          transmissao_em?: string | null
          transmissao_por_nome?: string | null
          updated_at?: string
        }
        Update: {
          aberto_em?: string
          aberto_por?: string | null
          aberto_por_nome?: string | null
          consultora_codigo?: string | null
          consultora_nome?: string | null
          consultora_party_id?: string
          created_at?: string
          dev_nome?: string | null
          dev_produto_legado?: number | null
          dev_referencia?: string | null
          dev_tamanho?: string | null
          dev_valor_cents?: number | null
          dev_variant_id?: string | null
          diferenca_cents?: number | null
          finalizado_em?: string | null
          finalizado_por?: string | null
          finalizado_por_nome?: string | null
          fotos?: NonNullable<Json>
          id?: string
          idempotency_key?: string | null
          importado_em?: string | null
          importado_por_nome?: string | null
          legado_id?: number | null
          motivo?: string | null
          novidade_consultora?: boolean
          novidade_lardan?: boolean
          observacao?: string | null
          origem?: string
          parecer?: string | null
          praca_codigo?: number | null
          praca_nome?: string | null
          protocolo?: never
          rep_nome?: string | null
          rep_produto_legado?: number | null
          rep_referencia?: string | null
          rep_tamanho?: string | null
          rep_valor_cents?: number | null
          rep_variant_id?: string | null
          solucao?: string | null
          status?: string
          tipo?: string
          transmissao_em?: string | null
          transmissao_por_nome?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qualidade_trocas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualidade_trocas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualidade_trocas_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "qualidade_trocas_dev_variant_id_fkey"
            columns: ["dev_variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualidade_trocas_rep_variant_id_fkey"
            columns: ["rep_variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      qualidade_trocas_eventos: {
        Row: {
          actor_id: string | null
          autor: string
          autor_nome: string | null
          created_at: string
          fotos: NonNullable<Json>
          id: string
          interno: boolean
          status: string | null
          texto: string | null
          troca_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          autor: string
          autor_nome?: string | null
          created_at?: string
          fotos?: NonNullable<Json>
          id?: string
          interno?: boolean
          status?: string | null
          texto?: string | null
          troca_id: string
        }
        Update: {
          actor_id?: string | null
          autor?: string
          autor_nome?: string | null
          created_at?: string
          fotos?: NonNullable<Json>
          id?: string
          interno?: boolean
          status?: string | null
          texto?: string | null
          troca_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qualidade_trocas_eventos_troca_id_fkey"
            columns: ["troca_id"]
            isOneToOne: false
            referencedRelation: "qualidade_trocas"
            referencedColumns: ["id"]
          },
        ]
      }
      ranking_programs: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          created_at: string
          created_by: string | null
          criterios_desclassificacao: NonNullable<Json>
          criterios_minimos: NonNullable<Json>
          descricao: string | null
          desempate: NonNullable<Json>
          escopo: string
          escopo_valor: string | null
          id: string
          metricas: NonNullable<Json>
          nome: string
          periodo_fim: string | null
          periodo_inicio: string | null
          pesos: NonNullable<Json>
          publicado_em: string | null
          publico_elegivel: NonNullable<Json>
          status: string
          updated_at: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          created_by?: string | null
          criterios_desclassificacao?: NonNullable<Json>
          criterios_minimos?: NonNullable<Json>
          descricao?: string | null
          desempate?: NonNullable<Json>
          escopo?: string
          escopo_valor?: string | null
          id?: string
          metricas?: NonNullable<Json>
          nome: string
          periodo_fim?: string | null
          periodo_inicio?: string | null
          pesos?: NonNullable<Json>
          publicado_em?: string | null
          publico_elegivel?: NonNullable<Json>
          status?: string
          updated_at?: string
          versao?: number
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          created_by?: string | null
          criterios_desclassificacao?: NonNullable<Json>
          criterios_minimos?: NonNullable<Json>
          descricao?: string | null
          desempate?: NonNullable<Json>
          escopo?: string
          escopo_valor?: string | null
          id?: string
          metricas?: NonNullable<Json>
          nome?: string
          periodo_fim?: string | null
          periodo_inicio?: string | null
          pesos?: NonNullable<Json>
          publicado_em?: string | null
          publico_elegivel?: NonNullable<Json>
          status?: string
          updated_at?: string
          versao?: number
        }
        Relationships: []
      }
      ranking_snapshots: {
        Row: {
          apurado_em: string
          created_at: string
          created_by: string | null
          id: string
          imutavel: boolean
          posicoes: NonNullable<Json>
          program_id: string
          regra: NonNullable<Json>
          versao: number
        }
        ComputedFields: never
        Insert: {
          apurado_em?: string
          created_at?: string
          created_by?: string | null
          id?: string
          imutavel?: boolean
          posicoes?: NonNullable<Json>
          program_id: string
          regra?: NonNullable<Json>
          versao: number
        }
        Update: {
          apurado_em?: string
          created_at?: string
          created_by?: string | null
          id?: string
          imutavel?: boolean
          posicoes?: NonNullable<Json>
          program_id?: string
          regra?: NonNullable<Json>
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "ranking_snapshots_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "ranking_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_commissions: {
        Row: {
          comissao_cents: number
          created_at: string
          cycle_id: string
          faixa: string
          id: string
          indicada_party_id: string
          indicadas_aprovadas: number
          itens: NonNullable<Json>
          pecas_vendidas: number
          percentual: number
          sponsor_party_id: string
          status: string
          venda_cents: number
        }
        ComputedFields: never
        Insert: {
          comissao_cents: number
          created_at?: string
          cycle_id: string
          faixa: string
          id?: string
          indicada_party_id: string
          indicadas_aprovadas: number
          itens?: NonNullable<Json>
          pecas_vendidas: number
          percentual: number
          sponsor_party_id: string
          status?: string
          venda_cents: number
        }
        Update: {
          comissao_cents?: number
          created_at?: string
          cycle_id?: string
          faixa?: string
          id?: string
          indicada_party_id?: string
          indicadas_aprovadas?: number
          itens?: NonNullable<Json>
          pecas_vendidas?: number
          percentual?: number
          sponsor_party_id?: string
          status?: string
          venda_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "referral_commissions_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_commissions_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_commissions_indicada_party_id_fkey"
            columns: ["indicada_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_commissions_indicada_party_id_fkey"
            columns: ["indicada_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_commissions_indicada_party_id_fkey"
            columns: ["indicada_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "referral_commissions_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_commissions_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_commissions_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      referral_settings: {
        Row: {
          ativo: boolean
          id: number
          observacao: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          id?: number
          observacao?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ativo?: boolean
          id?: number
          observacao?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      referral_tiers: {
        Row: {
          created_at: string
          id: string
          min_indicadas: number
          percentual: number
          titulo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          min_indicadas: number
          percentual: number
          titulo?: string
        }
        Update: {
          created_at?: string
          id?: string
          min_indicadas?: number
          percentual?: number
          titulo?: string
        }
        Relationships: []
      }
      remessa_informacoes: {
        Row: {
          atualizado_por: string | null
          atualizado_por_nome: string | null
          consultora_party_id: string
          created_at: string
          cycle_id: string | null
          id: string
          info_acerto: string | null
          remessa_id: string
          sem_maleta_motivo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          atualizado_por_nome?: string | null
          consultora_party_id: string
          created_at?: string
          cycle_id?: string | null
          id?: string
          info_acerto?: string | null
          remessa_id: string
          sem_maleta_motivo?: string | null
          updated_at?: string
        }
        Update: {
          atualizado_por?: string | null
          atualizado_por_nome?: string | null
          consultora_party_id?: string
          created_at?: string
          cycle_id?: string | null
          id?: string
          info_acerto?: string | null
          remessa_id?: string
          sem_maleta_motivo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "remessa_informacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessa_informacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessa_informacoes_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "remessa_informacoes_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessa_informacoes_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessa_informacoes_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessa_informacoes_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
        ]
      }
      remessa_parametros: {
        Row: {
          id: boolean
          meta_aneis: number
          meta_colares: number
          meta_pulseiras: number
          meta_tornozeleiras: number
          pecas_cliente_nova: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          meta_aneis?: number
          meta_colares?: number
          meta_pulseiras?: number
          meta_tornozeleiras?: number
          pecas_cliente_nova?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          meta_aneis?: number
          meta_colares?: number
          meta_pulseiras?: number
          meta_tornozeleiras?: number
          pecas_cliente_nova?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      remessa_uniao_log: {
        Row: {
          antes: string | null
          coluna: string
          criado_em: string
          depois: string | null
          desfeito_em: string | null
          lote: string
          registro_id: string
          seq: number
          tabela: string
        }
        ComputedFields: never
        Insert: {
          antes?: string | null
          coluna: string
          criado_em?: string
          depois?: string | null
          desfeito_em?: string | null
          lote: string
          registro_id: string
          seq?: never
          tabela: string
        }
        Update: {
          antes?: string | null
          coluna?: string
          criado_em?: string
          depois?: string | null
          desfeito_em?: string | null
          lote?: string
          registro_id?: string
          seq?: never
          tabela?: string
        }
        Relationships: []
      }
      remessa_unioes: {
        Row: {
          criado_em: string
          criado_por: string | null
          desfeita_em: string | null
          desfeita_motivo: string | null
          desfeita_por: string | null
          destino_remessa_id: string
          id: string
          lote: string
          motivo: string
          origem_remessa_id: string
          resumo: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          desfeita_em?: string | null
          desfeita_motivo?: string | null
          desfeita_por?: string | null
          destino_remessa_id: string
          id?: string
          lote: string
          motivo: string
          origem_remessa_id: string
          resumo?: NonNullable<Json>
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          desfeita_em?: string | null
          desfeita_motivo?: string | null
          desfeita_por?: string | null
          destino_remessa_id?: string
          id?: string
          lote?: string
          motivo?: string
          origem_remessa_id?: string
          resumo?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "remessa_unioes_destino_remessa_id_fkey"
            columns: ["destino_remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessa_unioes_destino_remessa_id_fkey"
            columns: ["destino_remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessa_unioes_origem_remessa_id_fkey"
            columns: ["origem_remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessa_unioes_origem_remessa_id_fkey"
            columns: ["origem_remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
        ]
      }
      remessas: {
        Row: {
          comercial_interno: boolean
          created_at: string
          created_by: string | null
          data_acerto: string | null
          data_emissao: string
          direta: boolean
          id: string
          numero: number
          observacoes: string | null
          origin_location_id: string | null
          praca_id: string
          representante_party_id: string | null
          responsavel_user_id: string | null
          status: string
          tipo_envio: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comercial_interno?: boolean
          created_at?: string
          created_by?: string | null
          data_acerto?: string | null
          data_emissao?: string
          direta?: boolean
          id?: string
          numero: number
          observacoes?: string | null
          origin_location_id?: string | null
          praca_id: string
          representante_party_id?: string | null
          responsavel_user_id?: string | null
          status?: string
          tipo_envio?: string
          updated_at?: string
        }
        Update: {
          comercial_interno?: boolean
          created_at?: string
          created_by?: string | null
          data_acerto?: string | null
          data_emissao?: string
          direta?: boolean
          id?: string
          numero?: number
          observacoes?: string | null
          origin_location_id?: string | null
          praca_id?: string
          representante_party_id?: string | null
          responsavel_user_id?: string | null
          status?: string
          tipo_envio?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "remessas_origin_location_id_fkey"
            columns: ["origin_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_acerto_checklist: {
        Row: {
          consultora_party_id: string
          feito_em: string
          feito_por: string | null
          remessa_id: string
          rep_party_id: string
        }
        ComputedFields: never
        Insert: {
          consultora_party_id: string
          feito_em?: string
          feito_por?: string | null
          remessa_id: string
          rep_party_id: string
        }
        Update: {
          consultora_party_id?: string
          feito_em?: string
          feito_por?: string | null
          remessa_id?: string
          rep_party_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rep_acerto_checklist_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_acerto_checklist_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_acerto_checklist_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "rep_acerto_checklist_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_acerto_checklist_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_acerto_checklist_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_acerto_checklist_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_acerto_checklist_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_acerto_config: {
        Row: {
          id: boolean
          retencao_desde: string | null
          retencao_pct: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          retencao_desde?: string | null
          retencao_pct?: number
          updated_at?: string
        }
        Update: {
          id?: boolean
          retencao_desde?: string | null
          retencao_pct?: number
          updated_at?: string
        }
        Relationships: []
      }
      rep_acerto_tabelas: {
        Row: {
          created_at: string
          faixas: NonNullable<Json>
          id: string
          nome: string
          vigente_de: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          faixas: NonNullable<Json>
          id?: string
          nome: string
          vigente_de: string
        }
        Update: {
          created_at?: string
          faixas?: NonNullable<Json>
          id?: string
          nome?: string
          vigente_de?: string
        }
        Relationships: []
      }
      rep_acertos: {
        Row: {
          aberturas: number | null
          alimentacao_cents: number
          atualizado_por: string | null
          clientes_atendidas: number | null
          combustivel_cents: number
          cortes: number | null
          created_at: string
          criado_por: string | null
          data: string
          desconto_pessoal_cents: number
          estoque_enviado_cents: number | null
          excluido_em: string | null
          excluido_motivo: string | null
          hotel_cents: number
          id: string
          nao_atendidas: number | null
          observacao: string | null
          origem: string
          outros_cents: number
          praca: string
          recebimento_cents: number | null
          representante_party_id: string
          responsavel_nome: string | null
          retido_cents: number | null
          total_pago_cents: number | null
          updated_at: string
          venda_bruta_cents: number | null
          venda_liquida_cents: number | null
          rep_acerto_calculo: Json | null
        }
        ComputedFields: "rep_acerto_calculo"
        Insert: {
          aberturas?: number | null
          alimentacao_cents?: number
          atualizado_por?: string | null
          clientes_atendidas?: number | null
          combustivel_cents?: number
          cortes?: number | null
          created_at?: string
          criado_por?: string | null
          data: string
          desconto_pessoal_cents?: number
          estoque_enviado_cents?: number | null
          excluido_em?: string | null
          excluido_motivo?: string | null
          hotel_cents?: number
          id?: string
          nao_atendidas?: number | null
          observacao?: string | null
          origem?: string
          outros_cents?: number
          praca: string
          recebimento_cents?: number | null
          representante_party_id: string
          responsavel_nome?: string | null
          retido_cents?: number | null
          total_pago_cents?: number | null
          updated_at?: string
          venda_bruta_cents?: number | null
          venda_liquida_cents?: number | null
        }
        Update: {
          aberturas?: number | null
          alimentacao_cents?: number
          atualizado_por?: string | null
          clientes_atendidas?: number | null
          combustivel_cents?: number
          cortes?: number | null
          created_at?: string
          criado_por?: string | null
          data?: string
          desconto_pessoal_cents?: number
          estoque_enviado_cents?: number | null
          excluido_em?: string | null
          excluido_motivo?: string | null
          hotel_cents?: number
          id?: string
          nao_atendidas?: number | null
          observacao?: string | null
          origem?: string
          outros_cents?: number
          praca?: string
          recebimento_cents?: number | null
          representante_party_id?: string
          responsavel_nome?: string | null
          retido_cents?: number | null
          total_pago_cents?: number | null
          updated_at?: string
          venda_bruta_cents?: number | null
          venda_liquida_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rep_acertos_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_acertos_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_acertos_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_app_comissao_faixas: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          id: string
          max_pct: number | null
          min_pct: number
          nome: string
          taxa: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          id?: string
          max_pct?: number | null
          min_pct: number
          nome: string
          taxa?: number | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          id?: string
          max_pct?: number | null
          min_pct?: number
          nome?: string
          taxa?: number | null
        }
        Relationships: []
      }
      rep_cobrancas_parciais: {
        Row: {
          chave: string
          created_at: string
          criado_por: string
          id: string
          installment_origem: string
          installment_parcial: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          chave: string
          created_at?: string
          criado_por: string
          id?: string
          installment_origem: string
          installment_parcial: string
          valor_cents: number
        }
        Update: {
          chave?: string
          created_at?: string
          criado_por?: string
          id?: string
          installment_origem?: string
          installment_parcial?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "rep_cobrancas_parciais_installment_origem_fkey"
            columns: ["installment_origem"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "rep_cobrancas_parciais_installment_origem_fkey"
            columns: ["installment_origem"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_cobrancas_parciais_installment_parcial_fkey"
            columns: ["installment_parcial"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "rep_cobrancas_parciais_installment_parcial_fkey"
            columns: ["installment_parcial"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
        ]
      }
      rep_crm_cards: {
        Row: {
          etapa_id: string | null
          lead_id: string
          nota: string | null
          rep_party_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          etapa_id?: string | null
          lead_id: string
          nota?: string | null
          rep_party_id: string
          updated_at?: string
        }
        Update: {
          etapa_id?: string | null
          lead_id?: string
          nota?: string | null
          rep_party_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rep_crm_cards_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "rep_crm_etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_crm_cards_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_crm_cards_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_crm_cards_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_crm_cards_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_crm_etapas: {
        Row: {
          created_at: string
          id: string
          nome: string
          ordem: number
          rep_party_id: string
          sistema: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          ordem?: number
          rep_party_id: string
          sistema?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          rep_party_id?: string
          sistema?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rep_crm_etapas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_crm_etapas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_crm_etapas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_gastos_viagem: {
        Row: {
          chave: string
          comprovante_path: string | null
          criado_em: string
          criado_por: string | null
          data: string
          descricao: string
          excluido_em: string | null
          excluido_motivo: string | null
          excluido_por: string | null
          id: string
          remessa_id: string
          rep_party_id: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          chave: string
          comprovante_path?: string | null
          criado_em?: string
          criado_por?: string | null
          data: string
          descricao: string
          excluido_em?: string | null
          excluido_motivo?: string | null
          excluido_por?: string | null
          id?: string
          remessa_id: string
          rep_party_id: string
          valor_cents: number
        }
        Update: {
          chave?: string
          comprovante_path?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string
          excluido_em?: string | null
          excluido_motivo?: string | null
          excluido_por?: string | null
          id?: string
          remessa_id?: string
          rep_party_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "rep_gastos_viagem_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_gastos_viagem_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_gastos_viagem_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_gastos_viagem_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_gastos_viagem_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_metas: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          meta_acertos: number | null
          meta_vendido_cents: number | null
          rep_party_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          meta_acertos?: number | null
          meta_vendido_cents?: number | null
          rep_party_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          meta_acertos?: number | null
          meta_vendido_cents?: number | null
          rep_party_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rep_metas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_metas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_metas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_reativacao_pedidos: {
        Row: {
          created_at: string
          decidido_em: string | null
          decidido_por: string | null
          decisao_motivo: string | null
          divida_cents: number
          id: string
          motivo: string | null
          party_id: string
          pedido_por: string
          rep_party_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          decisao_motivo?: string | null
          divida_cents?: number
          id?: string
          motivo?: string | null
          party_id: string
          pedido_por: string
          rep_party_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          decisao_motivo?: string | null
          divida_cents?: number
          id?: string
          motivo?: string | null
          party_id?: string
          pedido_por?: string
          rep_party_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rep_reativacao_pedidos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_reativacao_pedidos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_reativacao_pedidos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "rep_reativacao_pedidos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_reativacao_pedidos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_reativacao_pedidos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_recibos: {
        Row: {
          chave: string
          created_at: string
          financial_account_id: string
          id: string
          installment_id: string
          numero: number
          observacao: string | null
          party_id: string
          recebido_por: string
          referente: string | null
          rep_party_id: string
          settlement_id: string
          valor_cents: number
          rep_recibo_json: Json | null
        }
        ComputedFields: "rep_recibo_json"
        Insert: {
          chave: string
          created_at?: string
          financial_account_id: string
          id?: string
          installment_id: string
          numero?: number
          observacao?: string | null
          party_id: string
          recebido_por: string
          referente?: string | null
          rep_party_id: string
          settlement_id: string
          valor_cents: number
        }
        Update: {
          chave?: string
          created_at?: string
          financial_account_id?: string
          id?: string
          installment_id?: string
          numero?: number
          observacao?: string | null
          party_id?: string
          recebido_por?: string
          referente?: string | null
          rep_party_id?: string
          settlement_id?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "rep_recibos_financial_account_id_fkey"
            columns: ["financial_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_recibos_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "rep_recibos_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_recibos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_recibos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_recibos_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "rep_recibos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_recibos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_recibos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "rep_recibos_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "financial_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      rep_semana_pagamentos: {
        Row: {
          desfeito_em: string | null
          desfeito_motivo: string | null
          desfeito_por: string | null
          id: string
          observacao: string | null
          pago_em: string
          pago_por: string | null
          rep_party_id: string
          semana_inicio: string
          valor_cents: number
        }
        ComputedFields: never
        Insert: {
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          id?: string
          observacao?: string | null
          pago_em?: string
          pago_por?: string | null
          rep_party_id: string
          semana_inicio: string
          valor_cents: number
        }
        Update: {
          desfeito_em?: string | null
          desfeito_motivo?: string | null
          desfeito_por?: string | null
          id?: string
          observacao?: string | null
          pago_em?: string
          pago_por?: string | null
          rep_party_id?: string
          semana_inicio?: string
          valor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "rep_semana_pagamentos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_semana_pagamentos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_semana_pagamentos_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      rep_visitas: {
        Row: {
          created_at: string
          created_by: string
          id: string
          lead_id: string | null
          motivo: string
          party_id: string | null
          quando: string
          registrada_em: string | null
          rep_party_id: string
          resultado: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          lead_id?: string | null
          motivo: string
          party_id?: string | null
          quando: string
          registrada_em?: string | null
          rep_party_id: string
          resultado?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          lead_id?: string | null
          motivo?: string
          party_id?: string | null
          quando?: string
          registrada_em?: string | null
          rep_party_id?: string
          resultado?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rep_visitas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_visitas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_visitas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_visitas_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "rep_visitas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_visitas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_visitas_rep_party_id_fkey"
            columns: ["rep_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      retorno_expedicao_itens: {
        Row: {
          cycle_id: string
          devolucao_id: string | null
          expedicao_id: string
          id: string
          motivo: string
          ocorrencia: string | null
          ocorrencia_em: string | null
          ocorrencia_por: string | null
          pecas: number
          pecas_recebidas: number | null
          recebida_em: string | null
          recebida_por: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          cycle_id: string
          devolucao_id?: string | null
          expedicao_id: string
          id?: string
          motivo: string
          ocorrencia?: string | null
          ocorrencia_em?: string | null
          ocorrencia_por?: string | null
          pecas?: number
          pecas_recebidas?: number | null
          recebida_em?: string | null
          recebida_por?: string | null
          status?: string
        }
        Update: {
          cycle_id?: string
          devolucao_id?: string | null
          expedicao_id?: string
          id?: string
          motivo?: string
          ocorrencia?: string | null
          ocorrencia_em?: string | null
          ocorrencia_por?: string | null
          pecas?: number
          pecas_recebidas?: number | null
          recebida_em?: string | null
          recebida_por?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "retorno_expedicao_itens_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retorno_expedicao_itens_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retorno_expedicao_itens_devolucao_id_fkey"
            columns: ["devolucao_id"]
            isOneToOne: false
            referencedRelation: "maleta_devolucoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retorno_expedicao_itens_expedicao_id_fkey"
            columns: ["expedicao_id"]
            isOneToOne: false
            referencedRelation: "retorno_expedicoes"
            referencedColumns: ["id"]
          },
        ]
      }
      retorno_expedicoes: {
        Row: {
          enviada_em: string
          enviada_por: string | null
          id: string
          numero: number
          observacao: string | null
          origem: string
          recebida_em: string | null
          recebida_por: string | null
          representante_party_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          enviada_em?: string
          enviada_por?: string | null
          id?: string
          numero?: number
          observacao?: string | null
          origem?: string
          recebida_em?: string | null
          recebida_por?: string | null
          representante_party_id?: string | null
          status?: string
        }
        Update: {
          enviada_em?: string
          enviada_por?: string | null
          id?: string
          numero?: number
          observacao?: string | null
          origem?: string
          recebida_em?: string | null
          recebida_por?: string | null
          representante_party_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "retorno_expedicoes_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retorno_expedicoes_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retorno_expedicoes_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      role_capabilities: {
        Row: {
          capability: string
          created_at: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          capability: string
          created_at?: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          capability?: string
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      sales_order_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          from_status: string | null
          id: string
          kind: string
          note: string | null
          order_id: string
          payload: NonNullable<Json>
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          kind: string
          note?: string | null
          order_id: string
          payload?: NonNullable<Json>
          to_status?: string | null
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          kind?: string
          note?: string | null
          order_id?: string
          payload?: NonNullable<Json>
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_order_items: {
        Row: {
          created_at: string
          cycle_id: string | null
          id: string
          order_id: string
          product_name: string
          quantity: number
          unit_price_cents: number
          variant_id: string
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cycle_id?: string | null
          id?: string
          order_id: string
          product_name: string
          quantity: number
          unit_price_cents: number
          variant_id: string
          variant_label?: string | null
        }
        Update: {
          created_at?: string
          cycle_id?: string | null
          id?: string
          order_id?: string
          product_name?: string
          quantity?: number
          unit_price_cents?: number
          variant_id?: string
          variant_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_order_items_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "colab_v_kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_order_items_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "kit_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_orders: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          channel: string
          client_id: string | null
          closed_at: string | null
          code: string
          combinado_forma: string | null
          combinado_parcelas: number | null
          combinado_vencimento: string | null
          consultora_party_id: string
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_note: string | null
          customer_party_id: string | null
          customer_phone: string | null
          delivery_status: Database["public"]["Enums"]["sales_delivery_status"]
          id: string
          idempotency_key: string | null
          items_count: number
          offer_valid_until: string | null
          pay_charge_id: string | null
          pay_doc_masked: string | null
          pay_due_date: string | null
          pay_installment_id: string | null
          pay_method: string | null
          pay_paid_at: string | null
          pay_party_id: string | null
          pay_title_id: string | null
          pay_url: string | null
          payment_status: Database["public"]["Enums"]["sales_payment_status"]
          public_token: string
          reserve_expires_at: string | null
          status: Database["public"]["Enums"]["sales_order_status"]
          subtotal_cents: number
          updated_at: string
          pedido_venda_feita: boolean | null
          venda_forma: string | null
        }
        ComputedFields: "pedido_venda_feita" | "venda_forma"
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          channel?: string
          client_id?: string | null
          closed_at?: string | null
          code?: string
          combinado_forma?: string | null
          combinado_parcelas?: number | null
          combinado_vencimento?: string | null
          consultora_party_id: string
          created_at?: string
          customer_email?: string | null
          customer_name: string
          customer_note?: string | null
          customer_party_id?: string | null
          customer_phone?: string | null
          delivery_status?: Database["public"]["Enums"]["sales_delivery_status"]
          id?: string
          idempotency_key?: string | null
          items_count?: number
          offer_valid_until?: string | null
          pay_charge_id?: string | null
          pay_doc_masked?: string | null
          pay_due_date?: string | null
          pay_installment_id?: string | null
          pay_method?: string | null
          pay_paid_at?: string | null
          pay_party_id?: string | null
          pay_title_id?: string | null
          pay_url?: string | null
          payment_status?: Database["public"]["Enums"]["sales_payment_status"]
          public_token?: string
          reserve_expires_at?: string | null
          status?: Database["public"]["Enums"]["sales_order_status"]
          subtotal_cents?: number
          updated_at?: string
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          channel?: string
          client_id?: string | null
          closed_at?: string | null
          code?: string
          combinado_forma?: string | null
          combinado_parcelas?: number | null
          combinado_vencimento?: string | null
          consultora_party_id?: string
          created_at?: string
          customer_email?: string | null
          customer_name?: string
          customer_note?: string | null
          customer_party_id?: string | null
          customer_phone?: string | null
          delivery_status?: Database["public"]["Enums"]["sales_delivery_status"]
          id?: string
          idempotency_key?: string | null
          items_count?: number
          offer_valid_until?: string | null
          pay_charge_id?: string | null
          pay_doc_masked?: string | null
          pay_due_date?: string | null
          pay_installment_id?: string | null
          pay_method?: string | null
          pay_paid_at?: string | null
          pay_party_id?: string | null
          pay_title_id?: string | null
          pay_url?: string | null
          payment_status?: Database["public"]["Enums"]["sales_payment_status"]
          public_token?: string
          reserve_expires_at?: string | null
          status?: Database["public"]["Enums"]["sales_order_status"]
          subtotal_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "consultant_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "sales_orders_customer_party_id_fkey"
            columns: ["customer_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_customer_party_id_fkey"
            columns: ["customer_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_customer_party_id_fkey"
            columns: ["customer_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "sales_orders_pay_installment_id_fkey"
            columns: ["pay_installment_id"]
            isOneToOne: false
            referencedRelation: "fin_installment_saldos"
            referencedColumns: ["installment_id"]
          },
          {
            foreignKeyName: "sales_orders_pay_installment_id_fkey"
            columns: ["pay_installment_id"]
            isOneToOne: false
            referencedRelation: "financial_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_pay_party_id_fkey"
            columns: ["pay_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_pay_party_id_fkey"
            columns: ["pay_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_pay_party_id_fkey"
            columns: ["pay_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "sales_orders_pay_title_id_fkey"
            columns: ["pay_title_id"]
            isOneToOne: false
            referencedRelation: "financial_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      seguranca_limites: {
        Row: {
          chave: string
          contagem: number
          janela: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          contagem?: number
          janela: string
        }
        Update: {
          chave?: string
          contagem?: number
          janela?: string
        }
        Relationships: []
      }
      showcase_batches: {
        Row: {
          action: string
          actor_id: string | null
          affected: number
          created_at: string
          filters: NonNullable<Json>
          id: string
          idempotency_key: string
          note: string | null
          params: NonNullable<Json>
          rejected: number
          rejected_items: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          affected?: number
          created_at?: string
          filters?: NonNullable<Json>
          id?: string
          idempotency_key: string
          note?: string | null
          params?: NonNullable<Json>
          rejected?: number
          rejected_items?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          affected?: number
          created_at?: string
          filters?: NonNullable<Json>
          id?: string
          idempotency_key?: string
          note?: string | null
          params?: NonNullable<Json>
          rejected?: number
          rejected_items?: NonNullable<Json>
        }
        Relationships: []
      }
      showcase_design_versions: {
        Row: {
          created_at: string
          design: NonNullable<Json>
          id: string
          party_id: string
          published_by: string | null
          version_no: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          design: NonNullable<Json>
          id?: string
          party_id: string
          published_by?: string | null
          version_no: number
        }
        Update: {
          created_at?: string
          design?: NonNullable<Json>
          id?: string
          party_id?: string
          published_by?: string | null
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "showcase_design_versions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showcase_design_versions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showcase_design_versions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      showcase_illustrations: {
        Row: {
          created_at: string
          created_by: string | null
          party_id: string
          prompt: string | null
          storage_path: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          party_id: string
          prompt?: string | null
          storage_path: string
          variant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          party_id?: string
          prompt?: string | null
          storage_path?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showcase_illustrations_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showcase_illustrations_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showcase_illustrations_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "showcase_illustrations_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      showcase_slug_history: {
        Row: {
          created_at: string
          party_id: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          party_id: string
          slug: string
        }
        Update: {
          created_at?: string
          party_id?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "showcase_slug_history_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showcase_slug_history_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showcase_slug_history_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      showcase_views: {
        Row: {
          created_at: string
          created_by: string | null
          filters: NonNullable<Json>
          id: string
          is_shared: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          id?: string
          is_shared?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          id?: string
          is_shared?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          is_public?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          is_public?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      stock_balances: {
        Row: {
          created_at: string
          id: string
          location_id: string
          quantity: number
          reserved: number
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_id: string
          quantity?: number
          reserved?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string
          quantity?: number
          reserved?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_balances_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_balances_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          balance_after: number | null
          balance_from_after: number | null
          balance_from_before: number | null
          balance_to_after: number | null
          balance_to_before: number | null
          created_at: string
          created_by: string | null
          from_location_id: string | null
          id: string
          idempotency_key: string | null
          kind: Database["public"]["Enums"]["stock_move_kind"]
          note: string | null
          quantity: number
          reason_code: string | null
          reference: string | null
          reservation_id: string | null
          to_location_id: string | null
          unit_cost_cents: number | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          balance_after?: number | null
          balance_from_after?: number | null
          balance_from_before?: number | null
          balance_to_after?: number | null
          balance_to_before?: number | null
          created_at?: string
          created_by?: string | null
          from_location_id?: string | null
          id?: string
          idempotency_key?: string | null
          kind: Database["public"]["Enums"]["stock_move_kind"]
          note?: string | null
          quantity: number
          reason_code?: string | null
          reference?: string | null
          reservation_id?: string | null
          to_location_id?: string | null
          unit_cost_cents?: number | null
          variant_id: string
        }
        Update: {
          balance_after?: number | null
          balance_from_after?: number | null
          balance_from_before?: number | null
          balance_to_after?: number | null
          balance_to_before?: number | null
          created_at?: string
          created_by?: string | null
          from_location_id?: string | null
          id?: string
          idempotency_key?: string | null
          kind?: Database["public"]["Enums"]["stock_move_kind"]
          note?: string | null
          quantity?: number
          reason_code?: string | null
          reference?: string | null
          reservation_id?: string | null
          to_location_id?: string | null
          unit_cost_cents?: number | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "stock_reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_reasons: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["stock_move_kind"]
          label: string
          requires_adjust: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind: Database["public"]["Enums"]["stock_move_kind"]
          label: string
          requires_adjust?: boolean
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["stock_move_kind"]
          label?: string
          requires_adjust?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      stock_reservations: {
        Row: {
          cancel_reason: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          external_reference: string | null
          id: string
          idempotency_key: string | null
          location_id: string
          metadata: NonNullable<Json>
          movement_id: string | null
          note: string | null
          origin: string
          party_id: string | null
          protocol: string
          quantity: number
          released_at: string | null
          released_by: string | null
          status: Database["public"]["Enums"]["stock_reservation_status"]
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          expires_at: string
          external_reference?: string | null
          id?: string
          idempotency_key?: string | null
          location_id: string
          metadata?: NonNullable<Json>
          movement_id?: string | null
          note?: string | null
          origin?: string
          party_id?: string | null
          protocol: string
          quantity: number
          released_at?: string | null
          released_by?: string | null
          status?: Database["public"]["Enums"]["stock_reservation_status"]
          variant_id: string
        }
        Update: {
          cancel_reason?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          external_reference?: string | null
          id?: string
          idempotency_key?: string | null
          location_id?: string
          metadata?: NonNullable<Json>
          movement_id?: string | null
          note?: string | null
          origin?: string
          party_id?: string | null
          protocol?: string
          quantity?: number
          released_at?: string | null
          released_by?: string | null
          status?: Database["public"]["Enums"]["stock_reservation_status"]
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_reservations_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "stock_reservations_released_by_fkey"
            columns: ["released_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          busca_txt: string | null
          city: string | null
          contact_name: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          party_id: string | null
          phone: string | null
          tax_id: string | null
          trade_name: string | null
          uf: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          busca_txt?: never
          city?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          party_id?: string | null
          phone?: string | null
          tax_id?: string | null
          trade_name?: string | null
          uf?: string | null
          updated_at?: string
        }
        Update: {
          busca_txt?: never
          city?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          party_id?: string | null
          phone?: string | null
          tax_id?: string | null
          trade_name?: string | null
          uf?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "suppliers_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "suppliers_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      taxonomy_slug_history: {
        Row: {
          changed_by: string | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          new_slug: string
          old_slug: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          new_slug: string
          old_slug: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          new_slug?: string
          old_slug?: string
        }
        Relationships: []
      }
      uf_centroides: {
        Row: {
          latitude: number
          longitude: number
          nome: string
          uf: string
        }
        ComputedFields: never
        Insert: {
          latitude: number
          longitude: number
          nome: string
          uf: string
        }
        Update: {
          latitude?: number
          longitude?: number
          nome?: string
          uf?: string
        }
        Relationships: []
      }
      user_capabilities: {
        Row: {
          capability: string
          created_at: string
          granted_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          capability: string
          created_at?: string
          granted_by?: string | null
          user_id: string
        }
        Update: {
          capability?: string
          created_at?: string
          granted_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_capabilities_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_capabilities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_financial_access: {
        Row: {
          enabled: boolean
          granted_by: string | null
          reason: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          granted_by?: string | null
          reason: string
          updated_at?: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          granted_by?: string | null
          reason?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_financial_access_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_financial_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      variant_costs: {
        Row: {
          components_total_cents: number | null
          cost_cents: number
          created_at: string
          created_by: string | null
          currency: string
          effective_from: string
          finished_piece_cost_cents: number | null
          id: string
          justification: string | null
          note: string | null
          plating_material_cost_cents: number | null
          plating_supplier_id: string | null
          raw_piece_cost_cents: number | null
          raw_supplier_id: string | null
          supplier_id: string | null
          updated_at: string
          variant_id: string
          varnish_cost_cents: number | null
          varnish_name: string | null
        }
        ComputedFields: never
        Insert: {
          components_total_cents?: number | null
          cost_cents: number
          created_at?: string
          created_by?: string | null
          currency?: string
          effective_from?: string
          finished_piece_cost_cents?: number | null
          id?: string
          justification?: string | null
          note?: string | null
          plating_material_cost_cents?: number | null
          plating_supplier_id?: string | null
          raw_piece_cost_cents?: number | null
          raw_supplier_id?: string | null
          supplier_id?: string | null
          updated_at?: string
          variant_id: string
          varnish_cost_cents?: number | null
          varnish_name?: string | null
        }
        Update: {
          components_total_cents?: number | null
          cost_cents?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          effective_from?: string
          finished_piece_cost_cents?: number | null
          id?: string
          justification?: string | null
          note?: string | null
          plating_material_cost_cents?: number | null
          plating_supplier_id?: string | null
          raw_piece_cost_cents?: number | null
          raw_supplier_id?: string | null
          supplier_id?: string | null
          updated_at?: string
          variant_id?: string
          varnish_cost_cents?: number | null
          varnish_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "variant_costs_plating_supplier_id_fkey"
            columns: ["plating_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "variant_costs_raw_supplier_id_fkey"
            columns: ["raw_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "variant_costs_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "variant_costs_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      variant_price_points: {
        Row: {
          amount_cents: number
          created_at: string
          created_by: string | null
          id: string
          kind: string
          note: string | null
          policy_id: string | null
          source: string
          updated_at: string
          valid_from: string
          valid_to: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          note?: string | null
          policy_id?: string | null
          source?: string
          updated_at?: string
          valid_from?: string
          valid_to?: string | null
          variant_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          note?: string | null
          policy_id?: string | null
          source?: string
          updated_at?: string
          valid_from?: string
          valid_to?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "variant_price_points_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "pricing_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "variant_price_points_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      vendedora_profiles: {
        Row: {
          admitida_em: string | null
          bank_info: string | null
          comissao_padrao_pct: number | null
          contato_emergencia_fone: string | null
          contato_emergencia_nome: string | null
          created_at: string
          meta_mensal_cents: number | null
          observacoes: string | null
          party_id: string
          pix_holder: string | null
          pix_key: string | null
          pix_key_type: string | null
          situacao: string
          tamanho_uniforme: string | null
          unidade_base_id: string | null
          updated_at: string
          vinculo: string | null
        }
        ComputedFields: never
        Insert: {
          admitida_em?: string | null
          bank_info?: string | null
          comissao_padrao_pct?: number | null
          contato_emergencia_fone?: string | null
          contato_emergencia_nome?: string | null
          created_at?: string
          meta_mensal_cents?: number | null
          observacoes?: string | null
          party_id: string
          pix_holder?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          situacao?: string
          tamanho_uniforme?: string | null
          unidade_base_id?: string | null
          updated_at?: string
          vinculo?: string | null
        }
        Update: {
          admitida_em?: string | null
          bank_info?: string | null
          comissao_padrao_pct?: number | null
          contato_emergencia_fone?: string | null
          contato_emergencia_nome?: string | null
          created_at?: string
          meta_mensal_cents?: number | null
          observacoes?: string | null
          party_id?: string
          pix_holder?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          situacao?: string
          tamanho_uniforme?: string | null
          unidade_base_id?: string | null
          updated_at?: string
          vinculo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendedora_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendedora_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendedora_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "vendedora_profiles_unidade_base_id_fkey"
            columns: ["unidade_base_id"]
            isOneToOne: false
            referencedRelation: "pdv_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      vitrine_fotos_proprias: {
        Row: {
          atualizado_em: string
          criado_em: string
          party_id: string
          path: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          party_id: string
          path: string
          variant_id: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          party_id?: string
          path?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vitrine_fotos_proprias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vitrine_fotos_proprias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vitrine_fotos_proprias_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "vitrine_fotos_proprias_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      vitrine_visitas_dia: {
        Row: {
          dia: string
          party_id: string
          visitas: number
        }
        ComputedFields: never
        Insert: {
          dia: string
          party_id: string
          visitas?: number
        }
        Update: {
          dia?: string
          party_id?: string
          visitas?: number
        }
        Relationships: []
      }
    }
    Views: {
      colab_v_cob_pracas: {
        Row: {
          ativo: boolean | null
          codigo: number | null
          created_at: string | null
          id: string | null
          nome: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          codigo?: number | null
          created_at?: string | null
          id?: string | null
          nome?: string | null
        }
        Update: {
          ativo?: boolean | null
          codigo?: number | null
          created_at?: string | null
          id?: string | null
          nome?: string | null
        }
        Relationships: []
      }
      colab_v_consultant_profiles: {
        Row: {
          audience: string | null
          availability: string | null
          bank_info: string | null
          block_reason: string | null
          created_at: string | null
          credit_limit_cents: number | null
          cycle: string | null
          experience: string | null
          financial_status: string | null
          goal_cents: number | null
          joined_at: string | null
          level: string | null
          origin: string | null
          party_id: string | null
          pix_holder: string | null
          pix_holder_doc: string | null
          pix_key: string | null
          pix_key_type: string | null
          praca_id: string | null
          referral_code: string | null
          region: string | null
          representative_party_id: string | null
          restricted_notes: string | null
          sale_profile: string | null
          sponsor_origin: string | null
          sponsor_party_id: string | null
          sponsor_set_at: string | null
          updated_at: string | null
          wallet: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string | null
          availability?: string | null
          bank_info?: string | null
          block_reason?: string | null
          created_at?: string | null
          credit_limit_cents?: number | null
          cycle?: string | null
          experience?: string | null
          financial_status?: string | null
          goal_cents?: number | null
          joined_at?: string | null
          level?: string | null
          origin?: string | null
          party_id?: string | null
          pix_holder?: string | null
          pix_holder_doc?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          praca_id?: string | null
          referral_code?: string | null
          region?: string | null
          representative_party_id?: string | null
          restricted_notes?: string | null
          sale_profile?: string | null
          sponsor_origin?: string | null
          sponsor_party_id?: string | null
          sponsor_set_at?: string | null
          updated_at?: string | null
          wallet?: string | null
        }
        Update: {
          audience?: string | null
          availability?: string | null
          bank_info?: string | null
          block_reason?: string | null
          created_at?: string | null
          credit_limit_cents?: number | null
          cycle?: string | null
          experience?: string | null
          financial_status?: string | null
          goal_cents?: number | null
          joined_at?: string | null
          level?: string | null
          origin?: string | null
          party_id?: string | null
          pix_holder?: string | null
          pix_holder_doc?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          praca_id?: string | null
          referral_code?: string | null
          region?: string | null
          representative_party_id?: string | null
          restricted_notes?: string | null
          sale_profile?: string | null
          sponsor_origin?: string | null
          sponsor_party_id?: string | null
          sponsor_set_at?: string | null
          updated_at?: string | null
          wallet?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consultant_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: true
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "consultant_profiles_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "consultant_profiles_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_sponsor_party_id_fkey"
            columns: ["sponsor_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_v_contact_points: {
        Row: {
          created_at: string | null
          id: string | null
          is_primary: boolean | null
          kind: Database["public"]["Enums"]["contact_kind"] | null
          label: string | null
          party_id: string | null
          updated_at: string | null
          value: string | null
          value_norm: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string | null
          is_primary?: boolean | null
          kind?: Database["public"]["Enums"]["contact_kind"] | null
          label?: string | null
          party_id?: string | null
          updated_at?: string | null
          value?: string | null
          value_norm?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string | null
          is_primary?: boolean | null
          kind?: Database["public"]["Enums"]["contact_kind"] | null
          label?: string | null
          party_id?: string | null
          updated_at?: string | null
          value?: string | null
          value_norm?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contact_points_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_points_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_points_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_v_kit_cycles: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          closed_at: string | null
          consultora_location_id: string | null
          consultora_party_id: string | null
          created_at: string | null
          created_by: string | null
          current_location_id: string | null
          custodian_party_id: string | null
          cycle_no: number | null
          due_at: string | null
          id: string | null
          kit_id: string | null
          notes: string | null
          origin_location_id: string | null
          quantity_total: number | null
          received_at: string | null
          reference_total_cents: number | null
          remessa_id: string | null
          representante_party_id: string | null
          settlement_started_at: string | null
          shipped_at: string | null
          status: Database["public"]["Enums"]["kit_status"] | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          closed_at?: string | null
          consultora_location_id?: string | null
          consultora_party_id?: string | null
          created_at?: string | null
          created_by?: string | null
          current_location_id?: string | null
          custodian_party_id?: string | null
          cycle_no?: number | null
          due_at?: string | null
          id?: string | null
          kit_id?: string | null
          notes?: string | null
          origin_location_id?: string | null
          quantity_total?: number | null
          received_at?: string | null
          reference_total_cents?: number | null
          remessa_id?: string | null
          representante_party_id?: string | null
          settlement_started_at?: string | null
          shipped_at?: string | null
          status?: Database["public"]["Enums"]["kit_status"] | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          closed_at?: string | null
          consultora_location_id?: string | null
          consultora_party_id?: string | null
          created_at?: string | null
          created_by?: string | null
          current_location_id?: string | null
          custodian_party_id?: string | null
          cycle_no?: number | null
          due_at?: string | null
          id?: string | null
          kit_id?: string | null
          notes?: string | null
          origin_location_id?: string | null
          quantity_total?: number | null
          received_at?: string | null
          reference_total_cents?: number | null
          remessa_id?: string | null
          representante_party_id?: string | null
          settlement_started_at?: string | null
          shipped_at?: string | null
          status?: Database["public"]["Enums"]["kit_status"] | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kit_cycles_consultora_location_id_fkey"
            columns: ["consultora_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_consultora_party_id_fkey"
            columns: ["consultora_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_cycles_current_location_id_fkey"
            columns: ["current_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_custodian_party_id_fkey"
            columns: ["custodian_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "kit_cycles_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_origin_location_id_fkey"
            columns: ["origin_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "colab_v_remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_remessa_id_fkey"
            columns: ["remessa_id"]
            isOneToOne: false
            referencedRelation: "remessas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_cycles_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_v_legado_acertos_consultora: {
        Row: {
          atualizado_em: string | null
          boleto_cents: number | null
          cartao_cents: number | null
          cheque_cents: number | null
          codcli: number | null
          data: string | null
          dinheiro_cents: number | null
          fonte: string | null
          prazo_cents: number | null
          remessa: number | null
          tipo: string | null
          valor_cents: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          boleto_cents?: number | null
          cartao_cents?: number | null
          cheque_cents?: number | null
          codcli?: number | null
          data?: string | null
          dinheiro_cents?: number | null
          fonte?: string | null
          prazo_cents?: number | null
          remessa?: number | null
          tipo?: string | null
          valor_cents?: number | null
        }
        Update: {
          atualizado_em?: string | null
          boleto_cents?: number | null
          cartao_cents?: number | null
          cheque_cents?: number | null
          codcli?: number | null
          data?: string | null
          dinheiro_cents?: number | null
          fonte?: string | null
          prazo_cents?: number | null
          remessa?: number | null
          tipo?: string | null
          valor_cents?: number | null
        }
        Relationships: []
      }
      colab_v_legado_acertos_praca: {
        Row: {
          boleto_cents: number | null
          cartao_cents: number | null
          cheque_cents: number | null
          codigo: number | null
          comissao_pct: number | null
          consultoras_fiado: number | null
          consultoras_venda: number | null
          data: string | null
          deposito_cents: number | null
          dinheiro_cents: number | null
          encerrado_em: string | null
          praca: number | null
          representante: number | null
          status: string | null
          total_desconto_cents: number | null
          total_fiado_cents: number | null
          total_remessa_cents: number | null
          total_venda_cents: number | null
        }
        ComputedFields: never
        Insert: {
          boleto_cents?: number | null
          cartao_cents?: number | null
          cheque_cents?: number | null
          codigo?: number | null
          comissao_pct?: number | null
          consultoras_fiado?: number | null
          consultoras_venda?: number | null
          data?: string | null
          deposito_cents?: number | null
          dinheiro_cents?: number | null
          encerrado_em?: string | null
          praca?: number | null
          representante?: number | null
          status?: string | null
          total_desconto_cents?: number | null
          total_fiado_cents?: number | null
          total_remessa_cents?: number | null
          total_venda_cents?: number | null
        }
        Update: {
          boleto_cents?: number | null
          cartao_cents?: number | null
          cheque_cents?: number | null
          codigo?: number | null
          comissao_pct?: number | null
          consultoras_fiado?: number | null
          consultoras_venda?: number | null
          data?: string | null
          deposito_cents?: number | null
          dinheiro_cents?: number | null
          encerrado_em?: string | null
          praca?: number | null
          representante?: number | null
          status?: string | null
          total_desconto_cents?: number | null
          total_fiado_cents?: number | null
          total_remessa_cents?: number | null
          total_venda_cents?: number | null
        }
        Relationships: []
      }
      colab_v_legado_consultoras: {
        Row: {
          apelido: string | null
          asaas_id: string | null
          ativo: boolean | null
          atualizado_em: string | null
          bairro: string | null
          cadastro_em: string | null
          celular: string | null
          cep: string | null
          cidade: string | null
          codcli: number | null
          complemento: string | null
          cpf: string | null
          email: string | null
          ibge: string | null
          interna: boolean | null
          limite_venda: number | null
          motivo_inativacao: string | null
          nascimento: string | null
          nome: string | null
          numero: string | null
          party_id: string | null
          praca: number | null
          representante: number | null
          rua: string | null
          sexo: string | null
          telefone: string | null
          uf: string | null
          vinculado_em: string | null
          vinculo: string | null
        }
        ComputedFields: never
        Insert: {
          apelido?: string | null
          asaas_id?: string | null
          ativo?: boolean | null
          atualizado_em?: string | null
          bairro?: string | null
          cadastro_em?: string | null
          celular?: string | null
          cep?: string | null
          cidade?: string | null
          codcli?: number | null
          complemento?: string | null
          cpf?: string | null
          email?: string | null
          ibge?: string | null
          interna?: boolean | null
          limite_venda?: number | null
          motivo_inativacao?: string | null
          nascimento?: string | null
          nome?: string | null
          numero?: string | null
          party_id?: string | null
          praca?: number | null
          representante?: number | null
          rua?: string | null
          sexo?: string | null
          telefone?: string | null
          uf?: string | null
          vinculado_em?: string | null
          vinculo?: string | null
        }
        Update: {
          apelido?: string | null
          asaas_id?: string | null
          ativo?: boolean | null
          atualizado_em?: string | null
          bairro?: string | null
          cadastro_em?: string | null
          celular?: string | null
          cep?: string | null
          cidade?: string | null
          codcli?: number | null
          complemento?: string | null
          cpf?: string | null
          email?: string | null
          ibge?: string | null
          interna?: boolean | null
          limite_venda?: number | null
          motivo_inativacao?: string | null
          nascimento?: string | null
          nome?: string | null
          numero?: string | null
          party_id?: string | null
          praca?: number | null
          representante?: number | null
          rua?: string | null
          sexo?: string | null
          telefone?: string | null
          uf?: string | null
          vinculado_em?: string | null
          vinculo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legado_consultoras_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_consultoras_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_consultoras_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_v_legado_maleta_categorias: {
        Row: {
          categoria: string | null
          codcli: number | null
          kit: number | null
          pecas_devolvidas: number | null
          pecas_enviadas: number | null
          remessa: number | null
          valor_devolvido_cents: number | null
          valor_enviado_cents: number | null
        }
        ComputedFields: never
        Insert: {
          categoria?: string | null
          codcli?: number | null
          kit?: number | null
          pecas_devolvidas?: number | null
          pecas_enviadas?: number | null
          remessa?: number | null
          valor_devolvido_cents?: number | null
          valor_enviado_cents?: number | null
        }
        Update: {
          categoria?: string | null
          codcli?: number | null
          kit?: number | null
          pecas_devolvidas?: number | null
          pecas_enviadas?: number | null
          remessa?: number | null
          valor_devolvido_cents?: number | null
          valor_enviado_cents?: number | null
        }
        Relationships: []
      }
      colab_v_legado_maleta_status: {
        Row: {
          atualizado_em: string | null
          codcli: number | null
          data: string | null
          remessa: number | null
          status: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          codcli?: number | null
          data?: string | null
          remessa?: number | null
          status?: number | null
        }
        Update: {
          atualizado_em?: string | null
          codcli?: number | null
          data?: string | null
          remessa?: number | null
          status?: number | null
        }
        Relationships: []
      }
      colab_v_legado_maleta_vendidos: {
        Row: {
          codcli: number | null
          kit: number | null
          produto: number | null
          quantidade: number | null
          remessa: number | null
          tamanho: string | null
          valor_unitario_cents: number | null
        }
        ComputedFields: never
        Insert: {
          codcli?: number | null
          kit?: number | null
          produto?: number | null
          quantidade?: number | null
          remessa?: number | null
          tamanho?: string | null
          valor_unitario_cents?: number | null
        }
        Update: {
          codcli?: number | null
          kit?: number | null
          produto?: number | null
          quantidade?: number | null
          remessa?: number | null
          tamanho?: string | null
          valor_unitario_cents?: number | null
        }
        Relationships: []
      }
      colab_v_legado_maletas: {
        Row: {
          acerto_divergente: boolean | null
          atualizado_em: string | null
          codcli: number | null
          emissao: string | null
          fechamento: string | null
          fechamento_smalldata: string | null
          kit: number | null
          nf_devolucao: string | null
          nf_perda: string | null
          nf_remessa: string | null
          nf_venda: string | null
          pecas_defeito: number | null
          pecas_devolvidas: number | null
          pecas_enviadas: number | null
          pecas_vendidas: number | null
          remessa: number | null
          sem_cobranca: boolean | null
          tipo: string | null
          valor_acerto_cents: number | null
          valor_devolvido_cents: number | null
          valor_enviado_cents: number | null
          valor_venda_cents: number | null
          valor_vendido_cents: number | null
        }
        ComputedFields: never
        Insert: {
          acerto_divergente?: boolean | null
          atualizado_em?: string | null
          codcli?: number | null
          emissao?: string | null
          fechamento?: string | null
          fechamento_smalldata?: string | null
          kit?: number | null
          nf_devolucao?: string | null
          nf_perda?: string | null
          nf_remessa?: string | null
          nf_venda?: string | null
          pecas_defeito?: number | null
          pecas_devolvidas?: number | null
          pecas_enviadas?: number | null
          pecas_vendidas?: number | null
          remessa?: number | null
          sem_cobranca?: boolean | null
          tipo?: string | null
          valor_acerto_cents?: number | null
          valor_devolvido_cents?: number | null
          valor_enviado_cents?: number | null
          valor_venda_cents?: number | null
          valor_vendido_cents?: number | null
        }
        Update: {
          acerto_divergente?: boolean | null
          atualizado_em?: string | null
          codcli?: number | null
          emissao?: string | null
          fechamento?: string | null
          fechamento_smalldata?: string | null
          kit?: number | null
          nf_devolucao?: string | null
          nf_perda?: string | null
          nf_remessa?: string | null
          nf_venda?: string | null
          pecas_defeito?: number | null
          pecas_devolvidas?: number | null
          pecas_enviadas?: number | null
          pecas_vendidas?: number | null
          remessa?: number | null
          sem_cobranca?: boolean | null
          tipo?: string | null
          valor_acerto_cents?: number | null
          valor_devolvido_cents?: number | null
          valor_enviado_cents?: number | null
          valor_venda_cents?: number | null
          valor_vendido_cents?: number | null
        }
        Relationships: []
      }
      colab_v_legado_notas: {
        Row: {
          cfop: string | null
          chave: string | null
          codcli: number | null
          emitida_em: string | null
          kit: number | null
          natureza: string | null
          nf_id: number | null
          numero: number | null
          operacao: string | null
          pecas: number | null
          remessa: number | null
          serie: number | null
          situacao: string | null
          tipo: string | null
          valor_cents: number | null
        }
        ComputedFields: never
        Insert: {
          cfop?: string | null
          chave?: string | null
          codcli?: number | null
          emitida_em?: string | null
          kit?: number | null
          natureza?: string | null
          nf_id?: number | null
          numero?: number | null
          operacao?: string | null
          pecas?: number | null
          remessa?: number | null
          serie?: number | null
          situacao?: string | null
          tipo?: string | null
          valor_cents?: number | null
        }
        Update: {
          cfop?: string | null
          chave?: string | null
          codcli?: number | null
          emitida_em?: string | null
          kit?: number | null
          natureza?: string | null
          nf_id?: number | null
          numero?: number | null
          operacao?: string | null
          pecas?: number | null
          remessa?: number | null
          serie?: number | null
          situacao?: string | null
          tipo?: string | null
          valor_cents?: number | null
        }
        Relationships: []
      }
      colab_v_legado_pracas: {
        Row: {
          atualizado_em: string | null
          cidades: string | null
          codigo: number | null
          dias: number | null
          nome: string | null
          praca_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          cidades?: string | null
          codigo?: number | null
          dias?: number | null
          nome?: string | null
          praca_id?: string | null
        }
        Update: {
          atualizado_em?: string | null
          cidades?: string | null
          codigo?: number | null
          dias?: number | null
          nome?: string | null
          praca_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legado_pracas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_pracas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
        ]
      }
      colab_v_legado_remessas: {
        Row: {
          atualizado_em: string | null
          emissao: string | null
          numero: number | null
          praca: number | null
          representante: number | null
          status: string | null
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          emissao?: string | null
          numero?: number | null
          praca?: number | null
          representante?: number | null
          status?: string | null
          vencimento?: string | null
        }
        Update: {
          atualizado_em?: string | null
          emissao?: string | null
          numero?: number | null
          praca?: number | null
          representante?: number | null
          status?: string | null
          vencimento?: string | null
        }
        Relationships: []
      }
      colab_v_legado_representantes: {
        Row: {
          ativo: boolean | null
          atualizado_em: string | null
          codigo: number | null
          comissao_pct: number | null
          cpf: string | null
          nome: string | null
          party_id: string | null
          pracas: number[] | null
          vinculo: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          atualizado_em?: string | null
          codigo?: number | null
          comissao_pct?: number | null
          cpf?: string | null
          nome?: string | null
          party_id?: string | null
          pracas?: number[] | null
          vinculo?: string | null
        }
        Update: {
          ativo?: boolean | null
          atualizado_em?: string | null
          codigo?: number | null
          comissao_pct?: number | null
          cpf?: string | null
          nome?: string | null
          party_id?: string | null
          pracas?: number[] | null
          vinculo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legado_representantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_representantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legado_representantes_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_v_parties: {
        Row: {
          avatar_url: string | null
          birth_date: string | null
          code: string | null
          created_at: string | null
          created_by: string | null
          display_name: string | null
          doc: string | null
          doc_canon: string | null
          doc_checked_at: string | null
          doc_digits: string | null
          doc_masked: string | null
          doc_source: string | null
          doc_verified_at: string | null
          id: string | null
          is_active: boolean | null
          kind: Database["public"]["Enums"]["party_kind"] | null
          legal_name: string | null
          marital_status: string | null
          notes: string | null
          profession: string | null
          rg: string | null
          rg_issuer: string | null
          social_name: string | null
          status: Database["public"]["Enums"]["party_status"] | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          birth_date?: string | null
          code?: string | null
          created_at?: string | null
          created_by?: string | null
          display_name?: string | null
          doc?: string | null
          doc_canon?: string | null
          doc_checked_at?: string | null
          doc_digits?: string | null
          doc_masked?: string | null
          doc_source?: string | null
          doc_verified_at?: string | null
          id?: string | null
          is_active?: boolean | null
          kind?: Database["public"]["Enums"]["party_kind"] | null
          legal_name?: string | null
          marital_status?: string | null
          notes?: string | null
          profession?: string | null
          rg?: string | null
          rg_issuer?: string | null
          social_name?: string | null
          status?: Database["public"]["Enums"]["party_status"] | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          avatar_url?: string | null
          birth_date?: string | null
          code?: string | null
          created_at?: string | null
          created_by?: string | null
          display_name?: string | null
          doc?: string | null
          doc_canon?: string | null
          doc_checked_at?: string | null
          doc_digits?: string | null
          doc_masked?: string | null
          doc_source?: string | null
          doc_verified_at?: string | null
          id?: string | null
          is_active?: boolean | null
          kind?: Database["public"]["Enums"]["party_kind"] | null
          legal_name?: string | null
          marital_status?: string | null
          notes?: string | null
          profession?: string | null
          rg?: string | null
          rg_issuer?: string | null
          social_name?: string | null
          status?: Database["public"]["Enums"]["party_status"] | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      colab_v_party_addresses: {
        Row: {
          address_source: string | null
          city: string | null
          complement: string | null
          country: string | null
          created_at: string | null
          ddd: string | null
          district: string | null
          geo_attempted_at: string | null
          geo_error: string | null
          geo_hash: string | null
          geo_located_at: string | null
          geo_normalizer_version: string | null
          geo_precision: string | null
          geo_source: string | null
          geo_status: string | null
          ibge_city_code: string | null
          id: string | null
          is_primary: boolean | null
          label: string | null
          latitude: number | null
          longitude: number | null
          no_number: boolean | null
          party_id: string | null
          postal_code: string | null
          reference: string | null
          street: string | null
          street_number: string | null
          uf: string | null
          updated_at: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          address_source?: string | null
          city?: string | null
          complement?: string | null
          country?: string | null
          created_at?: string | null
          ddd?: string | null
          district?: string | null
          geo_attempted_at?: string | null
          geo_error?: string | null
          geo_hash?: string | null
          geo_located_at?: string | null
          geo_normalizer_version?: string | null
          geo_precision?: string | null
          geo_source?: string | null
          geo_status?: string | null
          ibge_city_code?: string | null
          id?: string | null
          is_primary?: boolean | null
          label?: string | null
          latitude?: number | null
          longitude?: number | null
          no_number?: boolean | null
          party_id?: string | null
          postal_code?: string | null
          reference?: string | null
          street?: string | null
          street_number?: string | null
          uf?: string | null
          updated_at?: string | null
          verified_at?: string | null
        }
        Update: {
          address_source?: string | null
          city?: string | null
          complement?: string | null
          country?: string | null
          created_at?: string | null
          ddd?: string | null
          district?: string | null
          geo_attempted_at?: string | null
          geo_error?: string | null
          geo_hash?: string | null
          geo_located_at?: string | null
          geo_normalizer_version?: string | null
          geo_precision?: string | null
          geo_source?: string | null
          geo_status?: string | null
          ibge_city_code?: string | null
          id?: string | null
          is_primary?: boolean | null
          label?: string | null
          latitude?: number | null
          longitude?: number | null
          no_number?: boolean | null
          party_id?: string | null
          postal_code?: string | null
          reference?: string | null
          street?: string | null
          street_number?: string | null
          uf?: string | null
          updated_at?: string | null
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "party_addresses_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_addresses_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_addresses_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_v_party_links: {
        Row: {
          created_at: string | null
          entity_id: string | null
          entity_type: string | null
          id: string | null
          party_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string | null
          party_id?: string | null
        }
        Update: {
          created_at?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string | null
          party_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "party_links_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_links_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_links_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_v_party_roles: {
        Row: {
          created_at: string | null
          created_by: string | null
          ended_at: string | null
          id: string | null
          notes: string | null
          party_id: string | null
          role: Database["public"]["Enums"]["party_role_kind"] | null
          started_at: string | null
          status: Database["public"]["Enums"]["party_status"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          ended_at?: string | null
          id?: string | null
          notes?: string | null
          party_id?: string | null
          role?: Database["public"]["Enums"]["party_role_kind"] | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["party_status"] | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          ended_at?: string | null
          id?: string | null
          notes?: string | null
          party_id?: string | null
          role?: Database["public"]["Enums"]["party_role_kind"] | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["party_status"] | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "party_roles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_roles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_roles_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      colab_v_remessas: {
        Row: {
          created_at: string | null
          created_by: string | null
          data_acerto: string | null
          data_emissao: string | null
          id: string | null
          numero: number | null
          observacoes: string | null
          origin_location_id: string | null
          praca_id: string | null
          representante_party_id: string | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          data_acerto?: string | null
          data_emissao?: string | null
          id?: string | null
          numero?: number | null
          observacoes?: string | null
          origin_location_id?: string | null
          praca_id?: string | null
          representante_party_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          data_acerto?: string | null
          data_emissao?: string | null
          id?: string | null
          numero?: number | null
          observacoes?: string | null
          origin_location_id?: string | null
          praca_id?: string | null
          representante_party_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "remessas_origin_location_id_fkey"
            columns: ["origin_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_praca_id_fkey"
            columns: ["praca_id"]
            isOneToOne: false
            referencedRelation: "colab_v_cob_pracas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remessas_representante_party_id_fkey"
            columns: ["representante_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
      fin_installment_saldos: {
        Row: {
          installment_id: string | null
          saldo_cents: number | null
        }
        ComputedFields: never
        Insert: {
          installment_id?: string | null
          saldo_cents?: never
        }
        Update: {
          installment_id?: string | null
          saldo_cents?: never
        }
        Relationships: []
      }
      v_network_consultants: {
        Row: {
          city: string | null
          code: string | null
          created_at: string | null
          display_name: string | null
          endereco_completo: boolean | null
          geo_precision: string | null
          geo_status: string | null
          ibge_city_code: string | null
          latitude: number | null
          level: string | null
          longitude: number | null
          party_id: string | null
          region: string | null
          representative_party_id: string | null
          status: Database["public"]["Enums"]["party_status"] | null
          tem_endereco: boolean | null
          uf: string | null
          wallet: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "colab_v_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultant_profiles_representative_party_id_fkey"
            columns: ["representative_party_id"]
            isOneToOne: false
            referencedRelation: "v_network_consultants"
            referencedColumns: ["party_id"]
          },
        ]
      }
    }
    Functions: {
      access_colab_da_carteira: {
        Args: { _party: string; _uid: string }
        Returns: boolean
      }
      access_financial_full_set: {
        Args: {
          _actor: string
          _enabled: boolean
          _reason: string
          _user: string
        }
        Returns: undefined
      }
      access_invite_accept: { Args: { _token_hash: string }; Returns: Json }
      access_invite_conta: { Args: { _token_hash: string }; Returns: Json }
      access_invite_create: {
        Args: {
          _email: string
          _party: string
          _roles: Database["public"]["Enums"]["app_role"][]
          _token_hash: string
        }
        Returns: Json
      }
      access_invite_envio: {
        Args: { _erro: string; _id: string; _ok: boolean }
        Returns: undefined
      }
      access_invite_preview: { Args: { _token_hash: string }; Returns: Json }
      access_invite_resend: {
        Args: { _id: string; _token_hash: string }
        Returns: Json
      }
      access_invite_revoke: { Args: { _id: string }; Returns: undefined }
      access_mfa_exigir: { Args: { _ligar: boolean }; Returns: Json }
      access_mfa_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      access_mfa_situacao: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          tem_autenticador: boolean
          user_id: string
        }[]
      }
      access_pode_conceder: {
        Args: { _role: Database["public"]["Enums"]["app_role"]; _uid: string }
        Returns: boolean
      }
      access_pode_ver_convites: { Args: { _uid: string }; Returns: boolean }
      access_rep_da_carteira: {
        Args: { _party: string; _uid: string }
        Returns: boolean
      }
      access_roles_replace_admin: {
        Args: {
          _actor_id: string
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      access_segundo_fator_sessao_ok: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      acerto_ajuste_conciliar: {
        Args: { _aplicar?: boolean; _order: string }
        Returns: Json
      }
      acerto_ajustes_reprocessar: {
        Args: { _aplicar?: boolean }
        Returns: Json
      }
      acerto_asaas_preparar: {
        Args: { _actor: string; _payload: Json; _user: string }
        Returns: Json
      }
      acerto_boletos_calc: { Args: { _cycle: string }; Returns: Json }
      acerto_boletos_ler: { Args: { _cycle: string }; Returns: Json }
      acerto_cartao_cancelar: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      acerto_cartao_registrar: {
        Args: {
          _chave: string
          _installment: string
          _parcelas: number
          _payload?: Json
          _valor_cents: number
        }
        Returns: Json
      }
      acerto_cartao_reservado: { Args: { _inst: string }; Returns: number }
      acerto_cheque_registrar: {
        Args: { _installment: string; _payload: Json }
        Returns: string
      }
      acerto_codigo_fora: {
        Args: { _code: string; _cycle: string }
        Returns: Json
      }
      acerto_codigos: { Args: { _cycle: string }; Returns: Json }
      acerto_conferido: { Args: { _cycle: string }; Returns: Json }
      acerto_conta_caixa: { Args: { _empresa: string }; Returns: string }
      acerto_contabil_reprocessar: { Args: { _chave?: string }; Returns: Json }
      acerto_contabilizar: { Args: { _pb: string }; Returns: Json }
      acerto_devolucao: {
        Args: { _cycle: string; _leituras: Json }
        Returns: Json
      }
      acerto_dinheiro_receber: {
        Args: {
          _chave: string
          _installment: string
          _obs?: string
          _valor_cents: number
        }
        Returns: Json
      }
      acerto_fechar: {
        Args: { _conferir?: boolean; _cycle: string }
        Returns: Json
      }
      acerto_fechar_remarcacao: {
        Args: {
          _conferir: boolean
          _cycle: string
          _itens?: Json
          _remarcacao: string
        }
        Returns: Json
      }
      acerto_finalizado: { Args: { _cycle: string }; Returns: boolean }
      acerto_finalizar: { Args: { _cycle: string }; Returns: Json }
      acerto_forma_recebimento: {
        Args: { _installment: string; _settlement: string; _valor: number }
        Returns: string
      }
      acerto_junto_aberto: { Args: { _inst: string }; Returns: string }
      acerto_junto_executar: {
        Args: {
          _canceladas?: Json
          _chave: string
          _cycle: string
          _dinheiro_cents: number
          _forma: string
          _installments: string[]
          _vencimento: string
        }
        Returns: Json
      }
      acerto_junto_plano: {
        Args: {
          _cycle: string
          _dinheiro_cents: number
          _forma: string
          _installments: string[]
          _vencimento: string
        }
        Returns: Json
      }
      acerto_junto_preparar: {
        Args: {
          _cycle: string
          _dinheiro_cents: number
          _forma: string
          _installments: string[]
          _vencimento: string
        }
        Returns: Json
      }
      acerto_nome_curto: { Args: { _n: string }; Returns: string }
      acerto_pagamento_saldos: { Args: { _installment: string }; Returns: Json }
      acerto_parcela: { Args: { _inst: string }; Returns: string }
      acerto_parcela_cobravel: { Args: { _inst: string }; Returns: Json }
      acerto_parcela_lancar: { Args: { _inst: string }; Returns: string }
      acerto_parte_registrar: {
        Args: {
          _chave: string
          _forma: string
          _installment: string
          _payload?: Json
          _valor_cents: number
        }
        Returns: Json
      }
      acerto_pode: {
        Args: { _cycle: string; _escrever?: boolean }
        Returns: boolean
      }
      acerto_prazo_definir: {
        Args: { _installment: string; _vencimento: string }
        Returns: Json
      }
      acerto_rascunho_ler: { Args: { _cycle: string }; Returns: Json }
      acerto_rascunho_salvar: {
        Args: { _cycle: string; _leituras: Json }
        Returns: Json
      }
      acerto_reabrir: {
        Args: { _cycle: string; _motivo: string }
        Returns: Json
      }
      acerto_reabrir_com_senha_pode: {
        Args: { _cycle: string }
        Returns: boolean
      }
      acerto_reabrir_representante: {
        Args: { _actor: string; _cycle: string; _motivo: string }
        Returns: Json
      }
      acerto_remarcacao_cancelar: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      acerto_remarcadas: { Args: { _cycle: string }; Returns: Json }
      acerto_remarcar: {
        Args: { _cycle: string; _itens: Json; _observacao?: string }
        Returns: Json
      }
      acerto_rep_do_ciclo: {
        Args: { _cycle: string; _user: string }
        Returns: boolean
      }
      acerto_reservado: { Args: { _inst: string }; Returns: number }
      acerto_resetar: { Args: { _cycle: string }; Returns: Json }
      acertos_lista: {
        Args: {
          _ate?: string
          _busca?: string
          _consultora?: string
          _de?: string
          _remessa?: string
          _rep?: string
          _situacao?: string
        }
        Returns: Json
      }
      acertos_relatorio: { Args: { _ate: string; _de: string }; Returns: Json }
      acertos_resultado: {
        Args: { _ate: string; _busca?: string; _de: string; _remessa?: number }
        Returns: Json
      }
      address_geo_fingerprint: {
        Args: {
          _city: string
          _district: string
          _number: string
          _postal: string
          _street: string
          _uf: string
        }
        Returns: string
      }
      admin_vincular_usuario_pessoa: {
        Args: { _motivo: string; _party: string; _user: string }
        Returns: Json
      }
      anel_ajustavel: { Args: { _nome: string }; Returns: boolean }
      anel_aro_garantir: {
        Args: {
          _criar: boolean
          _lido: string
          _origem: string
          _p: string
          _tam: string
        }
        Returns: Json
      }
      anel_aro_variante: {
        Args: { _product: string; _tamanho: string }
        Returns: Json
      }
      anel_codigo_reservado: { Args: { _code: string }; Returns: boolean }
      anel_eh_produto: { Args: { _p: string }; Returns: boolean }
      anel_grade_gerar: {
        Args: { _ate: number; _de: number; _product: string }
        Returns: Json
      }
      anel_pode_registrar_aro: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      anel_tamanho_norm: { Args: { _t: string }; Returns: string }
      anel_tamanho_peca: {
        Args: {
          _barcode: string
          _label: string
          _legacy: string
          _size: string
        }
        Returns: string
      }
      apply_stock_delta: {
        Args: { _delta: number; _location: string; _variant: string }
        Returns: number
      }
      asaas_account_configurar: {
        Args: {
          _account: string
          _external_account_id?: string
          _invoice_host_confirmed?: boolean
          _secret_ref?: string
          _state: string
          _webhook_secret_ref?: string
        }
        Returns: Json
      }
      asaas_adiantamento_consumir: {
        Args: { _max: number; _momento: string; _party: string; _pb: string }
        Returns: number
      }
      asaas_adiantamento_disponivel: {
        Args: { _party: string }
        Returns: number
      }
      asaas_alerta_resolver: {
        Args: { _id: string; _resolucao: string }
        Returns: Json
      }
      asaas_ator_pode: {
        Args: { _actor: string; _cap: string }
        Returns: boolean
      }
      asaas_auto_decidir: {
        Args: {
          _acao: string
          _actor: string
          _charge: string
          _detalhe: Json
          _inst: string
          _juros: number
          _motivo: string
          _party: string
          _settlement: string
          _title: string
          _valor: number
        }
        Returns: string
      }
      asaas_auto_desfazer: {
        Args: { _decisao: string; _motivo: string }
        Returns: Json
      }
      asaas_auto_extrato_desfazer: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      asaas_auto_extrato_nucleo: {
        Args: { _ator: string; _limite?: number }
        Returns: Json
      }
      asaas_auto_extrato_relatorio: {
        Args: { _ate: string; _de: string }
        Returns: Json
      }
      asaas_auto_extrato_rodar: {
        Args: { _aplicar?: boolean; _limite?: number }
        Returns: Json
      }
      asaas_auto_previa: { Args: { _limite?: number }; Returns: Json }
      asaas_auto_receber: {
        Args: { _charge: string; _manual?: boolean }
        Returns: Json
      }
      asaas_auto_receber_nucleo: {
        Args: { _ator: string; _charge: string; _manual: boolean }
        Returns: Json
      }
      asaas_auto_relatorio: {
        Args: { _ate: string; _de: string }
        Returns: Json
      }
      asaas_auto_rodar: { Args: { _limite?: number }; Returns: Json }
      asaas_baixa_automatica: { Args: { _charge: string }; Returns: Json }
      asaas_baixa_pendentes: { Args: { _executar?: boolean }; Returns: Json }
      asaas_cartao_acrescimo: {
        Args: { _base_cents: number; _parcelas: number }
        Returns: number
      }
      asaas_cartao_confirmado_varrer: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      asaas_cartao_creditar: { Args: { _charge: string }; Returns: Json }
      asaas_charge_vincular: {
        Args: {
          _alterar?: boolean
          _charge: string
          _installment?: string
          _motivo?: string
          _title: string
        }
        Returns: Json
      }
      asaas_cliente_dados_lardan: { Args: { _party: string }; Returns: Json }
      asaas_cliente_espelho_pedir: {
        Args: { _motivo: string; _party: string }
        Returns: number
      }
      asaas_cliente_espelho_proximos: {
        Args: { _limite?: number; _party?: string; _worker: string }
        Returns: Json
      }
      asaas_cliente_espelho_registrar: {
        Args: {
          _actor?: string
          _customer: string
          _diferencas: Json
          _enviados?: Json
          _erro?: string
          _estado: string
          _worker: string
        }
        Returns: string
      }
      asaas_cliente_espelho_situacao: {
        Args: { _party: string }
        Returns: Json
      }
      asaas_cliente_espelho_solicitar: {
        Args: { _forcar?: boolean; _party: string }
        Returns: number
      }
      asaas_cliente_posse: {
        Args: {
          _account: string
          _party: string
          _token: string
          _worker: string
        }
        Returns: {
          account_id: string
          attempt: number
          last_error: string | null
          lease_token: string
          lease_until: string
          party_id: string
          request_timeout_s: number
          state: string
          updated_at: string
          worker: string
        }
        SetofOptions: {
          from: "*"
          to: "asaas_customer_leases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      asaas_cliente_principal_escolher: {
        Args: { _account: string; _actor?: string; _party: string }
        Returns: string
      }
      asaas_cliente_principal_id: {
        Args: { _account: string; _party: string }
        Returns: string
      }
      asaas_cliente_principal_trocar: {
        Args: { _customer: string; _motivo: string }
        Returns: Json
      }
      asaas_clientes_cadastrar: { Args: { _actor: string }; Returns: Json }
      asaas_clientes_varios_cadastros: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      asaas_cobranca_cancelar_preparar: {
        Args: { _actor: string; _charge: string }
        Returns: Json
      }
      asaas_cobranca_cancelar_registrar: {
        Args: {
          _actor: string
          _charge: string
          _erro: string
          _motivo: string
          _resultado: string
          _status_remoto: string
        }
        Returns: Json
      }
      asaas_cobranca_preparar: { Args: { _payload: Json }; Returns: Json }
      asaas_cobranca_preparar_nucleo: {
        Args: { _actor: string; _payload: Json; _saldo: boolean }
        Returns: Json
      }
      asaas_cobranca_titulo_criar: {
        Args: {
          _charge: string
          _confirmo_divida_nova?: boolean
          _motivo: string
        }
        Returns: Json
      }
      asaas_conciliacao_automatica: {
        Args: { _actor: string; _executar?: boolean }
        Returns: Json
      }
      asaas_conciliar_cobranca: {
        Args: { _actor: string; _charge: string }
        Returns: Json
      }
      asaas_conferencia_decidir: {
        Args: { _aceitar: boolean; _match: string; _motivo?: string }
        Returns: undefined
      }
      asaas_conferencia_gerar: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      asaas_conferencia_lista: {
        Args: { _limit?: number; _offset?: number; _status?: string }
        Returns: Json
      }
      asaas_conta_situacao: { Args: { _account: string }; Returns: Json }
      asaas_customer_sensivel: { Args: { _customer: string }; Returns: Json }
      asaas_dinheiro_encerrar_lote: {
        Args: {
          _lote: string
          _motivo: string
          _pays: string[]
          _qtd: number
          _total_cents: number
        }
        Returns: Json
      }
      asaas_dinheiro_encerrar_nucleo: {
        Args: {
          _ator: string
          _charge: string
          _lote: string
          _motivo: string
          _origem: string
        }
        Returns: Json
      }
      asaas_dinheiro_reabrir: {
        Args: { _charge: string; _motivo: string }
        Returns: Json
      }
      asaas_duplicados_ligar: {
        Args: { _aplicar?: boolean; _party?: string }
        Returns: Json
      }
      asaas_espelho_diferencas: { Args: { _limite?: number }; Returns: Json }
      asaas_espelho_faltas: {
        Args: { _account: string; _limite?: number }
        Returns: Json
      }
      asaas_espelho_pedir: {
        Args: { _inst: string; _motivo: string }
        Returns: Json
      }
      asaas_espelho_upsert: {
        Args: { _account_id: string; _rows: Json }
        Returns: Json
      }
      asaas_eu_posso: { Args: { _cap: string }; Returns: boolean }
      asaas_evento_processar: { Args: { _evento: string }; Returns: Json }
      asaas_evento_registrar: {
        Args: { _actor?: string; _origem: string; _payload: Json }
        Returns: Json
      }
      asaas_exec_adiar: {
        Args: {
          _actor: string
          _agora?: string
          _classe: string
          _codigos: string[]
          _erro: string
          _intent: string
          _repetir_em: number
          _tentativa: number
          _worker: string
        }
        Returns: Json
      }
      asaas_exec_cliente: {
        Args: {
          _actor: string
          _external_id: string
          _intent: string
          _nome: string
          _tentativa: number
          _token: string
          _worker: string
        }
        Returns: Json
      }
      asaas_exec_cliente_estado: {
        Args: {
          _actor: string
          _erro?: string
          _intent: string
          _state: string
          _tentativa: number
          _token: string
          _worker: string
        }
        Returns: undefined
      }
      asaas_exec_cliente_renovar: {
        Args: {
          _actor: string
          _intent: string
          _lease?: number
          _tentativa: number
          _token: string
          _worker: string
        }
        Returns: boolean
      }
      asaas_exec_cliente_reservar: {
        Args: {
          _actor: string
          _intent: string
          _lease?: number
          _tentativa: number
          _timeout_req?: number
          _worker: string
        }
        Returns: Json
      }
      asaas_exec_cliente_vincular: {
        Args: {
          _actor: string
          _external_id: string
          _intent: string
          _tentativa: number
          _worker: string
        }
        Returns: Json
      }
      asaas_exec_cobranca: {
        Args: { _actor: string; _charge: string }
        Returns: Json
      }
      asaas_exec_config: {
        Args: { _account: string; _operacao: string }
        Returns: Json
      }
      asaas_exec_config_cobranca: {
        Args: { _actor: string; _charge: string }
        Returns: Json
      }
      asaas_exec_config_intencao: {
        Args: { _actor: string; _intent: string }
        Returns: Json
      }
      asaas_exec_config_lote: {
        Args: { _actor: string; _run: string }
        Returns: Json
      }
      asaas_exec_contas: { Args: { _actor: string }; Returns: Json }
      asaas_exec_contato: { Args: { _party: string }; Returns: Json }
      asaas_exec_exigir: {
        Args: { _actor: string; _cap: string }
        Returns: undefined
      }
      asaas_exec_exigir_usuario: {
        Args: { _actor: string; _cap: string }
        Returns: undefined
      }
      asaas_exec_link: {
        Args: { _actor: string; _charge: string; _url: string }
        Returns: Json
      }
      asaas_exec_pendentes: {
        Args: {
          _account?: string
          _agora?: string
          _limite?: number
          _preparada_seg?: number
        }
        Returns: Json
      }
      asaas_exec_posse: {
        Args: { _intent: string; _tentativa: number; _worker: string }
        Returns: {
          account_id: string
          acordo_parcela: number | null
          acordo_simulacao_id: string | null
          acrescimo_cartao_cents: number
          attempts: number
          billing_type: string
          charge_id: string | null
          content_hash: string
          created_at: string
          created_by: string | null
          criar_cliente: boolean
          customer_external_id: string | null
          due_date: string
          external_id: string | null
          failure_class: string | null
          failure_codes: string[] | null
          id: string
          idempotency_key: string
          installment_id: string
          internal_reference: string
          invoice_url: string | null
          last_error: string | null
          lease_until: string | null
          next_attempt_at: string | null
          parcelas_cartao: number | null
          party_id: string
          processing_at: string | null
          recuperacoes: number
          rejeicao_fase: string | null
          request_timeout_s: number
          resolved_at: string | null
          retomar_modo: string | null
          simulado: boolean
          state: string
          title_id: string
          updated_at: string
          value_cents: number
          worker: string | null
        }
        SetofOptions: {
          from: "*"
          to: "asaas_charge_intents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      asaas_exec_preflight_conta: {
        Args: { _account: string; _actor: string; _cap: string }
        Returns: Json
      }
      asaas_exec_preflight_parcela: {
        Args: { _actor: string; _installment: string }
        Returns: Json
      }
      asaas_exec_renovar: {
        Args: {
          _intent: string
          _segundos?: number
          _tentativa: number
          _worker: string
        }
        Returns: boolean
      }
      asaas_exec_reservar: {
        Args: {
          _actor: string
          _agora?: string
          _intent: string
          _lease_segundos?: number
          _timeout_req?: number
          _worker: string
        }
        Returns: Json
      }
      asaas_exec_resultado: {
        Args: {
          _actor: string
          _intent: string
          _payload: Json
          _tentativa: number
          _worker: string
        }
        Returns: Json
      }
      asaas_exec_revisao: {
        Args: {
          _actor: string
          _intent: string
          _motivo: string
          _tentativa: number
          _worker: string
        }
        Returns: Json
      }
      asaas_external_id_valido: {
        Args: { _account: string; _external_id: string }
        Returns: boolean
      }
      asaas_extrato_gravar_servico: {
        Args: { _arquivo: Json; _linhas: Json }
        Returns: Json
      }
      asaas_extrato_lancar: {
        Args: { _line: string; _payload?: Json }
        Returns: Json
      }
      asaas_fantasma_cancelar: {
        Args: { _inst: string; _motivo: string }
        Returns: Json
      }
      asaas_fantasma_desfazer: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      asaas_fatura_url_valida: {
        Args: { _account: string; _external_id: string; _url: string }
        Returns: boolean
      }
      asaas_import_abrir: {
        Args: {
          _account: string
          _ate?: string
          _de?: string
          _kind?: string
          _page_size?: number
        }
        Returns: Json
      }
      asaas_import_aprovar: {
        Args: { _motivo?: string; _run: string }
        Returns: Json
      }
      asaas_import_efetivar: {
        Args: { _limite?: number; _run: string }
        Returns: Json
      }
      asaas_import_pagina: {
        Args: {
          _clientes?: Json
          _has_more: boolean
          _itens: Json
          _limit: number
          _next_offset: number
          _offset: number
          _raw_count: number
          _run: string
        }
        Returns: Json
      }
      asaas_import_previa: { Args: { _run: string }; Returns: Json }
      asaas_import_resolver: {
        Args: {
          _acao: string
          _motivo?: string
          _party?: string
          _stage: string
          _title?: string
        }
        Returns: Json
      }
      asaas_mesa_candidatas: {
        Args: { _busca?: string; _charge: string }
        Returns: Json
      }
      asaas_mesa_definir_cliente: {
        Args: { _charge: string; _motivo: string; _party: string }
        Returns: Json
      }
      asaas_mesa_identificar: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      asaas_mesa_identificar_nucleo: {
        Args: { _party?: string }
        Returns: number
      }
      asaas_mesa_novo_titulo: {
        Args: { _charge: string; _descricao?: string }
        Returns: Json
      }
      asaas_mesa_pendentes: {
        Args: { _busca?: string; _offset?: number }
        Returns: Json
      }
      asaas_mesa_vincular: {
        Args: { _charge: string; _installment: string }
        Returns: Json
      }
      asaas_nome_norm: { Args: { _t: string }; Returns: string }
      asaas_nome_pix: { Args: { _charge_external: string }; Returns: string }
      asaas_origin_key: { Args: { _account: string }; Returns: string }
      asaas_outra_forma_cancelamento: {
        Args: { _erro: string; _id: string; _ok: boolean }
        Returns: undefined
      }
      asaas_pago_outra_forma: {
        Args: {
          _charge: string
          _comprovante: string
          _conta: string
          _data: string
          _forma: string
          _obs: string
          _valor: number
        }
        Returns: Json
      }
      asaas_pente_fino: { Args: { _limite?: number }; Returns: Json }
      asaas_receber_contas: { Args: Record<PropertyKey, never>; Returns: Json }
      asaas_receber_fila: { Args: { _filtros?: Json }; Returns: Json }
      asaas_receber_ocorrencias: { Args: { _filtros?: Json }; Returns: Json }
      asaas_receber_parcelas: { Args: { _filtros?: Json }; Returns: Json }
      asaas_saldo_alteracao: {
        Args: {
          _erro: string
          _job: string
          _resultado: string
          _status_remoto: string
          _worker: string
        }
        Returns: Json
      }
      asaas_saldo_cancelamento: {
        Args: {
          _charge: string
          _erro: string
          _job: string
          _resultado: string
          _status_remoto: string
          _worker: string
        }
        Returns: Json
      }
      asaas_saldo_cobravel: { Args: { _inst: string }; Returns: number }
      asaas_saldo_concluir: {
        Args: { _erro?: string; _job: string; _worker: string }
        Returns: Json
      }
      asaas_saldo_decidir: {
        Args: { _decisao: string; _job: string; _motivo: string }
        Returns: Json
      }
      asaas_saldo_enfileirar: {
        Args: {
          _actor?: string
          _forcar?: boolean
          _inst: string
          _motivo?: string
        }
        Returns: string
      }
      asaas_saldo_painel: { Args: { _limite?: number }; Returns: Json }
      asaas_saldo_plano: {
        Args: { _forcar?: boolean; _inst: string }
        Returns: Json
      }
      asaas_saldo_preparar: {
        Args: { _job: string; _worker: string }
        Returns: Json
      }
      asaas_saldo_reservar: {
        Args: { _limite?: number; _worker: string }
        Returns: Json
      }
      asaas_saldo_varrer: { Args: Record<PropertyKey, never>; Returns: number }
      asaas_smalldata_aplicar: {
        Args: { _limite?: number; _parties?: string[] }
        Returns: Json
      }
      asaas_smalldata_data_ref: { Args: { _charge: string }; Returns: string }
      asaas_smalldata_desfazer: {
        Args: { _lote: string; _motivo: string }
        Returns: Json
      }
      asaas_smalldata_plano: { Args: { _parties?: string[] }; Returns: Json }
      asaas_sync_abrir: {
        Args: {
          _account: string
          _actor: string
          _ate: string
          _de: string
          _modo?: string
        }
        Returns: Json
      }
      asaas_sync_concluir: {
        Args: { _erro?: string; _run: string }
        Returns: Json
      }
      asaas_sync_conferir: {
        Args: { _limite?: number; _run: string }
        Returns: Json
      }
      asaas_sync_estado: { Args: { _account: string }; Returns: Json }
      asaas_sync_pagina: {
        Args: { _cursor: Json; _paginas?: number; _rows: Json; _run: string }
        Returns: Json
      }
      asaas_titulo_ext_livre: { Args: { _external: string }; Returns: string }
      asaas_titulo_fatura_apagada_cancelar: {
        Args: { _charge: string }
        Returns: boolean
      }
      asaas_vincular_interno: {
        Args: {
          _actor: string
          _charge: string
          _installment: string
          _motivo: string
          _title: string
        }
        Returns: undefined
      }
      assertiva_cpf_nao_encontrado: {
        Args: { _http: number; _resposta: Json }
        Returns: boolean
      }
      assertiva_mensagem_erro: { Args: { _resposta: Json }; Returns: string }
      assinatura_arquivo_salvar: {
        Args: { _doc_token: string; _path: string; _sha: string }
        Returns: undefined
      }
      assinatura_avulsa_registrar: { Args: { _d: Json }; Returns: Json }
      assinatura_conferida: { Args: { _doc_token: string }; Returns: undefined }
      assinatura_dados: {
        Args: { _cycle: string; _party: string; _rep: string; _tipo: string }
        Returns: Json
      }
      assinatura_dados_interno: {
        Args: { _cycle: string; _party: string; _rep: string; _tipo: string }
        Returns: Json
      }
      assinatura_ler: { Args: { _id: string }; Returns: Json }
      assinatura_ler_por_token: { Args: { _doc_token: string }; Returns: Json }
      assinatura_modelo_salvar: {
        Args: {
          _revisado: boolean
          _texto: string
          _tipo: string
          _titulo: string
        }
        Returns: Json
      }
      assinatura_modelos_ler: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      assinatura_pendente: {
        Args: { _cycle: string; _party: string; _tipo: string }
        Returns: Json
      }
      assinatura_pode: {
        Args: { _party: string; _rep: string }
        Returns: boolean
      }
      assinatura_registrar: { Args: { _d: Json }; Returns: Json }
      assinatura_retorno: {
        Args: { _assinado_em: string; _doc_token: string; _status: string }
        Returns: Json
      }
      assinatura_zapsign_cancelada: {
        Args: { _doc_token: string; _resultado?: string }
        Returns: Json
      }
      assinaturas_da_consultora: {
        Args: { _party: string; _rep: string }
        Returns: Json
      }
      assinaturas_pendentes_conferir: {
        Args: { _limite?: number }
        Returns: Json
      }
      assinaturas_sem_copia: { Args: { _limite?: number }; Returns: Json }
      assinaturas_zapsign_cancelar_fila: {
        Args: { _limite?: number }
        Returns: Json
      }
      auditoria_integridade: { Args: Record<PropertyKey, never>; Returns: Json }
      aviso_registrar: {
        Args: { _ciente?: boolean; _dispositivo?: string; _id: string }
        Returns: string
      }
      aviso_relatorio: {
        Args: { _id: string }
        Returns: {
          ciente_em: string
          email: string
          lido_em: string
          nome: string
          user_id: string
        }[]
      }
      banho_da_peca: { Args: { _nome: string; _tipo: string }; Returns: string }
      barcode_lookup: { Args: { _code: string }; Returns: Json }
      barcode_resolver: {
        Args: { _code: string; _criar?: boolean; _interativo?: boolean }
        Returns: Json
      }
      busca_casa: { Args: { _alvo: string; _termo: string }; Returns: boolean }
      busca_norm: { Args: { _t: string }; Returns: string }
      busca_padroes: { Args: { _t: string }; Returns: string[] }
      busca_txt:
        | {
            Args: {
              r: Omit<
                Database["public"]["Tables"]["categories"]["Row"],
                Database["public"]["Tables"]["categories"]["ComputedFields"]
              >
            }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.busca_txt(r => categories), public.busca_txt(r => collections), public.busca_txt(r => pages), public.busca_txt(r => leads), public.busca_txt(r => contact_requests), public.busca_txt(r => locations), public.busca_txt(r => financial_accounts), public.busca_txt(r => consultant_clients). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: {
              r: Omit<
                Database["public"]["Tables"]["collections"]["Row"],
                Database["public"]["Tables"]["collections"]["ComputedFields"]
              >
            }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.busca_txt(r => categories), public.busca_txt(r => collections), public.busca_txt(r => pages), public.busca_txt(r => leads), public.busca_txt(r => contact_requests), public.busca_txt(r => locations), public.busca_txt(r => financial_accounts), public.busca_txt(r => consultant_clients). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: {
              r: Omit<
                Database["public"]["Tables"]["consultant_clients"]["Row"],
                Database["public"]["Tables"]["consultant_clients"]["ComputedFields"]
              >
            }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.busca_txt(r => categories), public.busca_txt(r => collections), public.busca_txt(r => pages), public.busca_txt(r => leads), public.busca_txt(r => contact_requests), public.busca_txt(r => locations), public.busca_txt(r => financial_accounts), public.busca_txt(r => consultant_clients). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: {
              r: Omit<
                Database["public"]["Tables"]["contact_requests"]["Row"],
                Database["public"]["Tables"]["contact_requests"]["ComputedFields"]
              >
            }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.busca_txt(r => categories), public.busca_txt(r => collections), public.busca_txt(r => pages), public.busca_txt(r => leads), public.busca_txt(r => contact_requests), public.busca_txt(r => locations), public.busca_txt(r => financial_accounts), public.busca_txt(r => consultant_clients). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: {
              r: Omit<
                Database["public"]["Tables"]["financial_accounts"]["Row"],
                Database["public"]["Tables"]["financial_accounts"]["ComputedFields"]
              >
            }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.busca_txt(r => categories), public.busca_txt(r => collections), public.busca_txt(r => pages), public.busca_txt(r => leads), public.busca_txt(r => contact_requests), public.busca_txt(r => locations), public.busca_txt(r => financial_accounts), public.busca_txt(r => consultant_clients). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: {
              r: Omit<
                Database["public"]["Tables"]["leads"]["Row"],
                Database["public"]["Tables"]["leads"]["ComputedFields"]
              >
            }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.busca_txt(r => categories), public.busca_txt(r => collections), public.busca_txt(r => pages), public.busca_txt(r => leads), public.busca_txt(r => contact_requests), public.busca_txt(r => locations), public.busca_txt(r => financial_accounts), public.busca_txt(r => consultant_clients). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: {
              r: Omit<
                Database["public"]["Tables"]["locations"]["Row"],
                Database["public"]["Tables"]["locations"]["ComputedFields"]
              >
            }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.busca_txt(r => categories), public.busca_txt(r => collections), public.busca_txt(r => pages), public.busca_txt(r => leads), public.busca_txt(r => contact_requests), public.busca_txt(r => locations), public.busca_txt(r => financial_accounts), public.busca_txt(r => consultant_clients). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: {
              r: Omit<
                Database["public"]["Tables"]["pages"]["Row"],
                Database["public"]["Tables"]["pages"]["ComputedFields"]
              >
            }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.busca_txt(r => categories), public.busca_txt(r => collections), public.busca_txt(r => pages), public.busca_txt(r => leads), public.busca_txt(r => contact_requests), public.busca_txt(r => locations), public.busca_txt(r => financial_accounts), public.busca_txt(r => consultant_clients). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
      busca_valor_cents: { Args: { _termo: string }; Returns: number }
      can_manage_catalog: { Args: { _user_id: string }; Returns: boolean }
      can_manage_content: { Args: { _user_id: string }; Returns: boolean }
      can_manage_kits: { Args: { _user_id: string }; Returns: boolean }
      can_manage_leads: { Args: { _user_id: string }; Returns: boolean }
      can_view_costs: { Args: { _user_id: string }; Returns: boolean }
      can_view_kits: { Args: { _user_id: string }; Returns: boolean }
      candidata_acesso_situacao: { Args: { _lead: string }; Returns: Json }
      candidata_preparar_acesso: { Args: { _lead: string }; Returns: string }
      candidatura_credito_preparar: {
        Args: { _forcar: boolean; _lead: string; _usuario: string }
        Returns: Json
      }
      candidatura_credito_reaplicar: { Args: { _lead: string }; Returns: Json }
      candidatura_credito_registrar: {
        Args: {
          _http: number
          _lead: string
          _origem: string
          _resposta: Json
          _usuario: string
        }
        Returns: Json
      }
      candidatura_credito_ver: { Args: { _lead: string }; Returns: Json }
      candidatura_disc_escolha_salvar: {
        Args: { _grupo: number; _mais: string; _menos: string; _token: string }
        Returns: Json
      }
      candidatura_documento_caminho: {
        Args: { _ext: string; _tipo: string; _token: string }
        Returns: string
      }
      candidatura_documento_conferir: {
        Args: { _doc: string; _motivo?: string; _ok: boolean }
        Returns: undefined
      }
      candidatura_documento_registrar: {
        Args: {
          _bytes: number
          _mime: string
          _path: string
          _tipo: string
          _token: string
        }
        Returns: Json
      }
      candidatura_documentos_abrir: { Args: { _token: string }; Returns: Json }
      candidatura_documentos_finalizar: {
        Args: { _token: string }
        Returns: Json
      }
      candidatura_documentos_link_garantir: {
        Args: { _lead: string }
        Returns: string
      }
      candidatura_documentos_link_gerar: {
        Args: { _lead: string }
        Returns: string
      }
      candidatura_documentos_por_token: {
        Args: { _token: string }
        Returns: {
          criado_em: string
          criado_por: string | null
          expira_em: string
          finalizado_em: string | null
          lead_id: string
          token: string
        }
        SetofOptions: {
          from: "*"
          to: "candidatura_documentos_link"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      candidatura_documentos_ver: { Args: { _lead: string }; Returns: Json }
      candidatura_idade: {
        Args: { _em?: string; _nasc: string }
        Returns: number
      }
      candidatura_maioridade_registrar: {
        Args: { _lead: string; _texto: string }
        Returns: undefined
      }
      candidatura_nascimento_definir: {
        Args: { _data: string; _lead: string; _usuario: string }
        Returns: undefined
      }
      candidatura_teste_concluido: {
        Args: { _teste: string }
        Returns: undefined
      }
      candidatura_teste_documentos_token: {
        Args: { _teste_token: string }
        Returns: string
      }
      candidatura_teste_gerar: { Args: { _lead: string }; Returns: Json }
      candidatura_teste_site: {
        Args: { _aceite: string; _protocolo: string; _site: Json }
        Returns: string
      }
      cap_exclusiva_definir: {
        Args: { _actor: string; _cap: string; _motivo: string; _user: string }
        Returns: Json
      }
      caps_individuais_permitidas: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      captacao_alertas_pegar: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      captacao_aprovadas: { Args: { _canal?: string }; Returns: Json }
      captacao_aprovar_interno: {
        Args: { _auto: boolean; _lead: string; _nota: string; _por: string }
        Returns: undefined
      }
      captacao_canal: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: string
      }
      captacao_consulta_liberada: { Args: { _lead: string }; Returns: boolean }
      captacao_contrato_dados: { Args: { _lead: string }; Returns: Json }
      captacao_convite_criar: {
        Args: { _lead: string; _token_hash: string }
        Returns: Json
      }
      captacao_convite_envio: {
        Args: { _erro: string; _id: string; _lead: string; _ok: boolean }
        Returns: undefined
      }
      captacao_decidir: { Args: { _lead: string }; Returns: Json }
      captacao_decisao_ver: { Args: { _lead: string }; Returns: Json }
      captacao_documentos_exigidos: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      captacao_envio_definir: {
        Args: { _lead: string; _modo: string; _nota?: string; _rep?: string }
        Returns: Json
      }
      captacao_esteira_contrato_registrar: {
        Args: { _assinatura: string; _ja_existia: boolean; _lead: string }
        Returns: undefined
      }
      captacao_esteira_converter: { Args: { _lead: string }; Returns: Json }
      captacao_esteira_falha: {
        Args: { _erro: string; _lead: string; _parar?: boolean }
        Returns: undefined
      }
      captacao_esteira_ia_registrar: {
        Args: { _ia: Json; _lead: string; _modelo: string; _resultado: string }
        Returns: string
      }
      captacao_esteira_iniciar: { Args: { _lead: string }; Returns: string }
      captacao_esteira_lara_marcar: {
        Args: { _enviada: boolean; _lead: string }
        Returns: undefined
      }
      captacao_esteira_lara_pendentes: { Args: { _n?: number }; Returns: Json }
      captacao_esteira_pegar: { Args: { _n?: number }; Returns: Json }
      captacao_esteira_ver: { Args: { _lead: string }; Returns: Json }
      captacao_fila_concluir: {
        Args: { _erro?: string; _lead: string }
        Returns: undefined
      }
      captacao_fila_pegar: { Args: { _n?: number }; Returns: string[] }
      captacao_fila_saude: { Args: Record<PropertyKey, never>; Returns: Json }
      captacao_fila_tentar_agora: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      captacao_lead_liberado: { Args: { _lead: string }; Returns: boolean }
      captacao_montagem_painel: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      captacao_mover_etapa: {
        Args: { _key: string; _lead: string; _nota: string }
        Returns: undefined
      }
      captacao_parada: { Args: { _lead: string }; Returns: Json }
      captacao_pos_assinatura_pegar: { Args: { _n?: number }; Returns: Json }
      captacao_reenvio: {
        Args: { _payload: Json; _protocolo: string }
        Returns: Json
      }
      captacao_representantes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      captacao_requisitos: { Args: { _lead: string }; Returns: Json }
      captacao_requisitos_falta: { Args: { _r: Json }; Returns: string[] }
      captacao_revisao_resolver: { Args: { _id: string }; Returns: undefined }
      captacao_revisar: {
        Args: { _lead: string; _motivo: string }
        Returns: undefined
      }
      captacao_score_reavaliar: { Args: { _executar?: boolean }; Returns: Json }
      catalog_margem_minima_get: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      catalog_margem_minima_set: { Args: { _percent: number }; Returns: number }
      catalog_markup_get: { Args: Record<PropertyKey, never>; Returns: number }
      catalog_markup_set: { Args: { _percent: number }; Returns: number }
      catalog_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      catalog_pendencias: {
        Args: {
          _busca?: string
          _limite?: number
          _offset?: number
          _tipo: string
        }
        Returns: Json
      }
      catalog_street_value: { Args: Record<PropertyKey, never>; Returns: Json }
      categoria_por_nome: { Args: { _nome: string }; Returns: string }
      central_aviso_por: {
        Args: {
          _capability?: string
          _categoria: string
          _chave: string
          _dados?: Json
          _gravidade: string
          _link: string
          _medida?: number
          _texto: string
          _titulo: string
        }
        Returns: string
      }
      central_aviso_visivel: { Args: { _cap: string }; Returns: boolean }
      central_avisos_gerar: { Args: { _so_se_velho?: boolean }; Returns: Json }
      central_avisos_marcar_lidos: {
        Args: { _ids?: string[] }
        Returns: number
      }
      central_avisos_meus: { Args: { _limite?: number }; Returns: Json }
      central_brl: { Args: { _cents: number }; Returns: string }
      central_email_falhou: {
        Args: { _dia: string; _erro: string; _tipo: string }
        Returns: undefined
      }
      central_email_reservar: {
        Args: { _dia: string; _tipo: string }
        Returns: string
      }
      central_leads_payload: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      central_vendas: { Args: { _ate?: string; _de?: string }; Returns: Json }
      cidade_norm: { Args: { _t: string }; Returns: string }
      claim_master_role: { Args: Record<PropertyKey, never>; Returns: boolean }
      clicksign_modo_definir: {
        Args: { _autenticacao?: string; _modo: string }
        Returns: Json
      }
      cliente_cockpit: { Args: { _party: string }; Returns: Json }
      cliente_rede_garantir: { Args: { _client: string }; Returns: string }
      cnpj_is_valid: { Args: { c: string }; Returns: boolean }
      cob_acoes_atrasadas_lista: {
        Args: Record<PropertyKey, never>
        Returns: {
          codigo_legado: string
          da_regua: number
          dias: number
          etapa: string
          manuais: number
          nome: string
          party_id: string
          praca_nome: string
          proxima_acao: string
          representante_nome: string
          tarefas_vencidas: number
          titulo: string
          vencido_cents: number
        }[]
      }
      cob_acoes_atrasadas_resumo: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      cob_acordo_baixa: {
        Args: { _charge: string; _intent: string }
        Returns: Json
      }
      cob_acordo_cobrancas: {
        Args: { _sim: string }
        Returns: {
          erro: string
          external_status: string
          forma: string
          intent_id: string
          invoice_url: string
          parcela: number
          state: string
          valor_cents: number
          vencimento: string
        }[]
      }
      cob_acordo_cobrancas_preparar: {
        Args: { _forma: string; _incluir_entrada?: boolean; _sim: string }
        Returns: Json
      }
      cob_acordo_prorrogar: {
        Args: { _motivo: string; _party: string }
        Returns: undefined
      }
      cob_acordo_vencido_encerrar: {
        Args: { _canceladas: string[]; _falhas: string[]; _sim: string }
        Returns: Json
      }
      cob_acordo_vencidos_listar: {
        Args: Record<PropertyKey, never>
        Returns: {
          charge_id: string
          external_id: string
          simulacao_id: string
        }[]
      }
      cob_acordos_atrasados_lista: {
        Args: Record<PropertyKey, never>
        Returns: {
          atrasado_cents: number
          codigo: string
          dias_atraso: number
          documento: string
          fatura_url: string
          judicial: boolean
          nome: string
          origem: string
          pago_cents: number
          parcelas_atrasadas: number
          party_id: string
          prorrogacao_motivo: string
          prorrogado: boolean
          simulacao_id: string
          total_cents: number
          vencimento_mais_antigo: string
        }[]
      }
      cob_acordos_situacao: {
        Args: Record<PropertyKey, never>
        Returns: {
          dias_atraso: number
          pago_cents: number
          party_id: string
          prorrogado: boolean
          simulacao_id: string
          total_cents: number
        }[]
      }
      cob_agenda_reorganizar: { Args: { _por_dia?: number }; Returns: Json }
      cob_cadastro_ler: { Args: { _party: string }; Returns: Json }
      cob_cadastro_salvar: {
        Args: { _d: Json; _party: string }
        Returns: undefined
      }
      cob_carteira: {
        Args: Record<PropertyKey, never>
        Returns: {
          a_vencer_cents: number
          cidade: string
          documento: string
          etapa: string
          maior_atraso: number
          nome: string
          parcelas_vencidas: number
          party_id: string
          pausa_ate: string
          promessa_data: string
          promessa_status: string
          proxima_acao: string
          proxima_acao_titulo: string
          responsavel_id: string
          responsavel_nome: string
          uf: string
          vencido_cents: number
        }[]
      }
      cob_carteira2: {
        Args: Record<PropertyKey, never>
        Returns: {
          a_vencer_cents: number
          cidade: string
          codigo_legado: string
          documento: string
          etapa: string
          maior_atraso: number
          nome: string
          parcelas_abertas: number
          parcelas_vencidas: number
          party_id: string
          pausa_ate: string
          praca_codigo: number
          praca_id: string
          praca_nome: string
          promessa_data: string
          promessa_status: string
          proxima_acao: string
          proxima_acao_titulo: string
          representante_id: string
          representante_nome: string
          responsavel_id: string
          responsavel_nome: string
          tem_fiado: boolean
          uf: string
          vencido_cents: number
        }[]
      }
      cob_celular_norm: { Args: { _v: string }; Returns: string }
      cob_comprovante_registrar: { Args: { _d: Json }; Returns: string }
      cob_config_salvar: {
        Args: { _carencia: number; _juros: number; _multa: number }
        Returns: undefined
      }
      cob_confissao_dados: { Args: { _simulacao: string }; Returns: Json }
      cob_contatos_avisos: {
        Args: { _parties: string[] }
        Returns: {
          asaas_vinculado: boolean
          celular: string
          cpf_ok: boolean
          email: string
          party_id: string
          telefone_invalido: string
        }[]
      }
      cob_devedor: { Args: { _party: string }; Returns: Json }
      cob_dia_util: { Args: { _base: string; _n: number }; Returns: string }
      cob_divida_repetida: { Args: { _party: string }; Returns: Json }
      cob_divida_repetida_mover_pagamento: {
        Args: { _motivo: string; _party: string }
        Returns: Json
      }
      cob_fiado_importar: {
        Args: { _linhas: Json; _lote: string }
        Returns: Json
      }
      cob_fiado_smalldata_conciliar: {
        Args: { _aplicar?: boolean }
        Returns: Json
      }
      cob_fiado_smalldata_desfazer: { Args: { _lote: string }; Returns: Json }
      cob_historica_buscar: {
        Args: { _corte?: string; _termo: string }
        Returns: string[]
      }
      cob_historica_consolidar: {
        Args: {
          _aplicar?: boolean
          _corte?: string
          _parties: string[]
          _vencimento: string
        }
        Returns: Json
      }
      cob_historica_lista: { Args: { _corte?: string }; Returns: Json }
      cob_judicial_acordo_salvar: {
        Args: { _d: Json; _party: string }
        Returns: string
      }
      cob_judicial_acordo_status: {
        Args: { _id: string; _motivo: string; _status: string }
        Returns: undefined
      }
      cob_judicial_advogado_por_email: {
        Args: { _email: string }
        Returns: Json
      }
      cob_judicial_alvara_liberar: {
        Args: {
          _acordo: string
          _conta: string
          _data: string
          _numero: number
          _referencia: string
        }
        Returns: Json
      }
      cob_judicial_alvara_receber: {
        Args: {
          _acordo: string
          _conta: string
          _data: string
          _juros_confirmados: number
          _numero: number
          _referencia: string
          _valor_recebido: number
        }
        Returns: Json
      }
      cob_judicial_alvaras: { Args: { _acordo: string }; Returns: Json }
      cob_judicial_assinatura_dados: {
        Args: { _acordo: string; _doc: string }
        Returns: Json
      }
      cob_judicial_assinaturas: { Args: { _party: string }; Returns: Json }
      cob_judicial_contato: { Args: { _party: string }; Returns: Json }
      cob_judicial_desconto_final: {
        Args: { _acordo: string; _settlement: string }
        Returns: undefined
      }
      cob_judicial_doc_excluir: {
        Args: { _id: string; _motivo: string }
        Returns: {
          party_id: string
          storage_path: string
        }[]
      }
      cob_judicial_doc_registrar: { Args: { _d: Json }; Returns: string }
      cob_judicial_encaminhar: {
        Args: { _d: Json; _party: string }
        Returns: undefined
      }
      cob_judicial_encerrar: {
        Args: { _motivo: string; _party: string; _tipo: string }
        Returns: Json
      }
      cob_judicial_estado: { Args: { _party: string }; Returns: Json }
      cob_judicial_estorno_desconto: {
        Args: { _estorno: string; _original: string }
        Returns: undefined
      }
      cob_judicial_planilha_importar: {
        Args: { _aplicar: boolean; _linhas: Json }
        Returns: Json
      }
      cob_judicial_reabrir: {
        Args: { _motivo: string; _party: string }
        Returns: Json
      }
      cob_judicial_situacao: { Args: { _party: string }; Returns: Json }
      cob_judicial_trava: { Args: { _party: string }; Returns: boolean }
      cob_kpis: { Args: Record<PropertyKey, never>; Returns: Json }
      cob_kpis_periodo: { Args: { _ate: string; _de: string }; Returns: Json }
      cob_lembretes: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          nome: string
          origem: string
          party_id: string
          titulo: string
          vence_em: string
        }[]
      }
      cob_lote_candidatos: { Args: Record<PropertyKey, never>; Returns: Json }
      cob_lote_registrar: {
        Args: { _forma: string; _resultado: Json }
        Returns: undefined
      }
      cob_maletas_perdidas: {
        Args: { _busca?: string; _situacao?: string }
        Returns: Json
      }
      cob_mover_etapa: {
        Args: { _etapa: string; _party: string; _responsavel?: string }
        Returns: undefined
      }
      cob_parcelas_abertas: {
        Args: Record<PropertyKey, never>
        Returns: {
          installment_id: string
          numero: string
          party_id: string
          saldo_cents: number
          title_id: string
          valor_cents: number
          vencimento: string
        }[]
      }
      cob_pode: { Args: { _u: string }; Returns: boolean }
      cob_pode_ler: { Args: { _u: string }; Returns: boolean }
      cob_prioridade: {
        Args: { _maior_atraso: number; _vencido_cents: number }
        Returns: number
      }
      cob_promessa_cancelar: {
        Args: { _id: string; _motivo: string }
        Returns: undefined
      }
      cob_promessa_criar: {
        Args: {
          _data: string
          _obs: string
          _parcelas: string[]
          _party: string
          _valor: number
        }
        Returns: string
      }
      cob_registrar: {
        Args: {
          _obs: string
          _parcelas?: string[]
          _party: string
          _resultado: string
          _tipo: string
        }
        Returns: string
      }
      cob_regua_executar: { Args: Record<PropertyKey, never>; Returns: Json }
      cob_simulacao_excluir: {
        Args: { _id: string; _motivo: string }
        Returns: undefined
      }
      cob_simulacao_salvar: {
        Args: { _dados: Json; _party: string }
        Returns: string
      }
      cob_simulacao_status: {
        Args: { _id: string; _motivo: string; _status: string }
        Returns: undefined
      }
      cob_suspender: {
        Args: { _motivo: string; _party: string; _suspensa: boolean }
        Returns: undefined
      }
      cob_tarefa_concluir: { Args: { _id: string }; Returns: undefined }
      cob_tarefa_criar: {
        Args: { _party: string; _titulo: string; _vence: string }
        Returns: string
      }
      cob_termos_confissao: {
        Args: { _sims: string[] }
        Returns: {
          assinado_em: string
          criado_em: string
          enviado_whatsapp: boolean
          sign_url: string
          simulacao_id: string
          status: string
        }[]
      }
      cob_vincular_asaas_fiado: {
        Args: { _actor: string; _desde?: string }
        Returns: Json
      }
      codigo_leitura_norm: {
        Args: { _c: string; _sem_u?: boolean }
        Returns: string
      }
      colab_acesso_ativo_definir: {
        Args: { _actor: string; _ativo: boolean; _user_id: string }
        Returns: undefined
      }
      colab_acesso_registrar: {
        Args: {
          _actor: string
          _codigo: string
          _party_id: string
          _user_id: string
        }
        Returns: undefined
      }
      colab_acesso_usuario_definir: {
        Args: { _actor: string; _user_id: string; _usuario: string }
        Returns: undefined
      }
      colab_caps_permitidas: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      colab_conta: { Args: Record<PropertyKey, never>; Returns: boolean }
      colab_cycle_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      colab_cycle_ok: { Args: { _id: string }; Returns: boolean }
      colab_direta_party_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      colab_direta_pode: { Args: Record<PropertyKey, never>; Returns: boolean }
      colab_escopo_definir: {
        Args: {
          _actor: string
          _pracas: string[]
          _rede_toda: boolean
          _reps: string[]
          _user_id: string
        }
        Returns: undefined
      }
      colab_escopo_meu: {
        Args: Record<PropertyKey, never>
        Returns: {
          atualizado_por: string | null
          pracas: string[]
          rede_toda: boolean
          representantes: string[]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "colab_escopos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      colab_exigir_master: { Args: { _actor: string }; Returns: undefined }
      colab_kit_reserva_criar_interna: {
        Args: {
          _expires_at: string
          _idempotency_key?: string
          _location_id: string
          _note?: string
          _origin?: string
          _party_id?: string
          _quantity: number
          _reference?: string
          _variant_id: string
        }
        Returns: Json
      }
      colab_kit_reserva_liberar_interna: {
        Args: {
          _cancelar?: boolean
          _idempotency_key?: string
          _reason?: string
          _reservation_id: string
        }
        Returns: Json
      }
      colab_legacy_cli_ok: { Args: { _cod: number }; Returns: boolean }
      colab_legacy_rem_ok: { Args: { _numero: number }; Returns: boolean }
      colab_legacy_rep_codigos: {
        Args: Record<PropertyKey, never>
        Returns: number[]
      }
      colab_legacy_rep_ok: { Args: { _codigo: number }; Returns: boolean }
      colab_login_ok: { Args: { _user: string }; Returns: undefined }
      colab_login_par: { Args: { _t: string }; Returns: Json }
      colab_login_reservar: { Args: { _codigo: string }; Returns: string }
      colab_meu_escopo: { Args: Record<PropertyKey, never>; Returns: Json }
      colab_modulos_definir: {
        Args: {
          _actor: string
          _caps: string[]
          _financeiro: boolean
          _user_id: string
        }
        Returns: string[]
      }
      colab_party_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      colab_party_ok: { Args: { _id: string }; Returns: boolean }
      colab_praca_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      colab_praca_ok: { Args: { _id: string }; Returns: boolean }
      colab_pracas_extra: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      colab_proximo_codigo: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      colab_rede_toda: { Args: Record<PropertyKey, never>; Returns: boolean }
      colab_rem_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      colab_rem_ok: { Args: { _id: string }; Returns: boolean }
      colab_rep: { Args: Record<PropertyKey, never>; Returns: string }
      colab_reps: { Args: Record<PropertyKey, never>; Returns: string[] }
      colab_restrita: { Args: Record<PropertyKey, never>; Returns: boolean }
      colab_tem_carteira: { Args: Record<PropertyKey, never>; Returns: boolean }
      colab_usuario_sugerir: {
        Args: { _nome: string; _user?: string }
        Returns: string
      }
      colaborador_situacao_definir: {
        Args: { _ativo: boolean; _party: string }
        Returns: Json
      }
      comercial_ajuste: {
        Args: { _contado: number; _item: string; _motivo: string }
        Returns: Json
      }
      comercial_entrada: {
        Args: {
          _chave: string
          _custo_unit_cents: number
          _documento: string
          _fornecedor: string
          _item: string
          _obs: string
          _qtd: number
        }
        Returns: Json
      }
      comercial_item_salvar: {
        Args: { _dados: Json; _id: string }
        Returns: Json
      }
      comercial_itens_lista: {
        Args: { _busca?: string; _inativos?: boolean }
        Returns: Json
      }
      comercial_maleta_adicionar: {
        Args: { _chave: string; _cycle: string; _itens: Json; _obs: string }
        Returns: Json
      }
      comercial_maleta_estornar: {
        Args: { _motivo: string; _movimento: string }
        Returns: Json
      }
      comercial_maleta_ler: { Args: { _cycle: string }; Returns: Json }
      comercial_mov_gravar: {
        Args: {
          _chave: string
          _custo: number
          _cycle: string
          _documento: string
          _estorno_de: string
          _fornecedor: string
          _item: string
          _obs: string
          _party: string
          _qtd: number
          _tipo: string
        }
        Returns: string
      }
      comercial_movimentos_lista: {
        Args: { _item?: string; _limite?: number }
        Returns: Json
      }
      comercial_pode: { Args: { _acao: string }; Returns: boolean }
      comercial_produto_absorver: {
        Args: { _product: string }
        Returns: number
      }
      comercial_produtos: { Args: Record<PropertyKey, never>; Returns: Json }
      comissao_faixas_leitura: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      comissao_manual_reincluir: {
        Args: { _title: string }
        Returns: undefined
      }
      comissao_pelas_faixas: { Args: { _vendido_cents: number }; Returns: Json }
      comissoes_consultoras: {
        Args: { _ate: string; _busca?: string; _de: string; _remessa?: number }
        Returns: Json
      }
      comissoes_dre_conferencia: {
        Args: { _ate: string; _de: string }
        Returns: Json
      }
      comissoes_manuais_guardar: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      compras_exigir: { Args: { _acao: string }; Returns: undefined }
      compras_fornecedores: { Args: Record<PropertyKey, never>; Returns: Json }
      confirm_stock_reservation: {
        Args: {
          _idempotency_key?: string
          _note?: string
          _reason_code?: string
          _reference?: string
          _reservation_id: string
        }
        Returns: Json
      }
      consultant_home: { Args: Record<PropertyKey, never>; Returns: Json }
      consultant_order_combinado_set: {
        Args: {
          _forma: string
          _order: string
          _parcelas: number
          _vencimento: string
        }
        Returns: Json
      }
      consultant_order_create: {
        Args: { _client: string; _idempotency_key: string; _itens: Json }
        Returns: Json
      }
      consultant_pieces: {
        Args: Record<PropertyKey, never>
        Returns: {
          cycle_id: string
          disponivel: number
          maleta: string
          media_id: string
          preco_cents: number
          produto: string
          variant_id: string
          variante: string
        }[]
      }
      consultant_profile_salvar: {
        Args: { _dados: Json; _party: string }
        Returns: Json
      }
      consultora_aceite_dados: { Args: { _cycle: string }; Returns: Json }
      consultora_aceites_pendentes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_acertos_historico: { Args: { _party: string }; Returns: Json }
      consultora_acertos_vendas: {
        Args: { _party: string }
        Returns: {
          comissao_cents: number
          data: string
          estimada: boolean
          kits: number
          origem: string
          pecas_vendidas: number
          remessa: number
          vendido_cents: number
        }[]
      }
      consultora_acesso_mesmo_login: { Args: { _party: string }; Returns: Json }
      consultora_acesso_pode_definir: {
        Args: { _ator: string; _party: string }
        Returns: Json
      }
      consultora_acesso_situacao: { Args: { _party: string }; Returns: Json }
      consultora_aneis_tamanhos: { Args: { _party: string }; Returns: Json }
      consultora_aneis_tamanhos_dados: {
        Args: { _party: string }
        Returns: Json
      }
      consultora_asaas_preparar: {
        Args: { _actor: string; _payload: Json }
        Returns: Json
      }
      consultora_ativar: { Args: { _party: string }; Returns: Json }
      consultora_ativar_por_movimento: {
        Args: { _actor: string; _origem: string; _party: string }
        Returns: boolean
      }
      consultora_aviso_proxima_maleta: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_banhos_categoria: { Args: { _party: string }; Returns: Json }
      consultora_banhos_dados: { Args: { _party: string }; Returns: Json }
      consultora_carteira_seguir: {
        Args: {
          _cycle: string
          _origem: string
          _party: string
          _praca: string
          _rep: string
        }
        Returns: Json
      }
      consultora_cliente_compras: { Args: { _cliente: string }; Returns: Json }
      consultora_clientes_resumo: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_cobranca_ficha: { Args: { _party: string }; Returns: Json }
      consultora_cobranca_troca_concluir: {
        Args: { _forma: string; _order: string }
        Returns: Json
      }
      consultora_cobranca_troca_preparar: {
        Args: { _forma: string; _order: string; _parcelas: number }
        Returns: Json
      }
      consultora_cobrancas_asaas: { Args: { _party: string }; Returns: Json }
      consultora_cockpit_financeiro: { Args: { _party: string }; Returns: Json }
      consultora_codigo_proximo: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      consultora_comissao_tabela: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_consumo_comercial: { Args: { _party: string }; Returns: Json }
      consultora_debito_asaas_preparar: {
        Args: { _actor: string; _payload: Json }
        Returns: Json
      }
      consultora_debito_cobranca: {
        Args: { _installment: string }
        Returns: Json
      }
      consultora_financeiro_smalldata: {
        Args: { _party: string }
        Returns: Json
      }
      consultora_ganhos: { Args: Record<PropertyKey, never>; Returns: Json }
      consultora_historico_desvincular: {
        Args: { _id: string }
        Returns: undefined
      }
      consultora_historico_partes: {
        Args: { _party: string }
        Returns: string[]
      }
      consultora_historico_vendas: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_historico_vendas_equipe: {
        Args: { _party: string }
        Returns: Json
      }
      consultora_historico_vincular: {
        Args: {
          _destino: string
          _executar?: boolean
          _motivo: string
          _origem: string
        }
        Returns: Json
      }
      consultora_historico_vinculos_lista: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_incentivo: { Args: Record<PropertyKey, never>; Returns: Json }
      consultora_lembretes_vencimento: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          customer_name: string
          customer_phone: string
          dias: number
          order_id: string
          valor_cents: number
          vencimento: string
        }[]
      }
      consultora_limpar_conta_teste: {
        Args: {
          _confirmacao: string
          _lote: string
          _motivo: string
          _party: string
        }
        Returns: Json
      }
      consultora_links_cobranca: {
        Args: { _orders: string[] }
        Returns: {
          forma: string
          order_id: string
          url: string
          vencimento: string
        }[]
      }
      consultora_madrinha_definir: {
        Args: { _madrinha: string; _party: string }
        Returns: undefined
      }
      consultora_madrinha_ler: { Args: { _party: string }; Returns: Json }
      consultora_maleta_periodo: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_maletas: { Args: { _party: string }; Returns: Json }
      consultora_meu_financeiro: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_meu_historico: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_notas_e_fechamentos: {
        Args: { _party: string }
        Returns: Json
      }
      consultora_objetivo_calc: {
        Args: { _party: string; _ref: string }
        Returns: Json
      }
      consultora_pagamento_lembrete: {
        Args: { _order: string; _venc: string }
        Returns: Json
      }
      consultora_pagamento_registrar: {
        Args: { _charge: string; _order: string; _url: string }
        Returns: undefined
      }
      consultora_pagamento_situacao: { Args: { _order: string }; Returns: Json }
      consultora_pagamento_titulo: {
        Args: { _doc: string; _forma: string; _order: string; _venc: string }
        Returns: Json
      }
      consultora_pecas_buscar: {
        Args: { _banho?: string; _busca?: string; _categoria?: string }
        Returns: Json
      }
      consultora_pecas_extras: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      consultora_pedido_editar: {
        Args: { _itens?: Json; _order: string }
        Returns: Json
      }
      consultora_pedido_entregue: { Args: { _order: string }; Returns: Json }
      consultora_pedido_pago_dinheiro: {
        Args: { _order: string }
        Returns: Json
      }
      consultora_pode_receber_maleta: {
        Args: { _party: string }
        Returns: undefined
      }
      consultora_pos_venda_abrir: {
        Args: {
          _chave: string
          _excecao: boolean
          _fotos: Json
          _item: string
          _motivo: string
          _observacao: string
          _solucao: string
          _tipo: string
        }
        Returns: Json
      }
      consultora_pos_venda_analisar: {
        Args: { _id: string; _resposta: string; _status: string }
        Returns: undefined
      }
      consultora_pos_venda_prazo: { Args: { _order: string }; Returns: Json }
      consultora_remarcadas: { Args: Record<PropertyKey, never>; Returns: Json }
      consultora_rep_pela_praca: { Args: { _praca: string }; Returns: string }
      consultora_termo_casa: {
        Args: {
          _code: string
          _doc: string
          _nome: string
          _party: string
          _termo: string
        }
        Returns: boolean
      }
      consultora_vendido_ciclo: { Args: { _cycle: string }; Returns: Json }
      consultora_vendidos: {
        Args: { _ate?: string; _de?: string }
        Returns: Json
      }
      consultoras_acessos: {
        Args: { _busca?: string; _offset?: number }
        Returns: Json
      }
      consultoras_vinculo_smalldata: {
        Args: { _aplicar?: boolean }
        Returns: Json
      }
      consultoras_vinculo_smalldata_desfazer: {
        Args: { _lote: string }
        Returns: Json
      }
      contab_movimentos: { Args: { _ate: string; _de: string }; Returns: Json }
      contab_notas: {
        Args: {
          _ate: string
          _busca?: string
          _de: string
          _fonte?: string
          _operacao?: string
        }
        Returns: Json
      }
      contas_pagar_resumo: { Args: { _dia: string }; Returns: Json }
      contatos_duplicados_aplicar: {
        Args: { _confirmacao: string }
        Returns: Json
      }
      contatos_duplicados_desfazer: { Args: { _lote: string }; Returns: number }
      contatos_duplicados_previa: {
        Args: Record<PropertyKey, never>
        Returns: {
          manter_id: string
          manter_tipo: string
          nome: string
          numero: string
          party_id: string
          remover_ids: string[]
          remover_qtd: number
        }[]
      }
      convert_lead_to_consultant: {
        Args: { _lead_id: string; _party_id?: string }
        Returns: string
      }
      correios_debito_vencido: { Args: { _party: string }; Returns: number }
      correios_eh_servidor: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      correios_endereco: { Args: { _party: string }; Returns: Json }
      correios_entrega_confirmar: {
        Args: { _data: string; _envio: string; _motivo: string }
        Returns: Json
      }
      correios_envio_abrir: {
        Args: {
          _ambiente: string
          _ator: string
          _cycle: string
          _direcao: string
          _liberar_debito?: string
          _payload: Json
          _servico: string
          _valor_cents: number
        }
        Returns: string
      }
      correios_envio_acesso: { Args: { _id: string }; Returns: boolean }
      correios_envio_cancelar: {
        Args: { _ator: string; _id: string; _motivo: string }
        Returns: undefined
      }
      correios_envio_rastro: {
        Args: { _eventos: Json; _id: string }
        Returns: Json
      }
      correios_envio_resultado: {
        Args: {
          _codigo: string
          _erro: string
          _frete_cents: number
          _id: string
          _ok: boolean
          _prazo: number
          _prepostagem: string
          _resposta: Json
        }
        Returns: Json
      }
      correios_envio_rotulo: {
        Args: { _id: string; _path: string }
        Returns: undefined
      }
      correios_maleta_dados: {
        Args: { _cycle: string; _direcao: string }
        Returns: Json
      }
      correios_maleta_individualizar: {
        Args: { _cycle: string }
        Returns: string
      }
      correios_painel: { Args: { _cycle?: string }; Returns: Json }
      correios_para_rastrear: {
        Args: { _limite?: number }
        Returns: {
          ambiente: string
          auto_entregue_em: string | null
          auto_erro: string | null
          auto_expedida_em: string | null
          codigo_enviado_em: string | null
          codigo_objeto: string | null
          created_at: string
          criado_por: string | null
          cycle_id: string
          debito_cents: number | null
          debito_liberado_motivo: string | null
          direcao: string
          entrega_manual_em: string | null
          entrega_manual_motivo: string | null
          entrega_manual_por: string | null
          entregue_em: string | null
          erro: string | null
          eventos: NonNullable<Json>
          frete_cents: number | null
          id: string
          limite_postagem: string | null
          payload: NonNullable<Json>
          postado_em: string | null
          prazo_dias: number | null
          prepostagem_id: string | null
          previsto_entrega: string | null
          rastreado_em: string | null
          resposta: Json | null
          rotulo_path: string | null
          servico: string
          status: string
          updated_at: string
          valor_declarado_cents: number
        }[]
        SetofOptions: {
          from: "*"
          to: "correios_envios"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      correios_pode: { Args: Record<PropertyKey, never>; Returns: boolean }
      correios_volta_codigo_enviado: { Args: { _id: string }; Returns: Json }
      cpf_is_valid: { Args: { d: string }; Returns: boolean }
      cpf_mascarado: { Args: { _doc: string }; Returns: string }
      create_stock_reservation: {
        Args: {
          _expires_at: string
          _idempotency_key?: string
          _location_id: string
          _note?: string
          _origin?: string
          _party_id?: string
          _quantity: number
          _reference?: string
          _variant_id: string
        }
        Returns: Json
      }
      crm_archive: { Args: { _lead: string; _nota?: string }; Returns: Json }
      crm_assign: { Args: { _lead: string; _user: string }; Returns: Json }
      crm_audit: {
        Args: { _action: string; _lead: string; _payload: Json }
        Returns: undefined
      }
      crm_board: { Args: { _f?: Json }; Returns: Json }
      crm_busca_bate: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
          _q: string
        }
        Returns: boolean
      }
      crm_card: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      crm_detail: { Args: { _lead: string }; Returns: Json }
      crm_expansao_cidades: { Args: { _dias?: number }; Returns: Json }
      crm_fila_atendimento: {
        Args: { _f?: Json; _limite?: number }
        Returns: Json
      }
      crm_filtrar: {
        Args: { _f: Json }
        Returns: {
          id: string
        }[]
      }
      crm_followup_cancel: {
        Args: { _id: string; _motivo?: string }
        Returns: Json
      }
      crm_followup_complete: {
        Args: { _id: string; _outcome?: string }
        Returns: Json
      }
      crm_followup_create: {
        Args: {
          _assigned_to?: string
          _due_at: string
          _kind?: string
          _lead: string
          _note?: string
        }
        Returns: string
      }
      crm_followups_list: {
        Args: { _escopo?: string; _somente_meus?: boolean }
        Returns: Json
      }
      crm_lead_maleta: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      crm_lead_maleta_desvincular: {
        Args: { _lead: string; _motivo: string }
        Returns: Json
      }
      crm_lead_maleta_vincular: {
        Args: {
          _cycle: string
          _lead: string
          _motivo: string
          _party: string
          _referencia: string
        }
        Returns: Json
      }
      crm_lead_maleta_vincular_interno: {
        Args: {
          _ator: string
          _cycle: string
          _lead: string
          _lote: string
          _motivo: string
          _party: string
          _referencia: string
        }
        Returns: Json
      }
      crm_list: {
        Args: { _f?: Json; _limit?: number; _offset?: number }
        Returns: Json
      }
      crm_log: {
        Args: {
          _actor?: string
          _kind: string
          _lead: string
          _meta?: Json
          _note?: string
          _title: string
        }
        Returns: undefined
      }
      crm_mark_lost: {
        Args: { _lead: string; _nota?: string; _reason: string }
        Returns: Json
      }
      crm_mark_won: { Args: { _lead: string; _nota?: string }; Returns: Json }
      crm_metrics: {
        Args: { _ate?: string; _canal?: string; _de?: string }
        Returns: Json
      }
      crm_move_stage: {
        Args: { _lead: string; _note?: string; _stage: string }
        Returns: Json
      }
      crm_normalize_source: { Args: { _tracking: Json }; Returns: string }
      crm_note_add: { Args: { _body: string; _lead: string }; Returns: string }
      crm_note_edit: { Args: { _body: string; _note: string }; Returns: Json }
      crm_options: { Args: Record<PropertyKey, never>; Returns: Json }
      crm_parse_ua: { Args: { _ua: string }; Returns: Json }
      crm_radar: { Args: Record<PropertyKey, never>; Returns: Json }
      crm_refresh_next: { Args: { _lead: string }; Returns: undefined }
      crm_reopen: { Args: { _lead: string; _nota?: string }; Returns: Json }
      crm_representantes: { Args: Record<PropertyKey, never>; Returns: Json }
      crm_require: { Args: { _cap: string }; Returns: undefined }
      crm_set_priority: {
        Args: { _lead: string; _priority: string }
        Returns: Json
      }
      crm_source_from_referrer: { Args: { _ref: string }; Returns: string }
      crm_source_from_user_agent: { Args: { _ua: string }; Returns: string }
      crm_stage_reorder: { Args: { _ordem: Json }; Returns: Json }
      crm_stage_save: { Args: { _payload: Json }; Returns: string }
      crm_tag_save: { Args: { _payload: Json }; Returns: string }
      crm_tag_set: {
        Args: { _aplicar: boolean; _lead: string; _tag: string }
        Returns: Json
      }
      crm_teste_resumo: { Args: { _lead: string }; Returns: Json }
      crm_touch_contact: { Args: { _lead: string }; Returns: undefined }
      crm_ultimo_envio: {
        Args: { _criado: string; _lead: string }
        Returns: string
      }
      crm_whatsapp_click: { Args: { _lead: string }; Returns: Json }
      doc_canon: { Args: { v: string }; Returns: string }
      doc_is_valid: { Args: { v: string }; Returns: boolean }
      documentos_assinados_da_pessoa: {
        Args: { _party: string }
        Returns: Json
      }
      documentos_pode_ver: { Args: { _party: string }; Returns: boolean }
      e_vendedora_interna: { Args: { _user: string }; Returns: boolean }
      ean13_check_digit: { Args: { _body12: string }; Returns: string }
      ensure_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          full_name: string | null
          id: string
          is_active: boolean
          job_title: string | null
          party_id: string | null
          phone: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      estoque_produtos_lista: {
        Args: {
          _busca?: string
          _categoria?: string
          _filtro?: string
          _limite?: number
        }
        Returns: Json
      }
      estoque_reservas_presas: { Args: { _aplicar?: boolean }; Returns: Json }
      etiqueta_calibracao_ler: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      etiqueta_calibracao_salvar: { Args: { _cfg: Json }; Returns: Json }
      expire_reservations_internal: {
        Args: { _location?: string; _variant?: string }
        Returns: number
      }
      expire_stock_reservations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      extra_correios_abrir: {
        Args: {
          _ambiente: string
          _ator: string
          _movement: string
          _payload: Json
          _servico: string
          _valor_cents: number
        }
        Returns: string
      }
      extra_correios_cancelar: {
        Args: { _ator: string; _id: string; _motivo: string }
        Returns: undefined
      }
      extra_correios_dados: { Args: { _movement: string }; Returns: Json }
      extra_correios_rastro: {
        Args: { _eventos: Json; _id: string }
        Returns: Json
      }
      extra_correios_resultado: {
        Args: {
          _codigo: string
          _erro: string
          _frete_cents: number
          _id: string
          _ok: boolean
          _prazo: number
          _prepostagem: string
          _resposta: Json
        }
        Returns: Json
      }
      extra_correios_resumo: { Args: { _movement: string }; Returns: Json }
      extra_correios_rotulo: {
        Args: { _id: string; _path: string }
        Returns: undefined
      }
      familia_garantir_categorias_padrao: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      familia_reajustar_fixa: {
        Args: { _a_partir: string; _id: string; _novo_valor: number }
        Returns: string
      }
      fin_account_auditoria: { Args: { _account: string }; Returns: Json }
      fin_account_cockpit: {
        Args: {
          _account: string
          _ate: string
          _de: string
          _limit?: number
          _offset?: number
          _q?: string
        }
        Returns: Json
      }
      fin_account_create: { Args: { _payload: Json }; Returns: string }
      fin_account_detail: { Args: { _account: string }; Returns: Json }
      fin_account_excluir: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      fin_account_update: {
        Args: { _account: string; _payload: Json }
        Returns: undefined
      }
      fin_accounts_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      fin_acknowledge: {
        Args: {
          _contestado: number
          _motivo: string
          _reconhecido: number
          _title: string
        }
        Returns: string
      }
      fin_approval_rule: { Args: Record<PropertyKey, never>; Returns: Json }
      fin_asaas_abertas: {
        Args: { _corte: string }
        Returns: {
          due_date: string
          id: string
          pessoa_chave: string
          value_cents: number
        }[]
      }
      fin_asaas_conferencia: { Args: { _conta?: string }; Returns: Json }
      fin_asaas_extrato_autoconciliar: {
        Args: { _payment: string }
        Returns: Json
      }
      fin_audit_list: { Args: { _filtros?: Json }; Returns: Json }
      fin_auditoria_asaas_duplicidade: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fin_auditoria_tarifa_conciliacao: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fin_cartao_classificar: { Args: { _itens: Json }; Returns: number }
      fin_cartao_config_set: {
        Args: { _account: string; _payload: Json }
        Returns: undefined
      }
      fin_cartao_criar: { Args: { _payload: Json }; Returns: string }
      fin_cartao_fatura_abrir: {
        Args: { _account: string; _referencia: string; _vencimento: string }
        Returns: string
      }
      fin_cartao_fatura_detalhe: { Args: { _fatura: string }; Returns: Json }
      fin_cartao_fechar: {
        Args: { _fatura: string; _payload: Json }
        Returns: string
      }
      fin_cartao_importar: {
        Args: { _fatura: string; _linhas: Json }
        Returns: Json
      }
      fin_cartao_lancamento_excluir: {
        Args: { _id: string; _motivo: string }
        Returns: undefined
      }
      fin_cartao_painel: { Args: { _account: string }; Returns: Json }
      fin_cartao_reabrir: {
        Args: { _fatura: string; _motivo: string }
        Returns: undefined
      }
      fin_cashflow: { Args: { _filtros?: Json }; Returns: Json }
      fin_cashflow_detail: { Args: { _filtros: Json }; Returns: Json }
      fin_chart_list: { Args: { _filtros?: Json }; Returns: Json }
      fin_chart_save: { Args: { _payload: Json }; Returns: string }
      fin_chart_toggle: {
        Args: { _ativo: boolean; _id: string }
        Returns: undefined
      }
      fin_cheque_desfazer: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      fin_cheque_entrada_avulsa: { Args: { _cheque: string }; Returns: string }
      fin_cheque_ligar_baixa: {
        Args: { _cheque: string; _motivo: string; _titulo: string }
        Returns: Json
      }
      fin_cheque_ligar_baixa_nucleo: {
        Args: {
          _ator: string
          _cheque: string
          _installment: string
          _motivo: string
        }
        Returns: Json
      }
      fin_cheque_mudar: {
        Args: { _id: string; _para: string; _payload: Json }
        Returns: undefined
      }
      fin_cheque_registrar: { Args: { _payload: Json }; Returns: string }
      fin_cheques_conciliados_sem_marcar: {
        Args: { _aplicar?: boolean }
        Returns: Json
      }
      fin_cheques_lista: {
        Args: { _q?: string; _status?: string }
        Returns: Json
      }
      fin_classificacoes: { Args: { _filtros?: Json }; Returns: Json }
      fin_conta_compensacao: { Args: { _entidade: string }; Returns: string }
      fin_cost_center_list: { Args: { _filtros?: Json }; Returns: Json }
      fin_cost_center_save: { Args: { _payload: Json }; Returns: string }
      fin_cost_center_toggle: {
        Args: { _ativo: boolean; _id: string }
        Returns: undefined
      }
      fin_dfc: { Args: { _ate: string; _de: string }; Returns: Json }
      fin_dias_uteis_entre: {
        Args: { _ate: string; _de: string }
        Returns: number
      }
      fin_divida_liquidar: {
        Args: { _installment: string; _motivo: string; _title: string }
        Returns: Json
      }
      fin_doc_mascarar: { Args: { _d: string }; Returns: string }
      fin_dre: { Args: { _filtros?: Json }; Returns: Json }
      fin_dre_base: {
        Args: {
          _ate: string
          _cc: string
          _de: string
          _ent: string
          _regime: string
        }
        Returns: {
          cc: string
          chart_id: string
          codigo: string
          contraparte: string
          data: string
          descricao: string
          direction: string
          natureza: string
          nome: string
          origem: string
          ref_id: string
          title_id: string
          valor_cents: number
        }[]
      }
      fin_dre_detalhe: { Args: { _filtros: Json }; Returns: Json }
      fin_dre_gerencial: { Args: { _filtros: Json }; Returns: Json }
      fin_dre_mapa_set: {
        Args: { _chart: string; _linha: string }
        Returns: undefined
      }
      fin_encargos_contas: { Args: Record<PropertyKey, never>; Returns: Json }
      fin_encargos_contas_set: { Args: { _payload: Json }; Returns: Json }
      fin_estorno_data_set: {
        Args: {
          _data: string
          _esperada: string
          _motivo: string
          _settlement: string
        }
        Returns: Json
      }
      fin_expurgo_movimentos: {
        Args: { _ids: string[]; _lote: string; _motivo: string }
        Returns: Json
      }
      fin_expurgo_titulos_estornados: {
        Args: { _lote: string; _motivo: string; _titles: string[] }
        Returns: Json
      }
      fin_expurgo_transferencias: {
        Args: { _ids: string[]; _lote: string; _motivo: string }
        Returns: Json
      }
      fin_extrato_pessoas: { Args: { _lines: string[] }; Returns: Json }
      fin_fatia_lancar: { Args: { _payload: Json }; Returns: string }
      fin_fatias_conta: { Args: { _account: string }; Returns: Json }
      fin_fingerprint: { Args: { _intent: Json }; Returns: string }
      fin_hist_norm: { Args: { _t: string }; Returns: string }
      fin_historico_chave: { Args: { _h: string }; Returns: string }
      fin_import_ap_apply: {
        Args: { _limite?: number; _lote: string }
        Returns: Json
      }
      fin_import_ap_refs: { Args: { _lote: string }; Returns: undefined }
      fin_import_ap_slug: { Args: { _t: string }; Returns: string }
      fin_import_ar_apply: {
        Args: { _limite?: number; _lote: string }
        Returns: Json
      }
      fin_import_ar_refs: { Args: { _lote: string }; Returns: undefined }
      fin_installment_competencia_set: {
        Args: { _competencia: string; _installment: string; _motivo: string }
        Returns: Json
      }
      fin_installment_editar: {
        Args: {
          _installment: string
          _motivo: string
          _valor_cents: number
          _vencimento: string
        }
        Returns: Json
      }
      fin_installment_refresh: {
        Args: { _installment: string }
        Returns: undefined
      }
      fin_installment_saldo: { Args: { _installment: string }; Returns: number }
      fin_installments_list: {
        Args: {
          _ate?: string
          _de?: string
          _direction: string
          _limit?: number
          _offset?: number
          _rep?: string
          _search?: string
          _situacao?: string
        }
        Returns: Json
      }
      fin_judicial_por_historico: { Args: { _h: string }; Returns: Json }
      fin_linha_livre_transferencia: {
        Args: { _line: string }
        Returns: boolean
      }
      fin_liquidacoes_list: {
        Args: {
          _ate: string
          _de: string
          _direction: string
          _limit?: number
          _offset?: number
        }
        Returns: Json
      }
      fin_mesa_alvara_conciliar: {
        Args: {
          _acordo: string
          _juros_confirmados?: number
          _line: string
          _numero: number
        }
        Returns: Json
      }
      fin_mesa_alvara_conciliar_lote: {
        Args: {
          _acordo: string
          _juros_confirmados?: number
          _lines: string[]
          _numero: number
        }
        Returns: Json
      }
      fin_mesa_alvaras: {
        Args: { _busca?: string; _line: string }
        Returns: Json
      }
      fin_mesa_baixas_existentes: {
        Args: { _busca?: string; _line_id: string }
        Returns: Json
      }
      fin_mesa_centros: { Args: Record<PropertyKey, never>; Returns: Json }
      fin_mesa_contrapartes: { Args: { _busca?: string }; Returns: Json }
      fin_mesa_desligar_transferencia: {
        Args: { _line_id: string; _motivo: string }
        Returns: Json
      }
      fin_mesa_dividas_pessoa: { Args: { _party: string }; Returns: Json }
      fin_mesa_ligar_transferencia: {
        Args: { _line_id: string; _observacao?: string; _transfer_id: string }
        Returns: Json
      }
      fin_mesa_nova_transferencia: {
        Args: {
          _contra_line_id?: string
          _line_id: string
          _observacao?: string
          _outra_conta: string
        }
        Returns: Json
      }
      fin_mesa_novo_conciliar: { Args: { _payload: Json }; Returns: Json }
      fin_mesa_palpite: { Args: { _line: string }; Returns: Json }
      fin_mesa_por_documento: { Args: { _line: string }; Returns: Json }
      fin_mesa_titulo_da_parcela: { Args: { _inst: string }; Returns: Json }
      fin_mesa_transferencia_sugestao: {
        Args: { _line_id: string }
        Returns: Json
      }
      fin_mesa_transferencias: {
        Args: { _busca?: string; _line_id: string }
        Returns: Json
      }
      fin_microtarifas_conciliar: {
        Args: { _ate?: string; _conta: string }
        Returns: Json
      }
      fin_microtarifas_previa: {
        Args: { _ate?: string; _conta: string }
        Returns: Json
      }
      fin_microtarifas_tipos: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      fin_orcamento_salvar: {
        Args: { _linhas: Json; _origem?: string }
        Returns: Json
      }
      fin_overview: { Args: { _ate?: string; _de?: string }; Returns: Json }
      fin_pagar_faixas: { Args: Record<PropertyKey, never>; Returns: Json }
      fin_pagar_receber: {
        Args: {
          _ate?: string
          _de?: string
          _limit?: number
          _natureza?: string
          _offset?: number
          _origem?: string
          _search?: string
          _situacao?: string
        }
        Returns: Json
      }
      fin_parcela_posicao: {
        Args: { _corte: string }
        Returns: {
          ajustes_cents: number
          competencia: string
          direction: Database["public"]["Enums"]["fin_direction"]
          installment_id: string
          liquidado_cents: number
          saldo_cents: number
          title_id: string
          valor_cents: number
          vencimento: string
        }[]
      }
      fin_payment_method_save: { Args: { _payload: Json }; Returns: string }
      fin_payment_method_toggle: {
        Args: { _ativo: boolean; _id: string }
        Returns: undefined
      }
      fin_pedido_consultora_aguardando: {
        Args: { _title: string }
        Returns: boolean
      }
      fin_periodo_data_aberta: {
        Args: { _data: string; _ent: string }
        Returns: string
      }
      fin_periodo_emissao_ajustada: {
        Args: { _original: string; _title: string }
        Returns: undefined
      }
      fin_periodo_fechado: {
        Args: { _data: string; _ent: string }
        Returns: boolean
      }
      fin_periodo_fechar: {
        Args: { _ent: string; _mes: string; _motivo: string }
        Returns: Json
      }
      fin_periodo_nota: {
        Args: { _data: string; _ent: string }
        Returns: string
      }
      fin_periodo_reabrir: {
        Args: { _ent: string; _mes: string; _motivo: string }
        Returns: Json
      }
      fin_periodo_rotulo: {
        Args: { _descricao: string; _numero: string; _party: string }
        Returns: string
      }
      fin_projecao_diaria: {
        Args: { _dias?: number; _fiado_pct?: number }
        Returns: Json
      }
      fin_reconcile: { Args: { _payload: Json }; Returns: Json }
      fin_reconcile_baixa_existente: {
        Args: {
          _idempotency_key?: string
          _line_ids: string[]
          _observacao?: string
          _settlement: string
        }
        Returns: Json
      }
      fin_reconcile_chave_livre: { Args: { _key: string }; Returns: string }
      fin_reconcile_undo: {
        Args: { _motivo: string; _reconciliation: string }
        Returns: string
      }
      fin_representantes_filtro: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fin_safe_date: { Args: { _t: string }; Returns: string }
      fin_saldo_conta: {
        Args: { _ate: string; _conta: string }
        Returns: number
      }
      fin_settings_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      fin_settlement_create: { Args: { _payload: Json }; Returns: Json }
      fin_settlement_create_ajustes: { Args: { _payload: Json }; Returns: Json }
      fin_settlement_reverse: {
        Args: { _motivo: string; _settlement: string }
        Returns: string
      }
      fin_settlement_reverse_data: {
        Args: { _data: string; _motivo: string; _settlement: string }
        Returns: string
      }
      fin_statement_file_register: { Args: { _payload: Json }; Returns: Json }
      fin_statement_line_flag: {
        Args: { _line: string; _motivo: string; _status: string }
        Returns: undefined
      }
      fin_statement_lines_list: { Args: { _filtros: Json }; Returns: Json }
      fin_statement_lines_stage: {
        Args: { _import: string; _lines: Json }
        Returns: Json
      }
      fin_statement_overview: { Args: { _filtros: Json }; Returns: Json }
      fin_statement_suggest: { Args: { _line: string }; Returns: Json }
      fin_test_isolate_accounts: {
        Args: { _ids: string[]; _marca: string }
        Returns: Json
      }
      fin_texto_conta_propria: { Args: { _txt: string }; Returns: boolean }
      fin_title_approve: {
        Args: { _motivo?: string; _title: string }
        Returns: undefined
      }
      fin_title_cancel: {
        Args: { _motivo: string; _title: string }
        Returns: undefined
      }
      fin_title_classify: { Args: { _payload: Json }; Returns: Json }
      fin_title_create: { Args: { _payload: Json }; Returns: string }
      fin_title_descricao_atualizar: {
        Args: { _descricao: string; _motivo?: string; _title: string }
        Returns: Json
      }
      fin_title_detail: { Args: { _title: string }; Returns: Json }
      fin_title_reject: {
        Args: { _motivo: string; _title: string }
        Returns: undefined
      }
      fin_title_submit: { Args: { _title: string }; Returns: undefined }
      fin_titles_list: {
        Args: {
          _ate?: string
          _cc?: string
          _chart?: string
          _de?: string
          _direction: string
          _entidade?: string
          _limit?: number
          _offset?: number
          _rep?: string
          _search?: string
          _sem_classificacao?: boolean
          _situacao?: string
          _status?: string
        }
        Returns: Json
      }
      fin_titles_pending: {
        Args: { _limit?: number; _offset?: number }
        Returns: Json
      }
      fin_transf_criar_interno: {
        Args: {
          _ator: string
          _chave: string
          _data: string
          _from: string
          _motivo: string
          _ref: string
          _to: string
          _valor: number
        }
        Returns: string
      }
      fin_transf_ligar_interno: {
        Args: { _ator: string; _line: string; _obs: string; _transfer: string }
        Returns: string
      }
      fin_transfer_create: { Args: { _payload: Json }; Returns: string }
      fin_transfer_reverse: {
        Args: { _motivo: string; _transfer: string }
        Returns: string
      }
      fin_transferencia_contras: {
        Args: { _line: string }
        Returns: {
          conta: string
          data: string
          financial_account_id: string
          historico: string
          line_id: string
          propria: boolean
          valor_cents: number
        }[]
      }
      fin_transferencia_extrato_desfazer: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      fin_transferencias_extrato_painel: {
        Args: { _dias?: number }
        Returns: Json
      }
      fin_transferencias_importar: {
        Args: { _lote: string; _rows: Json }
        Returns: Json
      }
      fin_transferencias_parear_agora: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fin_transferencias_parear_nucleo: {
        Args: { _ator: string; _limite?: number }
        Returns: Json
      }
      fin_transfers_list: { Args: { _ate: string; _de: string }; Returns: Json }
      fin_unaccent_lower: { Args: { _t: string }; Returns: string }
      fin_validar_classificacao: {
        Args: {
          _cc: string
          _chart: string
          _conta: string
          _dir: Database["public"]["Enums"]["fin_direction"]
          _entidade: string
          _pm: string
        }
        Returns: undefined
      }
      fin_varredura_automatica: {
        Args: { _historico: string }
        Returns: boolean
      }
      find_party_duplicates: {
        Args: { _contact?: string; _doc?: string; _ignore?: string }
        Returns: {
          code: string
          display_name: string
          doc_masked: string
          id: string
          legal_name: string
          motivo: string
          status: Database["public"]["Enums"]["party_status"]
        }[]
      }
      fiscal_fila_proximos: { Args: { _limite?: number }; Returns: Json }
      fiscal_fila_resultado: {
        Args: { _erro: string; _id: number; _ok: boolean }
        Returns: undefined
      }
      fiscal_focus_acerto_dados: { Args: { _cycle: string }; Returns: Json }
      fiscal_focus_ambiente: { Args: { _cycle: string }; Returns: string }
      fiscal_focus_conferida: { Args: { _ref: string }; Returns: undefined }
      fiscal_focus_dados: {
        Args: { _itens: Json; _party: string }
        Returns: Json
      }
      fiscal_focus_eh_servidor: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      fiscal_focus_email_marcar: {
        Args: { _email: string; _ok: boolean; _ref: string }
        Returns: undefined
      }
      fiscal_focus_email_pendentes: {
        Args: { _limite?: number }
        Returns: Json
      }
      fiscal_focus_emitente: { Args: Record<PropertyKey, never>; Returns: Json }
      fiscal_focus_envio: { Args: { _ref: string }; Returns: Json }
      fiscal_focus_envio_acerto_registrar: {
        Args: {
          _ambiente: string
          _ator: string
          _cycle: string
          _operacao: string
          _party: string
          _payload: Json
          _ref: string
          _ref_origem: string
        }
        Returns: Json
      }
      fiscal_focus_envio_maleta_registrar: {
        Args: {
          _ambiente: string
          _ator: string
          _composicao_versao: number
          _cycle: string
          _party: string
          _payload: Json
          _ref: string
          _variantes?: string[]
        }
        Returns: Json
      }
      fiscal_focus_envio_registrar: {
        Args: {
          _ambiente: string
          _ator: string
          _operacao: string
          _party: string
          _payload: Json
          _ref: string
          _ref_origem: string
        }
        Returns: Json
      }
      fiscal_focus_envios_lista: { Args: { _limite?: number }; Returns: Json }
      fiscal_focus_exigir_servidor: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      fiscal_focus_maleta_dados: { Args: { _cycle: string }; Returns: Json }
      fiscal_focus_notas_maletas: { Args: { _cycles: string[] }; Returns: Json }
      fiscal_focus_pendentes_conferir: {
        Args: { _limite?: number }
        Returns: Json
      }
      fiscal_focus_pode: { Args: { _acao?: string }; Returns: boolean }
      fiscal_focus_pode_danfe: { Args: { _ref: string }; Returns: boolean }
      fiscal_focus_pode_maleta: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      fiscal_focus_producao_ativa: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      fiscal_focus_retorno: {
        Args: {
          _dedupe?: string
          _fonte: string
          _ref: string
          _resposta: Json
        }
        Returns: Json
      }
      fiscal_inutilizacao_faixa_motivo: {
        Args: { _ambiente: string; _fim: number; _ini: number; _serie: string }
        Returns: string
      }
      fiscal_inutilizacao_registrar: {
        Args: {
          _ambiente: string
          _fim: number
          _ini: number
          _justificativa: string
          _refs: string[]
          _resposta: Json
          _serie: string
          _usuario: string
        }
        Returns: Json
      }
      fiscal_inutilizacoes_lista: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fiscal_numeros_pulados: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fiscal_peca_codigo: { Args: { _variant: string }; Returns: string }
      fiscal_peca_descricao: { Args: { _variant: string }; Returns: string }
      fiscal_producao_definir: {
        Args: {
          _automatico: boolean
          _confirmacao?: string
          _email: string
          _ligar: boolean
          _piloto_kit: string
          _todas: boolean
        }
        Returns: Json
      }
      fiscal_producao_estado: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fiscal_prontidao: { Args: Record<PropertyKey, never>; Returns: Json }
      fiscal_recusa_conferir: {
        Args: {
          _numero?: string
          _observacao?: string
          _ref: string
          _resultado: string
        }
        Returns: Json
      }
      fiscal_recusa_incerta: {
        Args: {
          _mensagem: string
          _ref: string
          _status: string
          _status_sefaz: string
        }
        Returns: boolean
      }
      fiscal_recusas_conferidas_lista: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fiscal_recusas_incertas_pendentes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fiscal_roteiro_observado: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fiscal_troca_concluir: {
        Args: { _obs: string; _pendencia: string }
        Returns: Json
      }
      fiscal_troca_falhou: {
        Args: { _cancelar_falhou?: boolean; _erro: string; _pendencia: string }
        Returns: undefined
      }
      fiscal_troca_registrar: {
        Args: { _payload: Json; _pendencia: string; _ref: string }
        Returns: Json
      }
      fiscal_trocas_lista: { Args: Record<PropertyKey, never>; Returns: Json }
      fiscal_trocas_proximas: { Args: { _limite?: number }; Returns: Json }
      gen_protocol: { Args: { prefix: string }; Returns: string }
      geo_fila_proxima: {
        Args: { _ibge?: string; _limite?: number }
        Returns: {
          ativa: boolean
          city: string
          district: string
          geo_hash: string
          geo_precision: string
          geo_status: string
          ibge_city_code: string
          id: string
          latitude: number
          longitude: number
          postal_code: string
          street: string
          uf: string
        }[]
      }
      geo_fila_restantes: { Args: { _ibge?: string }; Returns: number }
      get_party_full: { Args: { _id: string }; Returns: Json }
      grant_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_capability: {
        Args: { _cap: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      historico_vendas_de: { Args: { _party: string }; Returns: Json }
      homolog_purge_v2: {
        Args: {
          _ator: string
          _confirmacao: string
          _idempotency_key: string
          _limites: Json
          _modo: string
          _motivo: string
          _prefixo: string
          _protegidos: string[]
          _rollback_id: string
        }
        Returns: Json
      }
      imp_data: { Args: { _v: string }; Returns: string }
      imp_texto: { Args: { _v: string }; Returns: string }
      imp_valor_cents: { Args: { _v: string }; Returns: number }
      import_audit: {
        Args: { _acao: string; _job: string; _payload: Json }
        Returns: undefined
      }
      import_barcode: { Args: { _v: string }; Returns: Json }
      import_entry_key: {
        Args: {
          _data: string
          _file: string
          _location: string
          _mode: string
          _ref: string
        }
        Returns: string
      }
      import_file_register: {
        Args: {
          _byte_size: number
          _column_count: number
          _content_type: string
          _file_name: string
          _headers: Json
          _parser: string
          _row_count: number
          _sha: string
        }
        Returns: Json
      }
      import_job_cancel: {
        Args: { _job: string; _motivo?: string }
        Returns: Json
      }
      import_job_counters: { Args: { _job: string }; Returns: Json }
      import_job_open: {
        Args: {
          _defaults: Json
          _dry_run?: boolean
          _file_name: string
          _file_size?: number
          _job_key: string
          _location_id?: string
          _mapping: Json
          _mode: string
          _operation_date?: string
          _reason_code?: string
          _reference?: string
          _responsible?: string
        }
        Returns: string
      }
      import_job_open2: {
        Args: {
          _correction_of?: string
          _defaults: Json
          _dry_run: boolean
          _file: string
          _location_id?: string
          _mapping: Json
          _mode: string
          _operation_date?: string
          _reason_code?: string
          _reference?: string
          _simulation_of?: string
          _template_id?: string
          _template_version?: number
        }
        Returns: Json
      }
      import_job_pause: { Args: { _job: string }; Returns: Json }
      import_job_preview: { Args: { _job: string }; Returns: Json }
      import_job_process: {
        Args: { _job: string; _limit?: number; _worker?: string }
        Returns: Json
      }
      import_job_promote: { Args: { _job: string }; Returns: Json }
      import_job_resume: { Args: { _job: string }; Returns: Json }
      import_job_seal: { Args: { _job: string }; Returns: Json }
      import_job_validate: {
        Args: { _job: string; _limit?: number }
        Returns: Json
      }
      import_money: { Args: { _v: string }; Returns: Json }
      import_pessoas: {
        Args: { _dry_run?: boolean; _papel: string; _rows: Json }
        Returns: Json
      }
      import_plating: { Args: { _v: string }; Returns: string }
      import_pode_produto: { Args: { _uid: string }; Returns: boolean }
      import_products_stock:
        | { Args: { _location_id: string; _rows: Json }; Returns: Json }
        | {
            Args: {
              _job_key?: string
              _location_id: string
              _mode?: string
              _rows: Json
            }
            Returns: Json
          }
      import_row_conflict: {
        Args: { _legado: string; _v: string }
        Returns: boolean
      }
      import_row_dup_in_file: {
        Args: {
          _ean: string
          _job: string
          _line: number
          _row: string
          _sku: string
        }
        Returns: boolean
      }
      import_rows_stage: {
        Args: { _job: string; _rows: Json }
        Returns: number
      }
      import_state_can: {
        Args: { _de: string; _para: string }
        Returns: boolean
      }
      import_supplier: { Args: { _v: string }; Returns: string }
      import_titulos: {
        Args: {
          _criar_contraparte?: boolean
          _direction: string
          _dry_run?: boolean
          _rows: Json
        }
        Returns: Json
      }
      indicacao_aprovadas: { Args: { _sponsor: string }; Returns: number }
      indicacao_painel_admin: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      indicacao_publica: { Args: { _code: string }; Returns: Json }
      indicada_situacao: {
        Args: {
          _lead: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: string
      }
      integration_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          cache_hits_24h: number
          erros_24h: number
          latencia_media_ms: number
          provider: string
          sucessos_24h: number
          total_24h: number
          ultima_ok: string
          ultimo_erro: string
          ultimo_erro_codigo: string
        }[]
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      kit_aceitar: {
        Args: { _cycle: string; _idempotency_key?: string; _itens: Json }
        Returns: Json
      }
      kit_aceite_administrativo: {
        Args: { _cycle: string; _motivo: string }
        Returns: Json
      }
      kit_acrescimo: { Args: { _cycle: string; _payload: Json }; Returns: Json }
      kit_acrescimo_auto_receber: {
        Args: { _movement: string }
        Returns: number
      }
      kit_acrescimo_confirmar: {
        Args: { _movement: string; _payload?: Json }
        Returns: Json
      }
      kit_acrescimo_via_alterar: {
        Args: {
          _esperada: string
          _motivo: string
          _movement: string
          _via: string
        }
        Returns: Json
      }
      kit_assinatura_evento: {
        Args: { _dedupe: string; _envelope: string; _evento: string }
        Returns: Json
      }
      kit_assinatura_falha: {
        Args: { _motivo: string; _request: string }
        Returns: Json
      }
      kit_assinatura_falha_download: {
        Args: { _motivo: string; _request: string }
        Returns: undefined
      }
      kit_assinatura_finalizar: {
        Args: { _request: string; _signed_path: string; _signed_sha256: string }
        Returns: Json
      }
      kit_assinatura_preparar: {
        Args: { _cycle: string; _idempotency_key: string; _itens: Json }
        Returns: Json
      }
      kit_assinatura_registrar_envio: {
        Args: { _payload: Json; _request: string }
        Returns: Json
      }
      kit_assinatura_situacao: { Args: { _cycle: string }; Returns: Json }
      kit_blocked_location: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      kit_board: {
        Args: { _filtros?: Json; _limit?: number; _offset?: number }
        Returns: Json
      }
      kit_conciliacao: { Args: { _cycle: string }; Returns: Json }
      kit_conferir: { Args: { _cycle: string; _note?: string }; Returns: Json }
      kit_consultora_doc: { Args: { _cycle: string }; Returns: Json }
      kit_consultora_info: { Args: { _cycle: string }; Returns: Json }
      kit_cycle_create: { Args: { _payload: Json }; Returns: Json }
      kit_cycle_in_scope: { Args: { _cycle_id: string }; Returns: boolean }
      kit_cycle_objetivo: { Args: { _cycle: string }; Returns: Json }
      kit_data_acerto: {
        Args: {
          _c: Omit<
            Database["public"]["Tables"]["kit_cycles"]["Row"],
            Database["public"]["Tables"]["kit_cycles"]["ComputedFields"]
          >
        }
        Returns: string
      }
      kit_debito_vencido: { Args: { _party: string }; Returns: number }
      kit_depositos_operacao: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          id: string
          name: string
        }[]
      }
      kit_detail: { Args: { _cycle: string }; Returns: Json }
      kit_devolver_custodia_representante: {
        Args: { _cycle: string; _motivo: string }
        Returns: Json
      }
      kit_divergencia_foto_registrar: {
        Args: { _cycle: string; _path: string; _variant: string }
        Returns: Json
      }
      kit_entrada_abrir: {
        Args: {
          _consultora: string
          _location: string
          _nota?: string
          _referencia: string
        }
        Returns: Json
      }
      kit_entrada_bipar: {
        Args: { _chave: string; _codigo: string; _entrada: string }
        Returns: Json
      }
      kit_entrada_concluir: { Args: { _entrada: string }; Returns: Json }
      kit_entrada_consultoras: {
        Args: { _busca?: string; _limit?: number }
        Returns: Json
      }
      kit_entrada_desfazer: { Args: { _item: string }; Returns: Json }
      kit_entrada_detalhe: { Args: { _entrada: string }; Returns: Json }
      kit_entrada_exigir: { Args: Record<PropertyKey, never>; Returns: string }
      kit_entradas_listar: { Args: { _limit?: number }; Returns: Json }
      kit_entrega_pelo_representante: {
        Args: { _cycle: string }
        Returns: boolean
      }
      kit_etiqueta_maleta_dados: { Args: { _cycle: string }; Returns: Json }
      kit_exige_pre_baixa_checar: {
        Args: { _consultora: string; _cycle: string; _remessa: string }
        Returns: undefined
      }
      kit_expedir: { Args: { _cycle: string; _payload?: Json }; Returns: Json }
      kit_historico: { Args: { _cycle: string }; Returns: Json }
      kit_idem_hash: {
        Args: {
          _cycle: string
          _from_loc: string
          _from_party: string
          _itens: Json
          _kind: string
          _to_loc: string
          _to_party: string
        }
        Returns: string
      }
      kit_identificacao_buscar: { Args: { _codigo: string }; Returns: string }
      kit_item_publish: {
        Args: { _cycle: string; _publicar: boolean; _variant: string }
        Returns: Json
      }
      kit_item_upsert: {
        Args: { _cycle: string; _qty: number; _variant: string }
        Returns: Json
      }
      kit_liberar_consultora: { Args: { _cycle: string }; Returns: Json }
      kit_location_ensure: { Args: { _kit_id: string }; Returns: string }
      kit_maleta_perdida: {
        Args: { _cycle: string; _data?: string; _motivo: string }
        Returns: Json
      }
      kit_movement_open: {
        Args: {
          _actor: string
          _cycle: string
          _from_loc: string
          _from_party: string
          _hash: string
          _idem: string
          _kind: string
          _note: string
          _status: string
          _to_loc: string
          _to_party: string
          _transfer: string
        }
        Returns: string
      }
      kit_pedido_dados: { Args: { _cycle: string }; Returns: Json }
      kit_preco: { Args: { _cycle: string; _variant: string }; Returns: number }
      kit_preco_da_consultora: {
        Args: { _party: string; _variant: string }
        Returns: number
      }
      kit_pular_acerto: {
        Args: { _cycle: string; _motivo: string; _nova?: string }
        Returns: Json
      }
      kit_reference_price: { Args: { _variant: string }; Returns: number }
      kit_require_cycle: { Args: { _cycle: string }; Returns: string }
      kit_require_manage: { Args: Record<PropertyKey, never>; Returns: string }
      kit_retorno: { Args: { _cycle: string; _payload: Json }; Returns: Json }
      kit_retorno_confirmar: {
        Args: { _movement: string; _payload?: Json }
        Returns: Json
      }
      kit_scope_all: { Args: Record<PropertyKey, never>; Returns: boolean }
      kit_testes_cancelar: {
        Args: {
          _ator: string
          _chave: string
          _executar?: boolean
          _motivo: string
          _plano: Json
        }
        Returns: Json
      }
      kit_totals_refresh: { Args: { _cycle: string }; Returns: undefined }
      kit_transfer_confirm: {
        Args: { _payload?: Json; _transfer: string }
        Returns: Json
      }
      kit_transfer_forward: {
        Args: { _cycle: string; _payload?: Json }
        Returns: Json
      }
      kit_ve_rede: { Args: Record<PropertyKey, never>; Returns: boolean }
      lara_assumir: {
        Args: { _assumir: boolean; _lead: string }
        Returns: undefined
      }
      lara_ativa: { Args: Record<PropertyKey, never>; Returns: boolean }
      lara_audio_concluir: {
        Args: { _erro?: string; _mensagem: string; _texto: string }
        Returns: Json
      }
      lara_audio_pegar: {
        Args: { _mensagem?: string; _n?: number }
        Returns: Json
      }
      lara_audio_registrar: {
        Args: { _mensagem: string; _midia: string }
        Returns: boolean
      }
      lara_contexto: { Args: { _lead: string }; Returns: Json }
      lara_conversa_ver: { Args: { _lead: string }; Returns: Json }
      lara_conversas_lista: {
        Args: { _busca?: string; _filtro?: string; _limite?: number }
        Returns: Json
      }
      lara_cpf_pedir: {
        Args: {
          _conteudo: Json
          _lead: string
          _registro: string
          _via: string
        }
        Returns: boolean
      }
      lara_cpf_pendentes: { Args: { _n?: number }; Returns: Json }
      lara_cpf_prazos: { Args: Record<PropertyKey, never>; Returns: number }
      lara_cpf_resposta: {
        Args: { _cpf: string; _lead: string }
        Returns: Json
      }
      lara_cpf_situacao: { Args: { _lead: string }; Returns: Json }
      lara_enfileirar: {
        Args: {
          _autor?: string
          _autor_id?: string
          _chave?: string
          _conteudo: Json
          _lead: string
          _quando?: string
          _registro: string
          _tipo: string
          _wa: string
        }
        Returns: string
      }
      lara_entrada: {
        Args: {
          _em?: string
          _texto: string
          _tipo: string
          _wa_id: string
          _wamid: string
        }
        Returns: Json
      }
      lara_fila_concluir: {
        Args: {
          _definitivo?: boolean
          _erro?: string
          _id: string
          _wamid: string
        }
        Returns: undefined
      }
      lara_fila_pegar: { Args: { _n?: number }; Returns: Json[] }
      lara_iniciar: { Args: { _lead: string }; Returns: Json }
      lara_iniciar_pendentes: { Args: { _n?: number }; Returns: number }
      lara_iniciar_protocolo: { Args: { _protocolo: string }; Returns: Json }
      lara_iniciar_registrado: { Args: { _lead: string }; Returns: Json }
      lara_ligar: { Args: { _ativa: boolean }; Returns: boolean }
      lara_nascimento_pedir: {
        Args: {
          _conteudo: Json
          _lead: string
          _registro: string
          _via: string
        }
        Returns: boolean
      }
      lara_nascimento_pendentes: { Args: { _n?: number }; Returns: Json }
      lara_nascimento_prazos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      lara_nascimento_resposta: {
        Args: { _data: string; _lead: string }
        Returns: Json
      }
      lara_nascimento_situacao: { Args: { _lead: string }; Returns: Json }
      lara_prazos: { Args: Record<PropertyKey, never>; Returns: Json }
      lara_pre_aprovada: { Args: { _lead: string }; Returns: undefined }
      lara_primeiro_nome: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: string
      }
      lara_regua: {
        Args: { _qualquer_hora?: boolean; _retomar_ok?: boolean }
        Returns: Json
      }
      lara_responder: {
        Args: { _lead: string; _texto: string }
        Returns: string
      }
      lara_revisao_pedir: {
        Args: { _lead: string; _texto: string }
        Returns: undefined
      }
      lara_status: {
        Args: { _erro?: string; _status: string; _wamid: string }
        Returns: undefined
      }
      lara_tel_chave: { Args: { _tel: string }; Returns: string }
      lara_teste_token: { Args: { _lead: string }; Returns: string }
      lara_transicao: {
        Args: {
          _como_conheceu?: string
          _estado?: string
          _humano_motivo?: string
          _lead: string
          _limpar_proxima?: boolean
          _opt_out?: boolean
          _proxima_em?: string
        }
        Returns: undefined
      }
      lara_wa: { Args: { _tel: string }; Returns: string }
      legado_acertos_distribuir: { Args: { _chaves: Json }; Returns: number }
      legado_bi_alertas: {
        Args: { _limite?: number; _praca?: number; _representante?: number }
        Returns: Json
      }
      legado_bi_base: {
        Args: {
          _ate: string
          _data?: string
          _de: string
          _praca: number
          _representante: number
        }
        Returns: {
          codcli: number
          data_ref: string
          dias: number
          emissao: string
          fechamento: string
          kit: number
          pecas_enviadas: number
          pecas_vendidas: number
          praca: number
          remessa: number
          representante: number
          valor_enviado_cents: number
          valor_vendido_cents: number
        }[]
      }
      legado_bi_base_total: {
        Args: {
          _ate: string
          _data?: string
          _de: string
          _praca: number
          _representante: number
        }
        Returns: {
          codcli: number
          data_ref: string
          dias: number
          emissao: string
          fechamento: string
          kit: number
          pecas_enviadas: number
          pecas_vendidas: number
          praca: number
          remessa: number
          representante: number
          valor_enviado_cents: number
          valor_vendido_cents: number
        }[]
      }
      legado_bi_exigir: { Args: Record<PropertyKey, never>; Returns: undefined }
      legado_bi_insights: {
        Args: {
          _ate?: string
          _data?: string
          _de?: string
          _praca?: number
          _representante?: number
        }
        Returns: Json
      }
      legado_bi_jornada: {
        Args: {
          _ate?: string
          _data?: string
          _de?: string
          _praca?: number
          _representante?: number
        }
        Returns: Json
      }
      legado_bi_kpis: {
        Args: {
          _ate: string
          _data?: string
          _de: string
          _praca: number
          _representante: number
        }
        Returns: Json
      }
      legado_bi_opcoes: { Args: Record<PropertyKey, never>; Returns: Json }
      legado_bi_painel: {
        Args: {
          _ate?: string
          _data?: string
          _de?: string
          _praca?: number
          _representante?: number
        }
        Returns: Json
      }
      legado_bi_praca_categoria: {
        Args: {
          _ate?: string
          _data?: string
          _de?: string
          _representante?: number
        }
        Returns: Json
      }
      legado_bi_produtos: {
        Args: {
          _ate?: string
          _categoria?: string
          _data?: string
          _de?: string
          _limite?: number
          _praca?: number
          _representante?: number
        }
        Returns: Json
      }
      legado_bi_top: {
        Args: {
          _ate?: string
          _criterio?: string
          _data?: string
          _de?: string
          _limite?: number
          _min_maletas?: number
          _por_praca?: boolean
          _praca?: number
          _representante?: number
        }
        Returns: Json
      }
      legado_cadastro_sem_operacao: {
        Args: { _party: string }
        Returns: boolean
      }
      legado_cadastros_ajustar: { Args: { _aplicar?: boolean }; Returns: Json }
      legado_cadastros_revisao: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      legado_categoria_tipo_definir: {
        Args: { _categoria: string; _tipo: string }
        Returns: undefined
      }
      legado_categoria_tipo_lista: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      legado_centavos: { Args: { _v: string }; Returns: number }
      legado_codigos_da_pessoa: { Args: { _party: string }; Returns: number[] }
      legado_comissao_confiavel: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["legado_acertos_consultora"]["Row"],
            Database["public"]["Tables"]["legado_acertos_consultora"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      legado_consultora_dados: { Args: { _codclis: number[] }; Returns: Json }
      legado_consultora_dados_rede: {
        Args: { _codclis: number[] }
        Returns: Json
      }
      legado_consultora_dados_rep: {
        Args: { _codclis: number[]; _remessas: number[] }
        Returns: Json
      }
      legado_consultora_historico: { Args: { _party: string }; Returns: Json }
      legado_consultora_vincular: {
        Args: { _codcli: number; _party: string }
        Returns: Json
      }
      legado_consultoras_cadastrar: { Args: { _lote: string }; Returns: Json }
      legado_exigir_importador: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      legado_fmt_int: { Args: { _n: number }; Returns: string }
      legado_importar: {
        Args: { _linhas: Json; _lote: string; _tipo: string }
        Returns: Json
      }
      legado_maleta_na_rua: {
        Args: { _codcli: number; _remessa: number }
        Returns: boolean
      }
      legado_maleta_pular_acerto: {
        Args: {
          _codcli: number
          _motivo: string
          _nova?: string
          _remessa: number
        }
        Returns: Json
      }
      legado_maleta_situacao_definir: {
        Args: { _codigo: number; _na_rua: boolean; _nome: string }
        Returns: Json
      }
      legado_maleta_situacoes_lista: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      legado_maleta_valor_devolvido: {
        Args: { _codcli: number; _kit: number; _remessa: number }
        Returns: number
      }
      legado_maleta_vencimento_efetivo: {
        Args: { _codcli: number; _remessa: number }
        Returns: string
      }
      legado_pendencias_vinculo: {
        Args: { _busca?: string; _limite?: number }
        Returns: Json
      }
      legado_pode_ver: { Args: { _uid: string }; Returns: boolean }
      legado_rede_mensal: {
        Args: {
          _ate?: string
          _data?: string
          _de?: string
          _praca?: number
          _representante?: number
        }
        Returns: Json
      }
      legado_rede_ranking: {
        Args: {
          _agrupar?: string
          _ate?: string
          _categoria?: string
          _data?: string
          _de?: string
          _limite?: number
          _praca?: number
        }
        Returns: Json
      }
      legado_remessa_detalhe: { Args: { _numero: number }; Returns: Json }
      legado_remessas_lista: {
        Args: {
          _ate?: string
          _busca?: string
          _de?: string
          _limite?: number
          _offset?: number
          _praca?: number
          _representante?: number
          _status?: string
        }
        Returns: Json
      }
      legado_representante_vincular: {
        Args: { _codigo: number; _party: string }
        Returns: Json
      }
      legado_resumo: { Args: Record<PropertyKey, never>; Returns: Json }
      legado_status_esperado: {
        Args: { _codcli: number }
        Returns: Database["public"]["Enums"]["party_status"]
      }
      legado_transferencia_aplicar: {
        Args: {
          _aceitar_falta?: boolean
          _actor?: string
          _expedir?: boolean
          _legado: number
        }
        Returns: Json
      }
      legado_transferencia_ator: { Args: { _actor: string }; Returns: string }
      legado_transferencia_desfazer: {
        Args: { _actor?: string; _legado: number; _motivo: string }
        Returns: Json
      }
      legado_transferencia_identidade_autorizada: {
        Args: { _legado: number; _remessa: string; _representante: string }
        Returns: boolean
      }
      legado_transferencia_previa: {
        Args: { _actor?: string; _legado: number }
        Returns: Json
      }
      legado_transferencia_resolver: {
        Args: { _criar: boolean; _legado: number }
        Returns: {
          codcli: number
          codigo: string
          kit: number
          nome: string
          preco_cents: number
          produto: number
          quantidade: number
          situacao: string
          tamanho: string
          variant_id: string
        }[]
      }
      legado_vincular: { Args: { _gravar_codigos?: boolean }; Returns: Json }
      lider_admin: { Args: Record<PropertyKey, never>; Returns: Json }
      lider_config_salvar: {
        Args: {
          _comissao_ativa: boolean
          _comissao_pct: number
          _indicadas: number
          _venda_cents: number
        }
        Returns: undefined
      }
      lider_decidir: {
        Args: { _motivo?: string; _party: string; _status: string }
        Returns: undefined
      }
      lider_indicadas_ativas: { Args: { _party: string }; Returns: number }
      lider_solicitar: { Args: Record<PropertyKey, never>; Returns: string }
      liga_ciclos: { Args: { _min: number; _party: string }; Returns: number }
      liga_niveis_ler: { Args: Record<PropertyKey, never>; Returns: Json }
      liga_niveis_salvar: { Args: { _niveis: Json }; Returns: undefined }
      limpeza_homolog_total: { Args: { _executar?: boolean }; Returns: Json }
      list_parties: {
        Args: {
          _kind?: string
          _limit?: number
          _offset?: number
          _role?: string
          _search?: string
          _status?: string
        }
        Returns: {
          birth_date: string
          code: string
          created_at: string
          display_name: string
          doc: string
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["party_kind"]
          legal_name: string
          social_name: string
          status: Database["public"]["Enums"]["party_status"]
          total: number
          updated_at: string
        }[]
      }
      maleta_data_acerto_definir: {
        Args: {
          _cycle: string
          _data: string
          _esperada: string
          _motivo: string
        }
        Returns: Json
      }
      maleta_devolucao_cancelar: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      maleta_devolucao_checar: {
        Args: {
          _c: Omit<
            Database["public"]["Tables"]["kit_cycles"]["Row"],
            Database["public"]["Tables"]["kit_cycles"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      maleta_devolucao_desfazer: {
        Args: { _cycle: string; _motivo: string }
        Returns: Json
      }
      maleta_devolucao_pedir: {
        Args: { _cycle: string; _motivo: string }
        Returns: Json
      }
      maleta_devolucao_receber: { Args: { _id: string }; Returns: Json }
      maleta_devolucoes_lista: { Args: { _rep?: string }; Returns: Json }
      maleta_direta_abrir: {
        Args: {
          _consultora: string
          _data_acerto: string
          _deposito?: string
          _numero?: number
          _praca?: string
          _responsavel: string
          _tipo_envio?: string
        }
        Returns: Json
      }
      maleta_direta_abrir_segunda: {
        Args: { _consultora: string; _motivo: string }
        Returns: Json
      }
      maleta_direta_consultoras: {
        Args: { _search: string }
        Returns: {
          code: string
          cpf: string
          display_name: string
          party_id: string
          praca: string
          praca_id: string
        }[]
      }
      maleta_direta_em_andamento: {
        Args: { _consultora: string }
        Returns: {
          cycle_id: string
          data_acerto: string
          maleta: string
          maletas: number
          remessa_id: string
          remessa_numero: number
          status: string
        }[]
      }
      maleta_direta_responsaveis: {
        Args: Record<PropertyKey, never>
        Returns: {
          nome: string
          user_id: string
        }[]
      }
      maleta_entregue_em_maos: {
        Args: { _cycle: string; _motivo: string }
        Returns: Json
      }
      maleta_motivo_invisivel: { Args: { _cycle: string }; Returns: string }
      maleta_movimento_desfazer: {
        Args: { _evento: string; _motivo: string; _rep?: string }
        Returns: Json
      }
      maleta_movimento_desfazer_nucleo: {
        Args: {
          _aplicar: boolean
          _evento: string
          _motivo: string
          _rep: string
        }
        Returns: Json
      }
      maleta_movimento_kinds: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      maleta_movimento_previa: {
        Args: { _evento: string; _rep?: string }
        Returns: Json
      }
      maleta_movimentos_lista: {
        Args: { _busca?: string; _limite?: number; _rep?: string }
        Returns: Json
      }
      maleta_perdida_fiado: { Args: { _perdida: string }; Returns: string }
      maleta_segunda_marcar: {
        Args: { _cycle: string; _motivo: string }
        Returns: undefined
      }
      maleta_total_sugerido: { Args: { _party: string }; Returns: Json }
      maleta_transferir_exec: {
        Args: {
          _abertura: boolean
          _consultora: string
          _cycle: string
          _lead: string
          _motivo: string
          _origem: string
          _rep: string
        }
        Returns: Json
      }
      maleta_transferir_previa: { Args: { _cycle: string }; Returns: Json }
      maleta_transferir_situacao: { Args: { _cycle: string }; Returns: Json }
      maleta_troca_corretiva: {
        Args: { _certa: string; _errada: string; _motivo: string }
        Returns: Json
      }
      maleta_troca_corretiva_nucleo: {
        Args: {
          _aplicar: boolean
          _certa: string
          _errada: string
          _motivo: string
        }
        Returns: Json
      }
      maleta_troca_corretiva_opcoes: {
        Args: { _errada: string }
        Returns: Json
      }
      maleta_troca_corretiva_previa: {
        Args: { _certa: string; _errada: string }
        Returns: Json
      }
      maleta_troca_pendencia_resolver: {
        Args: { _id: string; _obs?: string }
        Returns: Json
      }
      maleta_valor_cents: { Args: { _cycle: string }; Returns: number }
      maletas_buscar: {
        Args: { _limite?: number; _termo: string }
        Returns: Json
      }
      maletas_individuais_buscar: {
        Args: { _busca?: string; _situacao?: string }
        Returns: {
          consultora: string
          consultora_codigo: string
          consultora_party_id: string
          cycle_id: string
          data_acerto: string
          data_emissao: string
          maleta: string
          pecas: number
          praca: string
          remessa_id: string
          remessa_numero: number
          responsavel: string
          status: string
          valor_cents: number
        }[]
      }
      maletas_perdidas_smalldata_processar: {
        Args: { _aplicar?: boolean }
        Returns: Json
      }
      maletas_pode_ver: { Args: Record<PropertyKey, never>; Returns: boolean }
      maletas_visibilidade: { Args: { _limite?: number }; Returns: Json }
      mask_doc: { Args: { _doc: string }; Returns: string }
      mask_reference: { Args: { v: string }; Returns: string }
      master_exists: { Args: Record<PropertyKey, never>; Returns: boolean }
      media_publica_ok: { Args: { _media: string }; Returns: boolean }
      meu_acesso_colab: { Args: Record<PropertyKey, never>; Returns: boolean }
      meu_caminho_lider: { Args: Record<PropertyKey, never>; Returns: Json }
      minha_equipe: { Args: Record<PropertyKey, never>; Returns: Json }
      minha_liga: { Args: Record<PropertyKey, never>; Returns: Json }
      minhas_indicacoes: { Args: Record<PropertyKey, never>; Returns: Json }
      montagem_item_operar: {
        Args: {
          _cycle: string
          _delta: number
          _operacao: string
          _origem: string
          _variant: string
        }
        Returns: Json
      }
      montagem_metas_ciclo: {
        Args: { _cycle: string; _total?: number }
        Returns: Json
      }
      montagem_meu_resumo: {
        Args: { _ate: string; _de: string }
        Returns: Json
      }
      montagem_sugestao: {
        Args: { _party: string; _total?: number }
        Returns: Json
      }
      montagem_total_definir: {
        Args: { _cycle: string; _modo?: string; _total: number }
        Returns: Json
      }
      my_capabilities: {
        Args: Record<PropertyKey, never>
        Returns: {
          capability: string
        }[]
      }
      my_party_id: { Args: Record<PropertyKey, never>; Returns: string }
      my_roles: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      network_cobertura: { Args: { _filtros?: Json }; Returns: Json }
      network_geo_candidaturas: { Args: { _filtros?: Json }; Returns: Json }
      network_geo_municipio_consultoras: {
        Args: { _filtros?: Json; _ibge: string }
        Returns: {
          bairro: string
          cep: string
          codigo: string
          geo_fonte: string
          lat: number
          lng: number
          nome: string
          party_id: string
          precisao: string
          status: string
        }[]
      }
      network_geo_municipio_consultoras_v2: {
        Args: { _ibge: string }
        Returns: {
          bairro: string
          cep: string
          codigo: string
          geo_fonte: string
          geo_status: string
          lat: number
          lng: number
          nome: string
          numero: string
          party_id: string
          precisao: string
          rua: string
          status: string
        }[]
      }
      network_geo_municipios: {
        Args: { _filtros?: Json; _uf: string }
        Returns: {
          ativas: number
          codigo_ibge: string
          localizadas: number
          municipio: string
          total: number
        }[]
      }
      network_geo_overview: { Args: { _filtros?: Json }; Returns: Json }
      network_geo_pontos: {
        Args: { _filtros?: Json }
        Returns: {
          aproximado: boolean
          ativas: number
          lat: number
          lng: number
          total: number
        }[]
      }
      network_geo_territorio: {
        Args: { _filtros?: Json; _ibge?: string; _uf?: string }
        Returns: Json
      }
      network_scope: { Args: Record<PropertyKey, never>; Returns: Json }
      network_scope_party: { Args: Record<PropertyKey, never>; Returns: string }
      nfe_aguardando_xml: { Args: { _limite?: number }; Returns: Json }
      nfe_chave_valida: {
        Args: { _chave: string; _cnpj?: string; _modelo?: string }
        Returns: boolean
      }
      nfe_chaves_completas: { Args: { _chaves: string[] }; Returns: string[] }
      nfe_cnpj_lardan: { Args: Record<PropertyKey, never>; Returns: string }
      nfe_item_sugestao: {
        Args: { _codigo: string; _ean: string; _emitente: string }
        Returns: Json
      }
      nfe_manifestacao_registrar: { Args: { _p: Json }; Returns: undefined }
      nfe_pode_sincronizar: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      nfe_recebida_detalhe: { Args: { _id: string }; Returns: Json }
      nfe_recebida_gravar: { Args: { _p: Json }; Returns: Json }
      nfe_recebida_ignorar: {
        Args: { _id: string; _motivo: string }
        Returns: undefined
      }
      nfe_recebida_reativar: { Args: { _id: string }; Returns: undefined }
      nfe_recebida_xml: { Args: { _id: string }; Returns: string }
      nfe_recebidas_lista: {
        Args: { _ate?: string; _busca?: string; _de?: string; _status?: string }
        Returns: Json
      }
      nfe_sync_abrir: { Args: Record<PropertyKey, never>; Returns: Json }
      nfe_sync_abrir_servico: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      nfe_sync_encerrar: { Args: { _p: Json }; Returns: undefined }
      norm_code: { Args: { _v: string }; Returns: string }
      norm_name: { Args: { _v: string }; Returns: string }
      only_digits: { Args: { _v: string }; Returns: string }
      order_detail: { Args: { _order: string }; Returns: Json }
      order_set_status: {
        Args: { _note?: string; _order: string; _status: string }
        Returns: Json
      }
      orders_list: { Args: { _filtros?: Json }; Returns: Json }
      painel_carteira_vencida: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      painel_visao_geral: { Args: Record<PropertyKey, never>; Returns: Json }
      parse_cents_any: { Args: { _v: string }; Returns: number }
      parse_decimal_any: { Args: { _v: string }; Returns: number }
      parties_doc_em_uso: {
        Args: { _doc: string; _exceto: string }
        Returns: string
      }
      partner_doc_reveal: {
        Args: { _id: string; _kind: string }
        Returns: string
      }
      partner_save: {
        Args: { _id: string; _kind: string; _values: Json }
        Returns: string
      }
      partners_list: {
        Args: {
          _kind: string
          _page?: number
          _search?: string
          _size?: number
        }
        Returns: Json
      }
      party_atual: { Args: { _p: string }; Returns: string }
      party_codigo_smalldata_adotar: {
        Args: { _codigo?: string; _motivo?: string; _party: string }
        Returns: Json
      }
      party_codigos_smalldata: {
        Args: { _party: string }
        Returns: {
          ativo: boolean
          codigo: string
        }[]
      }
      party_codigos_smalldata_adotar: {
        Args: { _aplicar?: boolean }
        Returns: Json
      }
      party_divida_aberta: { Args: { _party: string }; Returns: number }
      party_doc_reveal: { Args: { _id: string }; Returns: string }
      party_duplicados: { Args: Record<PropertyKey, never>; Returns: Json }
      party_e_unificadas: { Args: { _p: string }; Returns: string[] }
      party_por_assinante: {
        Args: { _cpf: string; _email: string; _fone: string }
        Returns: string
      }
      party_referencias_ler: { Args: { _party: string }; Returns: Json }
      party_referencias_pode: {
        Args: { _escrever: boolean; _party: string }
        Returns: boolean
      }
      party_referencias_salvar: {
        Args: { _itens: Json; _party: string }
        Returns: Json
      }
      party_unificar: {
        Args: {
          _canonica: string
          _duplicada: string
          _executar?: boolean
          _motivo: string
        }
        Returns: Json
      }
      pdv_asaas_preparar: {
        Args: { _actor: string; _payload: Json }
        Returns: Json
      }
      pdv_caixa_abrir: {
        Args: { _fundo: number; _token_hash: string }
        Returns: string
      }
      pdv_caixa_esperado: { Args: { _caixa: string }; Returns: number }
      pdv_caixa_fechar: {
        Args: { _contado: number; _obs: string; _token_hash: string }
        Returns: Json
      }
      pdv_caixa_mov: {
        Args: {
          _motivo: string
          _tipo: string
          _token_hash: string
          _valor: number
        }
        Returns: undefined
      }
      pdv_cliente_salvar: {
        Args: { _c: Json; _token_hash: string }
        Returns: Json
      }
      pdv_clientes_listar: {
        Args: { _q: string; _token_hash: string }
        Returns: Json
      }
      pdv_como: { Args: { _actor: string }; Returns: undefined }
      pdv_comprovante: {
        Args: { _token_hash: string; _venda: string }
        Returns: Json
      }
      pdv_entrar: {
        Args: {
          _numero: string
          _senha: string
          _token_hash: string
          _ua: string
        }
        Returns: Json
      }
      pdv_entrar_confirmar: {
        Args: {
          _codigo: string
          _desafio: string
          _token_hash: string
          _ua: string
        }
        Returns: Json
      }
      pdv_entrar_iniciar: {
        Args: { _email: string; _numero: string; _senha: string }
        Returns: Json
      }
      pdv_entrar_usuario: {
        Args: {
          _origem: string
          _token_hash: string
          _ua: string
          _unidade: string
          _user: string
        }
        Returns: Json
      }
      pdv_equipe_nomes: {
        Args: { _unidade: string }
        Returns: {
          nome: string
          user_id: string
        }[]
      }
      pdv_estado: { Args: { _token_hash: string }; Returns: Json }
      pdv_estoque_resumo: { Args: { _unidade: string }; Returns: Json }
      pdv_exigir_operadora: {
        Args: {
          s: Omit<
            Database["public"]["Tables"]["pdv_sessoes"]["Row"],
            Database["public"]["Tables"]["pdv_sessoes"]["ComputedFields"]
          >
        }
        Returns: {
          ativo: boolean
          created_at: string
          created_by: string | null
          id: string
          papel: string
          pin_hash: string | null
          unidade_id: string
          updated_at: string
          user_id: string
          vende: boolean
        }
        SetofOptions: {
          from: "pdv_sessoes"
          to: "pdv_membros"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pdv_gestao: { Args: { _u: string }; Returns: boolean }
      pdv_links_listar: {
        Args: { _dias: number; _token_hash: string }
        Returns: Json
      }
      pdv_membro_de: {
        Args: { _u: string; _unidade: string }
        Returns: boolean
      }
      pdv_membro_pin: {
        Args: { _membro: string; _pin: string }
        Returns: undefined
      }
      pdv_membros_pin_status: {
        Args: { _unidade: string }
        Returns: {
          membro_id: string
          tem_pin: boolean
        }[]
      }
      pdv_nome_usuario: { Args: { _u: string }; Returns: string }
      pdv_operadora: {
        Args: { _membro: string; _pin: string; _token_hash: string }
        Returns: Json
      }
      pdv_operadora_sair: { Args: { _token_hash: string }; Returns: undefined }
      pdv_pix_registrar: {
        Args: {
          _charge: string
          _token_hash: string
          _url: string
          _venda: string
        }
        Returns: undefined
      }
      pdv_pix_situacao: {
        Args: { _token_hash: string; _venda: string }
        Returns: Json
      }
      pdv_pix_titulo: {
        Args: { _token_hash: string; _venda: string }
        Returns: Json
      }
      pdv_preco: { Args: { _variant: string }; Returns: number }
      pdv_produto_buscar: {
        Args: { _q: string; _token_hash: string }
        Returns: Json
      }
      pdv_responsaveis_pix: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          nome: string
          user_id: string
        }[]
      }
      pdv_sair: { Args: { _token_hash: string }; Returns: undefined }
      pdv_sessao: {
        Args: { _token_hash: string }
        Returns: {
          created_at: string
          expira_em: string
          id: string
          login_membro_id: string | null
          membro_id: string | null
          revogada_em: string | null
          token_hash: string
          ultimo_uso: string
          unidade_id: string
          user_agent: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pdv_sessoes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pdv_unidade_acesso: {
        Args: { _numero: string; _senha: string; _unidade: string }
        Returns: undefined
      }
      pdv_unidade_criar: {
        Args: { _nome: string; _numero: string; _senha: string }
        Returns: string
      }
      pdv_usuarios_disponiveis: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          nome: string
          user_id: string
        }[]
      }
      pdv_venda_cancelar: {
        Args: { _motivo: string; _token_hash: string; _venda: string }
        Returns: undefined
      }
      pdv_venda_concluir: {
        Args: { _p: Json; _token_hash: string }
        Returns: Json
      }
      pdv_venda_vincular_cliente: {
        Args: { _party: string; _token_hash: string; _venda: string }
        Returns: undefined
      }
      pdv_vendas_listar: {
        Args: { _dias: number; _token_hash: string }
        Returns: Json
      }
      peca_referencia_etiqueta: {
        Args: { _produto: string; _variante: string }
        Returns: string
      }
      pecas_buscar: {
        Args: { _limite?: number; _termo: string }
        Returns: Json
      }
      pecas_referencias: {
        Args: { _ids: string[] }
        Returns: {
          referencia: string
          variant_id: string
        }[]
      }
      pedido_cancelado_titulo: { Args: { _order: string }; Returns: boolean }
      pedido_cobranca_cancelada: {
        Args: { _erro: string; _ok: boolean; _order: string }
        Returns: Json
      }
      pedido_colaboradora_telefone_salvar: {
        Args: { _telefone: string; _user: string }
        Returns: Json
      }
      pedido_colaboradoras_ler: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      pedido_compra_cancelar: {
        Args: { _id: string; _motivo: string }
        Returns: Json
      }
      pedido_compra_codigo: { Args: { _numero: number }; Returns: string }
      pedido_compra_confirmar: { Args: { _id: string }; Returns: Json }
      pedido_compra_da_nota: { Args: { _nfe: string }; Returns: Json }
      pedido_compra_detalhe: { Args: { _id: string }; Returns: Json }
      pedido_compra_item_novo_produto: {
        Args: { _item: string; _p: Json }
        Returns: Json
      }
      pedido_compra_ligar_nota: {
        Args: { _nfe: string; _pedido: string }
        Returns: Json
      }
      pedido_compra_receber: {
        Args: {
          _chave: string
          _concluir?: boolean
          _itens: Json
          _local: string
          _nota?: string
          _pedido: string
        }
        Returns: Json
      }
      pedido_compra_salvar: { Args: { _p: Json }; Returns: Json }
      pedido_compra_situacao_sync: {
        Args: { _pedido: string }
        Returns: string
      }
      pedido_config_ler: { Args: Record<PropertyKey, never>; Returns: Json }
      pedido_config_salvar: { Args: { _dados: Json }; Returns: Json }
      pedido_foto_ok: {
        Args: { _media: string; _token: string }
        Returns: boolean
      }
      pedido_grupo_peca: {
        Args: { _categoria: string; _nome: string; _sku: string }
        Returns: string
      }
      pedido_pix_asaas_gravar: {
        Args: {
          _account: string
          _actor: string
          _chave: string
          _payload: string
          _qr: string
        }
        Returns: undefined
      }
      pedido_pix_asaas_ler: { Args: Record<PropertyKey, never>; Returns: Json }
      pedido_publico: { Args: { _token: string }; Returns: Json }
      pedido_token: { Args: { _order: string }; Returns: string }
      pedido_venda_feita: {
        Args: {
          _o: Omit<
            Database["public"]["Tables"]["sales_orders"]["Row"],
            Database["public"]["Tables"]["sales_orders"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      pedidos_abertos_qtd: {
        Args: { _cycle: string; _exceto?: string; _variant: string }
        Returns: number
      }
      pedidos_cobranca_para_cancelar: {
        Args: Record<PropertyKey, never>
        Returns: {
          acao: string
          charge_id: string
          codigo: string
          external_id: string
          order_id: string
        }[]
      }
      pedidos_compra_lista: {
        Args: { _busca?: string; _status?: string }
        Returns: Json
      }
      pessoas_busca_contexto: {
        Args: { _ids: string[] }
        Returns: {
          cidade: string
          party_id: string
          praca: string
          responsavel: string
          uf: string
        }[]
      }
      phone_canon: { Args: { v: string }; Returns: string }
      praca_alternar: {
        Args: { _ativo: boolean; _id: string }
        Returns: undefined
      }
      praca_consultoras: {
        Args: { _praca: string; _search?: string }
        Returns: {
          display_name: string
          party_id: string
        }[]
      }
      praca_consultoras_busca: {
        Args: { _praca: string; _search: string }
        Returns: {
          code: string
          cpf: string
          display_name: string
          party_id: string
        }[]
      }
      praca_criar: {
        Args: { _nome: string }
        Returns: {
          ativo: boolean
          codigo: number
          created_at: string
          id: string
          nome: string
        }
        SetofOptions: {
          from: "*"
          to: "cob_pracas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      praca_efetiva: { Args: { _id: string }; Returns: string }
      praca_lardan_direta: { Args: Record<PropertyKey, never>; Returns: string }
      praca_pela_cidade: {
        Args: { _cidade: string; _uf: string }
        Returns: string
      }
      pracas_resumo: {
        Args: Record<PropertyKey, never>
        Returns: {
          ativo: boolean
          codigo: number
          consultoras: number
          id: string
          nome: string
        }[]
      }
      pracas_unificar_desfazer: {
        Args: { _lote: string; _motivo: string }
        Returns: Json
      }
      pracas_unificar_transferir: {
        Args: {
          _aplicar?: boolean
          _destino_codigo: number
          _motivo: string
          _origem_codigo: number
          _remessas: number[]
          _rep_de: string
          _rep_para: string
        }
        Returns: Json
      }
      pre_baixa_abrir: { Args: { _cycle: string }; Returns: string }
      pre_baixa_asaas_preparar: {
        Args: { _actor: string; _payload: Json }
        Returns: Json
      }
      pre_baixa_calculo: { Args: { _pb: string }; Returns: Json }
      pre_baixa_comissao_final: {
        Args: {
          _p: Omit<
            Database["public"]["Tables"]["kit_pre_baixas"]["Row"],
            Database["public"]["Tables"]["kit_pre_baixas"]["ComputedFields"]
          >
        }
        Returns: number
      }
      pre_baixa_conferir: {
        Args: { _aplicar?: boolean; _cycle: string; _leituras: Json }
        Returns: Json
      }
      pre_baixa_desfazer: {
        Args: { _cycle: string; _motivo: string }
        Returns: Json
      }
      pre_baixa_etiqueta_atualizada: {
        Args: { _cycle: string; _variants: string[] }
        Returns: number
      }
      pre_baixa_exigir_definir: { Args: { _ligar: boolean }; Returns: boolean }
      pre_baixa_extras_sincronizar: {
        Args: { _cycle: string }
        Returns: number
      }
      pre_baixa_faixa: { Args: { _vendido: number }; Returns: number }
      pre_baixa_fechar: { Args: { _cycle: string }; Returns: Json }
      pre_baixa_grupo_abrir: { Args: { _cycle: string }; Returns: string[] }
      pre_baixa_grupo_ciclos: { Args: { _cycle: string }; Returns: string[] }
      pre_baixa_grupo_fechar: { Args: { _cycle: string }; Returns: Json }
      pre_baixa_grupo_ler: { Args: { _cycle: string }; Returns: Json }
      pre_baixa_indicadores: {
        Args: { _ate?: string; _de?: string }
        Returns: Json
      }
      pre_baixa_janela: { Args: { _cycle: string }; Returns: Json }
      pre_baixa_janela_vale: { Args: { _cycle: string }; Returns: boolean }
      pre_baixa_ler: { Args: { _cycle: string }; Returns: Json }
      pre_baixa_liberar_kit: {
        Args: { _consultora: string; _motivo: string }
        Returns: string
      }
      pre_baixa_pago: {
        Args: {
          _pb: Omit<
            Database["public"]["Tables"]["kit_pre_baixas"]["Row"],
            Database["public"]["Tables"]["kit_pre_baixas"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      pre_baixa_painel: { Args: { _situacao?: string }; Returns: Json }
      pre_baixa_pendencia_resolver: {
        Args: { _cycle: string; _motivo: string }
        Returns: undefined
      }
      pre_baixa_pode: {
        Args: { _cycle: string; _escrever?: boolean }
        Returns: boolean
      }
      pre_baixa_qtd_app: {
        Args: { _cycle: string; _variant: string }
        Returns: number
      }
      pre_baixa_recebido_lardan: { Args: { _cycle: string }; Returns: number }
      pre_baixa_situacao: {
        Args: {
          _pb: Omit<
            Database["public"]["Tables"]["kit_pre_baixas"]["Row"],
            Database["public"]["Tables"]["kit_pre_baixas"]["ComputedFields"]
          >
        }
        Returns: string
      }
      pre_baixa_vender: {
        Args: { _cycle: string; _qtd: number; _variant: string }
        Returns: Json
      }
      preco_reajuste_aplicar: { Args: { _confirmacao: string }; Returns: Json }
      preco_reajuste_desfazer: { Args: { _lote: string }; Returns: Json }
      preco_reajuste_previa: {
        Args: Record<PropertyKey, never>
        Returns: {
          antes_cents: number
          categoria: string
          depois_cents: number
          diferenca_cents: number
          pecas_estoque: number
          pecas_na_rua: number
          produto: string
          sku: string
          variant_id: string
          variante: string
        }[]
      }
      preco_reajuste_resumo: { Args: Record<PropertyKey, never>; Returns: Json }
      preco_regra_lardan: { Args: { _cents: number }; Returns: number }
      previsibilidade_painel: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      product_banho_salvar: {
        Args: {
          _alterar_valor?: boolean
          _camada: number
          _product: string
          _tipo: string
          _valor_grama_cents?: number
        }
        Returns: Json
      }
      product_costs_read: { Args: { _product: string }; Returns: Json }
      product_import_apply: {
        Args: { _limite?: number; _lote: string }
        Returns: Json
      }
      product_import_slug: { Args: { _t: string }; Returns: string }
      product_next_internal_code: {
        Args: { _category_id: string }
        Returns: string
      }
      product_publish_blockers: { Args: { _id: string }; Returns: string[] }
      product_publish_checklist: { Args: { _id: string }; Returns: Json }
      product_save: { Args: { _id: string; _payload: Json }; Returns: Json }
      produto_categoria_da_chave: { Args: { _chave: string }; Returns: string }
      produto_classificar_nome: { Args: { _nome: string }; Returns: Json }
      produto_compra_estornar: {
        Args: { _compra: string; _motivo: string }
        Returns: Json
      }
      produto_compra_registrar: {
        Args: {
          _chave?: string
          _custo_unit_cents: number
          _data: string
          _nota?: string
          _observacao?: string
          _product: string
          _quantidade: number
          _supplier: string
        }
        Returns: Json
      }
      produto_compras_ler: { Args: { _product: string }; Returns: Json }
      produto_custo_medio_aplicar: {
        Args: { _product: string }
        Returns: number
      }
      produto_estoque_comercial_definir: {
        Args: { _ligado: boolean; _product: string }
        Returns: Json
      }
      produto_estoque_comercial_ler: {
        Args: { _product: string }
        Returns: Json
      }
      produto_estoque_total: { Args: { _product: string }; Returns: number }
      produto_peca_pronta_definir: {
        Args: { _product: string; _pronta: boolean }
        Returns: Json
      }
      produto_reclassificacao_desfazer: {
        Args: { _lote: string }
        Returns: Json
      }
      produto_reclassificar: {
        Args: { _aplicar?: boolean; _corrigir_divergentes?: boolean }
        Returns: Json
      }
      produto_ref_fornecedor_buscar: {
        Args: { _exceto?: string; _ref: string }
        Returns: Json
      }
      produto_ref_fornecedor_definir: {
        Args: { _product: string; _ref: string }
        Returns: Json
      }
      produto_ref_prefixo: {
        Args: { _banho: string; _category_id: string }
        Returns: string
      }
      produto_referencia_sugerir: {
        Args: { _banho: string; _category_id: string; _product_id?: string }
        Returns: string
      }
      produto_tem_compras: { Args: { _product: string }; Returns: boolean }
      promissoria_dados_impressao: {
        Args: { _cycle: string; _rep: string }
        Returns: Json
      }
      promissoria_papel_cancelar: {
        Args: { _id: string; _motivo: string; _rep: string }
        Returns: Json
      }
      promissoria_papel_registrar: {
        Args: { _cycle: string; _obs?: string; _rep: string }
        Returns: Json
      }
      public_catalog_browse: {
        Args: {
          _category_slug?: string
          _collection_slug?: string
          _featured?: boolean
          _in_stock?: boolean
          _limit?: number
          _material?: string
          _new_arrival?: boolean
          _offset?: number
          _plating?: string
          _price_max?: number
          _price_min?: number
          _search?: string
          _sort?: string
        }
        Returns: {
          category_name: string
          category_slug: string
          collection_name: string
          collection_slug: string
          cover_alt: string
          cover_media_id: string
          em_estoque: boolean
          hover_media_id: string
          id: string
          is_featured: boolean
          is_new_arrival: boolean
          material: string
          name: string
          plating: string
          price_cents: number
          short_description: string
          slug: string
          total: number
        }[]
      }
      public_catalog_list: {
        Args: {
          _category_slug?: string
          _collection_slug?: string
          _featured?: boolean
          _limit?: number
          _offset?: number
          _search?: string
        }
        Returns: {
          category_name: string
          category_slug: string
          collection_slug: string
          cover_alt: string
          cover_media_id: string
          id: string
          is_featured: boolean
          name: string
          price_cents: number
          short_description: string
          slug: string
          total: number
        }[]
      }
      public_categories: {
        Args: Record<PropertyKey, never>
        Returns: {
          description: string
          id: string
          name: string
          ordem: number
          produtos: number
          slug: string
        }[]
      }
      public_category: { Args: { _slug: string }; Returns: Json }
      public_product: { Args: { _slug: string }; Returns: Json }
      public_taxonomy_redirect: {
        Args: { _slug: string; _tipo: string }
        Returns: string
      }
      publish_products: {
        Args: { _ids: string[]; _note?: string }
        Returns: Json
      }
      publish_taxonomy: {
        Args: { _ids: string[]; _note?: string; _tipo: string }
        Returns: Json
      }
      purge_integration_data: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      qualidade_ator_nome: { Args: Record<PropertyKey, never>; Returns: string }
      qualidade_buscar_consultora: { Args: { _termo: string }; Returns: Json }
      qualidade_buscar_peca: {
        Args: { _limite?: number; _termo: string }
        Returns: Json
      }
      qualidade_correios_abrir: {
        Args: {
          _ambiente: string
          _ator: string
          _direcao: string
          _payload: Json
          _servico: string
          _troca: string
          _valor_cents: number
        }
        Returns: string
      }
      qualidade_correios_cancelar: {
        Args: { _ator: string; _id: string; _motivo: string }
        Returns: undefined
      }
      qualidade_correios_dados: {
        Args: { _direcao: string; _troca: string }
        Returns: Json
      }
      qualidade_correios_rastro: {
        Args: { _eventos: Json; _id: string }
        Returns: Json
      }
      qualidade_correios_resultado: {
        Args: {
          _codigo: string
          _erro: string
          _frete_cents: number
          _id: string
          _ok: boolean
          _prepostagem: string
          _resposta: Json
        }
        Returns: Json
      }
      qualidade_correios_rotulo: {
        Args: { _id: string; _path: string }
        Returns: undefined
      }
      qualidade_fotos_validas: { Args: { _fotos: Json }; Returns: boolean }
      qualidade_peca: { Args: { _variant: string }; Returns: Json }
      qualidade_troca_abrir: {
        Args: {
          _chave: string
          _fotos: Json
          _motivo: string
          _observacao: string
          _referencia: string
          _tamanho: string
          _tipo: string
          _variant: string
        }
        Returns: Json
      }
      qualidade_troca_buscar: {
        Args: {
          _limite?: number
          _offset?: number
          _status: string
          _termo: string
        }
        Returns: Json
      }
      qualidade_troca_criar: {
        Args: {
          _chave: string
          _fotos: Json
          _motivo: string
          _nome: string
          _observacao: string
          _origem: string
          _party: string
          _referencia: string
          _tamanho: string
          _tipo: string
          _valor_cents: number
          _variant: string
        }
        Returns: Json
      }
      qualidade_troca_lancar: {
        Args: {
          _chave: string
          _fotos: Json
          _motivo: string
          _nome: string
          _observacao: string
          _party: string
          _referencia: string
          _tamanho: string
          _tipo: string
          _valor_cents: number
          _variant: string
        }
        Returns: Json
      }
      qualidade_troca_marcar_lida: { Args: { _id: string }; Returns: undefined }
      qualidade_troca_mensagem: {
        Args: { _fotos: Json; _id: string; _interno?: boolean; _texto: string }
        Returns: undefined
      }
      qualidade_troca_mover: {
        Args: { _dados?: Json; _id: string; _status: string; _texto: string }
        Returns: undefined
      }
      qualidade_troca_peca_corrigir: {
        Args: {
          _id: string
          _motivo: string
          _referencia: string
          _variant: string
        }
        Returns: Json
      }
      qualidade_troca_resumo: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      qualidade_trocas_juntaveis: {
        Args: { _troca: string }
        Returns: {
          created_at: string
          id: string
          peca: string
          protocolo: string
          status: string
        }[]
      }
      rede_auditoria_sem_representante: {
        Args: Record<PropertyKey, never>
        Returns: {
          nome: string
          party_id: string
          praca_codigo: number
          praca_nome: string
          reps_na_praca: Json
          sugestao_nome: string
          sugestao_rep: string
        }[]
      }
      register_stock_movement: {
        Args: {
          _from_location_id?: string
          _idempotency_key?: string
          _kind: Database["public"]["Enums"]["stock_move_kind"]
          _note?: string
          _quantity: number
          _reason_code?: string
          _reference?: string
          _reservation_id?: string
          _to_location_id?: string
          _unit_cost_cents?: number
          _variant_id: string
        }
        Returns: string
      }
      registry_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      registry_duplicate_candidates: {
        Args: { _doc?: string; _nome?: string }
        Returns: Json
      }
      registry_duplicates: {
        Args: { _limit?: number }
        Returns: {
          chave: string
          ids: string[]
          motivo: string
          quantidade: number
        }[]
      }
      registry_incompletos: {
        Args: { _falta?: string; _limite?: number; _offset?: number }
        Returns: Json
      }
      rel_cobranca: { Args: { _ate: string; _de: string }; Returns: Json }
      rel_contas: {
        Args: {
          _ate: string
          _busca?: string
          _de: string
          _direcao: string
          _situacao?: string
        }
        Returns: Json
      }
      rel_dre_mensal: { Args: { _ate: string; _de: string }; Returns: Json }
      rel_exigir: { Args: Record<PropertyKey, never>; Returns: undefined }
      rel_opcoes: { Args: Record<PropertyKey, never>; Returns: Json }
      rel_origem_rotulo: {
        Args: { _origem: string; _sistema: string }
        Returns: string
      }
      rel_painel: {
        Args: {
          _ate: string
          _cate?: string
          _cde?: string
          _de: string
          _praca?: string
          _rep?: string
        }
        Returns: Json
      }
      rel_produtos: {
        Args: {
          _ate: string
          _categoria?: string
          _de: string
          _limite?: number
          _ordem?: string
          _praca?: string
          _rep?: string
        }
        Returns: Json
      }
      rel_ranking_vendedoras: {
        Args: {
          _ate: string
          _cate?: string
          _cde?: string
          _criterio?: string
          _de: string
          _limite?: number
          _min_maletas?: number
          _praca?: string
          _rep?: string
        }
        Returns: Json
      }
      rel_vendas_base: {
        Args: { _ate: string; _de: string; _praca?: string; _rep?: string }
        Returns: {
          chave: string
          codcli: number
          codigo: string
          comissao_cents: number
          data: string
          enviado_cents: number
          fonte: string
          kit: number
          nome: string
          party_id: string
          pecas_enviadas: number
          pecas_vendidas: number
          praca_id: string
          pre_baixa_id: string
          remessa: number
          rep_party_id: string
          vendido_cents: number
        }[]
      }
      rel_vendas_itens: {
        Args: { _ate: string; _de: string; _praca?: string; _rep?: string }
        Returns: {
          categoria: string
          chave: string
          fonte: string
          nome: string
          party_id: string
          product_id: string
          qtd: number
          referencia: string
          valor_cents: number
        }[]
      }
      release_stock_reservation: {
        Args: {
          _cancelar?: boolean
          _idempotency_key?: string
          _reason?: string
          _reservation_id: string
        }
        Returns: Json
      }
      remarcacao_aplicar: {
        Args: { _ator: string; _consultora: string; _destino: string }
        Returns: number
      }
      remarcacao_destino: {
        Args: { _consultora: string; _fora: string[] }
        Returns: string
      }
      remarcacao_entrar_agora: { Args: { _destino: string }; Returns: number }
      remarcacao_livre: {
        Args: {
          _devolvida: number
          _enviada: number
          _lida: number
          _pre_baixa: string
          _status: string
          _variant: string
          _vendida: number
        }
        Returns: number
      }
      remarcadas_qtd: {
        Args: { _pre_baixa: string; _variant: string }
        Returns: number
      }
      remessa_abrir_maleta: {
        Args: { _consultora: string; _remessa: string }
        Returns: Json
      }
      remessa_abrir_maleta_busca: {
        Args: { _consultora: string; _remessa: string }
        Returns: Json
      }
      remessa_abrir_maleta_representante: {
        Args: { _remessa: string }
        Returns: Json
      }
      remessa_abrir_segunda_maleta: {
        Args: { _consultora: string; _motivo: string; _remessa: string }
        Returns: Json
      }
      remessa_aceites_pendentes: { Args: { _remessa: string }; Returns: Json }
      remessa_atualizar: {
        Args: {
          _data_acerto: string
          _id: string
          _observacoes: string
          _representante: string
          _status: string
        }
        Returns: undefined
      }
      remessa_cancelar_vazia: {
        Args: { _motivo: string; _remessa: string }
        Returns: Json
      }
      remessa_consultoras_buscar: {
        Args: { _remessa: string; _search: string }
        Returns: {
          code: string
          cpf: string
          display_name: string
          mesma_praca: boolean
          party_id: string
          praca: string
        }[]
      }
      remessa_consultoras_sem_praca: {
        Args: { _remessa: string; _search?: string }
        Returns: {
          display_name: string
          party_id: string
          representante: string
        }[]
      }
      remessa_consultoras_sem_praca_busca: {
        Args: { _remessa: string; _search: string }
        Returns: {
          code: string
          cpf: string
          display_name: string
          party_id: string
          praca: string
          representante: string
        }[]
      }
      remessa_criar: {
        Args: {
          _data_acerto?: string
          _data_emissao?: string
          _deposito?: string
          _numero?: number
          _observacoes?: string
          _praca: string
          _representante?: string
        }
        Returns: Json
      }
      remessa_envio_ler: { Args: { _remessa: string }; Returns: Json }
      remessa_expedir_representante: {
        Args: { _remessa: string }
        Returns: Json
      }
      remessa_finalizar: {
        Args: { _confirmacao: number; _remessa: string }
        Returns: Json
      }
      remessa_informacao_salvar: {
        Args: {
          _info: string
          _motivo: string
          _party: string
          _remessa: string
        }
        Returns: Json
      }
      remessa_informacoes_lista: { Args: { _remessa: string }; Returns: Json }
      remessa_maleta_comercial_interno: {
        Args: { _cycle: string; _data_acerto: string; _motivo: string }
        Returns: Json
      }
      remessa_maleta_excluir: {
        Args: { _cycle: string; _motivo: string }
        Returns: Json
      }
      remessa_maleta_mudar_remessa: {
        Args: { _cycle: string; _motivo: string; _remessa: string }
        Returns: Json
      }
      remessa_maleta_segunda: {
        Args: { _consultora: string; _cycle: string; _motivo: string }
        Returns: Json
      }
      remessa_maleta_transferir: {
        Args: { _consultora: string; _cycle: string; _motivo: string }
        Returns: Json
      }
      remessa_maleta_transferir_destino: {
        Args: {
          _consultora: string
          _cycle: string
          _motivo: string
          _remessa: string
        }
        Returns: Json
      }
      remessa_maleta_transferir_entregue: {
        Args: {
          _consultora: string
          _cycle: string
          _motivo: string
          _segunda?: boolean
        }
        Returns: Json
      }
      remessa_maleta_trocar_consultora: {
        Args: { _consultora: string; _cycle: string; _motivo: string }
        Returns: Json
      }
      remessa_maletas: {
        Args: { _remessa: string }
        Returns: {
          abertura_numero: number
          consultora: string
          consultora_party_id: string
          created_at: string
          cycle_id: string
          maleta_seq: number
          pecas: number
          status: string
          valor_cents: number
        }[]
      }
      remessa_parametros_salvar: {
        Args: {
          _meta_aneis: number
          _meta_colares: number
          _meta_pulseiras: number
          _meta_tornozeleiras: number
          _pecas_cliente_nova: number
        }
        Returns: undefined
      }
      remessa_reabrir: {
        Args: { _motivo: string; _remessa: string }
        Returns: Json
      }
      remessa_rep_sugerido: {
        Args: { _praca: string }
        Returns: {
          consultoras: number
          nome: string
          party_id: string
        }[]
      }
      remessa_representante_definir: {
        Args: { _motivo: string; _remessa: string; _representante: string }
        Returns: Json
      }
      remessa_tipo_envio_definir: {
        Args: { _remessa: string; _tipo: string }
        Returns: Json
      }
      remessa_vincular_consultora: {
        Args: { _consultora: string; _remessa: string }
        Returns: Json
      }
      remessas_buscar: {
        Args: {
          _ate?: string
          _busca?: string
          _campo_data?: string
          _de?: string
          _praca?: string
          _representante?: string
          _status?: string
        }
        Returns: {
          consultoras_praca: number
          data_acerto: string
          data_emissao: string
          id: string
          maletas: number
          maletas_conferidas: number
          numero: number
          pecas: number
          praca: string
          praca_id: string
          representante: string
          status: string
          valor_cents: number
        }[]
      }
      remessas_buscar2: {
        Args: {
          _ate?: string
          _busca?: string
          _campo_data?: string
          _de?: string
          _diretas?: boolean
          _praca?: string
          _representante?: string
          _status?: string
        }
        Returns: {
          consultoras_praca: number
          data_acerto: string
          data_emissao: string
          id: string
          maletas: number
          maletas_conferidas: number
          numero: number
          pecas: number
          praca: string
          praca_id: string
          representante: string
          status: string
          valor_cents: number
        }[]
      }
      remessas_consultoras_com_maleta: {
        Args: { _remessas: string[] }
        Returns: Json
      }
      remessas_destino_lista: { Args: { _cycle: string }; Returns: Json }
      remessas_lista: {
        Args: { _status?: string }
        Returns: {
          consultoras_praca: number
          data_acerto: string
          data_emissao: string
          id: string
          maletas: number
          maletas_conferidas: number
          numero: number
          pecas: number
          praca: string
          praca_id: string
          representante: string
          status: string
          valor_cents: number
        }[]
      }
      remessas_unir: {
        Args: { _destino: string; _motivo: string; _origem: string }
        Returns: Json
      }
      remessas_unir_desfazer: {
        Args: { _lote: string; _motivo: string }
        Returns: Json
      }
      remessas_unir_previa: {
        Args: { _destino: string; _origem: string }
        Returns: Json
      }
      rep_abertura_rua_cadastrar: {
        Args: { _dados: Json; _perfil: Json; _rep: string }
        Returns: Json
      }
      rep_aberturas_assinatura: { Args: { _rep: string }; Returns: Json }
      rep_acerto_calculo: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["rep_acertos"]["Row"],
            Database["public"]["Tables"]["rep_acertos"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      rep_acerto_campo_devolucao: {
        Args: { _cycle: string; _leituras: Json }
        Returns: Json
      }
      rep_acerto_excluir: {
        Args: { _id: string; _motivo: string }
        Returns: undefined
      }
      rep_acerto_marcar: {
        Args: {
          _feito: boolean
          _party: string
          _remessa: string
          _rep: string
        }
        Returns: Json
      }
      rep_acerto_operacao: {
        Args: { _data: string; _rep: string }
        Returns: Json
      }
      rep_acerto_pode_editar: { Args: { _uid: string }; Returns: boolean }
      rep_acerto_salvar: { Args: { _d: Json }; Returns: string }
      rep_acerto_valores: {
        Args: {
          _pb: Omit<
            Database["public"]["Tables"]["kit_pre_baixas"]["Row"],
            Database["public"]["Tables"]["kit_pre_baixas"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      rep_acertos: {
        Args: { _ate: string; _de: string; _rep: string }
        Returns: Json
      }
      rep_acertos_fechados: {
        Args: { _ate: string; _de: string; _remessa?: string; _rep: string }
        Returns: {
          bruto_cents: number
          cycle_id: string
          dia: string
          liquido_cents: number
          party_id: string
          pre_baixa_id: string
          recebido_cents: number
          remessa_id: string
        }[]
      }
      rep_acertos_lista: {
        Args: { _ano?: number; _rep?: string }
        Returns: Json
      }
      rep_agenda: {
        Args: { _ate?: string; _de?: string; _rep: string }
        Returns: Json
      }
      rep_app_comissao_faixas_ler: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      rep_app_comissao_faixas_salvar: { Args: { _faixas: Json }; Returns: Json }
      rep_app_gestao: { Args: Record<PropertyKey, never>; Returns: boolean }
      rep_app_taxa: { Args: { _pct: number }; Returns: Json }
      rep_asaas_preparar: {
        Args: { _actor: string; _payload: Json; _rep_user: string }
        Returns: Json
      }
      rep_candidata_aprovar: {
        Args: { _lead: string; _nota?: string; _rep: string }
        Returns: Json
      }
      rep_candidata_ficha: { Args: { _lead: string }; Returns: Json }
      rep_candidata_pedir_documentos: {
        Args: { _lead: string; _rep: string }
        Returns: string
      }
      rep_candidata_perfil: { Args: { _lead: string }; Returns: Json }
      rep_candidata_situacao: {
        Args: { _lead: string; _rep: string }
        Returns: Json
      }
      rep_cheque_registrar: { Args: { _payload: Json }; Returns: string }
      rep_cob_historico: { Args: { _party: string }; Returns: Json }
      rep_cob_promessa: {
        Args: {
          _data: string
          _obs?: string
          _parcelas: string[]
          _party: string
          _valor: number
        }
        Returns: string
      }
      rep_cob_registrar: {
        Args: {
          _obs: string
          _parcelas?: string[]
          _party: string
          _resultado: string
          _tipo: string
        }
        Returns: string
      }
      rep_cobranca_avulsa: {
        Args: {
          _chave: string
          _descricao: string
          _party: string
          _valor_cents: number
        }
        Returns: string
      }
      rep_cobranca_painel: {
        Args: {
          _busca?: string
          _filtro?: string
          _pagina?: number
          _praca?: string
          _rep: string
        }
        Returns: Json
      }
      rep_cobranca_parcial: {
        Args: { _chave: string; _installment: string; _valor_cents: number }
        Returns: string
      }
      rep_cobrancas_lista: {
        Args: {
          _busca?: string
          _faixa?: string
          _ordem?: string
          _pagina?: number
          _rep: string
        }
        Returns: Json
      }
      rep_comissao_calc: {
        Args: { _liquido: number; _recebido: number }
        Returns: Json
      }
      rep_consultora_assumir: {
        Args: { _party: string; _rep: string }
        Returns: boolean
      }
      rep_consultora_cpf_definir: {
        Args: { _cpf?: string; _party: string; _rep: string }
        Returns: Json
      }
      rep_consultora_ficha: { Args: { _party: string }; Returns: Json }
      rep_consultora_ficha_rep: {
        Args: { _party: string; _rep: string }
        Returns: Json
      }
      rep_consultora_reativar: { Args: { _party: string }; Returns: boolean }
      rep_consultora_reativar_pedir: {
        Args: { _motivo?: string; _party: string }
        Returns: Json
      }
      rep_conta_retido: { Args: { _empresa: string }; Returns: string }
      rep_convites_lista: {
        Args: { _busca?: string; _rep: string }
        Returns: Json
      }
      rep_crm: { Args: { _rep: string }; Returns: Json }
      rep_crm_coluna_sistema: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: string
      }
      rep_crm_etapa_nova: {
        Args: { _nome: string; _rep: string }
        Returns: string
      }
      rep_crm_etapa_salvar: {
        Args: { _id: string; _nome: string; _ordem: number }
        Returns: string
      }
      rep_crm_etapas_garantir: { Args: { _rep: string }; Returns: undefined }
      rep_crm_lead_criar: {
        Args: {
          _cidade: string
          _nome: string
          _nota?: string
          _rep: string
          _uf: string
          _whatsapp: string
        }
        Returns: string
      }
      rep_crm_mover: {
        Args: { _etapa: string; _lead: string; _nota?: string }
        Returns: undefined
      }
      rep_dinheiro_receber: {
        Args: {
          _chave: string
          _installment: string
          _obs?: string
          _valor_cents: number
        }
        Returns: Json
      }
      rep_dono_da_consultora: { Args: { _party: string }; Returns: string }
      rep_endereco_txt: { Args: { _party: string }; Returns: Json }
      rep_eu: { Args: Record<PropertyKey, never>; Returns: string }
      rep_gasto_comprovante_pode: { Args: { _id: string }; Returns: Json }
      rep_gasto_excluir: {
        Args: { _id: string; _motivo: string }
        Returns: boolean
      }
      rep_gasto_lancar: {
        Args: {
          _chave: string
          _data: string
          _descricao: string
          _remessa: string
          _rep: string
          _valor_cents: number
        }
        Returns: Json
      }
      rep_lead_atendimento: {
        Args: { _dados: Json; _lead: string; _perfil: Json; _rep: string }
        Returns: Json
      }
      rep_lead_devolver: {
        Args: { _lead: string; _motivo: string; _obs?: string; _rep: string }
        Returns: undefined
      }
      rep_lead_encaminhar: {
        Args: { _lead: string; _rep: string }
        Returns: undefined
      }
      rep_lead_motivos: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          label: string
          requires_note: boolean
        }[]
      }
      rep_lead_reabrir: { Args: { _lead: string; _rep: string }; Returns: Json }
      rep_lead_reprovado_pelo_rep: {
        Args: { _lead: string; _lost_at: string }
        Returns: string
      }
      rep_lead_reprovar: {
        Args: { _lead: string; _motivo: string; _nota?: string; _rep: string }
        Returns: Json
      }
      rep_maleta_destinatarias: {
        Args: { _busca?: string; _rep: string }
        Returns: Json
      }
      rep_maleta_ja_tem: {
        Args: { _consultora: string; _cycle: string; _rep: string }
        Returns: Json
      }
      rep_maleta_repassar: {
        Args: {
          _consultora?: string
          _cycle: string
          _lead?: string
          _rep: string
        }
        Returns: Json
      }
      rep_maleta_segunda: {
        Args: {
          _consultora: string
          _cycle: string
          _motivo: string
          _rep: string
        }
        Returns: Json
      }
      rep_maleta_trocar_destino: {
        Args: {
          _consultora?: string
          _cycle: string
          _lead?: string
          _rep: string
        }
        Returns: Json
      }
      rep_maletas_carteira: { Args: { _rep: string }; Returns: Json }
      rep_meta_definir: {
        Args: { _acertos: number; _rep: string; _vendido_cents: number }
        Returns: Json
      }
      rep_nome_norm: { Args: { _nome: string }; Returns: string }
      rep_painel_semana: {
        Args: { _inicio?: string; _rep: string }
        Returns: Json
      }
      rep_parcela_cobravel: { Args: { _inst: string }; Returns: Json }
      rep_parcela_dono: { Args: { _inst: string }; Returns: string }
      rep_pode_assumir: {
        Args: { _party: string; _rep: string }
        Returns: boolean
      }
      rep_portal_abertos: {
        Args: { _rep: string }
        Returns: {
          installment_id: string
          numero: string
          party_id: string
          saldo_cents: number
          vencimento: string
        }[]
      }
      rep_portal_busca_todas: {
        Args: { _busca: string; _pagina?: number; _rep: string }
        Returns: Json
      }
      rep_portal_cobrancas: {
        Args: {
          _busca?: string
          _filtro?: string
          _pagina?: number
          _rep: string
        }
        Returns: Json
      }
      rep_portal_consultoras: {
        Args: {
          _busca?: string
          _filtro?: string
          _pagina?: number
          _rep: string
        }
        Returns: Json
      }
      rep_portal_maletas: { Args: { _rep: string }; Returns: Json }
      rep_portal_mapa: { Args: { _rep: string }; Returns: Json }
      rep_portal_pode: { Args: { _rep: string }; Returns: boolean }
      rep_portal_ranking: {
        Args: { _ate: string; _de: string; _rep: string }
        Returns: Json
      }
      rep_portal_resumo: { Args: { _rep: string }; Returns: Json }
      rep_praca_ids: { Args: { _rep: string }; Returns: string[] }
      rep_pracas_da_semana: {
        Args: { _rep: string; _seg: string }
        Returns: Json
      }
      rep_pracas_remessas: { Args: { _rep: string }; Returns: Json }
      rep_pracas_vinculo: {
        Args: { _consultora?: string; _rep: string }
        Returns: Json
      }
      rep_promissorias_pendentes: {
        Args: { _rep: string }
        Returns: {
          anterior: string
          codigo: string
          consultora: string
          cycle_id: string
          digital: string
          maleta: string
          movida_em: string
          party_id: string
          remessa: number
          sign_url: string
          status: string
          telefone: string
        }[]
      }
      rep_publico: { Args: { _code: string }; Returns: Json }
      rep_reativacao_decidir: {
        Args: { _aprovar: boolean; _id: string; _motivo?: string }
        Returns: undefined
      }
      rep_reativacoes_pendentes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      rep_reativar_checado: {
        Args: { _actor: string; _motivo: string; _party: string }
        Returns: boolean
      }
      rep_reativar_interno: {
        Args: { _actor: string; _motivo: string; _party: string }
        Returns: boolean
      }
      rep_reativar_manual: {
        Args: { _actor: string; _motivo: string; _party: string }
        Returns: boolean
      }
      rep_recibo_json: {
        Args: {
          _r: Omit<
            Database["public"]["Tables"]["rep_recibos"]["Row"],
            Database["public"]["Tables"]["rep_recibos"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      rep_recibos_lista: {
        Args: { _dias?: number; _rep: string }
        Returns: Json
      }
      rep_remessa_informacoes: {
        Args: { _remessa: string; _rep: string }
        Returns: Json
      }
      rep_remessa_resultado: {
        Args: { _remessa: string; _rep: string }
        Returns: Json
      }
      rep_remessas: {
        Args: { _ate: string; _de: string; _rep: string }
        Returns: Json
      }
      rep_remessas_ids: { Args: { _rep: string }; Returns: string[] }
      rep_remessas_todas: {
        Args: { _filtro?: string; _rep: string }
        Returns: Json
      }
      rep_representantes_lista: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      rep_semana: { Args: { _inicio?: string; _rep: string }; Returns: Json }
      rep_semana_acerto: { Args: { _rep: string; _seg: string }; Returns: Json }
      rep_semana_pagamento_desfazer: {
        Args: { _inicio: string; _motivo: string; _rep: string }
        Returns: boolean
      }
      rep_semana_pagar: {
        Args: { _inicio: string; _obs: string; _rep: string }
        Returns: Json
      }
      rep_semana_seg: { Args: { _d: string }; Returns: string }
      rep_telefone: { Args: { _party: string }; Returns: string }
      rep_titulos_gerados: {
        Args: Record<PropertyKey, never>
        Returns: {
          rep_party_id: string
          title_id: string
        }[]
      }
      rep_visita_agendar: {
        Args: {
          _lead: string
          _motivo: string
          _party: string
          _quando: string
          _rep: string
        }
        Returns: string
      }
      rep_visita_registrar: {
        Args: { _id: string; _resultado: string; _status: string }
        Returns: undefined
      }
      resync_all_public_prices: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      retorno_a_devolver: {
        Args: { _cycle?: string }
        Returns: {
          cycle_id: string
          desde: string
          devolucao_id: string
          motivo: string
          nao_veio: boolean
          pecas: number
          representante_party_id: string
        }[]
      }
      retorno_ciclo_alcance: { Args: { _cycle: string }; Returns: boolean }
      retorno_ciclo_info: { Args: { _cycle: string }; Returns: Json }
      retorno_expedicao_json: { Args: { _exp: string }; Returns: Json }
      retorno_expedicao_recalcular: { Args: { _exp: string }; Returns: string }
      retorno_expedir: {
        Args: {
          _cycles: string[]
          _motivo_nao_ficou?: string
          _obs?: string
          _rep: string
        }
        Returns: Json
      }
      retorno_item_retirar: {
        Args: { _item: string; _motivo: string }
        Returns: Json
      }
      retorno_nao_veio: {
        Args: { _item: string; _motivo: string }
        Returns: Json
      }
      retorno_painel: { Args: Record<PropertyKey, never>; Returns: Json }
      retorno_pode_receber: { Args: { _uid: string }; Returns: boolean }
      retorno_pode_ver: { Args: { _uid: string }; Returns: boolean }
      retorno_receber: {
        Args: { _codigo?: string; _item?: string }
        Returns: Json
      }
      retorno_rep_pendentes: { Args: { _rep: string }; Returns: Json }
      revoke_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      search_registry: {
        Args: { _limit?: number; _term: string }
        Returns: {
          entity_id: string
          grupo: string
          rota: string
          selo: string
          subtitulo: string
          tipo: string
          titulo: string
        }[]
      }
      seguranca_ip: { Args: Record<PropertyKey, never>; Returns: string }
      seguranca_limite: {
        Args: { _chave: string; _janela_seg: number; _max: number }
        Returns: boolean
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      showcase_bulk: {
        Args: {
          _action: string
          _filters?: Json
          _idempotency_key?: string
          _ids: string[]
          _note?: string
          _params?: Json
        }
        Returns: Json
      }
      showcase_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      showcase_design_clean: {
        Args: { _d: Json; _party: string }
        Returns: Json
      }
      showcase_design_clean_v2: {
        Args: { _d: Json; _party: string }
        Returns: Json
      }
      showcase_design_discard: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      showcase_design_get: { Args: Record<PropertyKey, never>; Returns: Json }
      showcase_design_publish: { Args: { _revision: number }; Returns: Json }
      showcase_design_restore: { Args: { _version: string }; Returns: Json }
      showcase_design_save: {
        Args: { _draft: Json; _revision: number }
        Returns: Json
      }
      showcase_ids: { Args: { _f?: Json; _max?: number }; Returns: string[] }
      showcase_items_for: {
        Args: { _design: Json; _party: string }
        Returns: Json
      }
      showcase_list: {
        Args: { _f?: Json; _limit?: number; _offset?: number; _sort?: string }
        Returns: {
          category_id: string
          category_name: string
          collection_id: string
          collection_name: string
          cover_alt: string
          cover_media_id: string
          created_at: string
          estoque: number
          faltando: string[]
          id: string
          is_featured: boolean
          is_new_arrival: boolean
          material: string
          name: string
          plating: string
          price_cents: number
          price_is_public: boolean
          scheduled_publish_at: string
          sku: string
          slug: string
          status: Database["public"]["Enums"]["content_status"]
          supplier_name: string
          tags: string[]
          total: number
          updated_at: string
        }[]
      }
      showcase_order_create: {
        Args: {
          _cliente: Json
          _idempotency_key?: string
          _itens: Json
          _slug: string
        }
        Returns: Json
      }
      showcase_path_ok: {
        Args: { _p: string; _party: string }
        Returns: boolean
      }
      showcase_public: { Args: { _slug: string }; Returns: Json }
      showcase_public_file_ok: { Args: { _path: string }; Returns: boolean }
      showcase_save: { Args: { _payload: Json }; Returns: Json }
      showcase_set_online: { Args: { _no_ar: boolean }; Returns: Json }
      showcase_slug_reserved: { Args: { _slug: string }; Returns: boolean }
      smalldata_acertos: {
        Args: { _ate: string; _busca?: string; _de: string; _remessa?: number }
        Returns: Json
      }
      stock_available: {
        Args: { _location: string; _variant: string }
        Returns: number
      }
      stock_balances_list: {
        Args: {
          _location?: string
          _only_positive?: boolean
          _page?: number
          _search?: string
          _size?: number
        }
        Returns: Json
      }
      stock_item_detail: { Args: { _variant: string }; Returns: Json }
      stock_liberar_bloqueio: {
        Args: {
          _motivo: string
          _quantity: number
          _to_location_id: string
          _variant_id: string
        }
        Returns: string
      }
      stock_movements_list: {
        Args: {
          _kind?: string
          _page?: number
          _search?: string
          _size?: number
          _variant?: string
        }
        Returns: Json
      }
      stock_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      stock_reservation_detail: {
        Args: { _reservation_id: string }
        Returns: Json
      }
      stock_reservations_list: {
        Args: {
          _location?: string
          _origin?: string
          _page?: number
          _search?: string
          _size?: number
          _status?: string
          _validade?: string
          _variant?: string
        }
        Returns: Json
      }
      submit_candidatura: {
        Args: { _payload: Json; _tracking?: Json }
        Returns: Json
      }
      submit_contact_request: {
        Args: {
          p_contact_channel: string
          p_contact_value: string
          p_entry_url?: string
          p_full_name: string
          p_marketing_consent?: boolean
          p_message: string
          p_privacy_version?: string
          p_source?: string
          p_subject: string
          p_utm?: Json
        }
        Returns: string
      }
      submit_lead: {
        Args: {
          p_audience?: string
          p_availability?: string
          p_city: string
          p_entry_url?: string
          p_experience?: string
          p_financial_goal?: string
          p_full_name: string
          p_marketing_consent?: boolean
          p_motivation?: string
          p_no_number?: boolean
          p_postal_code?: string
          p_privacy_version?: string
          p_source?: string
          p_street?: string
          p_street_number?: string
          p_uf: string
          p_utm?: Json
          p_whatsapp: string
        }
        Returns: string
      }
      sync_public_prices: { Args: { _product_id: string }; Returns: undefined }
      taxonomy_dependents: {
        Args: { _id: string; _tipo: string }
        Returns: Json
      }
      taxonomy_publish_blockers: {
        Args: { _id: string; _tipo: string }
        Returns: string[]
      }
      taxonomy_reorder: {
        Args: { _ids: string[]; _tipo: string }
        Returns: Json
      }
      taxonomy_save_public: {
        Args: { _id: string; _tipo: string; _values: Json }
        Returns: Json
      }
      unpublish_products: {
        Args: { _ids: string[]; _note?: string; _para?: string }
        Returns: Json
      }
      unpublish_taxonomy: {
        Args: {
          _ids: string[]
          _note: string
          _para?: string
          _produtos?: string
          _tipo: string
        }
        Returns: Json
      }
      variant_cost_apply: {
        Args: { _payload: Json; _variant_id: string }
        Returns: Json
      }
      variant_cost_set: {
        Args: { _payload: Json; _variant_id: string }
        Returns: Json
      }
      variant_ean_next: { Args: Record<PropertyKey, never>; Returns: string }
      variant_save: { Args: { _id: string; _payload: Json }; Returns: Json }
      variante_referencia_sugerir: {
        Args: { _product_id: string }
        Returns: string
      }
      variantes_tipo_peca: {
        Args: { _variants: string[] }
        Returns: {
          tipo: string
          variant_id: string
        }[]
      }
      venda_codigo: {
        Args: { _cycle_no: number; _kit_code: string }
        Returns: string
      }
      venda_detalhe: { Args: { _pre_baixa: string }; Returns: Json }
      venda_forma: {
        Args: {
          _o: Omit<
            Database["public"]["Tables"]["sales_orders"]["Row"],
            Database["public"]["Tables"]["sales_orders"]["ComputedFields"]
          >
        }
        Returns: string
      }
      venda_teste_buscar: { Args: { _codigo: string }; Returns: Json }
      venda_teste_excluir: {
        Args: { _motivo: string; _order: string }
        Returns: Json
      }
      vendas_base: {
        Args: { _ate: string; _de: string }
        Returns: {
          a_pagar_cents: number
          adiantado_cents: number
          app_asaas_cents: number
          bipado_por: string
          codigo: string
          comissao_cents: number
          comissao_pct: number
          conferida_em: string
          conferido_por: string
          consultora: string
          cycle_id: string
          data: string
          fechada_em: string
          fechado_por: string
          grupo_id: string
          installment_id: string
          liquido_cents: number
          maleta: string
          origem: string
          party_id: string
          pecas_vendidas: number
          praca: string
          pre_baixa_id: string
          remessa: number
          remessa_id: string
          representante: string
          situacao: string
          status: string
          venda: string
          vendido_cents: number
        }[]
      }
      vendas_lista: {
        Args: {
          _ate: string
          _busca?: string
          _de: string
          _fonte?: string
          _remessa?: number
          _situacao?: string
        }
        Returns: Json
      }
      visao_unificada_mensal: { Args: { _meses?: number }; Returns: Json }
      vitrine_comprar: {
        Args: {
          _chave: string
          _cliente: Json
          _forma: string
          _itens: Json
          _slug: string
        }
        Returns: Json
      }
      vitrine_endereco_disponivel: { Args: { _slug: string }; Returns: Json }
      vitrine_foto_propria_remover: {
        Args: { _variant: string }
        Returns: Json
      }
      vitrine_foto_propria_salvar: {
        Args: { _path: string; _variant: string }
        Returns: Json
      }
      vitrine_pagamento_situacao: { Args: { _token: string }; Returns: Json }
      vitrine_visita_registrar: { Args: { _slug: string }; Returns: boolean }
      vitrine_whatsapp_registrar: { Args: { _numero: string }; Returns: Json }
    }
    Enums: {
      app_role:
        | "master"
        | "diretoria"
        | "marketing"
        | "suporte"
        | "financeiro"
        | "cobranca"
        | "estoque"
        | "montagem"
        | "qualidade"
        | "representante"
        | "consultora"
        | "juridico"
      contact_kind: "whatsapp" | "telefone" | "email"
      content_status: "rascunho" | "revisao" | "publicado" | "arquivado"
      fin_account_kind:
        | "conta_corrente"
        | "poupanca"
        | "caixa"
        | "carteira"
        | "compensacao"
        | "provedor"
        | "investimento"
        | "cartao_credito"
      fin_account_nature:
        | "receita"
        | "deducao"
        | "custo"
        | "despesa"
        | "ativo"
        | "passivo"
        | "resultado"
      fin_adjustment_kind:
        | "juros"
        | "multa"
        | "desconto"
        | "abatimento"
        | "tarifa"
        | "imposto_retido"
        | "perda"
        | "chargeback"
        | "outro"
      fin_approval_status: "nao_exigida" | "pendente" | "aprovada" | "recusada"
      fin_direction: "receivable" | "payable"
      fin_movement_kind:
        | "entrada"
        | "saida"
        | "transferencia_entrada"
        | "transferencia_saida"
        | "ajuste"
        | "saldo_inicial"
      fin_reconcile_status:
        | "nao_conciliado"
        | "parcial"
        | "conciliado"
        | "divergente"
      fin_settlement_status:
        | "nao_liquidado"
        | "parcial"
        | "liquidado"
        | "excedente"
      fin_statement_format: "csv" | "ofx"
      fin_statement_line_status:
        | "pendente"
        | "invalida"
        | "repetida"
        | "parcial"
        | "conciliada"
        | "ignorada"
        | "divergente"
      fin_title_status:
        | "rascunho"
        | "submetido"
        | "aprovado"
        | "ativo"
        | "cancelado"
      kit_acceptance_kind: "integral" | "parcial"
      kit_status:
        | "rascunho"
        | "montagem"
        | "conferida"
        | "expedida"
        | "transito"
        | "recebida"
        | "operacao"
        | "acerto"
        | "encerrada"
        | "cancelada"
      kit_transfer_status:
        | "pendente"
        | "transito"
        | "entregue"
        | "recusada"
        | "cancelada"
      lead_status:
        | "novo"
        | "em_analise"
        | "qualificado"
        | "aprovado"
        | "recusado"
        | "arquivado"
      location_type: "deposito" | "loja" | "maleta" | "transito" | "outro"
      party_kind: "pessoa" | "organizacao"
      party_role_kind:
        | "candidata"
        | "consultora"
        | "revendedora"
        | "representante"
        | "colaborador"
        | "cliente"
        | "fornecedor"
        | "entidade_grupo"
        | "transportadora"
        | "prestador"
        | "custodiante"
        | "usuario"
        | "loja"
        | "vendedora_interna"
      party_status:
        | "rascunho"
        | "em_analise"
        | "aprovado"
        | "ativo"
        | "bloqueado"
        | "inativo"
        | "desligado"
      request_status: "novo" | "em_atendimento" | "respondido" | "arquivado"
      sales_delivery_status:
        | "nao_iniciado"
        | "combinada"
        | "entregue"
        | "devolvida"
      sales_order_status:
        | "aguardando_atendimento"
        | "em_atendimento"
        | "aguardando_pagamento"
        | "concluido"
        | "cancelado"
      sales_payment_status: "nao_iniciado" | "pendente" | "pago" | "estornado"
      stock_move_kind:
        | "entrada"
        | "saida"
        | "transferencia"
        | "ajuste"
        | "inventario"
      stock_reservation_status:
        | "ativa"
        | "confirmada"
        | "liberada"
        | "vencida"
        | "cancelada"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "master",
        "diretoria",
        "marketing",
        "suporte",
        "financeiro",
        "cobranca",
        "estoque",
        "montagem",
        "qualidade",
        "representante",
        "consultora",
        "juridico",
      ],
      contact_kind: ["whatsapp", "telefone", "email"],
      content_status: ["rascunho", "revisao", "publicado", "arquivado"],
      fin_account_kind: [
        "conta_corrente",
        "poupanca",
        "caixa",
        "carteira",
        "compensacao",
        "provedor",
        "investimento",
        "cartao_credito",
      ],
      fin_account_nature: [
        "receita",
        "deducao",
        "custo",
        "despesa",
        "ativo",
        "passivo",
        "resultado",
      ],
      fin_adjustment_kind: [
        "juros",
        "multa",
        "desconto",
        "abatimento",
        "tarifa",
        "imposto_retido",
        "perda",
        "chargeback",
        "outro",
      ],
      fin_approval_status: ["nao_exigida", "pendente", "aprovada", "recusada"],
      fin_direction: ["receivable", "payable"],
      fin_movement_kind: [
        "entrada",
        "saida",
        "transferencia_entrada",
        "transferencia_saida",
        "ajuste",
        "saldo_inicial",
      ],
      fin_reconcile_status: [
        "nao_conciliado",
        "parcial",
        "conciliado",
        "divergente",
      ],
      fin_settlement_status: [
        "nao_liquidado",
        "parcial",
        "liquidado",
        "excedente",
      ],
      fin_statement_format: ["csv", "ofx"],
      fin_statement_line_status: [
        "pendente",
        "invalida",
        "repetida",
        "parcial",
        "conciliada",
        "ignorada",
        "divergente",
      ],
      fin_title_status: [
        "rascunho",
        "submetido",
        "aprovado",
        "ativo",
        "cancelado",
      ],
      kit_acceptance_kind: ["integral", "parcial"],
      kit_status: [
        "rascunho",
        "montagem",
        "conferida",
        "expedida",
        "transito",
        "recebida",
        "operacao",
        "acerto",
        "encerrada",
        "cancelada",
      ],
      kit_transfer_status: [
        "pendente",
        "transito",
        "entregue",
        "recusada",
        "cancelada",
      ],
      lead_status: [
        "novo",
        "em_analise",
        "qualificado",
        "aprovado",
        "recusado",
        "arquivado",
      ],
      location_type: ["deposito", "loja", "maleta", "transito", "outro"],
      party_kind: ["pessoa", "organizacao"],
      party_role_kind: [
        "candidata",
        "consultora",
        "revendedora",
        "representante",
        "colaborador",
        "cliente",
        "fornecedor",
        "entidade_grupo",
        "transportadora",
        "prestador",
        "custodiante",
        "usuario",
        "loja",
        "vendedora_interna",
      ],
      party_status: [
        "rascunho",
        "em_analise",
        "aprovado",
        "ativo",
        "bloqueado",
        "inativo",
        "desligado",
      ],
      request_status: ["novo", "em_atendimento", "respondido", "arquivado"],
      sales_delivery_status: [
        "nao_iniciado",
        "combinada",
        "entregue",
        "devolvida",
      ],
      sales_order_status: [
        "aguardando_atendimento",
        "em_atendimento",
        "aguardando_pagamento",
        "concluido",
        "cancelado",
      ],
      sales_payment_status: ["nao_iniciado", "pendente", "pago", "estornado"],
      stock_move_kind: [
        "entrada",
        "saida",
        "transferencia",
        "ajuste",
        "inventario",
      ],
      stock_reservation_status: [
        "ativa",
        "confirmada",
        "liberada",
        "vencida",
        "cancelada",
      ],
    },
  },
} as const
