# Research and Standards Notes

Last reviewed: 2026-12-22. Re-check official versions before implementation.

## Assessment item banking

### Association of Test Publishers / Council of Chief State School Officers — Operational Best Practices (2013)
https://ccsso.org/sites/default/files/2023-09/ATP%20Best%20Practices%20Version%202-FINAL-082113-interior-300dpi.pdf

The handbook covers item development, item banking, test construction, administration, scoring, data management, and technical defensibility. The AEL implication is that an item bank needs more than question text: it needs provenance, administration context, scoring evidence, lifecycle history, and controlled access. Treat this as professional operational guidance, not a legal mandate for AEL.

### Handbook Item Banking — Part 3: Going deeper
https://werkgroep-toetsen-op-afstand.github.io/Handbook-Item-Banking/going-deeper.html

Relevant guidance:
- distinguish the hierarchy/structure of a bank from metadata attached to individual items;
- metadata can include topic/subtopic, status, difficulty/discrimination when measured, item type, cognitive taxonomy, author/editor, and tests where used;
- retain item history so edits can be inspected and rolled back;
- align taxonomy to the test matrix/curriculum and intended use;
- use useful granularity, avoiding both overbroad labels and excessive micro-tags;
- metadata quality and consistency matter more than quantity;
- IRT calibration needs suitable samples and expertise; do not invent psychometric parameters from item text.

## Interoperability and contextual usage data

### 1EdTech Question & Test Interoperability (QTI) 3.0 — Information Model
https://www.imsglobal.org/sites/default/files/spec/qti/v3/info/index.html

QTI 3.0 models assessment items, tests, metadata, usage data, and results reporting. Usage statistics are separate from an assessment item and refer to the item plus the context/domain where the statistic is valid. This supports AEL's logical separation between canonical question content and exam-occurrence history/statistics.

### 1EdTech QTI 3.0 Best Practices and Implementation Guide (2024)
https://www.imsglobal.org/node/196951

QTI 3.0 is designed for digital interchange of assessment content, usage data, and results among item banks, authoring tools, and delivery systems. Use it as an interoperability reference; it does not require AEL to replace the locked AEL Pack JSONL format with QTI XML.

## Agent Skill packaging

### Anthropic Skills — Skill Creator
https://github.com/anthropics/skills/blob/main/skills/skill-creator/SKILL.md

Adopted practices: one Skill directory with required SKILL.md and optional references/evals; concise activation instructions; progressive disclosure; realistic evaluation prompts.

### Microsoft Agent Skills documentation
https://github.com/microsoft/skills/blob/main/.github/docs/skills.md

The Agent Skills format is a lightweight folder convention. Metadata supports discovery; the full instruction file loads on activation; supporting references are loaded as needed. This supports keeping always-loaded instructions focused and moving detailed research into references.

## Deduplication design conclusion

Item-banking guidance supports stable identity, item history, metadata, and tracking which tests used an item. QTI separates item definitions from contextual usage statistics. Therefore AEL should store:
- one canonical record per distinct question;
- one immutable occurrence per appearance in a specific exam administration.

Deduplication consolidates redundant question-body storage, not provenance or occurrence history. Similarity retrieval generates candidates; it does not prove equivalence. Paraphrases/revisions may change construct, stimulus, scoring, or answer logic.

## Psychometric caution

Classical item difficulty/facility and discrimination depend on responses from a defined population and administration context. They cannot be reliably inferred from question wording alone. IRT calibration needs appropriate sample size, model choice, fit diagnostics, and expertise. Where AEL lacks response data, mark psychometric values as not measured. Do not present model-estimated difficulty as empirical item difficulty.

## Research hygiene

For every additional source, record title, author/organization, version/date, URL, access date, relevance, source type, and license/reuse status. Distinguish normative specifications from professional guidance, academic research, vendor claims, and community examples. Verify current versions and do not treat search snippets as fully reviewed sources.
