# Deduplication and Occurrence Preservation

## The distinction

Deduplication asks: how many distinct question items should be stored?
Occurrence analysis asks: how many times, where, and when did they appear in real exams?

Example: the same item appears in exam years 1397, 1399, and 1401. Store one canonical question and three occurrences. Raw occurrence count is 3.

A mirror copy, duplicate download, re-OCR, or re-import of the same booklet is not a new occurrence. A separately administered form or a separately numbered appearance within one exam is distinct.

## Consolidation candidates

Potentially safe after verification:
- exact same item copied into multiple files;
- OCR whitespace, line-wrap, header/footer, or layout differences;
- typography/punctuation differences with no semantic effect;
- identical stem, options, stimulus, and scoring meaning in different exam years.

Never auto-consolidate:
- changed numbers, dates, names, units, constraints, or assumptions;
- added/removed negation or qualifiers;
- changed options or correct-answer logic;
- changed charts, tables, passages, diagrams, or data;
- same topic but different task;
- paraphrases where construct equivalence has not been established.

## Matching procedure

1. Preserve extraction evidence and source locator outside runtime.
2. Normalize only non-semantic formatting.
3. Generate exact hashes and structural fingerprints.
4. Retrieve candidate pairs by lexical/semantic similarity.
5. Compare stem, options, stimulus, answer concept, units, constraints, and scoring.
6. Assign a match disposition.
7. Route uncertain or meaning-changing cases to adjudication.
8. Record decision, reviewer, timestamp, evidence, and affected IDs.
9. Recompute counts from the occurrence ledger.
10. Run regression assertions proving no source appearance was lost.

## Merge procedure

When two canonical records are proven identical:
- choose a stable survivor ID, preferring an ID already referenced elsewhere;
- preserve the other ID as alias/redirect where supported;
- link every occurrence to the survivor;
- retain original source locators and old IDs in audit history;
- recompute question/topic counts and stars;
- check answer keys, flashcards, dossiers, and references for dangling links.

If only a variant or conceptual relation is proven, keep both IDs.

## Required assertions

- input candidates = accepted + rejected + review-required, with no unexplained loss;
- every accepted source appearance resolves to one occurrence;
- each occurrence resolves to exactly one canonical question and one source;
- each occurrence has a precise locator or an explicit exception;
- re-ingestion is idempotent;
- deduplication never decreases verified distinct occurrence count;
- yearly histogram sum equals raw occurrence count;
- duplicate source files do not inflate counts;
- missing years are not zero;
- every merge is reproducible from stored evidence.

## Reporting

Always report separately:
- raw extracted question candidates;
- unique canonical questions;
- verified exam occurrences;
- unique exam administrations;
- exact duplicates consolidated;
- format variants linked;
- content variants retained;
- related-but-distinct items;
- unresolved candidate pairs;
- occurrences by year, degree, field, course, booklet, and topic.

Never report only “N duplicates removed”. Also state how many source occurrences were preserved and whether any remain unresolved.
