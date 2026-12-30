import { describe, expect, it } from 'vitest';
import { calculateMatch, compareRecommendations, calcProfileCompletion, ageFromBirthDate } from './matching';
import type { Scholarship, StudentProfile } from './types';

const cakrawala = {
  id: 's1',
  track_target: 'sma_smk' as const,
  location_scope: ['Jakarta Selatan', 'Jakarta Pusat'],
  min_avg_score: 85,
  max_age: 19,
  interest_tags: ['akademik', 'sains', 'teknologi', 'kepemimpinan'],
  requires_achievement: true,
  achievement_categories: ['akademik', 'sains', 'olahraga', 'seni'],
  deadline_at: '2027-01-20T00:00:00.000Z',
  verified_updated_at: '2026-12-01T00:00:00.000Z',
};

// Nadia Putri: SMA, Jakarta Selatan, nilai 85, minat & prestasi cocok, 2/4 syarat wajib selesai.
const nadia = {
  track: 'sma_smk' as const,
  city: 'Jakarta Selatan',
  avg_score: 85,
  birth_date: '2009-05-12',
  interests: ['sains', 'teknologi'],
  achievements_json: [{ title: 'Juara Olimpiade Sains', category: 'sains' }],
};

describe('F04 — Rumus Rekomendasi Deterministik (PRD v1.2 Bagian 4)', () => {
  it('Unit Test Wajib: Nadia Putri × Beasiswa Cakrawala = 88% (round half up)', () => {
    const result = calculateMatch({
      profile: nadia,
      scholarship: cakrawala,
      mandatoryTotal: 4,
      mandatoryDone: 2,
    });
    // 85 (35) + SMA/Jakarta (20) + 2/4 syarat (12,5) + minat (10) + prestasi (10) = 87,5 -> 88
    expect(result.breakdown).toEqual({
      academic: 35,
      track_location: 20,
      mandatory: 12.5,
      interest: 10,
      achievement: 10,
    });
    expect(result.match_score).toBe(88);
    expect(result.eligibility_status).toBe('eligible');
  });

  it('Nilai kurang tepat 3 poin: akademik 15 & near_eligible', () => {
    const r = calculateMatch({
      profile: { ...nadia, avg_score: 82 },
      scholarship: cakrawala,
      mandatoryTotal: 4,
      mandatoryDone: 0,
    });
    expect(r.breakdown.academic).toBe(15);
    expect(r.eligibility_status).toBe('near_eligible');
  });

  it('Nilai kurang > 3 poin: akademik 0 & ineligible', () => {
    const r = calculateMatch({
      profile: { ...nadia, avg_score: 80 },
      scholarship: cakrawala,
      mandatoryTotal: 4,
      mandatoryDone: 4,
    });
    expect(r.breakdown.academic).toBe(0);
    expect(r.eligibility_status).toBe('ineligible');
  });

  it('Nilai kosong + ada syarat minimal -> incomplete_profile', () => {
    const r = calculateMatch({
      profile: { ...nadia, avg_score: null },
      scholarship: cakrawala,
      mandatoryTotal: 4,
      mandatoryDone: 2,
    });
    expect(r.eligibility_status).toBe('incomplete_profile');
    expect(r.reasons).toContain('Lengkapi Nilai untuk Cek Kelayakan');
  });

  it('Tanpa syarat wajib -> 25 poin penuh; tak disyaratkan prestasi -> 5', () => {
    const r = calculateMatch({
      profile: { ...nadia, interests: ['budaya'] },
      scholarship: { ...cakrawala, min_avg_score: 0, requires_achievement: false, interest_tags: ['umum'] },
      mandatoryTotal: 0,
      mandatoryDone: 0,
    });
    expect(r.breakdown.mandatory).toBe(25);
    expect(r.breakdown.interest).toBe(5);
    expect(r.breakdown.achievement).toBe(5);
  });

  it('Hard filter jenjang & usia -> ineligible tetap tampil dengan alasan', () => {
    const r = calculateMatch({
      profile: { ...nadia, track: 'smp', birth_date: '2004-01-01' },
      scholarship: cakrawala,
      mandatoryTotal: 4,
      mandatoryDone: 4,
    });
    expect(r.eligibility_status).toBe('ineligible');
    expect(r.reasons.join(' ')).toContain('Jenjang tidak sesuai');
    expect(r.reasons.join(' ')).toContain('Usia');
  });

  it('Tie-breaker: status > skor > tenggat terdekat > pembaruan terbaru', () => {
    const base = { match: calculateMatch({ profile: nadia, scholarship: cakrawala, mandatoryTotal: 4, mandatoryDone: 2 }), scholarship: cakrawala };
    const lower = {
      match: calculateMatch({ profile: nadia, scholarship: cakrawala, mandatoryTotal: 4, mandatoryDone: 1 }),
      scholarship: { ...cakrawala, deadline_at: '2027-01-01T00:00:00.000Z' },
    };
    expect(compareRecommendations(base, lower)).toBeLessThan(0);
  });

  it('Kelengkapan profil 20% per komponen & usia = 18 dilewati F14', () => {
    expect(calcProfileCompletion({ track: 'sma_smk' })).toBe(20);
    expect(calcProfileCompletion({ track: 'sma_smk', school_name: 'SMAN 8', avg_score: 85, interests: ['sains'], achievements_json: [{}] })).toBe(100);
    expect(ageFromBirthDate('2008-12-30', new Date('2026-12-30T12:00:00Z'))).toBe(18);
    expect(ageFromBirthDate('2008-12-31', new Date('2026-12-30T12:00:00Z'))).toBe(17);
  });
});
