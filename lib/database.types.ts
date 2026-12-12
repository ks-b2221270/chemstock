// このファイルは scripts/gen_db_types.py が supabase/migrations から生成する。手で編集しない。
// マイグレーションを変えたら `npm run db:types` で作り直す（CI は `--check` で差分を確かめる）。
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "accounts": {
                  Row: {
                    "created_at": string,"email": string | null,"id": string,"login_id": string,"role": string,"room_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"id": string,"login_id": string,"role": string,"room_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"login_id"?: string,"role"?: string,"room_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounts_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"command_requests": {
                  Row: {
                    "account_id": string,"arguments": NonNullable<Json>,"created_at": string,"id": string,"idempotency_key": string,"operation": string,"result": Json | null,"target_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"arguments": NonNullable<Json>,"created_at"?: string,"id"?: string,"idempotency_key": string,"operation": string,"result"?: Json | null,"target_id": string
                  }
                  Update: {
                    "account_id"?: string,"arguments"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"operation"?: string,"result"?: Json | null,"target_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "command_requests_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory": {
                  Row: {
                    "amount": number,"id": string,"is_active": boolean,"last_updated": string,"low_stock_threshold": number | null,"opened_at": string,"opening_amount": number,"room_id": string,"solvent_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number,"id"?: string,"is_active"?: boolean,"last_updated"?: string,"low_stock_threshold"?: number | null,"opened_at"?: string,"opening_amount"?: number,"room_id": string,"solvent_id": string
                  }
                  Update: {
                    "amount"?: number,"id"?: string,"is_active"?: boolean,"last_updated"?: string,"low_stock_threshold"?: number | null,"opened_at"?: string,"opening_amount"?: number,"room_id"?: string,"solvent_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_solvent_id_fkey"
      columns: ["solvent_id"]
isOneToOne: false
      referencedRelation: "solvents"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_logs": {
                  Row: {
                    "change_amount": number,"command_request_id": string,"created_at": string,"created_by_account_id": string,"id": string,"inventory_id": string,"occurred_at": string,"operator_name": string,"purpose": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "change_amount": number,"command_request_id": string,"created_at"?: string,"created_by_account_id": string,"id"?: string,"inventory_id": string,"occurred_at"?: string,"operator_name": string,"purpose"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "change_amount"?: number,"command_request_id"?: string,"created_at"?: string,"created_by_account_id"?: string,"id"?: string,"inventory_id"?: string,"occurred_at"?: string,"operator_name"?: string,"purpose"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_logs_command_request_id_fkey"
      columns: ["command_request_id"]
isOneToOne: false
      referencedRelation: "command_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_logs_created_by_account_id_fkey"
      columns: ["created_by_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_logs_inventory_id_fkey"
      columns: ["inventory_id"]
isOneToOne: false
      referencedRelation: "inventory"
      referencedColumns: ["id"]
    }
                  ]
                },"legacy_inventory_logs": {
                  Row: {
                    "change_amount": number,"created_at": string,"id": string,"inventory_id": string,"user_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "change_amount": number,"created_at": string,"id": string,"inventory_id": string,"user_name": string
                  }
                  Update: {
                    "change_amount"?: number,"created_at"?: string,"id"?: string,"inventory_id"?: string,"user_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "legacy_inventory_logs_inventory_id_fkey"
      columns: ["inventory_id"]
isOneToOne: false
      referencedRelation: "inventory"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "id": string,"message": string,"notified_at": string,"ratio": number,"status": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"message": string,"notified_at"?: string,"ratio": number,"status"?: string,"type": string
                  }
                  Update: {
                    "id"?: string,"message"?: string,"notified_at"?: string,"ratio"?: number,"status"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"operation_audits": {
                  Row: {
                    "account_id": string,"action": string,"after_value": NonNullable<Json>,"before_value": NonNullable<Json>,"command_request_id": string,"created_at": string,"id": string,"operator_name": string,"reason": string | null,"target_id": string,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"action": string,"after_value": NonNullable<Json>,"before_value": NonNullable<Json>,"command_request_id": string,"created_at"?: string,"id"?: string,"operator_name": string,"reason"?: string | null,"target_id": string,"target_type": string
                  }
                  Update: {
                    "account_id"?: string,"action"?: string,"after_value"?: NonNullable<Json>,"before_value"?: NonNullable<Json>,"command_request_id"?: string,"created_at"?: string,"id"?: string,"operator_name"?: string,"reason"?: string | null,"target_id"?: string,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "operation_audits_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "operation_audits_command_request_id_fkey"
      columns: ["command_request_id"]
isOneToOne: false
      referencedRelation: "command_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"rooms": {
                  Row: {
                    "created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "description": string | null,"key": string,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"key": string,"value": string
                  }
                  Update: {
                    "description"?: string | null,"key"?: string,"value"?: string
                  }
                  Relationships: [
                    
                  ]
                },"solvents": {
                  Row: {
                    "base_unit": string,"cas_number": string | null,"created_at": string,"designated_quantity": number | null,"formula": string | null,"hazard_class": string | null,"id": string,"molecular_weight": string | null,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_unit"?: string,"cas_number"?: string | null,"created_at"?: string,"designated_quantity"?: number | null,"formula"?: string | null,"hazard_class"?: string | null,"id"?: string,"molecular_weight"?: string | null,"name": string
                  }
                  Update: {
                    "base_unit"?: string,"cas_number"?: string | null,"created_at"?: string,"designated_quantity"?: number | null,"formula"?: string | null,"hazard_class"?: string | null,"id"?: string,"molecular_weight"?: string | null,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "activate_room_solvent":
{ Args: { "p_idempotency_key": string,"p_operator_name": string,"p_reason": string,"p_room_id": string,"p_solvent_id": string }; Returns: Json
                           },
"admin_email_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_management":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_management_command":
{ Args: { "p_idempotency_key": string,"p_operation": string,"p_payload": Json,"p_target_id": string }; Returns: Json
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"app_settings":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"email_worker_accept":
{ Args: { "p_delivery_id": string,"p_lease_token": string,"p_provider_message_id": string }; Returns: boolean
                           },
"email_worker_claim":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"email_worker_fail":
{ Args: { "p_delivery_id": string,"p_error_code": string,"p_lease_token": string,"p_permanent"?: boolean }; Returns: boolean
                           },
"inventory_command":
{ Args: { "p_idempotency_key": string,"p_operation": string,"p_payload": Json,"p_target_id": string }; Returns: Json
                           },
"inventory_forecasts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"log_change_check":
{ Args: { "p_change_amount"?: number,"p_log_id": string,"p_occurred_at"?: string }; Returns: Json
                           },
"notification_command":
{ Args: { "p_idempotency_key": string,"p_notification_id": string,"p_payload": Json }; Returns: Json
                           },
"usage_analysis":
{ Args: { "p_days": number,"p_room_id": string }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
