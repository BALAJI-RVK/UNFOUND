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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      building_floors: {
        Row: {
          approved: boolean
          building_id: string
          id: string
          label: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          building_id: string
          id?: string
          label: string
        }
        Update: {
          approved?: boolean
          building_id?: string
          id?: string
          label?: string
        }
        Relationships: [
          {
            foreignKeyName: "building_floors_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      buildings: {
        Row: {
          approved: boolean
          campus_id: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          campus_id: string
          id?: string
          name: string
        }
        Update: {
          approved?: boolean
          campus_id?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "buildings_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id"]
          },
        ]
      }
      campuses: {
        Row: {
          boundary: unknown
          boundary_status: string
          created_at: string
          id: string
          is_test_fixture: boolean
          name: string
          placement_policy_approved: boolean
          university_id: string
        }
        ComputedFields: never
        Insert: {
          boundary?: unknown
          boundary_status?: string
          created_at?: string
          id?: string
          is_test_fixture?: boolean
          name: string
          placement_policy_approved?: boolean
          university_id: string
        }
        Update: {
          boundary?: unknown
          boundary_status?: string
          created_at?: string
          id?: string
          is_test_fixture?: boolean
          name?: string
          placement_policy_approved?: boolean
          university_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campuses_university_id_fkey"
            columns: ["university_id"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          created_at: string
          finder_id: string | null
          guest_id: string | null
          id: string
          proof_id: string | null
          reviewed_at: string | null
          status: string
          treasure_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finder_id?: string | null
          guest_id?: string | null
          id?: string
          proof_id?: string | null
          reviewed_at?: string | null
          status: string
          treasure_id: string
        }
        Update: {
          created_at?: string
          finder_id?: string | null
          guest_id?: string | null
          id?: string
          proof_id?: string | null
          reviewed_at?: string | null
          status?: string
          treasure_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claims_treasure_id_fkey"
            columns: ["treasure_id"]
            isOneToOne: false
            referencedRelation: "treasures"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          campus_id: string
          created_at: string
          expires_at: string | null
          status: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          campus_id: string
          created_at?: string
          expires_at?: string | null
          status?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          campus_id?: string
          created_at?: string
          expires_at?: string | null
          status?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "memberships_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_asset_id: string | null
          created_at: string
          display_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_asset_id?: string | null
          created_at?: string
          display_name?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_asset_id?: string | null
          created_at?: string
          display_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          details: string
          guest_id: string | null
          id: string
          reason: string
          reporter_id: string | null
          status: string
          treasure_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string
          guest_id?: string | null
          id?: string
          reason: string
          reporter_id?: string | null
          status?: string
          treasure_id: string
        }
        Update: {
          created_at?: string
          details?: string
          guest_id?: string | null
          id?: string
          reason?: string
          reporter_id?: string | null
          status?: string
          treasure_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_treasure_id_fkey"
            columns: ["treasure_id"]
            isOneToOne: false
            referencedRelation: "treasures"
            referencedColumns: ["id"]
          },
        ]
      }
      treasure_clues: {
        Row: {
          clue: string
          ordinal: number
          treasure_id: string
        }
        ComputedFields: never
        Insert: {
          clue: string
          ordinal: number
          treasure_id: string
        }
        Update: {
          clue?: string
          ordinal?: number
          treasure_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasure_clues_treasure_id_fkey"
            columns: ["treasure_id"]
            isOneToOne: false
            referencedRelation: "treasures"
            referencedColumns: ["id"]
          },
        ]
      }
      treasures: {
        Row: {
          anonymous: boolean
          building_id: string | null
          campus_id: string
          category: string
          created_at: string
          creator_id: string
          description: string
          difficulty: string
          expires_at: string
          floor_id: string | null
          hidden: boolean
          id: string
          photo_id: string | null
          placement_type: string
          requires_confirmation: boolean
          state: string
          title: string
          updated_at: string
          zone_center: unknown
          zone_radius: number | null
        }
        ComputedFields: never
        Insert: {
          anonymous?: boolean
          building_id?: string | null
          campus_id: string
          category: string
          created_at?: string
          creator_id: string
          description: string
          difficulty: string
          expires_at: string
          floor_id?: string | null
          hidden?: boolean
          id?: string
          photo_id?: string | null
          placement_type: string
          requires_confirmation?: boolean
          state?: string
          title: string
          updated_at?: string
          zone_center?: unknown
          zone_radius?: number | null
        }
        Update: {
          anonymous?: boolean
          building_id?: string | null
          campus_id?: string
          category?: string
          created_at?: string
          creator_id?: string
          description?: string
          difficulty?: string
          expires_at?: string
          floor_id?: string | null
          hidden?: boolean
          id?: string
          photo_id?: string | null
          placement_type?: string
          requires_confirmation?: boolean
          state?: string
          title?: string
          updated_at?: string
          zone_center?: unknown
          zone_radius?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "treasures_building_id_campus_id_fkey"
            columns: ["building_id", "campus_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id", "campus_id"]
          },
          {
            foreignKeyName: "treasures_campus_id_fkey"
            columns: ["campus_id"]
            isOneToOne: false
            referencedRelation: "campuses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treasures_floor_id_building_id_fkey"
            columns: ["floor_id", "building_id"]
            isOneToOne: false
            referencedRelation: "building_floors"
            referencedColumns: ["id", "building_id"]
          },
        ]
      }
      universities: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      abandon_image_upload: {
        Args: { p_id: string; p_user: string }
        Returns: boolean
      }
      access_gateway_rate: { Args: { p_network: string }; Returns: boolean }
      admin_access_requests: {
        Args: { p_campus: string; p_offset?: number }
        Returns: Json
      }
      admin_approve_existing_creator: { Args: { p_campus: string; p_request: string }; Returns: undefined }
      admin_review_student: {
        Args: { p_campus: string; p_request: string; p_status: string; p_source: string; p_attested: boolean }
        Returns: undefined
      }
      enter_owner_lab: { Args: Record<PropertyKey, never>; Returns: string }
      set_owner_lab_participant: { Args: { p_email: string; p_enabled: boolean }; Returns: undefined }
      prepare_owner_lab_cleanup: { Args: { p_treasure: string }; Returns: string[] }
      owner_lab_cleanup_objects: { Args: { p_ids: string[] }; Returns: Json[] }
      owner_lab_inventory: { Args: { p_offset?: number }; Returns: Json[] }
      my_creator_access: { Args: { p_campus: string }; Returns: string }
      request_creator_access: { Args: { p_campus: string; p_student: string }; Returns: string }
      admin_create_invitation: {
        Args: {
          p_campus: string
          p_email: string
          p_name: string
          p_student: string
        }
        Returns: string
      }
      admin_issue_manual_invitation: {
        Args: {
          p_campus: string
          p_hash: string
          p_request: string
          p_user: string
        }
        Returns: Json
      }
      admin_manual_invitations: { Args: { p_campus: string }; Returns: Json }
      admin_prepare_invitation: {
        Args: { p_campus: string; p_id: string }
        Returns: Json
      }
      admin_reject_access: {
        Args: { p_campus: string; p_id: string }
        Returns: undefined
      }
      admin_revoke_manual_invitation: {
        Args: { p_campus: string; p_id: string }
        Returns: undefined
      }
      admin_set_membership: {
        Args: {
          p_campus: string
          p_expires?: string
          p_status: string
          p_user: string
        }
        Returns: undefined
      }
      admin_student_list: {
        Args: { p_campus: string; p_offset?: number }
        Returns: Json
      }
      admin_suspend_student: {
        Args: { p_campus: string; p_user: string }
        Returns: undefined
      }
      authorize_image_read: {
        Args: { p_id: string; p_user: string }
        Returns: Json
      }
      available_campuses: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          university_name: string
        }[]
      }
      begin_manual_redemption: {
        Args: { p_hash: string; p_network: string }
        Returns: Json
      }
      campus_access: { Args: { p_campus: string }; Returns: Json }
      directory_candidates: { Args: { p_campus: string }; Returns: { id: string; name: string }[] }
      associate_building_location: { Args: { p_campus: string; p_building: string; p_lon: number; p_lat: number; p_source: string }; Returns: undefined }
      campus_collection: { Args: { p_campus: string }; Returns: Json[] }
      campus_collection_page: {
        Args: {
          p_campus: string
          p_limit: number
          p_offset: number
          p_scope: string
        }
        Returns: Json[]
      }
      campus_stats: { Args: { p_campus: string }; Returns: Json }
      campus_treasure_detail: {
        Args: { p_campus: string; p_id: string }
        Returns: Json
      }
      change_treasure_state: {
        Args: { p_state: string; p_treasure: string }
        Returns: undefined
      }
      claim_treasure: {
        Args: { p_code: string; p_proof?: string; p_treasure: string }
        Returns: Json
      }
      confirm_claim: {
        Args: { p_accept: boolean; p_claim: string }
        Returns: undefined
      }
      edit_treasure: {
        Args: {
          p_clues: string[]
          p_description: string
          p_title: string
          p_treasure: string
        }
        Returns: undefined
      }
      explore_treasures: { Args: { p_campus: string }; Returns: Json[] }
      finish_image_cleanup: { Args: { p_id: string }; Returns: undefined }
      finish_image_upload: {
        Args: {
          p_bytes: number
          p_format: string
          p_height: number
          p_id: string
          p_user: string
          p_width: number
        }
        Returns: boolean
      }
      finish_invitation: {
        Args: { p_accepted: boolean; p_id: string; p_lease: string }
        Returns: undefined
      }
      finish_manual_redemption: {
        Args: { p_id: string; p_success: boolean; p_user: string }
        Returns: boolean
      }
      guest_operation: {
        Args: {
          p_action: string
          p_data: Json
          p_hash: string
          p_network: string
          p_nonce?: string
        }
        Returns: Json
      }
      guest_public_key: { Args: { p_hash: string }; Returns: Json }
      image_cleanup_candidates: { Args: { p_user?: string }; Returns: Json[] }
      membership_review_queue: { Args: { p_campus: string }; Returns: Json[] }
      moderate_report: {
        Args: { p_action: string; p_reason: string; p_report: string }
        Returns: undefined
      }
      moderation_queue: { Args: { p_campus: string }; Returns: Json[] }
      my_treasure_history: { Args: { p_campus: string }; Returns: Json[] }
      pending_claims: { Args: { p_treasure: string }; Returns: Json[] }
      prune_guest_access: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      prune_onboarding: { Args: Record<PropertyKey, never>; Returns: undefined }
      publish_treasure: {
        Args: { p_campus: string; p_data: Json }
        Returns: Json
      }
      publish_treasure_once: {
        Args: { p_campus: string; p_data: Json; p_request: string }
        Returns: Json
      }
      preview_treasure_zone: { Args: { p_campus: string; p_lon: number; p_lat: number; p_radius: number }; Returns: Json }
      create_owner_lab_building: { Args: { p_name: string; p_lon: number; p_lat: number }; Returns: string }
      request_indoor_place: { Args: { p_campus: string; p_building: string; p_floor: string }; Returns: string }
      indoor_place_queue: { Args: { p_campus: string }; Returns: Json[] }
      review_indoor_place: { Args: { p_id: string; p_approve: boolean }; Returns: undefined }
      report_treasure: {
        Args: { p_details?: string; p_reason: string; p_treasure: string }
        Returns: string
      }
      request_membership: { Args: { p_campus: string }; Returns: undefined }
      reserve_image_upload: { Args: { p_bucket: string }; Returns: Json }
      set_profile_avatar: { Args: { p_id: string }; Returns: undefined }
      submit_access_request: {
        Args: {
          p_email: string
          p_ip_digest: string
          p_name: string
          p_student: string
        }
        Returns: Json
      }
      treasure_detail: { Args: { p_id: string }; Returns: Json }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
