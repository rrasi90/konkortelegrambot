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
