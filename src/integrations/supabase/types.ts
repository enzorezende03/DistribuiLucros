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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      alertas: {
        Row: {
          cliente_id: string
          competencia: string
          created_at: string
          descricao: string
          id: string
          resolucao_data: string | null
          resolucao_justificativa: string | null
          resolucao_tipo: string | null
          resolvido: boolean
          socio_id: string | null
          tipo: Database["public"]["Enums"]["tipo_alerta"]
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          competencia: string
          created_at?: string
          descricao: string
          id?: string
          resolucao_data?: string | null
          resolucao_justificativa?: string | null
          resolucao_tipo?: string | null
          resolvido?: boolean
          socio_id?: string | null
          tipo: Database["public"]["Enums"]["tipo_alerta"]
        }
        Update: {
          cliente_id?: string
          competencia?: string
          created_at?: string
          descricao?: string
          id?: string
          resolucao_data?: string | null
          resolucao_justificativa?: string | null
          resolucao_tipo?: string | null
          resolvido?: boolean
          socio_id?: string | null
          tipo?: Database["public"]["Enums"]["tipo_alerta"]
        }
        Relationships: [
          {
            foreignKeyName: "alertas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alertas_socio_id_fkey"
            columns: ["socio_id"]
            isOneToOne: false
            referencedRelation: "socios"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          ata_registrada: boolean
          ata_url: string | null
          cnpj: string
          cobertura_ata_manual: boolean
          created_at: string
          email_copia: string | null
          email_responsavel: string | null
          id: string
          motivo_arquivamento: string | null
          razao_social: string
          saldo_lucros_acumulados: number
          status: Database["public"]["Enums"]["status_cliente"]
          tag: Database["public"]["Enums"]["tag_cliente"]
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ata_registrada?: boolean
          ata_url?: string | null
          cnpj: string
          cobertura_ata_manual?: boolean
          created_at?: string
          email_copia?: string | null
          email_responsavel?: string | null
          id?: string
          motivo_arquivamento?: string | null
          razao_social: string
          saldo_lucros_acumulados?: number
          status?: Database["public"]["Enums"]["status_cliente"]
          tag?: Database["public"]["Enums"]["tag_cliente"]
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          ata_registrada?: boolean
          ata_url?: string | null
          cnpj?: string
          cobertura_ata_manual?: boolean
          created_at?: string
          email_copia?: string | null
          email_responsavel?: string | null
          id?: string
          motivo_arquivamento?: string | null
          razao_social?: string
          saldo_lucros_acumulados?: number
          status?: Database["public"]["Enums"]["status_cliente"]
          tag?: Database["public"]["Enums"]["tag_cliente"]
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      cobertura_ata_historico: {
        Row: {
          cliente_id: string
          coberta_anterior: boolean
          coberta_nova: boolean
          competencia: string
          created_at: string
          id: string
          motivo: string
          socio_id: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          coberta_anterior: boolean
          coberta_nova: boolean
          competencia: string
          created_at?: string
          id?: string
          motivo: string
          socio_id: string
          usuario_id?: string | null
        }
        Update: {
          cliente_id?: string
          coberta_anterior?: boolean
          coberta_nova?: boolean
          competencia?: string
          created_at?: string
          id?: string
          motivo?: string
          socio_id?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cobertura_ata_historico_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cobertura_ata_historico_socio_id_fkey"
            columns: ["socio_id"]
            isOneToOne: false
            referencedRelation: "socios"
            referencedColumns: ["id"]
          },
        ]
      }
      coberturas_ata_socios: {
        Row: {
          cliente_id: string
          coberta: boolean
          competencia: string
          manual: boolean
          socio_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          coberta?: boolean
          competencia: string
          manual?: boolean
          socio_id: string
        }
        Update: {
          cliente_id?: string
          coberta?: boolean
          competencia?: string
          manual?: boolean
          socio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coberturas_ata_socios_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coberturas_ata_socios_socio_id_fkey"
            columns: ["socio_id"]
            isOneToOne: false
            referencedRelation: "socios"
            referencedColumns: ["id"]
          },
        ]
      }
      competencias_ata: {
        Row: {
          automatica: boolean
          cliente_id: string
          competencia: string
          ir_nao_coberta: boolean
        }
        ComputedFields: never
        Insert: {
          automatica?: boolean
          cliente_id: string
          competencia: string
          ir_nao_coberta?: boolean
        }
        Update: {
          automatica?: boolean
          cliente_id?: string
          competencia?: string
          ir_nao_coberta?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "competencias_ata_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      confirmacoes_mes: {
        Row: {
          cliente_id: string
          competencia: string
          created_at: string
          id: string
          justificativa_recusa: string | null
          observacao: string | null
          resposta: Database["public"]["Enums"]["resposta_confirmacao"]
          status: Database["public"]["Enums"]["status_distribuicao"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          competencia: string
          created_at?: string
          id?: string
          justificativa_recusa?: string | null
          observacao?: string | null
          resposta: Database["public"]["Enums"]["resposta_confirmacao"]
          status?: Database["public"]["Enums"]["status_distribuicao"]
          updated_at?: string
        }
        Update: {
          cliente_id?: string
          competencia?: string
          created_at?: string
          id?: string
          justificativa_recusa?: string | null
          observacao?: string | null
          resposta?: Database["public"]["Enums"]["resposta_confirmacao"]
          status?: Database["public"]["Enums"]["status_distribuicao"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "confirmacoes_mes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      distribuicao_historico: {
        Row: {
          created_at: string
          distribuicao_id: string
          id: string
          lida: boolean
          observacao: string | null
          status_anterior:
            | Database["public"]["Enums"]["status_distribuicao"]
            | null
          status_novo: Database["public"]["Enums"]["status_distribuicao"]
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distribuicao_id: string
          id?: string
          lida?: boolean
          observacao?: string | null
          status_anterior?:
            | Database["public"]["Enums"]["status_distribuicao"]
            | null
          status_novo: Database["public"]["Enums"]["status_distribuicao"]
          usuario_id: string
        }
        Update: {
          created_at?: string
          distribuicao_id?: string
          id?: string
          lida?: boolean
          observacao?: string | null
          status_anterior?:
            | Database["public"]["Enums"]["status_distribuicao"]
            | null
          status_novo?: Database["public"]["Enums"]["status_distribuicao"]
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "distribuicao_historico_distribuicao_id_fkey"
            columns: ["distribuicao_id"]
            isOneToOne: false
            referencedRelation: "distribuicoes"
            referencedColumns: ["id"]
          },
        ]
      }
      distribuicao_itens: {
        Row: {
          created_at: string
          distribuicao_id: string
          edicao_justificativa: string | null
          editado_em: string | null
          id: string
          socio_id: string
          valor: number
          valor_anterior: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distribuicao_id: string
          edicao_justificativa?: string | null
          editado_em?: string | null
          id?: string
          socio_id: string
          valor: number
          valor_anterior?: number | null
        }
        Update: {
          created_at?: string
          distribuicao_id?: string
          edicao_justificativa?: string | null
          editado_em?: string | null
          id?: string
          socio_id?: string
          valor?: number
          valor_anterior?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "distribuicao_itens_distribuicao_id_fkey"
            columns: ["distribuicao_id"]
            isOneToOne: false
            referencedRelation: "distribuicoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "distribuicao_itens_socio_id_fkey"
            columns: ["socio_id"]
            isOneToOne: false
            referencedRelation: "socios"
            referencedColumns: ["id"]
          },
        ]
      }
      distribuicoes: {
        Row: {
          cliente_id: string
          competencia: string
          created_at: string
          data_distribuicao: string
          edicao_justificativa: string | null
          editado_em: string | null
          editado_por: string | null
          espelho_origem_item_id: string | null
          forma_pagamento: string
          id: string
          justificativa_recusa: string | null
          natureza: Database["public"]["Enums"]["natureza_repasse"]
          recibo_numero: string | null
          recibo_pdf_url: string | null
          solicitante_email: string
          solicitante_nome: string
          status: Database["public"]["Enums"]["status_distribuicao"]
          updated_at: string
          valor_total: number
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          competencia: string
          created_at?: string
          data_distribuicao: string
          edicao_justificativa?: string | null
          editado_em?: string | null
          editado_por?: string | null
          espelho_origem_item_id?: string | null
          forma_pagamento: string
          id?: string
          justificativa_recusa?: string | null
          natureza: Database["public"]["Enums"]["natureza_repasse"]
          recibo_numero?: string | null
          recibo_pdf_url?: string | null
          solicitante_email: string
          solicitante_nome: string
          status?: Database["public"]["Enums"]["status_distribuicao"]
          updated_at?: string
          valor_total: number
        }
        Update: {
          cliente_id?: string
          competencia?: string
          created_at?: string
          data_distribuicao?: string
          edicao_justificativa?: string | null
          editado_em?: string | null
          editado_por?: string | null
          espelho_origem_item_id?: string | null
          forma_pagamento?: string
          id?: string
          justificativa_recusa?: string | null
          natureza?: Database["public"]["Enums"]["natureza_repasse"]
          recibo_numero?: string | null
          recibo_pdf_url?: string | null
          solicitante_email?: string
          solicitante_nome?: string
          status?: Database["public"]["Enums"]["status_distribuicao"]
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "distribuicoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      espelhos_distribuicao: {
        Row: {
          cliente_destino_id: string
          created_at: string
          id: string
          socio_destino_id: string
          socio_origem_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_destino_id: string
          created_at?: string
          id?: string
          socio_destino_id: string
          socio_origem_id: string
        }
        Update: {
          cliente_destino_id?: string
          created_at?: string
          id?: string
          socio_destino_id?: string
          socio_origem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "espelhos_distribuicao_cliente_destino_id_fkey"
            columns: ["cliente_destino_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espelhos_distribuicao_socio_destino_id_fkey"
            columns: ["socio_destino_id"]
            isOneToOne: false
            referencedRelation: "socios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "espelhos_distribuicao_socio_origem_id_fkey"
            columns: ["socio_origem_id"]
            isOneToOne: true
            referencedRelation: "socios"
            referencedColumns: ["id"]
          },
        ]
      }
      movimentacoes_lucros: {
        Row: {
          cliente_destino_id: string | null
          cliente_id: string
          cliente_origem_id: string | null
          competencia: string | null
          created_at: string
          descricao: string
          distribuicao_id: string | null
          id: string
          saldo_anterior: number
          saldo_posterior: number
          tipo: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          cliente_destino_id?: string | null
          cliente_id: string
          cliente_origem_id?: string | null
          competencia?: string | null
          created_at?: string
          descricao: string
          distribuicao_id?: string | null
          id?: string
          saldo_anterior: number
          saldo_posterior: number
          tipo: string
          valor: number
        }
        Update: {
          cliente_destino_id?: string | null
          cliente_id?: string
          cliente_origem_id?: string | null
          competencia?: string | null
          created_at?: string
          descricao?: string
          distribuicao_id?: string | null
          id?: string
          saldo_anterior?: number
          saldo_posterior?: number
          tipo?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "movimentacoes_lucros_cliente_destino_id_fkey"
            columns: ["cliente_destino_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentacoes_lucros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentacoes_lucros_cliente_origem_id_fkey"
            columns: ["cliente_origem_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentacoes_lucros_distribuicao_id_fkey"
            columns: ["distribuicao_id"]
            isOneToOne: false
            referencedRelation: "distribuicoes"
            referencedColumns: ["id"]
          },
        ]
      }
      notificacoes: {
        Row: {
          cliente_id: string
          created_at: string
          distribuicao_id: string | null
          id: string
          is_admin_notificacao: boolean
          lida: boolean
          mensagem: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          created_at?: string
          distribuicao_id?: string | null
          id?: string
          is_admin_notificacao?: boolean
          lida?: boolean
          mensagem: string
          titulo: string
        }
        Update: {
          cliente_id?: string
          created_at?: string
          distribuicao_id?: string | null
          id?: string
          is_admin_notificacao?: boolean
          lida?: boolean
          mensagem?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_distribuicao_id_fkey"
            columns: ["distribuicao_id"]
            isOneToOne: false
            referencedRelation: "distribuicoes"
            referencedColumns: ["id"]
          },
        ]
      }
      recibo_sequencia: {
        Row: {
          ano: number
          id: number
          ultimo_numero: number
        }
        ComputedFields: never
        Insert: {
          ano: number
          id?: number
          ultimo_numero?: number
        }
        Update: {
          ano?: number
          id?: number
          ultimo_numero?: number
        }
        Relationships: []
      }
      socios: {
        Row: {
          ativo: boolean
          cliente_id: string
          cpf: string | null
          created_at: string
          data_entrada: string | null
          data_saida: string | null
          id: string
          nome: string
          percentual: number | null
          tipo_pessoa: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cliente_id: string
          cpf?: string | null
          created_at?: string
          data_entrada?: string | null
          data_saida?: string | null
          id?: string
          nome: string
          percentual?: number | null
          tipo_pessoa?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cliente_id?: string
          cpf?: string | null
          created_at?: string
          data_entrada?: string | null
          data_saida?: string | null
          id?: string
          nome?: string
          percentual?: number | null
          tipo_pessoa?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "socios_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      tarefas_ir: {
        Row: {
          alerta_id: string
          cliente_id: string
          competencia: string
          concluida_em: string | null
          created_at: string
          descricao: string
          dispensada_cobertura: boolean
          id: string
          observacao: string | null
          origem_cobertura_ata: boolean
          socio_id: string | null
          status: string
          total_distribuido: number | null
          valor_ir: number | null
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          alerta_id: string
          cliente_id: string
          competencia: string
          concluida_em?: string | null
          created_at?: string
          descricao?: string
          dispensada_cobertura?: boolean
          id?: string
          observacao?: string | null
          origem_cobertura_ata?: boolean
          socio_id?: string | null
          status?: string
          total_distribuido?: number | null
          valor_ir?: number | null
          vencimento?: string | null
        }
        Update: {
          alerta_id?: string
          cliente_id?: string
          competencia?: string
          concluida_em?: string | null
          created_at?: string
          descricao?: string
          dispensada_cobertura?: boolean
          id?: string
          observacao?: string | null
          origem_cobertura_ata?: boolean
          socio_id?: string | null
          status?: string
          total_distribuido?: number | null
          valor_ir?: number | null
          vencimento?: string | null
        }
        Relationships: []
      }
      user_clientes: {
        Row: {
          aprovado: boolean
          ativo: boolean
          cliente_id: string
          created_at: string
          id: string
          motivo_desativacao: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aprovado?: boolean
          ativo?: boolean
          cliente_id: string
          created_at?: string
          id?: string
          motivo_desativacao?: string | null
          user_id: string
        }
        Update: {
          aprovado?: boolean
          ativo?: boolean
          cliente_id?: string
          created_at?: string
          id?: string
          motivo_desativacao?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_clientes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          cliente_id: string | null
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          cliente_id?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_user_roles_cliente"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      confirmar_cobertura_ata: {
        Args: {
          _cliente_id: string
          _coberturas: Json
          _motivo?: string
          _saldo_base: number
        }
        Returns: Json
      }
      excedentes_ata_socios: {
        Args: { _cliente_id: string }
        Returns: {
          competencia: string
          excedente: number
          socio_id: string
          total_distribuido: number
        }[]
      }
      find_email_by_cnpj: { Args: { _cnpj: string }; Returns: string }
      find_user_by_email: {
        Args: { _email: string }
        Returns: {
          email: string
          user_id: string
        }[]
      }
      gerar_alertas_pendente_mes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      gerar_numero_recibo: { Args: Record<PropertyKey, never>; Returns: string }
      get_adesao_clientes: {
        Args: Record<PropertyKey, never>
        Returns: {
          cliente_id: string
          cnpj: string
          meses_preenchidos_6m: number
          razao_social: string
          status: Database["public"]["Enums"]["status_cliente"]
          tag: Database["public"]["Enums"]["tag_cliente"]
          telefone: string
          tem_distribuicao_mes_anterior: boolean
          tem_distribuicao_mes_atual: boolean
          tem_naohouve_mes_anterior: boolean
          tem_naohouve_mes_atual: boolean
          total_usuarios: number
          ultimo_acesso: string
          usuarios_aprovados: number
          usuarios_pendentes: number
        }[]
      }
      get_user_cliente_id: { Args: { _user_id: string }; Returns: string }
      get_user_display_name: { Args: { _user_id: string }; Returns: string }
      get_user_email: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_cliente_owner: { Args: { _cliente_id: string }; Returns: boolean }
      listar_cobertura_ata: { Args: { _cliente_id: string }; Returns: Json }
      recalcular_abatimentos_ata: {
        Args: { _cliente_id: string }
        Returns: Json
      }
      recalcular_abatimentos_ata_interno: {
        Args: { _cliente_id: string }
        Returns: Json
      }
      recalcular_alerta_50k: {
        Args: { _cliente_id: string; _competencia: string; _socio_id: string }
        Returns: undefined
      }
      reconciliar_abatimento_lucros: {
        Args: {
          _cliente_id: string
          _competencia: string
          _distribuicao_id: string
        }
        Returns: undefined
      }
      reconciliar_saldo_ata_cliente: {
        Args: { _cliente_id: string }
        Returns: undefined
      }
      saldo_base_cobertura_ata: {
        Args: { _cliente_id: string }
        Returns: number
      }
      sincronizar_ir_cobertura_ata: {
        Args: {
          _cliente_id: string
          _coberta: boolean
          _competencia: string
          _socio_id: string
          _total: number
        }
        Returns: undefined
      }
      solicitar_acesso_cnpj: { Args: { _cnpj: string }; Returns: Json }
      transferir_saldo_lucros: {
        Args: {
          _destino_id: string
          _observacao?: string
          _origem_id: string
          _valor: number
        }
        Returns: Json
      }
      vencimento_ir_competencia: {
        Args: { _competencia: string }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "cliente"
      natureza_repasse:
        | "LUCRO"
        | "REEMBOLSO"
        | "EMPRESTIMO_MUTUO"
        | "PRO_LABORE"
        | "DEVOLUCAO"
      resposta_confirmacao: "NAO_HOUVE" | "HOUVE"
      status_cliente: "ativo" | "suspenso" | "arquivado"
      status_distribuicao:
        | "ENVIADA_AO_CONTADOR"
        | "APROVADA"
        | "AJUSTE_SOLICITADO"
        | "CANCELADA"
        | "REPROVADA"
      tag_cliente: "2M_SAUDE" | "2M_CONTABILIDADE"
      tipo_alerta: "ALERTA_50K" | "PENDENTE_MES"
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
      app_role: ["admin", "cliente"],
      natureza_repasse: [
        "LUCRO",
        "REEMBOLSO",
        "EMPRESTIMO_MUTUO",
        "PRO_LABORE",
        "DEVOLUCAO",
      ],
      resposta_confirmacao: ["NAO_HOUVE", "HOUVE"],
      status_cliente: ["ativo", "suspenso", "arquivado"],
      status_distribuicao: [
        "ENVIADA_AO_CONTADOR",
        "APROVADA",
        "AJUSTE_SOLICITADO",
        "CANCELADA",
        "REPROVADA",
      ],
      tag_cliente: ["2M_SAUDE", "2M_CONTABILIDADE"],
      tipo_alerta: ["ALERTA_50K", "PENDENTE_MES"],
    },
  },
} as const
