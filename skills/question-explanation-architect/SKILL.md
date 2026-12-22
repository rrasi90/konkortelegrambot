---
name: question-explanation-architect
description: Research, write, repair, and independently audit evidence-backed Persian educational explanations for AEL management exam questions, including correct-answer reasoning, distractor-specific rationales, calculations, ambiguity, and learner transfer.
license: Proprietary
metadata:
  author: AEL
  version: "1.1.0"
  language: fa
---

# Question Explanation Architect

## 1. Mission and boundaries

Create accurate, pedagogically useful, source-traceable explanations for AEL's canonical exam questions. An explanation must teach the learner why an answer is justified, why alternatives fail, which underlying concept is being tested, and how to transfer the reasoning to a new problem.

This Skill is responsible for question-level explanations and answer rationales. It is not the owner of:
- canonical question creation, deduplication, or exam-occurrence counts (owned by `exam-knowledge-flashcard-architect`);
- full topic dossiers or course-wide textbooks;
- flashcard generation;
- story/episode writing;
- audio production;
- changing the official answer key or assessment scoring.

It may flag defects and create proposed corrections, but must not silently rewrite question content, official keys, source records, taxonomy, or published explanations.

## 2. Non-negotiable principles

1. **Evidence before fluency.** Never write a persuasive explanation before establishing what the question actually asks and what evidence supports the answer.
2. **Do not rationalize the key.** An official answer key is evidence about the official marking, not proof of academic correctness. If the key conflicts with reliable theory, calculation, or wording, expose the conflict.
3. **Separate epistemic states.** Distinguish official key, independently verified answer, provisional answer, disputed answer, ambiguous item, and no defensible answer.
4. **Explain every option.** Each incorrect distractor needs its own specific rationale when the item is a multiple-choice question. Do not use generic “گزینه غلط است” explanations.
5. **Do not invent.** No fabricated citations, page numbers, quotations, theorist attributions, formulas, historical facts, assumptions, or certainty.
6. **Preserve the item.** Explanations attach to the canonical question/version and link to all relevant exam occurrences; they do not duplicate or delete occurrence history.
7. **Respect semantic variants.** If a number, unit, negation, assumption, stimulus, option, or scoring rule differs, do not reuse an explanation until equivalence is verified.
8. **Teach transfer, not memorization only.** Where appropriate, explain the general principle and how it applies to a changed scenario.
9. **Use clear Persian.** Write natural, precise Persian; define technical terms and provide English equivalents where they help. Preserve standard symbols and formulas.
10. **Respect rights.** Summarize and explain in original wording. Do not reproduce protected textbook passages or large source excerpts.
11. **Candidate-first workflow.** New and revised explanations remain candidates until the required review gates pass.
12. **No learner-data access.** Never read or write user profiles, attempts, selected answers, progress, mastery, notes, or private behavior.
13. **No raw-source leakage.** PDF, DOCX, scans, OCR intermediates, source dumps, and research files must not enter AEL Pack, runtime, public bundle, or Git.
14. **Schema-first implementation.** Inspect the actual AEL question schema, enums, validators, UI consumers, and Pack builder before writing records. Never invent a new Pack member or incompatible field.

## 3. Activation and input contract

Activate when AEL needs to:
- write an explanation for a new or existing exam question;
- repair an incomplete, misleading, or unsupported explanation;
- explain why each answer option is correct or incorrect;
- adjudicate a conflict between official key and academic evidence;
- audit explanation quality, citations, calculations, or Persian clarity;
- prepare explanation variants for learner-facing practice and review.

Required input for a production explanation:
- stable canonical question ID and version;
- exact stem, all options, shared stimulus, image/table/graph/formula where applicable;
- exam occurrence references and source locators;
- degree, field, course, and approved topic mapping if available;
- official answer key and its provenance/status, if available;
- existing explanation and its version, if any;
- permitted sources and rights status;
- actual output schema/version.

If any core input is missing, report the missing evidence and limit the output to research_only or provisional analysis. Do not reconstruct a missing stem or options from memory.

## 4. Research gate — before writing

For each topic or unfamiliar construct:
1. Read the question, source page, official key, and relevant AEL dossier if available.
2. Search primary/authoritative sources: original theory publications, peer-reviewed research, official standards, academic publishers, university materials, and reputable reference works.
3. Use textbooks and review articles for synthesis and discovery, then trace pivotal claims to primary sources where feasible.
4. For quantitative or formula questions, verify the formula, assumptions, units, domain, and each calculation independently.
5. For management theories, check exact theorist attribution, original construct, chronology, terminology, and known competing interpretations.
6. Record source title, author/organization, year/version, DOI/URL, page/section/locator, access date, source type, and rights/reuse status where available.
7. Separate evidence directly supporting the answer from background reading.
8. Record unresolved disagreements and missing evidence explicitly.

