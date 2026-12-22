# Research and Standards Notes — Question Explanation Architect

Last reviewed: 2026-12-22. Verify source versions and access before production use.

## 1. Elaborated feedback: explain the reasoning, not just the result

**Van der Kleij, F. M., Feskens, R. C. W., & Eggen, T. J. H. M. (2015).** Effects of Feedback in a Computer-Based Learning Environment on Students' Learning Outcomes: A Meta-Analysis. *Review of Educational Research*, 85(4). DOI: https://doi.org/10.3102/0034654314564881

Source: https://journals.sagepub.com/doi/10.3102/0034654314564881

The meta-analysis synthesized 40 studies and 70 effect sizes. Its abstract reports larger average effects for elaborated feedback (including explanations) than for correctness-only feedback or merely supplying the correct response; elaborated feedback was especially useful for higher-order outcomes. It also reports variation by outcome and context. AEL implication: an explanation should add actionable reasoning, not just mark an option or repeat the key. Do not turn the meta-analysis into a guarantee that every long explanation improves learning.

## 2. Distractor-specific rationales

**Carnegie Mellon University, Assessment Solutions & Design.** *Top 10 Best Practices for Developing Multiple-Choice (MC) Items.*

Source: https://metals.hcii.cmu.edu/wp-content/uploads/2019/12/Top-10-MC-Best-Practices.pdf

The guide recommends effective distractor rationales. A useful rationale explains the misconception, mistake, misinterpretation, or incorrect inference represented by that distractor. It recommends distinct, clear, concise rationales rather than generic statements that an option is wrong. AEL implication: every distractor should receive a reason tied to the question's assumptions and the relevant concept. Do not invent a learner misconception when the evidence only shows that the option is incorrect.

## 3. Assessment clarity and option quality

**Monash University, Learning and Teaching — Teach HQ.** *Designing assessment tasks / Ensure clarity and quality.*

Source: https://www.monash.edu/learning-teaching/teachhq/Assessment/assessment-tasks/ensure-clairty-and-quality

The guidance emphasizes clear, cohesive tasks aligned to learning outcomes; plausible distractors based on common misconceptions; and consistent, parallel options. AEL implication: explanation authors must inspect the actual lead-in and option wording, not interpret an isolated answer key. A true statement may still fail to answer the lead-in.

## 4. Assessment item, response processing, and feedback model

**1EdTech.** *Question and Test Interoperability (QTI) 3.0: Assessment, Section and Item Information Model*, final release, 1 May 2022.

Source: https://www.imsglobal.org/sites/default/files/spec/qti/v3/info/index.html

QTI models an assessment item as more than a prompt: it includes the item body, response processing, and feedback, including hints and solutions. It distinguishes feedback presentation and outcome/response processing. AEL implication: keep item identity, scoring/key adjudication, and learner-facing explanation logically related but distinguishable. QTI is an interoperability reference; AEL's locked JSONL/AEL Pack contract remains authoritative unless formally versioned.

## 5. Worked examples and self-explanation

**Renkl, A. (2002).** Worked-out examples: instructional explanations support learning by self-explanations. *Learning and Instruction*, 12(5), 529–556. DOI: https://doi.org/10.1016/S0959-4752(01)00030-5

Source: https://www.sciencedirect.com/science/article/pii/S0959475201000305

This work discusses the value of worked examples and the role of learner self-explanation, while noting conditions and limitations. AEL implication: for procedural or quantitative questions, show meaningful intermediate steps and the principle behind them; where useful, add a prompt that encourages the learner to explain a step rather than simply reread a finished solution.

## 6. Meta-analytic caution about instructional explanations

**Wittwer, J., & Renkl, A. (2010).** How Effective Are Instructional Explanations in Example-Based Learning? A Meta-Analytic Review. *Educational Psychology Review*, 22, 393–409.

Source: https://eric.ed.gov/?id=EJ906661

The abstract describes a review of 21 experimental studies and notes that benefits depend on learning conditions and knowledge type; explanations were more helpful for conceptual than procedural knowledge in that synthesis. AEL implication: do not assume that adding more prose is always better. For procedural questions, the explanation should include usable steps and learner processing support; for conceptual questions, clarify relationships and distinctions.

## 7. Open agent-skill packaging and progressive disclosure

**Agent Skills specification.** https://doc-skills.aige.dev/specification

