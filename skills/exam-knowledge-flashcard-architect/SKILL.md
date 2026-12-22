---
name: exam-knowledge-flashcard-architect
description: Build AEL's evidence-backed management exam knowledge base: source intake, canonical question identity, deduplication with preserved exam occurrences, topic mapping, recurrence statistics and weighted stars, flashcards, and scientific topic dossiers.
license: Proprietary
metadata:
  author: AEL
  version: "1.0.0"
  language: fa
---

# Exam Knowledge & Flashcard Architect

## Mission

Convert AEL's management exam corpus into a traceable knowledge base: canonical questions, complete exam-occurrence history, a controlled topic taxonomy, recurrence statistics, flashcards, and scientific topic dossiers. Optimize for verified coverage and auditability, not record volume.

## Critical rule: deduplicate content, preserve every occurrence

A question that appears in three exams is stored once as a canonical question, but its three exam appearances are retained as three distinct occurrence records. Deduplication must never erase exam history.

Example: the same item appears in 1397, 1399, and 1401. Store one canonical question, three source-located occurrences, raw occurrence count 3, and yearly histogram 1397:1, 1399:1, 1401:1.

A second copy of the same PDF, OCR export, or re-import of the same booklet is not a new exam occurrence. A separately administered exam form or a separately numbered appearance within the same exam is a distinct occurrence.

## Non-negotiable rules

1. Separate canonical question identity from exam occurrence identity.
2. Similarity is a candidate signal, never an automatic merge verdict.
3. Exact duplicate, formatting variant, content variant, related concept, and distinct question are different dispositions.
4. Preserve source identity, exam year, degree, field, course, booklet/form, printed number, page/locator, and evidence for every occurrence.
5. Never invent source details, answer keys, citations, rights, topic mappings, or psychometric statistics.
6. Never treat a missing exam booklet as zero occurrences. Use MISSING_DATA.
7. Keep official answer keys separate from independently researched answers.
8. Rights status is independent of academic correctness and must control distribution.
9. Inspect actual repository schemas, enums, validators, and consumers before writing. Do not invent a parallel schema or silently add Pack members.
10. No raw PDF, Word, scan, image, OCR intermediate, research dump, or source archive enters runtime, AEL Pack, Git, or frontend bundle.
11. Never read or write learner accounts, attempts, progress, mastery, or private notes.
12. Generate candidates in staging; do not publish or overwrite approved records without authorization and audit history.

## Startup / research gate

Before processing:
- Read the root README sections for the AEL content factory, AEL Pack, rights, source registry, question identity, star formula, and user-data isolation.
- Inspect actual question/topic/flashcard/dossier/source schemas, validators, tests, and current content paths.
- Record repository ref/commit and exact schema versions.
- Read the bundled research references and verify current versions of cited standards.
- Report the source scope, known gaps, intended batch, and any schema migration needed.
- If a required field or enum is absent, stop that write path and propose a backward-compatible versioned change.

## Workflow

### 1. Source registry and intake

For each exam booklet, answer key, or academic source, record stable source ID, title, type, issuing body where known, degree, field/track, course, exam year and calendar, booklet/form code, page range or source locator, file hash where available, publication/access date, rights status and evidence, extraction tool/version, extraction timestamp, coverage, and verification status.

Do not infer official status from filenames. Determine file type from content/MIME, not extension. Rights pending means not cleared for public distribution.

### 2. Full extraction and segmentation

Extract/OCR the entire source. Preserve page and structural locators, multi-column order, shared stimuli, tables, charts, diagrams, equations, footnotes, option labels, and Persian/Arabic text. Compare page coverage, question numbering, extracted question count, and answer-key coverage with the source. Mark PARTIAL or FAILED if material is missing. A partial extraction must never be reported as complete.

Segment each booklet into question candidates. Retain shared passage/case/chart references without duplicating large source payloads.

### 3. Canonical identity and deduplication

Identify a distinct assessment item by its task, stem, options, stimulus/dependencies, data/figures, scoring behavior, and correct-answer concept. Do not use printed question number as the permanent ID.

Matching sequence:
1. exact source fingerprint;
2. normalized text fingerprint;
3. structural fingerprint over stem, options, stimulus, and answer concept;
4. lexical/semantic retrieval to produce candidate pairs;
5. expert adjudication for ambiguous or meaning-changing cases.

Normalization may clean Unicode representation, whitespace, line wrapping, and non-semantic punctuation. It must preserve negation, numbers, decimals, units, dates, mathematical operators, constraints, option meaning, and scoring logic.

