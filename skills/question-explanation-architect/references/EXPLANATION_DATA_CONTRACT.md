# Explanation Data Contract — Conceptual Only

This document defines logical information needed by the explanation workflow. It is not permission to introduce a new AEL schema, enum, Pack member, or runtime field.

## 1. Placement in AEL

The locked AEL Pack currently contains:
- `questions.jsonl.gz`
- `topics.jsonl.gz`
- `flashcards.jsonl.gz`
- `dossiers.jsonl.gz`
- `stories.jsonl.gz`
- `manifest.json`
- `checksums.sha256`

There is no separate explanations member. Therefore:
1. Prefer a nested explanation object on the canonical question record if the live question schema and consumers support it.
2. If unsupported, propose a versioned schema extension and update validators, import/export, UI, migration, and tests.
3. Do not add `explanations.jsonl.gz` or store an unvalidated new field in production.
4. A research/candidate artifact may remain in the approved staging area, outside runtime and published Pack, until schema approval.

## 2. Conceptual explanation object

Illustrative only; exact field names, nullability, enums, and nesting must be mapped to actual AEL schemas.

```json
{
  "explanation_id": "exp_q_phd_management_1401_main_0042_v1",
  "question_id": "q_phd_management_1401_main_0042",
  "question_version": 1,
  "status": "candidate",
  "adjudication_status": "independently_verified",
  "depth_profile": "standard",
  "language": "fa",
  "final_answer": {
    "option_id": "B",
    "basis": "independent_verification",
    "official_key_status": "matched"
  },
  "short_rationale": "…",
  "question_interpretation": "…",
  "concept_explanation": "…",
  "reasoning_steps": [
    {"step": 1, "claim": "…", "evidence_refs": ["src_example_1"]}
  ],
  "option_rationales": [
    {
      "option_id": "A",
      "classification": "contradicted",
      "rationale": "…",
      "misconception": "…",
      "evidence_refs": ["src_example_2"]
    }
  ],
  "exam_takeaway": "…",
  "assumptions": [],
  "limitations": [],
  "sources": [],
  "review": {"status": "pending", "reviewer_role": null},
  "version": 1
}
```

This is a shape illustration, not a production-ready schema. The example identifiers and text are placeholders.

## 3. Required logical information

- Stable link to canonical question and exact question version.
- Adjudication status and source of final answer.
- Depth profile and language.
- Short rationale and interpretation of the lead-in.
- Concept explanation and ordered reasoning steps.
- One rationale per option for MCQs.
- Explicit assumptions, limits, uncertainty, and unresolved issues.
- Claim-level evidence/source references where supported.
- Review state, version, authoring provenance, and audit trail.

## 4. Answer provenance

Do not collapse these concepts:
- official answer key as printed/published;
- independent subject-matter adjudication;
- current learner-facing accepted answer;
- disputed or provisional interpretation.

If the official key is wrong or disputed, preserve the official key as source evidence and store the adjudication separately. Never silently mutate the official answer key.

## 5. Relationship to question occurrences

The canonical question owns the reusable explanation when the item semantics are identical. Its exam-occurrence ledger remains separately preserved. One question repeated across several exam years does not require duplicate explanation bodies. If a specific occurrence has a materially different instruction, context, or scoring condition, record an occurrence-specific exception using supported schema or keep it unresolved for migration design.

## 6. Versioning and dependencies

- Explanation revisions are append-only candidates until approved.
- Preserve published versions and audit history.
- Store question version and explanation version separately.
- A question change invalidates or triggers review of its explanation.
- Explanation changes may affect linked cards, dossiers, stories, and learner-facing displays; emit an impact report but do not automatically regenerate all dependents.
- A schema change must be versioned and backward compatibility tested.

## 7. Invariants

- Every explanation links to one canonical question version.
- Every final answer has an explicit provenance/status.
- Every MCQ option has one rationale or an explicit unresolved marker.
- No explanation can turn an ambiguous item into a falsely certain answer.
- Every material claim has evidence or explicit uncertainty.
- Published content is never overwritten without a new version and rollback.
- No learner-private data is stored in explanation content.
- No raw source files or OCR intermediates are included in Pack/runtime/Git.
