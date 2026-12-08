import { describe, expect, it } from 'vitest';
import {
  ELIGIBILITY_POLICY_VERSION,
  allowedQuestionIds,
  assertProfileIsServable,
  buildProfileVersion,
  eligibilityCacheKey,
  evaluateQuestionEligibility,
  evaluateQuestionSet,
  normalizeExamLevel,
  type EligibilityProfile,
  type QuestionEligibilityFacts,
} from '../src/eligibility';

const profile = (overrides: Partial<EligibilityProfile> = {}): EligibilityProfile => ({
  profileVersion: 'profile-v1|doctorate|1405|',
  examLevel: 'doctorate',
  ...overrides,
});

const facts = (overrides: Partial<QuestionEligibilityFacts> = {}): QuestionEligibilityFacts => ({
  questionId: 'q.1',
  examLevel: 'doctorate',
  examYear: 1404,
  courseId: 'management',
  nodeId: 'sm.rbv',
  contentOrigin: 'official_booklet',
  rightsStatus: 'pending_review',
  keyStatus: 'verified',
  ...overrides,
});

describe('normalizeExamLevel', () => {
  it('meets both vocabularies', () => {
    expect(normalizeExamLevel('master')).toBe('master');
    expect(normalizeExamLevel('MASTER')).toBe('master');
    expect(normalizeExamLevel(' ارشد ')).toBe('master');
    expect(normalizeExamLevel('دکتری')).toBe('doctorate');
    expect(normalizeExamLevel('دکترا')).toBe('doctorate');
    expect(normalizeExamLevel('phd')).toBe('doctorate');
  });

  it('returns null for anything unknown instead of guessing', () => {
    expect(normalizeExamLevel(null)).toBeNull();
    expect(normalizeExamLevel(undefined)).toBeNull();
    expect(normalizeExamLevel('')).toBeNull();
    expect(normalizeExamLevel('کارشناسی')).toBeNull();
    expect(normalizeExamLevel(42)).toBeNull();
  });
});

describe('official exam eligibility', () => {
  it('allows a matching official question', () => {
    const result = evaluateQuestionEligibility(facts(), profile(), { activity: 'official_exam' });
    expect(result.decision).toBe('allowed');
    expect(result.warnings).toContain('allowed_official_match');
  });

  it('accepts the Persian label from the content bank', () => {
    const result = evaluateQuestionEligibility(facts({ examLevel: 'دکتری' }), profile(), { activity: 'official_exam' });
    expect(result.decision).toBe('allowed');
  });

  it('rejects a master question for a doctorate candidate', () => {
    const result = evaluateQuestionEligibility(facts({ examLevel: 'ارشد' }), profile(), { activity: 'official_exam' });
    expect(result.decision).toBe('excluded');
    expect(result.reasonCodes).toContain('exam_level_mismatch');
  });

  it('fails closed when the question label is missing', () => {
    const result = evaluateQuestionEligibility(facts({ examLevel: null }), profile(), { activity: 'official_exam' });
    expect(result.decision).toBe('unknown');
    expect(result.reasonCodes).toContain('exam_level_unknown');
  });

  it('fails closed when the profile level is missing', () => {
    const result = evaluateQuestionEligibility(facts(), profile({ examLevel: null }), { activity: 'official_exam' });
    expect(result.decision).toBe('unknown');
    expect(result.reasonCodes).toContain('profile_level_unknown');
  });

  it('lets a scaled pool use level-agnostic authored content', () => {
    const result = evaluateQuestionEligibility(
      facts({ contentOrigin: 'textbook_designed', examLevel: null }),
      profile(),
      { activity: 'official_exam' },
    );
    expect(result.decision).toBe('allowed');
    expect(result.warnings).toContain('allowed_level_agnostic');
  });

  it('refuses authored content when the session must be an official reproduction', () => {
    const result = evaluateQuestionEligibility(
      facts({ contentOrigin: 'textbook_designed', examLevel: null }),
      profile(),
      { activity: 'official_exam', requireOfficialContent: true },
    );
    expect(result.decision).toBe('excluded');
    expect(result.reasonCodes).toContain('content_not_official');
  });

  it('fails closed for an unlabeled question with unknown origin', () => {
    const result = evaluateQuestionEligibility(
      facts({ examLevel: null, contentOrigin: null }),
      profile(),
      { activity: 'official_exam' },
    );
    expect(result.decision).toBe('unknown');
    expect(result.reasonCodes).toContain('exam_level_unknown');
  });

  it('enforces the configured year window', () => {
    const result = evaluateQuestionEligibility(facts({ examYear: 1402 }), profile({ allowedExamYears: [1404, 1405] }), {
      activity: 'official_exam',
    });
    expect(result.decision).toBe('excluded');
    expect(result.reasonCodes).toContain('exam_year_mismatch');
  });

  it('treats a missing mapping as disqualifying for official use', () => {
    const result = evaluateQuestionEligibility(facts({ nodeId: null, courseId: null }), profile(), { activity: 'official_exam' });
    expect(result.decision).toBe('excluded');
    expect(result.reasonCodes).toContain('mapping_missing');
  });
});