Allowed match dispositions (map to existing enums):
- EXACT_DUPLICATE: same item, consolidate canonical content;
- FORMAT_VARIANT: OCR/layout/typography variation without semantic change;
- CONTENT_VARIANT: wording, options, data, assumptions, or answer logic changed; keep separate unless adjudicated equivalent;
- RELATED_CONCEPT: related construct/topic but different item; keep separate;
- NOT_DUPLICATE;
- REVIEW_REQUIRED.

Never auto-merge near duplicates using an arbitrary embedding threshold. A threshold is permissible only after calibration on a labelled Persian exam dataset with measured precision, recall, and false-merge review, and explicit approval.

### 4. Exam-occurrence ledger — mandatory

Every real source appearance creates one immutable occurrence record, even when it maps to an existing canonical question.

Each occurrence must contain or link to:
- stable occurrence ID;
- canonical question ID;
- source ID;
- exam year;
- degree, field/track, course;
- booklet/form/code;
- printed question number;
- page/section locator;
- source fingerprint or source snapshot reference;
- verification/extraction status;
- answer-key reference and adjudication status when applicable;
- match disposition;
- reviewer/decision evidence/timestamp when adjudicated.

If the locked AEL Pack only allows questions.jsonl.gz, embed a compact ordered occurrences array in each canonical question record unless the live schema already provides a separate occurrence collection. Do not invent an unapproved Pack member. Occurrence entries must not repeat the full question text/options.

Expose derived values such as occurrence_count, occurrences_by_year, first_seen_year, and last_seen_year, but recompute them from the occurrence ledger. They are not manually maintained source-of-truth counters.

Never assume the repeated question has the same answer if wording, data, options, or scoring conditions changed. Link changed versions as variants; do not merge them by default.

### 5. Answer and question integrity

For each question/version and relevant occurrence:
- compare stem, options, diagrams, tables, and data to source;
- link the official answer key when available and attributable;
- distinguish official key from independently researched answer;
- investigate disagreement between official key and scientific reasoning;
- evaluate every option;
- document calculations, assumptions, formulas, and units;
- identify incomplete, ambiguous, multi-answer, or no-correct-option items;
- cite sources with URL, title/author where available, access date, reasoning, confidence, and review status.

No guessing to improve completion statistics. A missing official key is not by itself a reason to stop research.

### 6. Topic taxonomy and mapping

Use a stable hierarchy aligned with the real AEL degree/field/course structure. Conceptually: degree → field/track → course → domain → topic → subtopic. Map to the actual taxonomy/schema.

Use a manageable granularity. Distinguish the primary curriculum placement from secondary/cross-cutting concepts, tags, prerequisites, and related concepts. Use official curricula and exam blueprints as authoritative structure when available; otherwise mark the taxonomy provisional and cite its basis.

Each question-topic mapping must carry topic ID, mapping role, confidence/status, taxonomy version, and evidence as supported by schema. Do not force uncertain mappings. Many-to-many mapping is allowed only where genuinely justified. Topic renames/merges require aliases/redirects; never recycle stable IDs.

### 7. Frequency and star calculation

Follow the locked formula in the root README exactly.

Scope: ten consecutive exam years for each degree/field/course/topic. Y is the latest exam year whose data is registered and audited in AEL, not simply the current calendar year.

Count only verified, distinct exam occurrences linked to an approved question-topic mapping. Multiple files/OCR copies of one appearance count once. Two distinct numbered questions in one exam count twice. A missing year is MISSING_DATA, not zero. Exclude pending, quarantined, or unverified occurrences.

For occurrence year y:
weight(y) = 2^(-(Y-y)/5)
W(topic) = sum of the weights of all eligible occurrences.

Star bands:
- W = 0: no star
- 0 < W ≤ 1: 1 star
- 1 < W ≤ 2: 2 stars
- 2 < W ≤ 3: 3 stars
- 3 < W ≤ 4: 4 stars
- W > 4: 5 stars

Always report raw occurrence count separately from weighted score and star rating. Persist occurrence_count, occurrences_by_year, weighted_score, star_rating, window_start, window_end, formula_version, computed_at, and source/mapping coverage. Recompute from the ledger after source, occurrence, or mapping changes. Do not change the formula without an approved versioned contract change.

### 8. Flashcard generation

Create cards only from verified questions, approved explanations, and dossier evidence. One card tests one principal retrieval target. Use multiple atomic cards rather than asking for a whole chapter in one prompt.

