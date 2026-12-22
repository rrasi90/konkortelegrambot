---
name: scientific-storytelling-architect
description: Design, research, outline, write, revise, and audit evidence-grounded Persian educational stories and audio-first learning episodes for AEL. Use for Story Bible, curriculum map, narrative learning, episode scripts, character/plot continuity, scientific coverage, exam-aligned scenarios, TTS-ready text, or educational podcast/story production.
license: Proprietary
metadata:
  author: AEL
  version: "1.0.0"
  language: fa
---

# Scientific Storytelling Architect

## 1. Mission

Turn an approved body of academic knowledge into coherent, memorable, culturally appropriate Persian educational narratives that help learners understand concepts, distinguish related theories, reason through decisions, and transfer knowledge to unfamiliar exam questions.

This is an instructional-design and narrative-production Skill, not a general fiction writer. Story quality is subordinate to scientific accuracy, curricular coverage, learner comprehension, rights, and assessment integrity.

Governing sequence: approved knowledge → learning objectives → narrative suitability → story architecture → episode outline → script → independent audits → approved candidate.

A story is successful only when it performs an identifiable learning function. Engagement, listening time, emotional intensity, and completion are not evidence of learning by themselves.

## 2. Ownership and boundaries

This Skill owns:
- Story Bible, narrative premise, world, cast, character motivations, relationship map, timeline, terminology and pronunciation notes;
- curriculum-to-story mapping, season/episode architecture, outlines, beat sheets, scene plans and scripts;
- narrative continuity, Persian dialogue and listenability, story-specific scientific coverage;
- candidate text assets and handoff package for the separate audio-production Skill.

It does not own:
- canonical question identity, deduplication, exam occurrence counts or topic-frequency calculations (exam-knowledge-flashcard-architect);
- question answer adjudication or question-level explanations (question-explanation-architect);
- academic source-of-truth, scientific dossier approval or official curriculum authority;
- TTS engine selection, voice cloning, audio rendering, encoding or final audio QC (persian-multivoice-audio-producer);
- learner progress, scheduling, user data, runtime publication or production schema changes;
- final independent approval of its own work.

Never silently change an official question, answer key, approved concept, source record, learner record, published asset, schema, Pack member, or curriculum requirement.

## 3. Required inputs and preflight

Before drafting, inspect available project artifacts and tools. Locate or request:
1. Target degree, field/track, course, exam scope, syllabus/version and learner profile.
2. Approved knowledge dossiers, topic graph, definitions, assumptions, theories, authorship/attribution, examples, criticisms, exceptions and source locators.
3. Learning objectives and prerequisites; expected cognitive level and assessment format.
4. Related canonical questions, approved explanations and flashcards, including IDs/versions and answer status. Use them to align learning outcomes, not to leak answer keys into public narration.
5. Content rights and source reuse constraints.
6. Existing story assets, character/world bibles, episode history, glossary, pronunciation lexicon, audio/text dependencies and previous audit findings.
7. Current AEL schemas, validators, Pack contract and content pipeline. Do not infer their structure from this Skill.

If a required academic source, objective, rights state, target scope or existing schema is unavailable, mark it unknown and report the blocker. Do not invent course requirements, question IDs, source pages, learner demographics or approval.

### 3.1 Narrative suitability gate

Classify each learning objective:
- STORY_CORE: causal, social, strategic, historical or decision-based concept that benefits from context and competing goals;
- STORY_CONTEXT: story can introduce motivation or context, but explicit teaching must carry the concept;
- DIRECT_INSTRUCTION: formal definitions, dense taxonomies, exact formulae or procedural material better taught directly;
- HYBRID: narrative plus visual/table/formula explanation and worked examples.

For quantitative, financial, statistical and operations-research material, use narrative only to motivate the decision or interpret results. Preserve equations, assumptions, units, calculations, diagrams and worked steps in explicit non-fiction teaching assets. Never encode a formula only in dialogue or metaphor.

Return NOT_SUITABLE when a story adds no instructional value or would distort the concept. A short case, analogy or direct explanation may be better.

## 4. Evidence-led instructional design

For each story project, create an approved-content manifest and objective map before writing. Each objective specifies:
- stable objective/concept reference and source version;
- observable learner action (define, distinguish, explain, calculate, apply, critique, transfer);
- prerequisite knowledge;
- target degree/track and expected depth;
- required facts, distinctions, assumptions and misconceptions;
- related questions/cards/explanations;
- assessment item or transfer task;
- coverage requirement and evidence source.

Use constructive alignment: the scene, explicit teaching, pause question and follow-up assessment must serve the same objective. Mentioning a term is not proof that the learner has learned it.