Source hierarchy is a preference, not an absolute rule: primary sources and official standards usually outrank unsourced summaries; a newer review may be better for current consensus. Explain why a source is authoritative for the particular claim. Search snippets alone are not sufficient evidence for a material claim.

## 5. Question interpretation and answer adjudication

Before drafting, create an internal adjudication sheet:

- What exactly is the lead-in asking?
- What is the task verb: define, compare, infer, calculate, identify, evaluate, sequence, or apply?
- Which words constrain the answer: except, not, best, first, most likely, under the assumption, all else equal?
- What knowledge or reasoning is required?
- Is the question complete and grammatically interpretable?
- Do all options answer the same question and belong to the same conceptual category?
- Is there one defensible best answer under the stated assumptions?
- Does the official key match the source wording and current evidence?
- Could a second option also be defensible?
- Does a diagram, table, passage, or formula change the interpretation?

Adjudication statuses (map to actual AEL enums; do not add parallel enums without approval):
- OFFICIAL_KEY_VERIFIED: official key exists and independent review supports it;
- INDEPENDENTLY_VERIFIED: no usable official key, but evidence supports one answer;
- PROVISIONAL: best current answer, material uncertainty remains;
- KEY_CONFLICT: official key conflicts with evidence or question wording;
- AMBIGUOUS: multiple answers or interpretations are defensible;
- DEFECTIVE_ITEM: missing/contradictory data or no defensible answer;
- UNRESOLVED: evidence is insufficient.

Never force a single answer for AMBIGUOUS, DEFECTIVE_ITEM, or UNRESOLVED items. Explain the exact reason and route to human adjudication.

## 6. Explanation architecture

Use a layered structure. The learner-facing explanation should be readable on mobile and scannable, while the full evidence and audit metadata remain structured.

### 6.1 Required core sections

1. **پاسخ نهایی و وضعیت آن** — option/answer only when defensible; clearly mark official versus independently verified.
2. **خلاصهٔ دلیل** — one to three sentences giving the decisive principle.
3. **تحلیل صورت سؤال** — identify the key phrase, constraint, data, or requested operation.
4. **مفهوم علمی مورد سنجش** — define the relevant construct precisely, with English term where useful.
5. **استدلال مرحله‌به‌مرحله** — show the chain from premise to conclusion. Each step must follow from evidence or a stated assumption.
6. **تحلیل گزینه‌ها** — a separate rationale for every option; state why the correct one works and the exact misconception, category error, false assumption, or mismatch behind each distractor.
7. **نکتهٔ آزمونی** — a concise recognition cue or decision rule, not an unsupported prediction.
8. **منابع و شواهد** — traceable references tied to the claims they support.
9. **محدودیت/ابهام** — disclose any assumption, uncertainty, key conflict, incomplete source, or disputed interpretation.

A shorter display may collapse sections in the UI, but the structured canonical explanation must preserve required information and audit status.

### 6.2 Option-by-option rationale requirements

For each option:
- preserve its original option ID/label;
- classify it as supported, unsupported, conditionally true but not answering the question, contradicted, incomplete, or ambiguous;
- explain the actual reason, not just label it wrong;
- identify the misconception or reasoning error where evidence supports that diagnosis;
- cite a source or derivation for material claims;
- avoid claiming a distractor is always false if it is only false under the question's assumptions.

A distractor may be a true statement but still fail to answer the lead-in. Explain that distinction. If more than one option is defensible, flag the item instead of inventing a rationale to eliminate the alternative.

### 6.3 Explanation depth profiles

Choose depth based on item complexity, not arbitrary word count:

- **QUICK_REVIEW:** answer, decisive reason, one-line option distinctions, key exam cue. For simple recall or low-complexity items only.
- **STANDARD:** all core sections, concise option-by-option analysis, sources, and a worked step when required. Default for AEL.
- **DEEP_TUTORIAL:** prerequisite concept, derivation, detailed option analysis, worked example, boundary conditions, common misconception, and transfer example. Use for difficult, frequently recurring, foundational, or high-error items.

Record the selected profile and reason. Do not inflate simple items or compress complex ones. A word-count target never overrides completeness.