The format uses a directory with a required SKILL.md and optional references/assets. The Skill's metadata and concise activation instructions should be separated from detailed reference material. AEL implication: keep operational rules in SKILL.md, research/data contracts in references, and repeatable behavior tests in evals.

## Evidence-use rules

- These sources inform the design of the Skill; they do not establish the correctness of any particular AEL exam answer.
- Use original academic sources and official exam materials to adjudicate individual questions.
- Record exact source details, locators, access date, and reuse status in each generated explanation.
- Do not cite this reference file as evidence for a specific subject-matter answer.
- Search snippets are discovery aids only; inspect the underlying source before relying on a claim.
- Distinguish empirical findings, professional guidance, technical specifications, and AEL design choices.


## 8. Retrieval-augmented explanation authoring and evaluation

**Es, S., James, J., Espinosa-Anke, L., & Schockaert, S. (2023).** *RAGAS: Automated Evaluation of Retrieval Augmented Generation.* arXiv:2309.15217. https://arxiv.org/abs/2309.15217

RAGAS frames RAG evaluation as multiple distinct questions: whether retrieval finds relevant context, whether generation uses that context faithfully, and whether the resulting answer is relevant. AEL implication: evaluate retrieval and explanation generation separately; a fluent answer does not prove that the right question-specific evidence was retrieved.

**Zhang, Z., Fang, M., & Chen, L. (2024).** *RetrievalQA: Assessing Adaptive Retrieval-Augmented Generation for Short-form Open-Domain Question Answering.* Findings of ACL 2024. https://aclanthology.org/2024.findings-acl.415/

The work studies when retrieval is needed and reports that retrieval decisions and threshold calibration are non-trivial. AEL implication: retrieval policies and cutoffs must be benchmark-calibrated; do not use a universal cosine-similarity threshold or retrieve indiscriminately.

**Henkel, O., Levonian, Z., Postle, M.-E., & Li, C. (2024).** *Retrieval-augmented Generation to Improve Math Question-Answering: Trade-offs Between Groundedness and Human Preference.* Proceedings of EDM 2024. https://educationaldatamining.org/edm2024/proceedings/2024.EDM-short-papers.28/

This educational QA study uses a vetted instructional corpus and highlights a trade-off between groundedness and user preference. AEL implication: retrieved content should ground explanations without forcing irrelevant source material into the response; math/OR solutions still require transparent derivations and curriculum alignment.

**Jamiluddin, A., Kashyrskyy, A., & Bulseco, D. (2025).** *Scalable Evaluation of Retrieval-Augmented Generation Systems for Educational Question Answering.* https://micronanoeducation.org/journal/volume-6-issue-1/scalable-evaluation-of-retrieval-augmented-generation-systems-for-educational-question-answering/

The study describes educational RAG evaluation using question-answer benchmarks and curriculum-linked coverage. AEL implication: maintain an AEL-specific benchmark across course/topic difficulty and question types, not only generic QA tests.

**Proactive framework for evaluating retrieval-augmented generation-based learning assistants in engineering education (2025).** *Computer-Aided Civil and Infrastructure Engineering.* https://doi.org/10.1111/mice.70063

The proposed framework combines knowledge-base coverage, simulated queries, retrieval ranking and expert validation, identifying database gaps and incomplete/contextually incorrect retrieval. AEL implication: evaluate corpus coverage and query failure modes proactively, including questions for which the approved corpus contains no sufficient evidence.

**1EdTech, QTI 3.0.** https://www.1edtech.org/standards/qti

QTI provides a standardized assessment-item and feedback model. AEL implication: preserve item/option identity and feedback linkage when mapping explanations into the actual AEL schema; do not assume the conceptual Skill object is itself a compatible runtime format.

### Operational synthesis for AEL
- Hybrid lexical + semantic retrieval is a candidate-finding strategy, not proof of identity.
- Exact question/version matching is a separate gate from topical relevance.
- Retrieval quality, evidence faithfulness, answer correctness, pedagogical completeness and expert acceptance are distinct evaluation dimensions.
- Benchmark thresholds on labelled AEL examples and adversarial near-misses; do not hard-code uncalibrated similarity cutoffs.
- A missing corpus result means "not found in the accessible corpus", not "no explanation exists".
- Research access and reuse rights are separate: a source can be readable but not reproducible in learner-facing content.

