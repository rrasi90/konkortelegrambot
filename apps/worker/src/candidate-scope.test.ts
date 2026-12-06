import { describe, expect, it } from 'vitest';
import {
  isTrackInCandidateScope,
  resolveCandidateTrackScope,
} from './candidate-scope';

const selection = (subGroupId: string) => ({
  examYear: 1406,
  subGroupId,
  combinationCode: null,
  setCode: '2162',
});

describe('candidate specialization question scope', () => {
  it('preserves legacy study-track selection when no exam profile exists', () => {
    const scope = resolveCandidateTrackScope(null, ['business', 'technology']);
    expect(scope.tracks).toEqual(['common', 'business', 'technology']);
    expect(scope.source).toBe('study_tracks');
  });

  it('limits business candidates to shared, business and strategy material', () => {
    const scope = resolveCandidateTrackScope(selection('business'), ['industrial']);
    expect(scope.tracks).toEqual(['common', 'business', 'strategy']);
    expect(scope.completeness).toBe('partial_mapping');
    expect(isTrackInCandidateScope('common', scope)).toBe(true);
    expect(isTrackInCandidateScope('business', scope)).toBe(true);
    expect(isTrackInCandidateScope('strategy', scope)).toBe(true);
    expect(isTrackInCandidateScope('industrial', scope)).toBe(false);
    expect(isTrackInCandidateScope('technology', scope)).toBe(false);
  });

  it('limits industrial candidates to shared and industrial material', () => {
    const scope = resolveCandidateTrackScope(selection('industrial'), ['business']);
    expect(scope.tracks).toEqual(['common', 'industrial']);
    expect(scope.completeness).toBe('partial_mapping');
    expect(isTrackInCandidateScope('business', scope)).toBe(false);
  });

  it('fails closed to shared material when no exact crosswalk exists', () => {
    const scope = resolveCandidateTrackScope(selection('public'), ['business', 'technology']);
    expect(scope.tracks).toEqual(['common']);
    expect(scope.completeness).toBe('shared_only_pending_mapping');
    expect(isTrackInCandidateScope('business', scope)).toBe(false);
  });

  it('does not mutate the fallback track list', () => {
    const fallback = ['technology', 'common'] as const;
    resolveCandidateTrackScope(null, fallback);
    expect(fallback).toEqual(['technology', 'common']);
  });
});