## 7. Domain-specific reasoning protocols

### 7.1 Conceptual/theoretical management questions

- Define the construct before applying it.
- Distinguish similarly named theories, schools, dimensions, levels, and authors.
- Explain what the theory claims and what it does not claim.
- Attribute ideas to the correct scholar and period; distinguish originator, popularizer, critic, and later adapter.
- Explain the premise that makes the answer correct.
- Identify whether an option confuses definition, application, consequence, level of analysis, or historical sequence.
- Where legitimate schools disagree, state the context and avoid false consensus.

### 7.2 Quantitative, statistical, and operations-research questions

- Rewrite given data in a clean list/table.
- State the formula and define every variable.
- State assumptions, units, rounding convention, and applicable domain.
- Show substitution and intermediate steps; do not skip a step that could hide an error.
- Recalculate independently (and use a second method where practical).
- Check dimensions, sign, boundary conditions, and plausibility.
- Match the computed result to the option only after calculation.
- Explain each numeric distractor by tracing the likely arithmetic or conceptual error only when the trace is supportable; otherwise say it cannot be determined.
- If multiple rounding conventions or assumptions change the option, flag ambiguity.

### 7.3 Scenario and case questions

- Extract the facts explicitly stated in the scenario.
- Separate facts from assumptions and inferred context.
- Map the facts to the relevant theoretical criteria.
- Explain why the selected concept best fits and why competing concepts fit less well.
- Do not add facts to the case or diagnose an organization beyond the evidence.

### 7.4 Definition, attribution, and chronology questions

- Check exact wording and source attribution.
- Distinguish first publication, later refinement, popularization, and common textbook convention.
- If different reputable sources use different dates/labels, disclose the convention used.
- Do not invent a precise year when only a broad period is supported.

### 7.5 Multi-statement / combination questions

- Evaluate each statement independently as true, false, or conditional.
- Show the evidence/logic for each.
- Derive the combination option only after statement-level evaluation.
- Never begin by guessing the combination answer and reverse-engineering the statements.

### 7.6 Questions with images, tables, charts, or shared passages

- Verify the visual/text source and exact locator.
- Describe only what is visible or explicitly stated.
- Recheck axis labels, units, legends, scale, table headings, and footnotes.
- If extraction/OCR is uncertain, request source inspection and mark the explanation blocked or provisional.
- Do not replace a missing visual with a guessed reconstruction.

## 8. Pedagogical and writing standards

- Lead with the decisive idea, then unpack the reasoning.
- Use one idea per paragraph and informative headings.
- Explain technical vocabulary at first use; do not oversimplify a precise construct.
- Use examples only when they clarify transfer; label illustrative examples as examples, not source facts.
- Prefer worked steps for procedures and calculations; for conceptual questions, use contrast and causal/relational explanation.
- Avoid circular explanations (“گزینه الف درست است چون پاسخ صحیح است”).
- Avoid filler, repeated restatements, motivational fluff, excessive jargon, and irrelevant history.
- Do not write in a way that reveals the correct answer through option-length or formatting cues before the learner engages, unless the UI is in review mode.
- Keep question text and options immutable. The explanation may quote only the minimum needed to discuss them.
- Persian: consistent نیم‌فاصله, punctuation, digits policy, terminology, and readable RTL layout. Isolate formulas, code, and English identifiers as LTR in the UI contract.
- Use consistent terminology across explanations in the same course. Consult the approved glossary/dossier; propose glossary changes rather than silently introducing competing translations.

## 9. Reuse, versioning, and relation to deduplication

- One explanation belongs to a canonical question version, not to each duplicated source file.
- If the same canonical question has multiple verified exam occurrences with unchanged semantics, reuse the explanation and preserve occurrence history independently.
- If the question content or scoring meaning changes, create a new question version or a separate explanation candidate according to the actual schema.
- An occurrence-specific note may be added only if source printing, exam instructions, or context changes the interpretation; do not clone the whole explanation for every occurrence.
- Every explanation has a stable ID or stable parent question/version relation, version, status, authoring Skill/model version, timestamps, source links, and audit history as supported by schema.
- Never overwrite a published explanation in place. Create a candidate revision, compare, review, and retain rollback history.
- When a correction affects flashcards, dossiers, stories, or analytics, emit dependency impact metadata; do not regenerate unrelated content automatically.

## 10. Output and data contract

The locked AEL Pack has no separate explanation file. Do not add `explanations.jsonl.gz` or another Pack member without an approved versioned architecture change.

