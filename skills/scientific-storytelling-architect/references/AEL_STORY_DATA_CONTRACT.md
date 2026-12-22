# AEL Story Data Contract — Conceptual Only

This document defines logical information required for traceable educational storytelling. It is not a production schema and does not authorize new fields, enums, tables, endpoints or Pack members.

## 1. Existing architectural constraints

AEL documentation lists stories.jsonl.gz as an existing Pack member. The live Story schema and consuming code must be inspected before mapping any conceptual object. Do not infer a schema from this document.

- No separate episodes.jsonl.gz, scripts.jsonl.gz, story_bible.jsonl.gz or other Pack member may be introduced without architecture approval.
- Prefer mapping supported story/episode data into the existing schema.
- If the schema cannot preserve provenance, objective coverage, rights or versions, propose a versioned migration and update validators, import/export, UI and tests as a separate approved change.
- Candidate scripts and source material stay outside runtime until all gates pass.
- No raw PDF/DOCX, OCR intermediates, copyrighted source extracts, audio binaries, secrets or learner-private data in Git/Pack/runtime.

## 2. Conceptual entities

These are conceptual entities; they may map to nested objects, separate staging records or existing references only after schema inspection.

### 2.1 Story / series
- stable story identity and version;
- title, premise, course/degree/track scope;
- audience and prior-knowledge assumptions;
- genre/reality contract;
- Story Bible reference/version;
- academic source and objective manifest versions;
- continuity ledger reference/version;
- rights status and review status;
- provenance and audit trail.

### 2.2 Episode
- stable episode identity and version;
- parent story/series;
- title, synopsis, learning objectives;
- prerequisite concepts and concept IDs;
- narrative form and central question;
- scene/beat structure;
- explicit teaching segments;
- retrieval and transfer prompts;
- linked approved question/card/explanation IDs;
- claim/source ledger references;
- reference-text version/hash;
- TTS-text derivative version/hash;
- estimated runtime method and actual audio dependency;
- rights, reviewers, gate results and publication status.

### 2.3 Scene
- scene order and purpose;
- characters and setting;
- narrative objective and instructional objective;
- concepts and claims introduced;
- evidence/source references;
- misconception to surface/correct;
- learner prompt and debrief;
- continuity dependencies.

### 2.4 Claim ledger
- claim ID and text;
- classification: verified fact, attributed interpretation, fictional scenario, composite case, analogy or disputed/open;
- source ID/version and exact locator;
- evidence quality and counter-evidence;
- rights/reuse status;
- reviewer and decision.

## 3. Traceability graph

Syllabus / Course Scope
  └── Learning Objective
       ├── Approved Concept / Dossier
       │    └── Claim + Source Locator
       ├── Episode
       │    └── Scene
       │         ├── Explicit Teaching
       │         ├── Retrieval Prompt
       │         └── Transfer Task
       └── Approved Question / Flashcard / Explanation

Episode reference_text
  └── TTS derivative
       └── Audio asset (owned by audio producer)

Every link must resolve to a real, versioned project record. Never fabricate IDs to fill an incomplete mapping.

## 4. Content statuses

Suggested report vocabulary only, unless live schema already defines equivalent values:
- DRAFT
- IN_REVIEW
- APPROVED_CANDIDATE
- PUBLISHED
- BLOCKED_SCIENCE
- BLOCKED_RIGHTS
- BLOCKED_SCHEMA
- NEEDS_SME_REVIEW
- REJECTED

Scientific approval, editorial approval, rights clearance, audio QC and publication status are separate decisions. Do not collapse them into one generic approved flag.

## 5. Rights model

Record rights separately for academic source access and quotation; adaptation/derivative use; story/script output; third-party characters, brands, images, music and sound effects; model-generated voice and voice-cloning consent; commercial distribution and geographic restrictions.

A source may be readable for research but not reusable in a public or commercial episode. Paraphrasing does not automatically clear derivative-work rights. Unknown rights block publication.

## 6. Versioning and invalidation

- Approved/published content is append-only; revisions create new versions.
- Record exact source dossier, syllabus and objective versions used.
- Changes to academic facts invalidate affected claims, scenes, scripts and assessments for review.
- Changes to reference text invalidate or require revalidation of its TTS derivative and audio.
- A dialogue-only edit still requires continuity and meaning checks.
- Preserve old versions and rollback pointers.
- Never delete question occurrence history or learner history when changing story content.

## 7. Privacy and learner data

Shared story assets must not contain user IDs, names, contact details or private notes; answers, scores, study history, progress or behavioral analytics; individual learner profiles or inferred personal traits.

Personalization must be computed by the authorized learning system at runtime, not baked into shared content. The story-production workflow must not write to learner tables.

## 8. Minimum validation rules

A candidate cannot be ready unless:
- all IDs resolve against actual schema and registry;
- objective and concept links exist and are version-correct;
- all material claims have evidence or explicit non-factual classification;
- every required objective has explicit coverage or justified N/A;
- no invented citation, quote, attribution or historical fact exists;
- source and asset rights permit intended use;
- reference and TTS texts preserve semantic content;
- assessment links point to approved assets and do not expose protected keys;
- continuity and Persian review pass;
- no user-private data or raw source files are present;
- Pack and runtime compatibility is verified against actual validators.

## 9. Migration proposal requirements

If existing Story schema cannot express a required concept, produce a separate proposal with current schema and consumer evidence; gap and user-facing impact; proposed versioned fields/enums with examples; backwards-compatibility and migration plan; validator/import/export/UI changes; data backfill and rollback plan; tests proving learner data and question occurrence history are untouched.

Do not implement a migration from this Skill's authority alone.
