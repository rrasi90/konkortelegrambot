/**
 * نگهبان تاکسونومی نسخهٔ ۲ دوره‌های مدیریت.
 *
 * ۱) نسخهٔ ۲ دقیقاً ۱۳۱ موضوع دارد و هیچ درسی تک‌موضوعی نیست.
 * ۲) هر موضوع دست‌کم دو سؤال دارد و سهم هیچ موضوعی از درسش جز استثناهای مستند از چهل درصد بیشتر نیست.
 * ۳) نگاشت موضوعی هر ردیف روش و نمرهٔ اطمینان معتبر دارد و صف کم‌اعتماد با آستانهٔ هفتاد صدم می‌خواند.
 * ۴) شناسه‌ای گم نشده، ماژول بازگشت نسخهٔ ۱ سالم است و ۲۷۸ فلش‌کارت به موضوع‌های معتبر وصل‌اند.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  TAXONOMY_VERSION,
  COURSE_META,
  TOPICS_BY_COURSE,
  FLASHCARD_NODE_TOPIC,
  LOW_CONFIDENCE_THRESHOLD,
  PEDAGOGICAL_EXCEPTIONS,
} from '../../../scripts/content/data/all-courses-taxonomy.mjs';
import * as V1 from '../../../scripts/content/data/all-courses-taxonomy-v1.mjs';
import { validateCoursePipelineStaging } from '../../../scripts/content/validate-course-pipeline-staging.mjs';

const root = process.cwd();
const staging = join(root, 'content/exam-import-staging/all-courses-20261224');

function readJsonl(relPath: string): any[] {
  const text = readFileSync(join(staging, relPath), 'utf8').replace(/^\uFEFF/, '');
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
}

function readJson(relPath: string): any {
  return JSON.parse(readFileSync(join(staging, relPath), 'utf8').replace(/^\uFEFF/, ''));
}

const taxonomy = readJson('stage1/taxonomy.json');
const questionTopics = readJsonl('stage1/question-topics.jsonl');
const occurrences = readJsonl('stage1/occurrences.jsonl');
const lowConfidenceQueue = readJsonl('stage1/low-confidence-review-queue.jsonl');
const flashcards = readJsonl('stage1/flashcards.jsonl');

describe('تاکسونومی نسخهٔ ۲ دوره‌های مدیریت', () => {
  it('نسخهٔ ۲ با ۱۳۱ موضوع و بدون درس تک‌موضوعی تعریف شده است', () => {
    expect(TAXONOMY_VERSION).toBe('all-courses-taxonomy-v2');
    expect(Object.keys(COURSE_META)).toHaveLength(20);
    expect(Object.keys(TOPICS_BY_COURSE)).toHaveLength(20);
    const topics = Object.values(TOPICS_BY_COURSE).flat() as { topic_id: string; slug: string; title: string; summary: string; key_concepts: string[]; misconceptions: string[] }[];
    expect(topics).toHaveLength(131);
    expect(new Set(topics.map((t) => t.topic_id)).size).toBe(131);
    for (const [sectionId, list] of Object.entries(TOPICS_BY_COURSE) as [string, { topic_id: string; slug: string; title: string; summary: string; key_concepts: string[]; misconceptions: string[] }[]][]) {
      expect(list.length, sectionId).toBeGreaterThanOrEqual(2);
      for (const topic of list) {
        expect(topic.topic_id).toBe(`${sectionId}.${topic.slug}`);
        expect(topic.title.trim().length, topic.topic_id).toBeGreaterThan(0);
        expect(topic.summary.trim().length, topic.topic_id).toBeGreaterThan(0);
        expect(topic.key_concepts.length, topic.topic_id).toBeGreaterThan(0);
        expect(topic.misconceptions.length, topic.topic_id).toBeGreaterThan(0);
      }
    }
  });

  it('ماژول بازگشت نسخهٔ ۱ دست‌نخورده مانده است', () => {
    expect(V1.TAXONOMY_VERSION).toBe('all-courses-taxonomy-v1');
    expect(Object.keys(V1.COURSE_META)).toHaveLength(20);
    const v1Topics = Object.values(V1.TOPICS_BY_COURSE).flat();
    expect(v1Topics).toHaveLength(50);
  });

  it('اعتبارسنجی staging نسخهٔ ۲ با ۱۳۱ موضوع، ۱۳۱ پرونده و ۱۳۱ داستان سبز است', () => {
    const result = validateCoursePipelineStaging(root);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.summary.occurrences).toBe(6319);
    expect(result.summary.courses).toBe(20);
    expect(result.summary.topics).toBe(131);
    expect(result.summary.dossiers).toBe(131);
    expect(result.summary.stories).toBe(131);
    expect(result.summary.flashcards).toBe(278);
    expect(result.summary.lowConfidenceAssignments).toBe(2460);
    expect(result.summary.explanationSourceGaps).toBe(694);
    expect(result.summary.unresolved).toBe(17);
    expect(result.summary.official).toBe(709);
    expect(result.summary.audioMetadata).toBe(0);
    expect(result.summary.stage4).toBe('absent');
  });

  it('شناسهٔ هیچ سؤالی گم نشده و هر ردیف نمرهٔ اطمینان معتبر دارد', () => {
    const occurrenceIds = new Set(occurrences.map((r) => r.canonical_question_id));
    const questionIds = new Set(questionTopics.map((r) => r.question_id));
    expect(occurrences).toHaveLength(6319);
    expect(questionTopics).toHaveLength(6319);
    expect(questionIds.size).toBe(6319);
    expect([...occurrenceIds].every((id) => questionIds.has(id))).toBe(true);
    expect([...questionIds].every((id) => occurrenceIds.has(id))).toBe(true);
    const methods = new Set([
      'keyword_rule_classification',
      'english_structural_classification',
      'course_default_fallback',
      'exam_block_subject_layout',
      'exam_section_layout',
    ]);
    const topicIds = new Set(taxonomy.courses.flatMap((c: any) => c.topics.map((t: any) => t.topic_id)));
    for (const row of questionTopics) {
      expect(methods.has(row.assignment_method), row.question_id).toBe(true);
      expect(typeof row.assignment_confidence, row.question_id).toBe('number');
      expect(row.assignment_confidence, row.question_id).toBeGreaterThanOrEqual(0);
      expect(row.assignment_confidence, row.question_id).toBeLessThanOrEqual(1);
      expect(topicIds.has(row.topic_id), row.question_id).toBe(true);
    }
  });

  it('توزیع موضوعی سقف چهل درصد را جز استثناهای مستند رعایت می‌کند', () => {
    const exceptions = new Map(Object.entries(PEDAGOGICAL_EXCEPTIONS as Record<string, any>));
    expect([...exceptions.keys()].sort()).toEqual(['english.reading', 'phd_aptitude.verbal']);
    for (const course of taxonomy.courses as any[]) {
      const total = course.question_count;
      for (const topic of course.topics as any[]) {
        expect(topic.question_count, topic.topic_id).toBeGreaterThanOrEqual(2);
        const share = topic.question_count / total;
        const exception = exceptions.get(topic.topic_id);
        if (share > 0.4) {
          expect(Boolean(exception), `${topic.topic_id} ${(share * 100).toFixed(1)}%`).toBe(true);
          expect(Math.abs(exception.observed_share_at_authoring - share)).toBeLessThanOrEqual(0.005);
          expect(exception.reason_code.trim().length).toBeGreaterThan(0);
          expect(exception.summary_fa.trim().length).toBeGreaterThan(0);
        } else if (exception) {
          expect(Math.abs(exception.observed_share_at_authoring - share)).toBeLessThanOrEqual(0.005);
        }
      }
    }
  });

  it('صف کم‌اعتماد دقیقاً ردیف‌های زیر آستانهٔ هفتاد صدم را با علت درست دارد', () => {
    expect(LOW_CONFIDENCE_THRESHOLD).toBe(0.7);
    const expected = questionTopics.filter((r) => r.assignment_confidence < LOW_CONFIDENCE_THRESHOLD);
    expect(expected).toHaveLength(2460);
    expect(lowConfidenceQueue).toHaveLength(2460);
    const queueByQuestion = new Map(lowConfidenceQueue.map((r) => [r.question_id, r]));
    expect(queueByQuestion.size).toBe(2460);
    for (const source of expected) {
      const row = queueByQuestion.get(source.question_id) as any;
      expect(row, source.question_id).toBeTruthy();
      expect(row.occurrence_id).toBe(source.occurrence_id);
      expect(row.course_id).toBe(source.course_id);
      expect(row.topic_id).toBe(source.topic_id);
      expect(row.assignment_method).toBe(source.assignment_method);
      expect(row.assignment_confidence).toBe(source.assignment_confidence);
      expect(row.review_required).toBe(true);
      const reason =
        source.assignment_method === 'course_default_fallback'
          ? 'course_default_fallback'
          : source.assignment_method === 'keyword_rule_classification' && source.assignment_confidence === 0.45
            ? 'keyword_tie'
            : source.assignment_method === 'keyword_rule_classification' && source.assignment_confidence === 0.65
              ? 'keyword_weak_match'
              : source.assignment_method === 'english_structural_classification' && source.assignment_confidence === 0.65
                ? 'english_structural_low_confidence'
                : 'low_assignment_confidence';
      expect(row.review_reason, source.question_id).toBe(reason);
    }
  });

  it('فلش‌کارت‌ها و نگاشت گره‌ها فقط به موضوع‌های معتبر نسخهٔ ۲ اشاره می‌کنند', () => {
    expect(flashcards).toHaveLength(278);
    expect(Object.keys(FLASHCARD_NODE_TOPIC)).toHaveLength(40);
    const topicIds = new Set(taxonomy.courses.flatMap((c: any) => c.topics.map((t: any) => t.topic_id)));
    for (const [nodeId, topicId] of Object.entries(FLASHCARD_NODE_TOPIC)) {
      expect(topicIds.has(topicId as string), nodeId).toBe(true);
    }
    expect(new Set(flashcards.map((c) => c.card_id)).size).toBe(278);
    for (const card of flashcards) {
      expect(topicIds.has(card.topic_id), card.card_id).toBe(true);
      expect(card.verified).toBe(false);
      expect(card.rights_status).toBe('pending_review');
    }
  });

  it('هر ۷۳ موضوع دوازده درس اولویت‌دار حداقل یک کارت L1 و L2 و L3 دارد و هیچ درسی بی‌کارت نیست', () => {
    const priorityCourses = new Set([
      'course.phd_specialized',
      'course.phd_aptitude',
      'course.business_transportation',
      'course.public_finance',
      'course.accounting',
      'course.financial_management',
      'course.transportation',
      'course.publishing',
      'course.governmental_accounting',
      'course.islamic',
      'course.economics',
      'course.human_resources',
    ]);
    const layersByTopic = new Map<string, Set<string>>();
    const coursesWithCards = new Set<string>();
    for (const card of flashcards) {
      coursesWithCards.add(card.course_id);
      if (!layersByTopic.has(card.topic_id)) layersByTopic.set(card.topic_id, new Set());
      layersByTopic.get(card.topic_id)!.add(card.layer);
    }
    let priorityTopicCount = 0;
    for (const course of taxonomy.courses as any[]) {
      expect(coursesWithCards.has(course.course_id), course.course_id).toBe(true);
      if (!priorityCourses.has(course.course_id)) continue;
      for (const topic of course.topics) {
        priorityTopicCount += 1;
        const layers = layersByTopic.get(topic.topic_id) || new Set();
        for (const layer of ['L1', 'L2', 'L3']) {
          expect(layers.has(layer), `${topic.topic_id} ${layer}`).toBe(true);
        }
      }
    }
    expect(priorityTopicCount).toBe(73);
  });
});