describe('content integrity overrides level match', () => {
  it.each([
    [{ isQuarantined: true }, 'content_quarantined'],
    [{ isDisputed: true }, 'content_disputed'],
    [{ lifecycleStatus: 'revoked' }, 'content_revoked'],
    [{ keyStatus: 'missing' as const }, 'answer_key_missing'],
    [{ keyStatus: 'invalid' as const }, 'answer_key_invalid'],
    [{ rightsStatus: 'denied' }, 'rights_denied'],
  ])('blocks on %o', (override, code) => {
    const result = evaluateQuestionEligibility(facts(override), profile(), { activity: 'official_exam' });
    expect(result.decision).toBe('excluded');
    expect(result.reasonCodes).toContain(code);
  });

  it('treats an unverified key as disqualifying for the official exam only', () => {
    const official = evaluateQuestionEligibility(facts({ keyStatus: 'unverified' }), profile(), { activity: 'official_exam' });
    const practice = evaluateQuestionEligibility(facts({ keyStatus: 'unverified' }), profile(), { activity: 'practice' });
    expect(official.decision).toBe('excluded');
    expect(practice.decision).toBe('allowed');
    expect(practice.warnings).toContain('answer_key_unverified');
  });
});

describe('rights by surface', () => {
  it('allows restricted content on an authenticated server session', () => {
    const result = evaluateQuestionEligibility(facts({ rightsStatus: 'restricted' }), profile(), { activity: 'practice' });
    expect(result.decision).toBe('allowed');
  });

  it('blocks restricted content in a distributed bundle', () => {
    const result = evaluateQuestionEligibility(facts({ rightsStatus: 'restricted' }), profile(), {
      activity: 'practice',
      surface: 'client_bundle',
    });
    expect(result.decision).toBe('excluded');
    expect(result.reasonCodes).toContain('rights_restricted');
  });

  it('blocks pending official content outside the server session', () => {
    const bundle = evaluateQuestionEligibility(facts(), profile(), { activity: 'offline_practice', surface: 'offline_bundle' });
    const server = evaluateQuestionEligibility(facts(), profile(), { activity: 'offline_practice' });
    expect(bundle.decision).toBe('excluded');
    expect(bundle.reasonCodes).toContain('rights_pending_review');
    expect(server.decision).toBe('allowed');
    expect(server.warnings).toContain('rights_pending_review');
  });

  describe('owner attested permission (rights)', () => {
    it('allows owner-attested content on every surface including bundles', () => {
      const server = evaluateQuestionEligibility(facts({ rightsStatus: 'owner_attested_permission' }), profile(), { activity: 'official_exam' });
      const client = evaluateQuestionEligibility(facts({ rightsStatus: 'owner_attested_permission' }), profile(), { activity: 'official_exam', surface: 'client_bundle' });
      const offline = evaluateQuestionEligibility(facts({ rightsStatus: 'owner_attested_permission' }), profile(), { activity: 'offline_practice', surface: 'offline_bundle' });
      for (const r of [server, client, offline]) {
        expect(r.decision).toBe('allowed');
        expect(r.warnings).toContain('rights_owner_attested_permission');
        expect(r.reasonCodes).not.toContain('rights_pending_review');
      }
    });

    it('never classifies owner_attested_permission as public_domain', () => {
      const result = evaluateQuestionEligibility(facts({ rightsStatus: 'owner_attested_permission' }), profile(), { activity: 'official_exam' });
      expect(result.decision).toBe('allowed');
      expect(result.reasonCodes).not.toContain('rights_denied');
      expect(result.reasonCodes).not.toContain('rights_restricted');
    });

    it('allows public_domain content with an audit warning', () => {
      const result = evaluateQuestionEligibility(facts({ rightsStatus: 'public_domain' }), profile(), { activity: 'practice' });
      expect(result.decision).toBe('allowed');
      expect(result.warnings).toContain('rights_public_domain_unverified');
    });

    it('blocks denied rights everywhere', () => {
      const result = evaluateQuestionEligibility(facts({ rightsStatus: 'denied' }), profile(), { activity: 'practice' });
      expect(result.decision).toBe('excluded');
      expect(result.reasonCodes).toContain('rights_denied');
    });
  });
});

