export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      divvies: {
        Row: {
          id: string
          name: string
          created_at: string
          updated_at: string
          created_by: string
        }
        Insert: {
          id?: string
          name: string
          created_at?: string
          updated_at?: string
          created_by: string
        }
        Update: {
          id?: string
          name?: string
          created_at?: string
          updated_at?: string
          created_by?: string
        }
      }
      divvy_members: {
        Row: {
          id: string
          divvy_id: string
          user_id: string
          role: string
          created_at: string
        }
        Insert: {
          id?: string
          divvy_id: string
          user_id: string
          role?: string
          created_at?: string
        }
        Update: {
          id?: string
          divvy_id?: string
          user_id?: string
          role?: string
          created_at?: string
        }
      }
      userprofiles: {
        Row: {
          id: string
          email: string
          fullname: string
          displayname: string
          createdat: string
          updatedat: string
        }
        Insert: {
          id: string
          email: string
          fullname: string
          displayname?: string
          createdat?: string
          updatedat?: string
        }
        Update: {
          id?: string
          email?: string
          fullname?: string
          displayname?: string
          createdat?: string
          updatedat?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      divvy_balance_snapshot: { Args: {p_group:string; p_from:string|null; p_to:string|null; p_include_payments:boolean}; Returns: Json }
      divvy_read_expense_edit: {
        Args: {p_group: string, p_expense: string}
        Returns: Json
      }
      divvy_update_expense_revision: {
        Args: {p_group: string, p_expense: string, p_revision: string, p_fields: Json, p_splits: Json}
        Returns: Json
      }
      divvy_expense_csv_snapshot: { Args: {p_group: string; p_from: string | null; p_to: string | null}; Returns: Json }
      divvy_leave_group: { Args: {p_divvy_id: string}; Returns: Json }
      divvy_leave_group_status: { Args: {p_divvy_id: string}; Returns: Json }
      divvy_invite_preview_receipt: { Args: {p_token:string}; Returns: Json }
      divvy_issue_invite_receipt: { Args: {p_group:string; p_email:string}; Returns: Json }
      divvy_redeem_invite_receipt: { Args: {p_token:string; p_group:string|null}; Returns: Json }
      divvy_invite: { Args: {p_group: string, p_email: string}, Returns: string }
      divvy_redeem: { Args: {p_token: string}, Returns: string }
      divvy_invite_name: { Args: {p_token: string}, Returns: string | null }
      divvy_close_group: { Args: {p_group:string}; Returns: Array<{id:string;isarchived:boolean}> }
      divvy_dashboard_obligations: { Args: {p_month:string}; Returns: Array<{group_id:string;group_name:string;booked_debt_cents:number|string|null;projected_cents:number|string}> }
      divvy_project_recurrences: { Args: {p_group:string;p_closed?:boolean;p_month?:string}; Returns: Array<{month:string;member_id:string;amount_cents:number|string}> }
      divvy_run_expense_schedule: { Args: {p_group: string; p_schedule: string; p_due: string}, Returns: Json }
      divvy_create_expense_once: {
        Args: { p_group: string, p_request: string, p_fields: Json, p_splits: Json }
        Returns: Json
      }
      divvy_save_expense: {
        Args: { p_group: string, p_expense: string | null, p_fields: Json, p_splits: Json }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
  }
}
// Narrow projection for endpoints using the verified financial schema.
type Projection<Row extends Record<string, unknown>> = {
  Row: Row
  Insert: never
  Update: never
  Relationships: []
}
export type ExpenseDatabase = {
  public: {
    Tables: {
      divvy_members: Projection<{divvy_id: string; user_id: string; role: string}>
      divvy_member_history: Projection<{divvy_id:string; user_id:string; left_at:string}>
      userprofiles: Projection<{id: string; fullname: string | null; displayname: string | null}>
      expenses: Projection<{id: string; amount: number; divvyid: string; paidbyuserid: string; date: string; currency: string | null; description: string | null; category: string | null; locked: boolean | null}>
      expensesplits: Projection<{expenseid: string; participantuserid: string; amountowed: number}>
      divvy_settlement_payments: {
        Row: { id: string; group_id: string; from_user_id: string; to_user_id: string; request_id: string;
          amount_cents: number; paid_on: string; status: 'pending'|'confirmed'|'rejected'|'withdrawn';
          created_at: string; decided_at: string | null; decided_by: string | null }
        Insert: {group_id: string; to_user_id: string; request_id: string; amount_cents: number; paid_on: string}
        Update: {status: 'confirmed'|'rejected'|'withdrawn'}
        Relationships: []
      }
      divvy_expense_schedules: {
        Row: { id: string; group_id: string; description: string; category: string;
          amount_cents: number; participant_ids: string[]; frequency: string; every: number; next_on: string; active: boolean }
        Insert: { group_id: string; description: string; category: string; amount_cents: number;
          participant_ids: string[]; frequency: string; every: number; start_on: string }
        Update: { active: boolean }
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: Database['public']['Functions']
  }
}