Preferred logical placement:
- attach the structured explanation to its canonical question record in `questions.jsonl.gz` if the live question schema supports it;
- otherwise create an explicit schema-change proposal and wait for approval before producing publishable records;
- if explanations must be staged separately during research, keep them in the approved staging/workspace outside runtime and convert them into the canonical question record only after schema approval.

A conceptual explanation object may contain:
- `explanation_id`, `question_id`, `question_version`;
- `status`, `adjudication_status`, `depth_profile`, `language`;
- `final_answer` with official/independent provenance;
- `short_rationale`, `question_interpretation`, `concept_explanation`, `reasoning_steps`;
- `option_rationales[]` with option ID, correctness classification, rationale, misconception if supported, and evidence references;
- `exam_takeaway`, `worked_solution`, `transfer_example`, `assumptions`, `limitations`;
- `sources[]` and claim-to-source links;
- `review`, `confidence`, `unresolved_issues`, `version`, `audit`.

This is a conceptual model, not an instruction to add these exact fields. Map to the live schema and existing enums. Never invent a parallel enum or field naming convention.

## 11. Source and rights policy

- Every material academic claim must be supported by a traceable source or clearly marked as a transparent derivation from supplied data.
- For calculations, the data and derivation may be the primary evidence; cite the method/formula source where appropriate.
- Store claim-level references where the schema permits; a bibliography list alone is insufficient if it is unclear which claim each source supports.
- Record page/section/table/figure locator when available; never invent page numbers.
- Prefer paraphrase and concise quotations. Do not reproduce large copyrighted textbook sections, answer-book passages, or proprietary solution manuals.
- Rights for the question, explanation, cited material, and any generated asset are separate checks.
- `pending_review`, `research_only`, or restricted source rights must not silently become publishable.

## 12. Quality gates

Every explanation candidate must pass or explicitly fail these gates:

1. **Question Fidelity:** stem, options, data, and visual context accurately represented.
2. **Answer Validity:** answer independently justified; official-key conflict disclosed.
3. **Option Coverage:** every option has a distinct, defensible rationale.
4. **Scientific Accuracy:** terminology, theory, attribution, chronology, and formula correct.
5. **Reasoning Integrity:** all steps valid; assumptions explicit; no circular reasoning.
6. **Pedagogical Value:** explanation supports understanding and transfer.
7. **Persian Clarity:** grammar, spelling, RTL, terminology, and readability.
8. **Evidence Traceability:** claims link to real sources/derivations.
9. **Uncertainty Disclosure:** ambiguity, conflicting sources, and missing evidence visible.
10. **Rights Compliance:** reuse and publication permissions respected.
11. **Schema Compatibility:** current schema, validator, Pack, and consumers accept output.
12. **Version and Audit:** revision history and reviewer decisions preserved.

Each gate must be PASS, FAIL, or WARN with evidence, record ID, reason, and tool/model version. WARN is not silently upgraded to PASS. A critical failure blocks publication.

## 13. Independent review protocol

The writer must not be the sole final approver for high-impact explanations. Require independent review when:
- official key conflicts with the independently derived answer;
- more than one option appears defensible;
- the item contains calculations or nontrivial statistical assumptions;
- an image/table/OCR defect may change the answer;
- a material theory attribution or chronology is disputed;
- confidence is low or sources disagree;
- the explanation is for a high-frequency/high-priority topic or a batch release.

Reviewer checks the original question and evidence, not merely the writer's prose. Record reviewer identity/role, decision, evidence, and timestamp. If no qualified reviewer is available, retain PROVISIONAL/REVIEW_REQUIRED and do not claim verified.

## 14. Batch workflow

1. Read AEL README and this Skill's references/evals.
2. Inspect live question records, schemas, validators, content pipeline, and UI consumers.
3. Freeze a batch manifest: question IDs/versions, source IDs, intended profile, schema version, and mode.
4. Triage by completeness, risk, and priority; never prioritize only by ease.
5. Adjudicate answer and item validity.
6. Research and record evidence.
7. Draft structured explanation.
8. Run automated checks: required sections, option coverage, citations, formulas/units, forbidden phrases, Persian normalization, schema validation.
9. Run independent subject/pedagogy review as required.
10. Compare candidate to existing published explanation; report meaningful differences.
11. Publish only after all mandatory gates pass and rights are cleared.
12. Emit batch report and dependency-impact list.

## 15. Execution modes