describe('practice eligibility', () => {
  it('keeps level-agnostic authored content for every level', () => {
    const result = evaluateQuestionEligibility(
      facts({ contentOrigin: 'textbook_designed', examLevel: null, rightsStatus: 'authored_own' }),
      profile({ examLevel: 'master' }),
      { activity: 'practice' },
    );
    expect(result.decision).toBe('allowed');
    expect(result.warnings).toContain('allowed_level_agnostic');
  });

  it('rejects the other level even in practice', () => {
    const result = evaluateQuestionEligibility(facts({ examLevel: 'master' }), profile(), { activity: 'practice' });
    expect(result.decision).toBe('excluded');
    expect(result.reasonCodes).toContain('exam_level_mismatch');
  });

  it('keeps practicing when the profile level is unknown, but not with official questions', () => {
    const authored = evaluateQuestionEligibility(
      facts({ contentOrigin: 'synthetic_demo', examLevel: null, rightsStatus: 'unknown' }),
      profile({ examLevel: null }),
      { activity: 'practice' },
    );
    const official = evaluateQuestionEligibility(facts(), profile({ examLevel: null }), { activity: 'practice' });
    expect(authored.decision).toBe('allowed');
    expect(official.decision).toBe('excluded');
    expect(official.reasonCodes).toContain('profile_level_unknown');
  });

  it('lets a labeled demo question stay in practice when the profile level is unknown', () => {
    const result = evaluateQuestionEligibility(
      facts({ examLevel: 'doctorate', contentOrigin: 'synthetic_demo' }),
      profile({ examLevel: null }),
      { activity: 'practice' },
    );
    expect(result.decision).toBe('allowed');
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('honours the course scope', () => {
    const outside = evaluateQuestionEligibility(facts({ courseId: 'accounting' }), profile({ courseIds: ['management'] }), {
      activity: 'practice',
    });
    const inside = evaluateQuestionEligibility(facts(), profile({ courseIds: ['management'] }), { activity: 'practice' });
    expect(outside.decision).toBe('excluded');
    expect(outside.reasonCodes).toContain('course_out_of_scope');
    expect(inside.decision).toBe('allowed');
  });
});

describe('batch evaluation and cache keys', () => {
  it('counts decisions and reasons', () => {
    const { summary } = evaluateQuestionSet(
      [facts({ questionId: 'a' }), facts({ questionId: 'b', examLevel: 'ارشد' }), facts({ questionId: 'c', examLevel: null })],
      profile(),
      { activity: 'official_exam' },
    );
    expect(summary.total).toBe(3);
    expect(summary.allowed).toBe(1);
    expect(summary.excluded).toBe(1);
    expect(summary.unknown).toBe(1);
    expect(summary.exclusionReasons.exam_level_mismatch).toBe(1);
    expect(summary.exclusionReasons.exam_level_unknown).toBe(1);
  });

  it('returns only definitely allowed ids', () => {
    const { results } = evaluateQuestionSet(
      [facts({ questionId: 'a' }), facts({ questionId: 'b', examLevel: null })],
      profile(),
      { activity: 'official_exam' },
    );
    expect(allowedQuestionIds(results)).toEqual(['a']);
  });

  it('changes the cache key when the profile revision changes', () => {
    const a = evaluateQuestionEligibility(facts(), profile({ profileVersion: 'p1' }), { activity: 'practice' });
    const b = evaluateQuestionEligibility(facts(), profile({ profileVersion: 'p2' }), { activity: 'practice' });
    expect(a.cacheKey).not.toBe(b.cacheKey);
    expect(a.policyVersion).toBe(ELIGIBILITY_POLICY_VERSION);
  });

  it('keeps the cache key stable for identical input', () => {
    expect(eligibilityCacheKey({ questionId: 'q', profileVersion: 'p', activity: 'practice', surface: 'server_session' })).toBe(
      eligibilityCacheKey({ questionId: 'q', profileVersion: 'p', activity: 'practice', surface: 'server_session' }),
    );
  });

  it('changes the cache key when facts change', () => {
    expect(eligibilityCacheKey({ questionId: 'q', factsRevision: 'r1', profileVersion: 'p', activity: 'practice', surface: 'server_session' })).not.toBe(
      eligibilityCacheKey({ questionId: 'q', factsRevision: 'r2', profileVersion: 'p', activity: 'practice', surface: 'server_session' }),
    );
  });
});

describe('profile guards', () => {
  it('refuses to start an official exam without a level', () => {
    expect(() => assertProfileIsServable(profile({ examLevel: null }), 'official_exam')).toThrow();
    expect(() => assertProfileIsServable(profile(), 'official_exam')).not.toThrow();
    expect(() => assertProfileIsServable(profile({ examLevel: null }), 'practice')).not.toThrow();
  });

  it('builds a stable profile version that tracks level, year and courses', () => {
    const base = buildProfileVersion({ examLevel: 'doctorate', examYear: 1405, courseIds: ['b', 'a'] });
    const reordered = buildProfileVersion({ examLevel: 'دکتری', examYear: 1405, courseIds: ['a', 'b'] });
    const otherYear = buildProfileVersion({ examLevel: 'doctorate', examYear: 1404, courseIds: ['a', 'b'] });
    expect(base).toBe(reordered);
    expect(base).not.toBe(otherYear);
  });
});

describe('publication gate and audit fields', () => {
  it('excludes content whose lifecycle state is not published', () => {
    const draft = evaluateQuestionEligibility(facts({ lifecycleStatus: 'draft' }), profile(), {
      activity: 'official_exam',
    });
    expect(draft.decision).toBe('excluded');
    expect(draft.reasonCodes).toContain('content_not_published');

    const published = evaluateQuestionEligibility(facts({ lifecycleStatus: 'published' }), profile(), {
      activity: 'official_exam',
    });
    expect(published.decision).toBe('allowed');
    expect(published.reasonCodes).not.toContain('content_not_published');
  });

  it('does not invent a lifecycle state when the source has none', () => {
    const result = evaluateQuestionEligibility(facts(), profile(), { activity: 'practice' });
    expect(result.decision).toBe('allowed');
    expect(result.reasonCodes).not.toContain('content_not_published');
  });

  it('returns question version, policy version and evaluation time for audit', () => {
    const result = evaluateQuestionEligibility(facts({ questionVersion: 'q.1@3' }), profile(), {
      activity: 'official_exam',
      now: () => '2026-12-02T10:00:00.000Z',
    });
    expect(result.questionVersion).toBe('q.1@3');
    expect(result.evaluatedAt).toBe('2026-12-02T10:00:00.000Z');
    expect(result.policyVersion).toBe(ELIGIBILITY_POLICY_VERSION);
    expect(result.profileVersion).toBe(profile().profileVersion);
  });
});
