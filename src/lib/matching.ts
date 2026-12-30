import type {
  Eligibility,
  MissionStatus,
  Scholarship,
  ScholarshipRequirement,
  StudentProfile,
} from './types';

export interface MatchInput {
  profile: Pick<
    StudentProfile,
    'track' | 'city' | 'avg_score' | 'birth_date' | 'interests' | 'achievements_json'
  >;
  scholarship: Pick<
    Scholarship,
    | 'track_target'
    | 'location_scope'
    | 'min_avg_score'
    | 'max_age'
    | 'interest_tags'
    | 'requires_achievement'
    | 'achievement_categories'
    | 'deadline_at'
    | 'verified_updated_at'
  >;
  mandatoryTotal: number;
  mandatoryDone: number;
  asOf?: Date;
}

export interface MatchResult {
  eligibility_status: Eligibility;
  match_score: number;
  reasons: string[];
  breakdown: {
    academic: number;
    track_location: number;
    mandatory: number;
    interest: number;
    achievement: number;
  };
}

/**
 * F04 — Rumus deterministik PRD v1.2 Bagian 4.
 * Stotal = Sakademik(35) + Slokasi_jenjang(20) + Ssyarat_wajib(25) + Sminat_prestasi(20)
 * Nilai akademik: tanpa syarat atau avg_score >= min -> 35;
 *   kurang = 3 poin -> 15; kurang > 3 / kosong -> 0.
 * Jenjang & lokasi: track_match +10, location_match +10.
 * Syarat wajib: (done / total) * 25 (total = 0 -> 25).
 * Minat: irisan interest_tags 10, umum 5, tak cocok 0.
 * Prestasi: kategori cocok & punya prestasi 10, tak disyaratkan 5, belum ada 0.
 * Round half up ke integer.
 */
export function calculateMatch(input: MatchInput): MatchResult {
  const { profile, scholarship, mandatoryTotal, mandatoryDone, asOf = new Date() } = input;
  const min = scholarship.min_avg_score ?? 0;
  const reasons: string[] = [];
  let eligibility: Eligibility = 'eligible';

  // Usia dari birth_date (tahun penuh)
  let age: number | null = null;
  if (profile.birth_date) {
    const b = new Date(profile.birth_date + 'T00:00:00');
    age = asOf.getFullYear() - b.getFullYear();
    const m = asOf.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && asOf.getDate() < b.getDate())) age -= 1;
  }

  const trackMatch = profile.track === scholarship.track_target;
  const locationMatch = Boolean(
    profile.city && scholarship.location_scope.some((c) => c.toLowerCase() === profile.city!.toLowerCase())
  );

  // ---- Tahap 1: Hard Filter ----
  if (!trackMatch) {
    eligibility = 'ineligible';
    reasons.push('Jenjang tidak sesuai');
  }
  if (min > 0 && profile.avg_score === null) {
    if (eligibility === 'eligible') eligibility = 'incomplete_profile';
    reasons.push('Lengkapi Nilai untuk Cek Kelayakan');
  } else if (min > 0 && profile.avg_score !== null && profile.avg_score < min) {
    const diff = min - profile.avg_score;
    if (diff <= 3) {
      if (eligibility === 'eligible') eligibility = 'near_eligible';
      reasons.push(`Nilai ${profile.avg_score} kurang ${diff} poin dari syarat minimal ${min}`);
    } else {
      eligibility = 'ineligible';
      reasons.push(`Nilai ${profile.avg_score} di bawah syarat minimal ${min}`);
    }
  }
  if (scholarship.location_scope.length > 0 && !locationMatch) {
    if (eligibility === 'eligible') eligibility = 'ineligible';
    reasons.push('Lokasi tidak tercakup program ini');
  }
  if (scholarship.max_age !== null && age !== null && age > scholarship.max_age) {
    eligibility = 'ineligible';
    reasons.push(`Usia ${age} tahun melebihi batas ${scholarship.max_age} tahun`);
  }

  // ---- Komponen 1: Akademik (35) ----
  let academic = 0;
  if (min === 0 || (profile.avg_score !== null && profile.avg_score >= min)) {
    academic = 35;
  } else if (profile.avg_score !== null && profile.avg_score >= min - 3) {
    academic = 15;
  }

  // ---- Komponen 2: Jenjang & Lokasi (20) ----
  const trackLocation = (trackMatch ? 10 : 0) + (locationMatch ? 10 : 0);

  // ---- Komponen 3: Syarat Wajib (25) ----
  const mandatory = mandatoryTotal === 0 ? 25 : (mandatoryDone / mandatoryTotal) * 25;

  // ---- Komponen 4: Minat (0-10) + Prestasi (0-10) ----
  const tags = scholarship.interest_tags;
  let interest = 0;
  if (tags.length === 0 || profile.interests.some((i) => tags.includes(i))) interest = 10;
  else if (tags.includes('umum')) interest = 5;

  let achievement = 0;
  if (!scholarship.requires_achievement) {
    achievement = 5;
  } else if (
    profile.achievements_json.length > 0 &&
    (scholarship.achievement_categories.length === 0 ||
      profile.achievements_json.some((a) => scholarship.achievement_categories.includes(a.category)))
  ) {
    achievement = 10;
  }

  const raw = academic + trackLocation + mandatory + interest + achievement;
  const match_score = Math.floor(raw + 0.5); // round half up

  if (eligibility === 'eligible') {
    reasons.push('Jenjang, lokasi, nilai, dan usia memenuhi syarat');
  }
  if (mandatoryTotal > 0 && mandatoryDone < mandatoryTotal) {
    reasons.push(`Syarat wajib selesai ${mandatoryDone}/${mandatoryTotal}`);
  }

  return {
    eligibility_status: eligibility,
    match_score,
    reasons,
    breakdown: { academic, track_location: trackLocation, mandatory, interest, achievement },
  };
}

