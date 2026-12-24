# گزارش طبقه‌بندی و پاک‌سازی شاخه‌های گیت مخزن

**تاریخ:** ۳ دی ۱۴۰۵ (۱۴۰۵/۱۰/۰۳)
**مبنای طبقه‌بندی:** `main` در کامیت `0614b50c`

## خلاصه

| دسته | تعداد |
|---|---|
| کل شاخه‌های محلی و ریموت | 150 |
| ادغام‌شده در `main` | 86 |
| ادغام‌نشده | 64 |
| شاخه‌های محلی ادغام‌شده | 43 |
| شاخه‌های ریموت ادغام‌شده | 43 |

## وضعیت شاخه‌های نام‌برده در سند پایپ‌لاین

| شاخه | SHA | جلوتر از merge-base | خلاصهٔ تغییر واقعی | موضوع آخرین کامیت |
|---|---|---|---|---|
| `origin/feat/agent-skill-routing-20261209` | `ad7765a2` | 1 | 1 file changed, 1 insertion(+) | docs(agents): route question bank work to dedicated skills |
| `origin/review/agent-skills-orgtheory-batch-20261209` | `24c59034` | 8 | 8 files changed, 493 insertions(+) | content(explanations): add evidence-backed organizational theory draft batch |
| `origin/docs/exam-processing-journey` | `34b4affb` | 7 | 1 file changed, 424 insertions(+), 57 deletions(-) | docs: tidy documented skill directory tree |

یادداشت: سه شاخهٔ بالا بر پایهٔ قدیمی‌تری از `main` ساخته شده‌اند؛ آمار «همهٔ فایل‌ها» در مقایسهٔ مستقیم با `main` گمراه‌کننده است و در جدول، تفاوت واقعی نسبت به `merge-base` آمده است. این شاخه‌ها به‌صورت کور ادغام نشدند و تصمیم ادغام یا بستن آن‌ها نیازمند تأیید مالک است.

## شاخه‌های ادغام‌نشده

