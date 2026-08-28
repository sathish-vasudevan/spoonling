// Application-facing types for the locked 37-table schema created by
// 202608020002_create_locked_schema.sql. Generated Supabase types can replace
// this file later without changing the server DTOs.
type Timestamped = { created_at: string; updated_at: string };
type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };
type QualityStatus = "DRAFT" | "PENDING" | "APPROVED" | "REJECTED";
type DietType = "VEG" | "NON_VEG" | "EGG" | "VEGAN";
type MealSlot = "BREAKFAST" | "MID_MORNING" | "LUNCH" | "EVENING_SNACK" | "DINNER" | "LATE_NIGHT" | "ANYTIME";

export interface MasterRows {
  location_master: Timestamped & { location_id:string; country_code:string; state_code:string; state_name:string; district_code:string|null; district_name:string; is_active:boolean };
  city_district_mapping: Timestamped & { mapping_id:string; city_name:string; district_location_id:string; alternate_names:string[]|null; is_active:boolean };
  cuisine_master: Timestamped & { cuisine_id:string; cuisine_name:string; cuisine_group:string|null; origin_country:string|null; origin_state:string|null; cuisine_scope:"LOCAL"|"REGIONAL"|"NATIONAL"|"GLOBAL"|"FUSION"; is_active:boolean };
  location_cuisine_mapping: Timestamped & { mapping_id:string; location_id:string; cuisine_id:string; relationship_type:"NATIVE"|"REGIONAL"|"POPULAR"|"AVAILABLE"; base_relevance_score:number; is_featured:boolean; is_active:boolean };
  meal_base_master: Timestamped & { base_id:string; base_name:string; cuisine_id:string; base_category:string; diet_type:DietType; context_mode:"HOME"|"OUTSIDE"|"BOTH"; base_popularity_score:number; child_friendly:boolean|null; senior_friendly:boolean|null; quality_status:QualityStatus; is_active:boolean };
  side_master: Timestamped & { side_id:string; side_name:string; side_category:string; diet_type:DietType; context_mode:"HOME"|"OUTSIDE"|"BOTH"; side_popularity_score:number; child_friendly:boolean|null; senior_friendly:boolean|null; quality_status:QualityStatus; is_active:boolean };
  side_cuisine_mapping: Timestamped & { mapping_id:string; side_id:string; cuisine_id:string; relationship_type:string; cuisine_relevance_score:number; is_primary:boolean; is_active:boolean };
  meal_base_cuisine_mapping: Timestamped & { mapping_id:string; base_id:string; cuisine_id:string; relationship_type:string; cuisine_relevance_score:number; is_primary:boolean; quality_status:QualityStatus; is_active:boolean };
  base_side_affinity: Timestamped & { affinity_id:string; base_id:string; side_id:string; affinity_score:number; pairing_type:"REQUIRED"|"DEFAULT"|"OPTIONAL"; display_order:number; quality_status:QualityStatus; is_active:boolean };
  base_side_slot_rule: Timestamped & { slot_rule_id:string; base_id:string; side_category:string; minimum_count:number; default_count:number; auto_maximum_count:number; display_order:number; is_active:boolean };
  meal_base_slot_mapping: Timestamped & { mapping_id:string; base_id:string; meal_slot:MealSlot; slot_relevance_score:number; is_primary:boolean; quality_status:QualityStatus; is_active:boolean };
  meal_tag_master: Timestamped & { tag_id:string; tag_code:string; tag_name:string; tag_category:string; is_filterable:boolean; is_rankable:boolean; is_active:boolean };
  meal_base_tag_mapping: Timestamped & { mapping_id:string; base_id:string; tag_id:string; tag_weight:number; quality_status:QualityStatus; is_active:boolean };
  side_tag_mapping: Timestamped & { mapping_id:string; side_id:string; tag_id:string; tag_weight:number; quality_status:QualityStatus; is_active:boolean };
  app_profile: Timestamped & { profile_id:string; auth_user_id:string|null; display_name:string|null; primary_email:string|null; is_anonymous:boolean };
  anonymous_sessions: { session_token:string; profile_id:string; location_id:string|null; saved_diet_type:DietType|null; saved_context_mode:string|null; consent_personalization:boolean; is_active:boolean; created_at:string; last_active_at:string; expires_at:string|null };
  profile_meal_learning: Timestamped & { learning_id:string; profile_id:string; base_id:string; side_id:string|null; learning_scope:"BASE"|"BASE_SIDE"; alpha:number; beta:number; positive_count:number; negative_count:number; shown_count:number; last_event_at:string|null; is_active:boolean };
  profile_cuisine_preference: Timestamped & { preference_id:string; profile_id:string; cuisine_id:string; preference_score:number; confidence_score:number; is_active:boolean };
  district_cuisine_popularity: Timestamped & { popularity_id:string; district_location_id:string; cuisine_id:string; popularity_score:number; trend_score:number; confidence_score:number; is_active:boolean };
}

export interface Database {
  public: {
    Tables: { [K in keyof MasterRows]: Table<MasterRows[K]> };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