/** Tie-breaker F04: status kelayakan -> skor tertinggi -> tenggat terdekat -> pembaruan terbaru */
export function compareRecommendations(
  a: { match: MatchResult; scholarship: Pick<Scholarship, 'deadline_at' | 'verified_updated_at'> },
  b: { match: MatchResult; scholarship: Pick<Scholarship, 'deadline_at' | 'verified_updated_at'> }
): number {
  const rank: Record<Eligibility, number> = {
    eligible: 0,
    near_eligible: 1,
    incomplete_profile: 2,
    ineligible: 3,
  };
  if (rank[a.match.eligibility_status] !== rank[b.match.eligibility_status]) {
    return rank[a.match.eligibility_status] - rank[b.match.eligibility_status];
  }
  if (a.match.match_score !== b.match.match_score) return b.match.match_score - a.match.match_score;
  const da = new Date(a.scholarship.deadline_at).getTime();
  const db = new Date(b.scholarship.deadline_at).getTime();
  if (da !== db) return da - db;
  return new Date(b.scholarship.verified_updated_at).getTime() - new Date(a.scholarship.verified_updated_at).getTime();
}

export function calcProfileCompletion(p: {
  track?: unknown;
  school_name?: string | null;
  avg_score?: number | null;
  interests?: string[];
  achievements_json?: unknown[];
}): number {
  return (
    (p.track ? 20 : 0) +
    (p.school_name && p.school_name.trim() ? 20 : 0) +
    (p.avg_score !== null && p.avg_score !== undefined ? 20 : 0) +
    (p.interests && p.interests.length > 0 ? 20 : 0) +
    (p.achievements_json && p.achievements_json.length > 0 ? 20 : 0)
  );
}

/** Usia penuh dalam tahun dari tanggal lahir (YYYY-MM-DD). */
export function ageFromBirthDate(birthDate: string | null, asOf = new Date()): number | null {
  if (!birthDate) return null;
  const b = new Date(birthDate + 'T00:00:00');
  let age = asOf.getFullYear() - b.getFullYear();
  const m = asOf.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && asOf.getDate() < b.getDate())) age -= 1;
  return age;
}

export function mandatoryStats(
  requirements: Pick<ScholarshipRequirement, 'id' | 'is_mandatory'>[],
  missions: { requirement_id: string; status: MissionStatus }[]
) {
  const mandatory = requirements.filter((r) => r.is_mandatory);
  const doneIds = new Set(missions.filter((m) => m.status === 'done').map((m) => m.requirement_id));
  return {
    total: mandatory.length,
    done: mandatory.filter((r) => doneIds.has(r.id)).length,
  };
}