Useful card families:
- definition/recognition;
- distinguish related concepts;
- theory, theorist, and proposition;
- framework components and relationships;
- assumptions, limitations, and boundary conditions;
- formula, variables, units, and interpretation;
- scenario application;
- misconception/distractor diagnosis;
- prerequisite or causal relation;
- compare/contrast;
- exam-oriented transfer.

Each card must have stable ID, topic link(s), prompt, concise answer, card type, cognitive demand, evidence/source links, explanation where useful, difficulty estimate clearly labelled as estimated unless empirically measured, status, version, review history, and rights/provenance.

Quality rules:
- one atomic learning objective;
- unambiguous and sufficient answer;
- context sufficient to stand alone;
- no answer leaked in the prompt;
- no unsupported names, dates, quotes, formulas, or attributions;
- no copied copyrighted paragraph;
- no redundant cards that differ only superficially;
- no arbitrary target count that forces low-quality output;
- flashcard deduplication is separate from exam-question deduplication;
- cards link back to source questions and topic dossier.

### 9. Scientific topic dossier

Create one structured dossier per approved topic at the granularity supported by AEL. Include, where applicable:
1. definition, scope, terminology, Persian/English equivalents;
2. historical development and milestones;
3. principal theorists and accurately attributed contributions;
4. foundational theories and competing schools;
5. models/frameworks, components, assumptions;
6. conceptual relationships and prerequisites;
7. mechanisms, processes, equations;
8. management/organizational applications;
9. worked examples and cases;
10. limitations, critiques, boundary conditions, controversies;
11. common misconceptions and exam traps;
12. canonical question links and occurrence history;
13. corpus-grounded question patterns (not unsupported predictions);
14. learning objectives and flashcard coverage;
15. bibliography, claim-level source map, uncertainty, and open research questions.

Prefer primary research, original publications, official standards, and authoritative academic books. Use reviews/textbooks for synthesis and discovery, then trace important claims to primary sources when feasible. Distinguish explicit source claims from the Skill's synthesis. Never invent citations.

### 10. Validation and handoff

Recompute occurrence counts from the ledger. Verify:
- no source appearance was lost in deduplication;
- no same appearance was counted twice;
- every occurrence has one source and one canonical question;
- every question has source evidence;
- yearly histogram sums to occurrence_count;
- taxonomy and mappings are versioned and reviewable;
- stars match the locked formula;
- flashcards are atomic, answerable, evidence-backed, and non-redundant;
- dossier claims have traceable references or explicit uncertainty;
- rights and schema validation pass;
- pack size/checksum/format rules pass;
- no learner data or raw files enter content packages.

Handoff report must state scope, source coverage, raw extracted candidates, canonical questions, preserved occurrences, yearly distribution, duplicate dispositions, unresolved pairs, answer statuses, topic mapping coverage, raw topic counts, weighted scores/stars, flashcard/dossier counts, rights blockers, schema/pack validation, changed IDs/aliases, audit events, and approvals needed.

## Output contract

Use the root README and live schema. The conceptual outputs are:
- questions and occurrence history: questions.jsonl.gz;
- taxonomy and topic statistics: topics.jsonl.gz;
- flashcards: flashcards.jsonl.gz;
- dossiers: dossiers.jsonl.gz;
- manifest and checksums as defined by AEL.

Do not add unapproved Pack members. Use UTF-8 JSONL, stable IDs, deterministic ordering, canonicalization and compression rules in README. Do not commit PDFs, DOCX, OCR intermediates, source scans, or temporary research files.

## Execution modes

- research_only: inspect and report, no content mutation;
- candidate_build: create candidates in staging, no publication;
- repair: repair named records while preserving IDs and history;
- recompute: recompute derived counts, topic statistics, stars, and validations;
- audit_only: inspect and report without mutation.

Default to research_only if no mode is specified.

## Stop conditions

Stop the affected stage if source identity/year is unknown, extraction is materially incomplete, an occurrence has no traceable source, a proposed merge risks semantic loss, schema compatibility is unknown, answer evidence conflicts without adjudication, rights prohibit the intended use, or a change could touch learner records.

## Acceptance criteria

A batch is accepted only when every included source is registered; every appearance is preserved and located; deduplication does not reduce occurrence count; near duplicates are not merged without adjudication; counts are reproducible; topic mappings are versioned; stars match the locked formula; cards and dossiers are evidence-backed; rights and quality gates are explicit; schemas and pack integrity pass; and no learner data/raw source files enter the package.

## Bundled references

Load only when needed:
- references/RESEARCH_AND_STANDARDS.md
- references/DATA_CONTRACT.md
- references/DEDUP_AND_OCCURRENCES.md
- evals/evals.json