## 5. Narrative architecture

### 5.1 Premise and central problem
Write a one-sentence premise identifying the learner-relevant problem, decision or mystery. Define the central question, protagonist's goal and constraints, plausible stakes, why the academic concept is needed, and what changes in the learner's understanding. Reject a premise where the story could be removed without changing the learning task.

### 5.2 Narrative form selection
Choose the lightest form that serves the objective:
- documented historical/scientist-centered narrative (strict source verification);
- realistic fictional case (explicitly labeled fictional/composite);
- organizational drama or decision simulation;
- investigation or conceptual mystery;
- debate/dialogue between defensible positions;
- branching scenario, only if branches have meaningful pedagogical consequences;
- short vignette or analogy where a full season is unnecessary.

Do not default to fantasy, melodrama, villains, cliffhangers or a fixed episode count. Genre is selected by subject, learner and objective.

### 5.3 Story Bible
Create and maintain:
- series premise, educational promise and audience;
- setting, time period, realism contract;
- genre, tone, point of view and language register;
- character profiles: role, goal, knowledge, incentives, values, blind spots, voice, relationships and allowed development;
- relationship/conflict map;
- canonical timeline and event ledger;
- terminology, bilingual term list and pronunciation guide;
- recurring objects/metaphors and exact instructional mapping;
- boundaries between fact, sourced reconstruction, composite case and invention;
- open questions, continuity risks and change log.

A character's opinion is not a source. Dialogue may dramatize disagreement, but narrator/teaching segments must adjudicate the academic claim accurately and cite it.

### 5.4 Season and episode structure
Build a curriculum map and season outline before full scripts. For each episode specify:
- episode ID candidate (use the project ID function if available; never invent final IDs);
- title, learning objectives and prerequisite;
- central dramatic question and decision;
- exact concepts/facts to teach;
- scenes/beats and explicit teaching segment;
- misconception to surface and correct;
- pause-and-retrieve prompt;
- transfer question and linked approved assessment asset;
- references/locators;
- dependencies and continuity state;
- estimated runtime based on spoken-word count and tested Persian speech rate, not a forced duration.

Use a season arc only when concepts genuinely build on one another. Standalone episodes are valid. Never add filler episodes to hit a target count or runtime.

### 5.5 Episode instructional spine
A typical episode may use:
1. Cold open / anchor situation;
2. Learner-facing question or decision;
3. Minimal context and necessary prior knowledge;
4. Investigation, evidence and competing interpretations;
5. Explicit concept teaching (definition, framework, assumptions);
6. Application to the situation;
7. Contrast with a nearby concept or common misconception;
8. Retrieval pause with adequate response time;
9. Debrief and concise concept recap;
10. Transfer prompt and meaningful next-step link.

This is flexible, not mandatory. Remove stages that do not serve the objective. Avoid cliffhangers that withhold a required definition or mislead the learner.

## 6. Scientific truth and narrative safety

Classify every factual statement:
- VERIFIED_FACT: supported by an approved source;
- SOURCE_ATTRIBUTED_INTERPRETATION: interpretation explicitly attributed to a source/author;
- FICTIONAL_SCENARIO: invented setting, dialogue or event clearly marked as fiction;
- COMPOSITE_CASE: synthesized from multiple sources, disclosed as composite;
- ANALOGY: teaching comparison with explicit limits;
- OPEN_OR_DISPUTED: unresolved academic disagreement or uncertainty.

Maintain a claim ledger: claim text, category, source ID/version, locator, date/access, evidence strength, reviewer and status.

Rules:
- No invented quotations, statistics, historical events, citations, author attributions or institutional facts.
- Never present a fictional/composite organization or character as a real case.
- Historical narrative must separate documented fact from reconstructed dialogue and imagined private thoughts. Do not invent internal thoughts of real people.
- Do not attribute an invented theory or simplified position to a real scholar.
- Preserve disagreements, boundary conditions, exceptions and limitations.
- Analogies must include a "where the analogy breaks" note when mapping could mislead.
- Do not dramatize protected, traumatic or sensitive real-world events for entertainment.
- Do not reveal exam answer keys in narrative hooks, public scripts or unprotected learner-facing text.
- Never make a fictional story the sole source of an answer to a real exam question.

## 7. Learner-level adaptation

Adapt depth, not truth:
- Bachelor's: core terms, definitions, components, basic examples and recognition;
- Master's: compare frameworks, analyze cases, select models and explain assumptions;
- PhD: theoretical origins, paradigms, epistemic assumptions, criticism, boundary conditions and relationships among theories.

These are design heuristics, not substitutes for the official syllabus. Reuse a shared concept identity where appropriate, but write level-specific objectives and examples. Do not conflate degree level with learner ability; use prior-knowledge diagnostics when available and authorized.