| شاخه | SHA | تاریخ | جلوتر از `main` |
|---|---|---|---|
| `audit/answer-key-recovery-and-quarantine-20261201` | `d57b2ed3` | 2026-12-02 | 61 |
| `audit/data-engineering-remediation-20261206` | `ca83cba0` | 2026-12-06 | 7 |
| `audit/full-question-readiness-20261206` | `cbe00e34` | 2026-12-07 | 1 |
| `audit/interim-answer-coverage-20261202` | `d87f06d9` | 2026-12-02 | 1 |
| `audit/scientific-answer-remediation-20261207` | `17a3e8f4` | 2026-12-08 | 99 |
| `content/explanations-economics-1401-20261209` | `460dd813` | 2026-12-10 | 3 |
| `content/explanations-management-1402-20261210` | `b49c4ee5` | 2026-12-10 | 1 |
| `content/explanations-mgmt-1403-20261210` | `b81f57a9` | 2026-12-10 | 1 |
| `content/explanations-phd-entr-1397-20261210` | `a0a85e5f` | 2026-12-10 | 1 |
| `content/explanations-phd-mgmt-1402-20261210` | `7ad541a9` | 2026-12-10 | 1 |
| `content/explanations-phd-mkt-1397-20261210` | `fb9fb5cd` | 2026-12-10 | 1 |
| `content/explanations-phd-mkt-1398-20261210` | `da00dd95` | 2026-12-10 | 1 |
| `content/phd-sources-2170-2107-zaban-20261207` | `5662ada9` | 2026-12-07 | 1 |
| `data/consolidate-exam-content` | `5e89de38` | 2026-12-21 | 20 |
| `feat/eligibility-engine` | `89395937` | 2026-12-02 | 1 |
| `feat/queue-level-filtering` | `d4f822e5` | 2026-12-02 | 3 |
| `fix/candidate-specialization-question-scope-20261202` | `7f857701` | 2026-12-02 | 13 |
| `fix/candidate-specialization-scope-mainline-20261202` | `7bb28cfe` | 2026-12-02 | 7 |
| `fix/course-content-factual-review-20261112` | `5279c8d6` | 2026-11-19 | 1 |
| `fix/yearly-archive-level` | `6cebb8a9` | 2026-12-02 | 2 |
| `integration/candidate-scope-mainline-20261206` | `793ee285` | 2026-12-06 | 10 |
| `ocr/exam-booklets-docx-official-20261115` | `f410e7a0` | 2026-11-15 | 3 |
| `port/phd-source-booklets-20261208` | `a0df966c` | 2026-12-08 | 2 |
| `pr43merge` | `87736a08` | 2026-12-02 | 1 |
| `remediation/question-bank-completion-20261208` | `09f905c8` | 2026-12-11 | 34 |
| `research/national-exam-knowledge-map-completion` | `7ff833e3` | 2026-12-20 | 3 |
| `origin/audit/answer-key-recovery-and-quarantine-20261201` | `d57b2ed3` | 2026-12-02 | 61 |
| `origin/audit/data-engineering-remediation-20261206` | `ca83cba0` | 2026-12-06 | 7 |
| `origin/audit/full-question-readiness-20261206` | `cbe00e34` | 2026-12-07 | 1 |
| `origin/audit/interim-answer-coverage-20261202` | `d87f06d9` | 2026-12-02 | 1 |
| `origin/audit/scientific-answer-remediation-20261207` | `17a3e8f4` | 2026-12-08 | 99 |
| `origin/content/explanations-economics-1401-20261209` | `460dd813` | 2026-12-10 | 3 |
| `origin/content/explanations-management-1402-20261210` | `b49c4ee5` | 2026-12-10 | 1 |
| `origin/content/explanations-mgmt-1403-20261210` | `b81f57a9` | 2026-12-10 | 1 |
| `origin/content/explanations-phd-entr-1397-20261210` | `a0a85e5f` | 2026-12-10 | 1 |
| `origin/content/explanations-phd-mgmt-1402-20261210` | `7ad541a9` | 2026-12-10 | 1 |
| `origin/content/explanations-phd-mkt-1397-20261210` | `fb9fb5cd` | 2026-12-10 | 1 |
| `origin/content/explanations-phd-mkt-1398-20261210` | `da00dd95` | 2026-12-10 | 1 |
| `origin/content/phd-sources-2170-2107-zaban-20261207` | `5662ada9` | 2026-12-07 | 1 |
| `origin/data/consolidate-exam-content` | `5e89de38` | 2026-12-21 | 20 |
| `origin/docs/exam-processing-journey` | `34b4affb` | 2026-12-22 | 7 |
| `origin/feat/agent-skill-routing-20261209` | `ad7765a2` | 2026-12-10 | 1 |
| `origin/feat/eligibility-engine` | `89395937` | 2026-12-02 | 1 |
| `origin/feat/question-completion-issue-register-20261209` | `dd3c3e4a` | 2026-12-10 | 5 |
| `origin/feat/queue-level-filtering` | `d4f822e5` | 2026-12-02 | 3 |
| `origin/fix/candidate-specialization-question-scope-20261202` | `7f857701` | 2026-12-02 | 13 |
| `origin/fix/candidate-specialization-scope-mainline-20261202` | `7bb28cfe` | 2026-12-02 | 7 |
| `origin/fix/course-content-factual-review-20261112` | `5279c8d6` | 2026-11-19 | 1 |
| `origin/fix/problem-questions-repeated-management-20261218` | `cbb007d0` | 2026-12-18 | 1 |
| `origin/fix/rights-gate-owner-attestation-20261209` | `1ec78b0f` | 2026-12-10 | 5 |
| `origin/fix/yearly-archive-level` | `6cebb8a9` | 2026-12-02 | 2 |
| `origin/integration/candidate-scope-mainline-20261206` | `793ee285` | 2026-12-06 | 10 |
| `origin/ocr/exam-booklets-docx-official-20261115` | `f410e7a0` | 2026-11-15 | 3 |
| `origin/port/phd-source-booklets-20261208` | `a0df966c` | 2026-12-08 | 2 |
| `origin/pr43merge` | `87736a08` | 2026-12-02 | 1 |
| `origin/remediation/question-bank-completion-20261208` | `09f905c8` | 2026-12-11 | 34 |
| `origin/remediation/questions-20261210` | `6f283034` | 2026-12-10 | 5 |
| `origin/research/national-exam-knowledge-map-completion` | `7ff833e3` | 2026-12-20 | 3 |
| `origin/research/repository-reorganization-multilevel-files-20261212` | `4604ebfe` | 2026-12-12 | 3 |
| `origin/review/agent-skills-orgtheory-batch-20261209` | `24c59034` | 2026-12-09 | 8 |
| `origin/skills/exam-knowledge-flashcard-architect` | `8e7fcfad` | 2026-12-22 | 5 |
| `origin/skills/persian-multivoice-audio-producer` | `fd781403` | 2026-12-22 | 6 |
| `origin/skills/question-explanation-architect` | `63a900ee` | 2026-12-22 | 10 |
| `origin/skills/scientific-storytelling-architect` | `0d1b95c5` | 2026-12-22 | 7 |

## اقدام انجام‌شده و اقدام باقی‌مانده

- شاخه‌های محلی ادغام‌شده با `git branch -d` حذف شدند؛ شاخهٔ `main` و شاخه‌های ادغام‌نشده دست‌نخورده ماندند.
- حذف شاخه‌های ریموت ادغام‌شده نیازمند تأیید مالک است؛ فهرست کامل و SHA آن‌ها در این گزارش ثبت شده تا پس از تأیید با دستور امن حذف شوند.
- شاخه‌های ادغام‌نشده تا زمان بررسی محتوای واقعی و تصمیم مالک باقی می‌مانند.
