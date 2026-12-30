export type Role = 'student' | 'provider' | 'admin';
export type Track = 'smp' | 'sma_smk';
export type Eligibility = 'eligible' | 'near_eligible' | 'incomplete_profile' | 'ineligible';
export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'needs_revision'
  | 'interview'
  | 'accepted'
  | 'rejected'
  | 'withdrawn'
  | 'expired'
  | 'external_marked_submitted';
export type MissionStatus = 'todo' | 'in_review' | 'needs_revision' | 'done';
export type ConsentStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface Achievement {
  title: string;
  category: string;
  year?: string;
  level?: string;
}

export interface AvatarConfig {
  skin: string;
  hair: string;
  shirt: string;
  accessory: string;
  bg: string;
  hairStyle?: 'bob' | 'spiky' | 'short';
}

export interface StudentProfile {
  user_id: string;
  track: Track;
  is_gap_year: boolean;
  birth_date: string | null; // YYYY-MM-DD
  school_name: string;
  province: string;
  city: string;
  avg_score: number | null;
  interests: string[];
  achievements_json: Achievement[];
  avatar_config_json: AvatarConfig;
  profile_completion_pct: number;
}

export interface UserAccount {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  mfa_enabled: boolean;
}

export interface Provider {
  id: string;
  owner_user_id: string;
  org_name: string;
  org_type: 'yayasan_nirlaba' | 'perusahaan' | 'pemerintah' | 'komunitas';
  verification_status: 'pending' | 'verified' | 'rejected' | 'suspended';
}

export interface ScholarshipRequirement {
  id: string;
  scholarship_id: string;
  title: string;
  req_type: 'document' | 'essay' | 'score' | 'other';
  doc_category: string | null;
  is_mandatory: boolean;
  sort_order: number;
}

export interface Scholarship {
  id: string;
  provider_id: string;
  title: string;
  summary: string;
  description: string;
  track_target: Track;
  category: string;
  registration_mode: 'internal' | 'external';
  official_url: string;
  location_scope: string[];
  interest_tags: string[];
  requires_achievement: boolean;
  achievement_categories: string[];
  min_avg_score: number;
  max_age: number | null;
  quota_applicants: number | null;
  deadline_at: string;
  announcement_at: string | null;
  benefits: string[];
  timeline_json: { label: string; date: string }[];
  status: 'draft' | 'published' | 'suspended' | 'closed';
  verified_updated_at: string;
}

export interface DocumentItem {
  id: string;
  owner_user_id: string;
  doc_category: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  sha256_checksum: string;
  scan_status: 'quarantine' | 'clean' | 'infected';
  ocr_status: 'not_started' | 'draft' | 'confirmed' | 'manual' | 'failed';
  ocr_extracted_json: { avg_score?: number; school_name?: string; semester?: string };
  created_at: string;
  deleted_at: string | null;
}

export interface DocumentSnapshot {
  id: string;
  source_document_id: string;
  snapshot_storage_key: string;
  sha256_checksum: string;
  mime_type: string;
  file_name: string;
  created_at: string;
}

export interface UserMission {
  id: string;
  student_user_id: string;
  scholarship_id: string;
  requirement_id: string;
  linked_document_id: string | null;
  essay_draft_text: string;
  status: MissionStatus;
  reviewer_note: string | null;
}

export interface Application {
  id: string;
  student_user_id: string;
  scholarship_id: string;
  registration_mode_snapshot: 'internal' | 'external';
  status: ApplicationStatus;
  consent_shared_at: string | null;
  submitted_at: string | null;
  reviewer_note: string | null;
  idempotency_key: string;
  created_at: string;
}

export interface ApplicationDocument {
  id: string;
  application_id: string;
  document_id: string;
  snapshot_id: string;
  requirement_id: string | null;
  review_status: 'pending' | 'valid' | 'needs_revision';
  reviewer_comment: string | null;
}

export interface GuardianConsent {
  id: string;
  student_user_id: string;
  consent_type: 'data_usage' | 'payment';
  guardian_email: string;
  guardian_name: string;
  token: string; // demo: token tampil di layar (simulasi email wali)
  status: ConsentStatus;
  resend_count: number;
  expires_at: string;
  decided_at: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  trigger_type: string;
  title: string;
  body: string;
  link: string;
  idempotency_key: string;
  scheduled_for: string;
  read_at: string | null;
}

export interface PersonalTarget {
  id: string;
  user_id: string;
  title: string;
  target_date: string;
  done: boolean;
}

export interface ChatMessage {
  id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: { scholarship_id: string; title: string; official_url: string }[];
  created_at: string;
}

export interface AuditLog {
  id: number;
  actor_user_id: string | null;
  action: string;
  target_table: string;
  target_id: string;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface ModerationReport {
  id: string;
  reporter_user_id: string;
  target_type: 'program' | 'message';
  target_id: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface DBState {
  users: UserAccount[];
  profiles: StudentProfile[];
  providers: Provider[];
  scholarships: Scholarship[];
  requirements: ScholarshipRequirement[];
  documents: DocumentItem[];
  snapshots: DocumentSnapshot[];
  applications: Application[];
  application_documents: ApplicationDocument[];
  missions: UserMission[];
  consents: GuardianConsent[];
  notifications: NotificationItem[];
  targets: PersonalTarget[];
  ai_messages: ChatMessage[];
  ai_usage: Record<string, number>; // key: "<userId>|<YYYY-MM-DD>"
  audit_logs: AuditLog[];
  moderation_reports: ModerationReport[];
}