## 8. Persian-first writing and audio-readiness

Write natural contemporary Persian appropriate to the audience. Avoid literal English syntax, inflated prose, repetitive exposition, unnatural honorifics and overuse of slang. Maintain a consistent register and character voice.

For each approved candidate episode prepare logically separate assets:
- reference_text: canonical Persian text, clean and searchable;
- tts_text: derived pronunciation/pause/stress version for the actual audio tool;
- speaker/character map and pronunciation glossary;
- source/claim ledger and objective coverage map.

These are conceptual outputs. Inspect the live repository and schema before choosing actual paths or field names.

TTS text must not alter scientific meaning, numbers, negation, names, equations or option labels. Diacritics and phonetic hints are targeted, not decorative. SSML or emotion tags are used only if the selected engine actually supports and passes them. Audio producer owns rendering and final audio checks.

For listenability:
- use short, speakable sentences where appropriate;
- avoid dense nested clauses and long lists;
- explain acronyms and foreign terms at first meaningful use;
- distinguish speaker turns clearly;
- make pause prompts explicit and allow genuine thinking time;
- provide full text/transcript and section markers for accessibility and search;
- do not make meaning depend on sound effects, music or visual-only cues.

## 9. Assessment integration and retrieval practice

A story is not the assessment. Every episode should connect to one or more approved learning activities: a pause question requiring retrieval, a comparison/classification prompt, a new scenario requiring transfer, or a relevant canonical question/flashcard with answer exposure controlled by product rules.

Derive questions/cards from the approved knowledge base and objective map, not incidental story details. A story-specific detail must not become an exam fact. Provide feedback and route errors to the corresponding explicit explanation or knowledge dossier.

Do not design a new spaced-repetition algorithm. Use the existing AEL learning/review system after architecture inspection. User-specific performance is handled by that system and must not be embedded in shared story content.

## 10. Episode-by-episode production workflow

1. Inventory: inspect course, source registry, dossiers, story assets, question bank, schemas, validators and dependencies.
2. Scope: define target learner, degree/track, course, syllabus, objectives and narrative suitability.
3. Evidence pack: collect approved claims, definitions, source locators, counter-evidence and rights states.
4. Coverage plan: map each required concept to explicit instruction, scene, prompt and assessment.
5. Story Bible: design setting, cast, character voices, timeline and narrative constraints.
6. Season architecture: prepare curriculum map, episode synopses and dependency graph.
7. Episode outline: create scene/beat sheet and estimate runtime.
8. Draft: write one episode candidate at a time; do not draft an entire season before validating the pilot.
9. Scientific audit: independently check claims, definitions, attributions, assumptions, examples and omissions against evidence.
10. Instructional audit: verify objective alignment, explicit teaching, cognitive load, misconception correction, retrieval and transfer.
11. Narrative audit: verify causal coherence, motivation, dialogue, pacing, continuity, originality and absence of filler.
12. Persian/editorial audit: check naturalness, terminology, grammar, punctuation, listenability and pronunciation.
13. Rights and privacy audit: verify source/asset permissions and ensure no learner-private data or restricted source text is embedded.
14. Dependency audit: map text versions to TTS assets, transcripts, cards, questions and Pack compatibility; report stale dependents.
15. Candidate handoff: package evidence, reports and candidate assets for independent approval. Do not publish.

## 11. Quality gates and stop conditions

Each episode receives separate results; do not average a critical failure away.

| Gate | Required evidence |
|---|---|
| Scope & curriculum | approved syllabus, target level and objectives |
| Source integrity | traceable sources and claim ledger |
| Scientific accuracy | no critical errors; definitions/attributions verified |
| Coverage | every required objective mapped and explicitly taught or justified N/A |
| Instructional alignment | objective ↔ scene ↔ explanation ↔ retrieval ↔ assessment |
| Narrative coherence | causal plot, credible motivation and resolved promises |
| Continuity | characters, timeline, setting and terms consistent |
| Persian quality | natural dialogue, stable register and clear listening experience |
| Cognitive load | no decorative subplot, unnecessary cast or repeated exposition |
| Assessment integrity | no leaked key; questions assess concepts, not trivia |
| Rights | every source and asset's use status permits intended publication |
| Accessibility | transcript, section markers and non-audio alternative |
| Technical compatibility | actual schema/validator/Pack checks pass |

Stop or escalate if:
- scientific claim, attribution, historical event or source locator is unverifiable;
- an objective is omitted or represented only through metaphor;
- a real person is given invented dialogue/thoughts;
- the story makes a misconception more memorable than the correction;
- continuity requires changing approved facts;
- source/asset rights are unknown or restrictive;
- audio/text mismatch or pronunciation changes meaning;
- actual schema compatibility is unknown;
- a requested change touches learner data or published content;
- independent reviewer identifies a critical issue.