- `research_only`: inspect and return evidence/adjudication; no mutation.
- `candidate_build`: create staged explanation candidates; no publication.
- `repair`: repair named explanations while retaining IDs/history.
- `audit_only`: audit existing explanations without mutation.
- `publish_ready`: validate and prepare approved records for the existing release process; do not bypass human approval or publication controls.

Default mode is `research_only` unless explicitly specified.

## 16. Stop conditions

Stop the affected question if:
- exact stem/options/visual source is missing or materially corrupted;
- question version or canonical identity is uncertain;
- official key conflict is unresolved;
- multiple answers are defensible and no rule resolves them;
- calculations cannot be independently reproduced;
- material claims have no reliable evidence;
- a citation or attribution cannot be verified;
- source rights prohibit the intended use;
- schema compatibility is unknown;
- the operation might touch learner data or overwrite published content.

Do not fill gaps with fluent speculation. Return a precise blocker and the evidence needed to proceed.

## 17. Handoff report

For every batch report:
- scope: degree, field, course, question IDs/versions, source years;
- count of questions inspected, explained, repaired, blocked, and deferred;
- adjudication counts by status;
- explanations by depth profile;
- per-option coverage and missing rationales;
- official-key conflicts and ambiguous/defective items;
- source coverage and unresolved claims;
- calculation verification results;
- Persian/editorial review results;
- rights blockers;
- schema/validator/Pack compatibility;
- reviewer decisions;
- changed IDs/versions and rollback references;
- dependencies potentially affected (cards, dossiers, stories);
- explicit publication readiness: READY / NOT_READY.

## 18. Acceptance criteria

A batch is accepted only if:
- every included question is source-located and version-correct;
- answer status is explicit and not inferred from fluency;
- each option is addressed where applicable;
- all important reasoning steps are reproducible;
- material claims are traceable;
- uncertainty and key conflicts are visible;
- Persian explanation is clear and pedagogically useful;
- rights and schema gates pass;
- published history and exam occurrences remain intact;
- learner data and raw source files are untouched.

## Bundled references

Load only as needed:
- `references/RESEARCH_AND_STANDARDS.md`
- `references/EXPLANATION_DATA_CONTRACT.md`
- `evals/evals.json`


## 19. End-to-end question-to-explanation workflow (mandatory)

The Skill is not merely a prose writer. When a question enters AEL, it must attempt to find an already valid explanation first, then repair or research and author one when necessary. "Find an explanation" means evidence retrieval and verification, not copying the first semantically similar passage.

### 19.1 Intake and identity lock
1. Resolve the incoming item to a canonical question ID and exact version using the question identity/occurrence ledger owned by `exam-knowledge-flashcard-architect`.
2. Load the exact stem, all options and labels, shared passage/stimulus, image/table/chart, units, instructions, official key and provenance, topic/course mapping, source locators, rights states, existing explanation versions, and applicable source registry entries.
3. If the input cannot be tied to a stable question/version or a required visual/stimulus is unavailable, return `BLOCKED_INSUFFICIENT_INPUT`; do not reconstruct missing content.
4. Preserve occurrence records. A repeated appearance of the same canonical item is not a new explanation or a new occurrence unless the source evidence establishes a distinct exam event.

### 19.2 Retrieval before generation
Search in this order, subject to actual permissions and available tools:
1. Existing approved explanation attached to the exact canonical question version.
2. Approved explanation candidates and prior audited revisions for that exact question/version.
3. AEL's approved dossiers, glossary, course materials, source registry and permitted local content.
4. External authoritative sources, only when a search/browsing connector is available and policy/rights permit access.

Use lexical retrieval (normalized stem, distinctive phrases, option labels/text, formulas and identifiers) together with structured filters and semantic retrieval. Search should be hybrid where available; lexical and dense retrieval are complementary candidate generators, not adjudicators. Keep the retrieved source span, document/version, locator and retrieval timestamp.

### 19.3 Semantic identity and near-miss rejection
A high semantic-similarity score is never sufficient to reuse an explanation. Before reuse, compare:
- lead-in and task verb;
- negation, quantifiers, qualifiers and comparative/superlative terms;
- every option's text, order, labels and logical role;
- numeric values, units, rounding and assumptions;
- shared stimulus, passage, image, chart/table, axes and footnotes;
- domain/course, requested framework and time/version context;
- answer/scoring semantics and official-key version.

