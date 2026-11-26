// Generado por npm run db:types desde las migraciones. No editar manualmente.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]
export type Database = { public: {
  Tables: {
    audit_log: {
      Row: {
        id: string
        group_id: string
        actor_id: string | null
        table_name: string
        record_id: string
        operation: string
        old_data: Json | null
        new_data: Json | null
        created_at: string
      }
      Insert: {
        id?: string
        group_id: string
        actor_id?: string | null
        table_name: string
        record_id: string
        operation: string
        old_data?: Json | null
        new_data?: Json | null
        created_at?: string
      }
      Update: {
        id?: string
        group_id?: string
        actor_id?: string | null
        table_name?: string
        record_id?: string
        operation?: string
        old_data?: Json | null
        new_data?: Json | null
        created_at?: string
      }
      Relationships: []
    }
    budget_envelopes: {
      Row: {
        id: string
        group_id: string
        budget_id: string
        category_id: string
        assigned_amount: number
        created_at: string | null
        updated_at: string | null
        notes: string | null
        closed: boolean
        closed_at: string | null
      }
      Insert: {
        id?: string
        group_id: string
        budget_id: string
        category_id: string
        assigned_amount?: number
        created_at?: string | null
        updated_at?: string | null
        notes?: string | null
        closed?: boolean
        closed_at?: string | null
      }
      Update: {
        id?: string
        group_id?: string
        budget_id?: string
        category_id?: string
        assigned_amount?: number
        created_at?: string | null
        updated_at?: string | null
        notes?: string | null
        closed?: boolean
        closed_at?: string | null
      }
      Relationships: [{ foreignKeyName: "budget_envelopes_group_id_fkey"; columns: ["group_id"]; isOneToOne: false; referencedRelation: "family_groups"; referencedColumns: ["id"] },
        { foreignKeyName: "envelopes_budget_group_fkey"; columns: ["group_id","budget_id"]; isOneToOne: false; referencedRelation: "budgets"; referencedColumns: ["group_id","id"] },
        { foreignKeyName: "envelopes_category_group_fkey"; columns: ["group_id","category_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["group_id","id"] }]
    }
    budgets: {
      Row: {
        id: string
        group_id: string
        name: string
        frequency: string
        start_date: string
        end_date: string
        created_at: string | null
        archived: boolean
      }
      Insert: {
        id?: string
        group_id: string
        name: string
        frequency: string
        start_date: string
        end_date: string
        created_at?: string | null
        archived?: boolean
      }
      Update: {
        id?: string
        group_id?: string
        name?: string
        frequency?: string
        start_date?: string
        end_date?: string
        created_at?: string | null
        archived?: boolean
      }
      Relationships: [{ foreignKeyName: "budgets_group_id_fkey"; columns: ["group_id"]; isOneToOne: false; referencedRelation: "family_groups"; referencedColumns: ["id"] }]
    }
    categories: {
      Row: {
        id: string
        group_id: string
        name: string
        color: string | null
        parent_id: string | null
        type: string
        created_at: string | null
        icon: string | null
      }
      Insert: {
        id?: string
        group_id: string
        name: string
        color?: string | null
        parent_id?: string | null
        type: string
        created_at?: string | null
        icon?: string | null
      }
      Update: {
        id?: string
        group_id?: string
        name?: string
        color?: string | null
        parent_id?: string | null
        type?: string
        created_at?: string | null
        icon?: string | null
      }
      Relationships: [{ foreignKeyName: "categories_group_id_fkey"; columns: ["group_id"]; isOneToOne: false; referencedRelation: "family_groups"; referencedColumns: ["id"] },
        { foreignKeyName: "categories_parent_group_fkey"; columns: ["group_id","parent_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["group_id","id"] }]
    }
    family_groups: {
      Row: {
        id: string
        name: string
        created_at: string | null
        currency: string | null
        decimals: number | null
      }
      Insert: {
        id?: string
        name: string
        created_at?: string | null
        currency?: string | null
        decimals?: number | null
      }
      Update: {
        id?: string
        name?: string
        created_at?: string | null
        currency?: string | null
        decimals?: number | null
      }
      Relationships: []
    }
    family_members: {
      Row: {
        id: string
        group_id: string
        user_id: string
        role: string
        created_at: string | null
      }
      Insert: {
        id?: string
        group_id: string
        user_id: string
        role?: string
        created_at?: string | null
      }
      Update: {
        id?: string
        group_id?: string
        user_id?: string
        role?: string
        created_at?: string | null
      }
      Relationships: [{ foreignKeyName: "family_members_group_id_fkey"; columns: ["group_id"]; isOneToOne: false; referencedRelation: "family_groups"; referencedColumns: ["id"] }]
    }
    profiles: {
      Row: {
        id: string
        full_name: string | null
        email: string | null
        created_at: string | null
        active_group_id: string | null
      }
      Insert: {
        id: string
        full_name?: string | null
        email?: string | null
        created_at?: string | null
        active_group_id?: string | null
      }
      Update: {
        id?: string
        full_name?: string | null
        email?: string | null
        created_at?: string | null
        active_group_id?: string | null
      }
      Relationships: [{ foreignKeyName: "profiles_active_group_id_fkey"; columns: ["active_group_id"]; isOneToOne: false; referencedRelation: "family_groups"; referencedColumns: ["id"] }]
    }
    savings_contributions: {
      Row: {
        id: string
        group_id: string
        goal_id: string
        amount: number
        date: string
        note: string | null
        created_at: string | null
      }
      Insert: {
        id?: string
        group_id: string
        goal_id: string
        amount: number
        date?: string
        note?: string | null
        created_at?: string | null
      }
      Update: {
        id?: string
        group_id?: string
        goal_id?: string
        amount?: number
        date?: string
        note?: string | null
        created_at?: string | null
      }
      Relationships: [{ foreignKeyName: "contributions_goal_group_fkey"; columns: ["group_id","goal_id"]; isOneToOne: false; referencedRelation: "savings_goals"; referencedColumns: ["group_id","id"] },
        { foreignKeyName: "savings_contributions_group_id_fkey"; columns: ["group_id"]; isOneToOne: false; referencedRelation: "family_groups"; referencedColumns: ["id"] }]
    }
    savings_goals: {
      Row: {
        id: string
        group_id: string
        name: string
        target_amount: number
        mode: number
        deadline: string | null
        periodic_capacity: number | null
        frequency: string | null
        created_at: string | null
        status: string
      }
      Insert: {
        id?: string
        group_id: string
        name: string
        target_amount: number
        mode: number
        deadline?: string | null
        periodic_capacity?: number | null
        frequency?: string | null
        created_at?: string | null
        status?: string
      }
      Update: {
        id?: string
        group_id?: string
        name?: string
        target_amount?: number
        mode?: number
        deadline?: string | null
        periodic_capacity?: number | null
        frequency?: string | null
        created_at?: string | null
        status?: string
      }
      Relationships: [{ foreignKeyName: "savings_goals_group_id_fkey"; columns: ["group_id"]; isOneToOne: false; referencedRelation: "family_groups"; referencedColumns: ["id"] }]
    }
    transactions: {
      Row: {
        id: string
        group_id: string
        budget_id: string | null
        category_id: string
        amount: number
        date: string
        detail: string | null
        type: string
        created_at: string | null
      }
      Insert: {
        id?: string
        group_id: string
        budget_id?: string | null
        category_id: string
        amount: number
        date: string
        detail?: string | null
        type: string
        created_at?: string | null
      }
      Update: {
        id?: string
        group_id?: string
        budget_id?: string | null
        category_id?: string
        amount?: number
        date?: string
        detail?: string | null
        type?: string
        created_at?: string | null
      }
      Relationships: [{ foreignKeyName: "transactions_budget_group_fkey"; columns: ["group_id","budget_id"]; isOneToOne: false; referencedRelation: "budgets"; referencedColumns: ["group_id","id"] },
        { foreignKeyName: "transactions_category_group_fkey"; columns: ["group_id","category_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["group_id","id"] },
        { foreignKeyName: "transactions_group_id_fkey"; columns: ["group_id"]; isOneToOne: false; referencedRelation: "family_groups"; referencedColumns: ["id"] }]
    }
  }
  Views: Record<never, never>
  Functions: {
    budget_category_totals: { Args: { p_group_id: string | null; p_budget_id: string | null }; Returns: Json }
    clone_budget: { Args: { p_group_id: string | null; p_source_id: string | null; p_name: string | null; p_start_date: string | null; p_end_date: string | null }; Returns: number }
    ensure_user_group: { Args: Record<PropertyKey, never>; Returns: string }
    ensure_user_membership: { Args: Record<PropertyKey, never>; Returns: { group_id: string | null; role: string | null; group_name: string | null }[] }
    frequent_expense_categories: { Args: { p_group_id: string | null; p_limit?: number | null; p_since_days?: number | null }; Returns: { category_id: string | null; uses: number | null; last_used: string | null }[] }
    get_group_members: { Args: { target_group_id: string | null }; Returns: { member_id: string | null; user_id: string | null; role: string | null; full_name: string | null; email: string | null; joined_at: string | null }[] }
    invite_user_by_email: { Args: { invitee_email: string | null; target_group_id: string | null; new_role?: string | null }; Returns: undefined }
    list_my_groups: { Args: Record<PropertyKey, never>; Returns: { group_id: string | null; name: string | null; role: string | null; members: number | null; is_active: boolean | null }[] }
    monthly_totals: { Args: { p_group_id: string | null; p_from: string | null }; Returns: { month: string | null; income: number | null; expense: number | null }[] }
    remove_group_member: { Args: { target_group_id: string | null; target_user_id: string | null }; Returns: undefined }
    search_transactions: { Args: { p_group_id: string | null; p_budget_id?: string | null; p_type?: string | null; p_category_ids?: (string)[] | null; p_date_from?: string | null; p_date_to?: string | null; p_search?: string | null; p_limit?: number | null; p_offset?: number | null }; Returns: { id: string | null; date: string | null; type: string | null; amount: number | null; detail: string | null; category_id: string | null; budget_id: string | null; budget_name: string | null; total_count: number | null; total_income: number | null; total_expense: number | null }[] }
    set_active_group: { Args: { target_group_id: string | null }; Returns: undefined }
    suggest_category_for_detail: { Args: { p_group_id: string | null; p_detail: string | null; p_type?: string | null }; Returns: { category_id: string | null; matches: number | null; sample_detail: string | null }[] }
    update_member_role: { Args: { target_group_id: string | null; target_user_id: string | null; new_role: string | null }; Returns: undefined }
    user_belongs_to_group: { Args: { check_group_id: string | null }; Returns: boolean }
    user_can_edit: { Args: { check_group_id: string | null }; Returns: boolean }
    user_is_admin: { Args: { check_group_id: string | null }; Returns: boolean }
    user_role_in_group: { Args: { check_group_id: string | null }; Returns: string }
  }
  Enums: Record<never, never>
  CompositeTypes: Record<never, never>
} }
export type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