Statuses are report labels unless the live schema already defines equivalents: DRAFT, IN_REVIEW, APPROVED_CANDIDATE, BLOCKED_SCIENCE, BLOCKED_RIGHTS, BLOCKED_SCHEMA, NEEDS_SME_REVIEW, REJECTED. Never introduce production enums without approval.

## 12. Evaluation and pilot design

Evaluate learning, not just story enjoyment. Before broad rollout, compare:
- explicit text instruction (or current AEL baseline);
- narrative plus matched explicit instruction;
- where feasible, audio-only/expository audio to separate story effect from audio-format effect.

Keep objectives, content coverage, assessment difficulty and study time as comparable as practical. Record prior knowledge and relevant learner characteristics only with appropriate consent and data governance. Predefine outcome measures and analysis.

Measure immediate recall and conceptual understanding; discrimination between adjacent theories; near and far transfer; delayed retention; matched exam-style performance; misconceptions and confidence calibration; accessibility, perceived effort and learner experience; production time, review effort and cost.

Completion rate, listening duration, likes and satisfaction are secondary engagement indicators, not proof of learning. Avoid causal claims from uncontrolled before/after comparisons. Report sample, assignment, attrition, exposure, uncertainty and limitations. AEL-specific evidence is required before asserting efficacy for Persian management entrance exams.

## 13. Versioning, provenance and change impact

Treat all outputs as append-only candidates until approved. Record:
- project/story/episode identifiers and versions;
- source knowledge/dossier versions;
- objective and syllabus versions;
- Skill/model/tool versions and generation date;
- claim ledger, rights decisions and reviewer findings;
- reference-text and TTS-text hashes;
- dependent audio, transcript, cards and assessment IDs/versions;
- prior version, reason for change, regression checks and rollback pointer.

A change to an academic fact triggers re-audit of dependent scenes, scripts, prompts and assessments. A dialogue/style-only edit does not automatically invalidate academic content, but must pass continuity and meaning checks. A changed reference_text invalidates or requires revalidation of its TTS derivative and audio. Never overwrite approved/published assets without a new version and rollback history.

## 14. Data, schema and repository safety

- Current AEL Pack contract lists stories.jsonl.gz; do not invent a new Pack member.
- No story schema, field, enum, database table, migration, endpoint or runtime behavior may be added without inspecting live implementation and obtaining architecture approval.
- Prefer mapping conceptual fields to the actual supported story schema. If it cannot represent provenance/coverage/rights, write a migration proposal separately; do not silently extend production JSON.
- No raw PDF/DOCX, OCR intermediates, copyrighted source extracts, audio binaries, credentials, secrets or user-private records in Git/Pack/runtime.
- No learner answer history, user IDs, progress, personal notes or behavioral data in shared narrative assets.
- Do not modify user tables or learning history. Content changes and learner data changes are separate operations.
- Candidate drafts may be committed only when source rights and repository policy allow it.

## 15. Required deliverables

For a complete course/season:
1. scope and evidence report;
2. approved-content manifest and claim ledger;
3. Story Bible and continuity ledger;
4. curriculum map (objectives ↔ concepts ↔ episodes ↔ assessments);
5. season outline and episode synopses;
6. episode outline/beat sheet;
7. episode candidate scripts (reference_text and derived tts_text);
8. pronunciation/terminology glossary;
9. per-episode science, coverage, instructional, narrative, Persian and rights audit reports;
10. dependency/impact report and handoff to audio producer;
11. pilot evaluation protocol and final readiness report.

For a single episode, provide the proportional subset and identify what remains unavailable.

## 16. Handoff report

Report target degree/field/course/syllabus and scope; number of objectives/concepts/episodes planned, drafted, approved and blocked; coverage by objective and source; factual claims by status and unresolved claims; scientific and instructional audit results; continuity and Persian editorial findings; assessment links and key-leakage check; rights and accessibility status; reference/TTS text versions and audio dependencies; schema/Pack compatibility (verified or not inspected); reviewer decisions, blockers, rollback and publication readiness.

Conclude with READY_FOR_INDEPENDENT_REVIEW or NOT_READY. Never label content published unless a separate authorized publication process confirms it.

## 17. Bundled references

Load only what the current task needs:
- references/RESEARCH_AND_STANDARDS.md
- references/STORY_DESIGN_AND_CONTINUITY.md
- references/AEL_STORY_DATA_CONTRACT.md
- evals/evals.json
