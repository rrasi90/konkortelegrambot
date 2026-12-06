import type { TrackId } from '@ael/contracts';

/**
 * Resolve the learning tracks allowed by the candidate's saved official exam
 * subgroup. Exam subgroups are not interchangeable with product study tracks.
 *
 * Only mappings supported by the current content taxonomy are enabled. For
 * subgroups without a defensible one-to-one mapping, fail closed to shared
 * material rather than leaking another specialization's questions.
 */
export interface CandidateExamSelection {
  examYear: number;
  subGroupId: string;
  combinationCode: string | null;
  setCode: string | null;
}

export interface CandidateTrackScope {
  tracks: TrackId[];
  source: 'exam_selection' | 'study_tracks';
  completeness: 'mapped' | 'partial_mapping' | 'shared_only_pending_mapping';
  subGroupId: string | null;
}

const VERIFIED_SUBGROUP_TRACKS: Readonly<Record<string, readonly TrackId[]>> = {
  // Product taxonomy has explicit tracks for these content areas.
  business: ['business', 'strategy'],
  industrial: ['industrial'],
  technology: ['technology'],
};

export function resolveCandidateTrackScope(
  selection: CandidateExamSelection | null | undefined,
  fallbackTracks: readonly TrackId[],
): CandidateTrackScope {
  if (!selection) {
    const tracks = [...new Set<TrackId>(['common', ...fallbackTracks])];
    return { tracks, source: 'study_tracks', completeness: 'mapped', subGroupId: null };
  }

  const mapped = VERIFIED_SUBGROUP_TRACKS[selection.subGroupId];
  if (!mapped) {
    // Public, media, financial, foresight, science-policy and logistics tracks
    // are not yet represented by an exact product-track crosswalk.
    return {
      tracks: ['common'],
      source: 'exam_selection',
      completeness: 'shared_only_pending_mapping',
      subGroupId: selection.subGroupId,
    };
  }

  return {
    tracks: ['common', ...mapped],
    source: 'exam_selection',
    completeness: 'partial_mapping',
    subGroupId: selection.subGroupId,
  };
}

export function isTrackInCandidateScope(
  track: TrackId,
  scope: CandidateTrackScope,
): boolean {
  return scope.tracks.includes(track);
}
