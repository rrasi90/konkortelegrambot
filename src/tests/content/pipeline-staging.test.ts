import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validatePipelineStaging } from '../../../scripts/content/validate-pipeline-staging.mjs';

const root = process.cwd();
const staging = join(root, 'content/exam-import-staging/phd-tourism-2170-20261220');

function readJsonl(file: string): any[] {
  return readFileSync(join(staging, file), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
}

describe('AEL 2170 PhD tourism pipeline staging (stages 1-3)', () => {
  it('passes staging validation with 760 occurrences, 32 topics and a 20-question verified pilot', () => {
    const result = validatePipelineStaging(root);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.summary.occurrences).toBe(760);
    expect(result.summary.topics).toBe(32);
    expect(result.summary.dossiers).toBe(32);
    expect(result.summary.explanations).toBe(760);
    expect(result.summary.verifiedExplanations).toBe(20);
    expect(result.summary.derivedVerifiedExplanations).toBe(662);
    expect(result.summary.derivedNeedsReviewExplanations).toBe(64);
    expect(result.summary.unresolvedExplanations).toBe(14);
    expect(result.summary.flashcards).toBe(101);
    expect(result.summary.pilotExplanations).toBe(20);
    expect(result.summary.escalations).toBe(4);
    expect(result.summary.stories).toBe(3);
    expect(result.summary.audioMetadata).toBe(0);
    expect(result.summary.stage4).toBe('absent');
  });

  it('never stores a guessed or official answer key in staging', () => {
    const rows = readJsonl('stage2/explanations.jsonl');
    expect(rows).toHaveLength(760);
    for (const row of rows) {
      expect(row.final_answer.official_key_status).toBe('missing');
      expect(row.adjudication_status).not.toBe('official');
      expect(row.final_answer.basis).not.toBe('official_key');
      expect(row.rights_status).toBe('pending_review');
    }
    const verified = rows.filter((r) => r.adjudication_status === 'independently_verified');
    expect(verified).toHaveLength(20);
    for (const row of verified) {
      expect(row.final_answer.basis).toBe('independent_verification');
      const supported = row.option_rationales.filter((o: any) => o.classification === 'supported');
      expect(supported).toHaveLength(1);
      expect(String(supported[0].option_id)).toBe(String(row.final_answer.option_id));
    }
    const derived = rows.filter(
      (r) =>
        r.adjudication_status === 'derived_verified' ||
        r.adjudication_status === 'derived_needs_review',
    );
    expect(derived).toHaveLength(726);
    for (const row of derived) {
      expect(row.final_answer.basis).toBe('provisional_analysis');
      expect([1, 2, 3, 4]).toContain(row.final_answer.option_id);
      const supported = row.option_rationales.filter((o: any) => o.classification === 'supported');
      expect(supported).toHaveLength(1);
      expect(String(supported[0].option_id)).toBe(String(row.final_answer.option_id));
    }
    const unresolved = rows.filter((r) => r.adjudication_status === 'unresolved_after_research');
    expect(unresolved).toHaveLength(14);
    for (const row of unresolved) {
      expect(row.final_answer.option_id).toBeNull();
      expect(row.option_rationales.filter((o: any) => o.classification === 'supported')).toHaveLength(0);
    }
  });

  it('keeps the three duplicate-option questions unedited and in escalations', () => {
    const esc = JSON.parse(readFileSync(join(staging, 'stage2/escalations.json'), 'utf8'));
    const kinds = new Map(esc.items.map((i: any) => [i.question_id, `${i.kind}:${i.policy ?? ''}`]));
    for (const id of [
      'q.phd2170.1397.134E.7',
      'q.phd2170.1400.333A.21',
      'q.phd2170.1400.333A.24',
    ]) {
      expect(kinds.get(id)).toBe('duplicate_options:preserve_exact_word_options_no_auto_edit');
    }
    expect(kinds.get('q.phd2170.1405.623A.23')).toBe('question_defective:unresolved_after_research');
  });

  it('covers all 32 topics with L1, L2 and L3 flashcards and unique ids', () => {
    const cards = readJsonl('stage1/flashcards.jsonl');
    expect(cards).toHaveLength(101);
    const ids = new Set(cards.map((c) => c.card_id));
    expect(ids.size).toBe(101);
    const layersByTopic = new Map<string, Set<string>>();
    for (const card of cards) {
      expect(card.rights_status).toBe('pending_review');
      expect(card.verified).toBe(false);
      const set = layersByTopic.get(card.topic_id) ?? new Set<string>();
      set.add(card.layer);
      layersByTopic.set(card.topic_id, set);
    }
    expect(layersByTopic.size).toBe(32);
    for (const [topic, layers] of layersByTopic) {
      expect(['L1', 'L2', 'L3'].filter((l) => !layers.has(l)), `missing layer for ${topic}`).toEqual([]);
    }
  });

  it('emits no stage 4 audio output while audio production is deferred', () => {
    expect(existsSync(join(staging, 'stage4'))).toBe(false);
    const status = JSON.parse(readFileSync(join(staging, 'pipeline-status.json'), 'utf8'));
    expect(status.stages.stage4.status).toBe('deferred_by_owner');
    expect(status.stages.stage4.outputs).toEqual([]);
    expect(status.stages.stage4.counts.audio_metadata).toBe(0);
  });
});
