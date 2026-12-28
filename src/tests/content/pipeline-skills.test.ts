import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  EXPECTED_LESSON_LEVEL_ENUM,
  EXPECTED_PIPELINE_SKILLS,
  EXPECTED_RIGHTS_ENUM,
  EXPECTED_SCHEMAS,
  validatePipeline,
} from '../../../scripts/content/validate-pipeline-skills.mjs';

const root = process.cwd();

describe('AEL 4-stage content pipeline & skills integrity', () => {
  it('passes full pipeline skill, schema, handoff, and registration validation', () => {
    const result = validatePipeline(root);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.summary.skillsChecked).toBe(EXPECTED_PIPELINE_SKILLS.length);
    expect(result.summary.schemasChecked).toBe(EXPECTED_SCHEMAS.length);
  });

  it('keeps rights_status enum identical across all four pipeline JSON schemas', () => {
    const occ = JSON.parse(readFileSync(join(root, 'content/schemas/exam-occurrence.schema.json'), 'utf8'));
    const exp = JSON.parse(readFileSync(join(root, 'content/schemas/explanation-record.schema.json'), 'utf8'));
    const story = JSON.parse(readFileSync(join(root, 'content/schemas/story.schema.json'), 'utf8'));
    const audio = JSON.parse(readFileSync(join(root, 'content/schemas/audio-metadata.schema.json'), 'utf8'));

    expect(occ.properties.rights_status.enum).toEqual(EXPECTED_RIGHTS_ENUM);
    expect(exp.properties.rights_status.enum).toEqual(EXPECTED_RIGHTS_ENUM);
    expect(story.properties.rights_status.enum).toEqual(EXPECTED_RIGHTS_ENUM);
    expect(audio.properties.rights_clearance.properties.script_rights.enum).toEqual(EXPECTED_RIGHTS_ENUM);
    expect(audio.properties.rights_clearance.properties.voice_rights.enum).toEqual(EXPECTED_RIGHTS_ENUM);
    expect(audio.properties.rights_clearance.properties.model_rights.enum).toEqual(EXPECTED_RIGHTS_ENUM);
    expect(audio.properties.rights_clearance.properties.distribution_status.enum).toEqual(EXPECTED_RIGHTS_ENUM);
  });

  it('recognizes lesson profile and lesson level evidence schemas with a shared level enum', () => {
    expect(EXPECTED_SCHEMAS).toEqual(
      expect.arrayContaining(['lesson-profile.schema.json', 'lesson-level-evidence.schema.json']),
    );
    const profile = JSON.parse(readFileSync(join(root, 'content/schemas/lesson-profile.schema.json'), 'utf8'));
    const evidence = JSON.parse(
      readFileSync(join(root, 'content/schemas/lesson-level-evidence.schema.json'), 'utf8'),
    );
    expect(profile.additionalProperties).toBe(false);
    expect(evidence.additionalProperties).toBe(false);
    expect(evidence.properties.lesson_level.enum).toEqual(EXPECTED_LESSON_LEVEL_ENUM);
    expect(evidence.properties.review_status.enum).toEqual(['pending_review', 'approved', 'rejected']);
    expect(evidence.required).toEqual(
      expect.arrayContaining([
        'evidence_id',
        'target_type',
        'target_id',
        'course_id',
        'lesson_level',
        'basis',
        'evidence_ref',
        'review_status',
      ]),
    );
  });

  it('forbids 0 as a missing exam_year and enforces MISSING_DATA', () => {
    const occ = JSON.parse(readFileSync(join(root, 'content/schemas/exam-occurrence.schema.json'), 'utf8'));
    const yearOneOf = occ.properties.exam_year.oneOf;
    expect(yearOneOf).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'integer', minimum: 1300 }),
        expect.objectContaining({ const: 'MISSING_DATA' }),
      ]),
    );
  });

  it('preserves locked AEL Pack member expectations (no unauthorized Pack member schemas)', () => {
    const exp = JSON.parse(readFileSync(join(root, 'content/schemas/explanation-record.schema.json'), 'utf8'));
    const story = JSON.parse(readFileSync(join(root, 'content/schemas/story.schema.json'), 'utf8'));
    expect(exp.description).toContain('staging');
    expect(story.description).toContain('stories.jsonl.gz');
  });
});