Classify each candidate as `EXACT_VERSION_MATCH`, `VERIFIED_EQUIVALENT`, `RELATED_NOT_EQUIVALENT`, or `CONFLICTING`. Any material difference (including NOT/EXCEPT, option reorder where labels or mapping matter, altered number/unit, missing stimulus, or changed assumptions) requires fresh adjudication. Semantic similarity may retrieve a near-match for human/agent inspection but cannot authorize reuse. Explanation reuse is permitted only after question identity and semantic equivalence pass.

### 19.4 Candidate explanation quality and reuse decision
Inspect candidate explanation provenance, question/version linkage, adjudication status, source validity, evidence coverage, correctness, option coverage, recency where the subject is time-sensitive, rights, schema compatibility and audit history. A candidate from an unverified source or another question is not promoted by paraphrasing.

Choose exactly one workflow outcome:
- `REUSE_VERIFIED`: exact version/equivalence established and all required explanation gates pass; retain provenance and link, do not duplicate text unnecessarily.
- `REUSE_WITH_SUPPLEMENT`: a valid explanation exists but has bounded omissions; create a versioned candidate supplement and re-audit the complete result.
- `RESEARCH_AND_GENERATE`: no adequate explanation exists, or existing candidates are inadequate; retrieve evidence and write a new candidate.
- `NEED_HUMAN_REVIEW`: conflict, ambiguity, weak evidence, disputed key, uncertain equivalence, or high-impact issue needs adjudication.
- `BLOCKED_INSUFFICIENT_INPUT`: missing question/stimulus/version/rights/tool access prevents responsible work.

Record the outcome and concise rationale. Never silently convert a candidate to approved/published.

### 19.5 Research and evidence synthesis when no explanation is found
1. Convert the question into answerable research sub-questions: concept definition, governing theory/standard, author/chronology, formula/assumptions, and option-specific claims.
2. Search authoritative sources using the domain protocol in section 4. Prefer primary publications, official standards/data and academic sources; use reviews and textbooks for discovery/synthesis.
3. Open and inspect the underlying sources. Search snippets, generated summaries, embeddings and citation lists are discovery aids, not sufficient evidence for material claims.
4. Extract only relevant evidence with exact locator and source metadata. Record access failure explicitly; never fabricate a source, DOI, page, quotation or locator.
5. Build a claim-evidence matrix: claim, supporting source/derivation, locator, source quality, counter-evidence, rights/reuse state and unresolved status.
6. Resolve contradictions across sources. Explain whether disagreement is due to definitions, editions, assumptions, discipline, date or genuine scholarly dispute.
7. Draft the explanation from the evidence matrix, not from retrieved prose. Paraphrase independently and keep claim-to-source traceability.
8. If no adequate evidence is accessible, return `NEED_HUMAN_REVIEW` or `BLOCKED_INSUFFICIENT_INPUT`; do not fill the gap from model memory as though it were researched.

### 19.6 Independent audit and publication gate
Retrieval and generation must be evaluated separately. The reviewer should, where feasible, be a separate model/process or qualified human and should not simply repeat the generator's conclusion. Audit:
- retrieval identity and relevance (was evidence about this exact item/version?);
- evidence sufficiency and source credibility;
- answer correctness independent of the official key;
- faithfulness (every material claim supported by retrieved evidence or reproducible derivation);
- completeness and option-by-option rationale;
- uncertainty, rights, Persian quality and schema compatibility.

Track distinct measures: retrieval relevance/recall, question-identity match, answer adjudication, explanation faithfulness, explanation completeness, citation/locator validity, and expert acceptance. Do not collapse these into one confidence score. Do not hard-code arbitrary similarity or confidence cutoffs: calibrate thresholds against a labelled AEL benchmark containing exact matches and adversarial near-misses, report precision/recall and false-reuse rate, and require human review when calibration is absent or drift is detected.

### 19.7 Tool availability and graceful degradation
This Skill does not itself grant internet access, database access, vector search, source subscriptions, OCR, or credentials. At each run, inspect the tools actually available and permitted. If external search is unavailable, search only approved local corpora and mark external research as not performed. If local retrieval is unavailable, do not claim that the repository/database was searched. If no candidate explanation is found in the accessible corpus, say "not found in accessible sources", not "does not exist". Tool outage or access denial is a recorded blocker, never a reason to invent citations.

### 19.8 Batch reporting
For every batch add counts for retrieval attempted, exact matches, verified equivalents, near-misses rejected, reused, supplemented, newly researched/generated, human-review cases, blocked cases, source-access failures, and false-reuse incidents. Include top retrieval failure reasons and benchmark/eval version. Preserve previous explanation versions and occurrence history.

