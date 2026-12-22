# Conceptual Data Contract

This is a logical model, not permission to introduce a parallel schema. First map it to AEL's actual JSON Schemas, TypeScript types, validators, and AEL Pack version. If occurrence support is absent, propose a versioned migration before writing data.

## Entities

- Source: identifiable exam booklet, key, or academic reference.
- Canonical question: one distinct assessment item stored once.
- Exam occurrence: one appearance of that item in a specific exam administration/form.
- Question version: materially revised item where content/scoring semantics changed.
- Topic: stable node in the controlled taxonomy.
- Question-topic mapping: evidence-backed relationship.
- Flashcard: learning object derived from approved knowledge.
- Dossier: structured scientific reference.
- Audit event: append-only decision/transformation history.

## Relationships

Source 1-to-many ExamOccurrence; ExamOccurrence many-to-one CanonicalQuestion; CanonicalQuestion many-to-many Topic; Topic one-to-many Flashcards; Topic one-to-one/versioned Dossier; all entities have audit history.

## Example: one question, three exam appearances

Illustrative only; field names and enums must be reconciled with live schemas.

    {
      "question_id": "q_phd_management_1397_main_0042",
      "record_version": 1,
      "degree": "phd",
      "field": "management",
      "course_id": "management_theory",
      "stem": "…",
      "options": [{"key":"A","text":"…"},{"key":"B","text":"…"},{"key":"C","text":"…"},{"key":"D","text":"…"}],
      "primary_topic_id": "topic_management_theory_example",
      "occurrences": [
        {"occurrence_id":"occ_1397_main_42","source_id":"src_exam_1397_main","exam_year":1397,"booklet_code":"main","printed_question_number":42,"page":8,"match_disposition":"canonical_first_seen","verification_status":"verified"},
        {"occurrence_id":"occ_1399_main_38","source_id":"src_exam_1399_main","exam_year":1399,"booklet_code":"main","printed_question_number":38,"page":7,"match_disposition":"exact_duplicate","verification_status":"verified"},
        {"occurrence_id":"occ_1401_main_51","source_id":"src_exam_1401_main","exam_year":1401,"booklet_code":"main","printed_question_number":51,"page":9,"match_disposition":"format_variant","verification_status":"verified"}
      ],
      "occurrence_count": 3,
      "occurrences_by_year": {"1397":1,"1399":1,"1401":1},
      "answer_status": "needs_review",
      "rights_status": "pending_review"
    }

One canonical item, three independently source-located occurrences. Do not copy this illustrative record into production.

## Counting invariants

Let O(q) be the set of verified, distinct exam occurrences for question q.

- occurrence_count(q) = size of O(q)
- yearly histogram count for year y = number of occurrences in O(q) whose exam_year is y
- sum of yearly histogram values equals occurrence_count
- each occurrence links to exactly one canonical question and one source
- a duplicate file/OCR copy of the same administration does not create another occurrence
- two separately numbered questions in one paper count as two appearances
- missing exam source/year is MISSING_DATA, not zero
- a question mapped to multiple topics can contribute to each valid topic-specific count, so topic totals must not be summed as global unique question counts

## Idempotency and identity

Use authoritative exam identity rather than local filename. A natural-key candidate for occurrence is exam administration + booklet/form + printed question number + source identity. Re-ingestion of the same source must not create another occurrence. Better OCR may update extraction evidence while retaining prior decisions and audit history.

## Revised/near-duplicate items

If numbers, dates, units, constraints, negation, options, stimulus, or answer logic change, keep separate canonical IDs unless an adjudication proves semantic equivalence. Link variants using an existing supported relation; do not invent schema fields silently.

## Topic statistics

Persist raw verified occurrence count, yearly histogram, ten-year window, source coverage, weighted score, star rating, formula version, computation timestamp, mapping coverage, and contributing occurrence IDs/digest where supported. Raw count and weighted score are different measures.

## Privacy and packaging

No learner identity, attempts, answers, study sessions, notes, or mastery state in content records. No raw PDF/DOCX or OCR intermediate in AEL Pack. Use only contracted members.
