# AEL — project instructions

## Before changing UI

Read `docs/design/MINIAPP_REDESIGN_PLAN_FA.md`. The mini app is built from `src/` with `npm run build:miniapp` into `dist-miniapp/`, then synced to `apps/miniapp/` with `npm run sync:miniapp`. Do not edit the built bundle by hand.

Before any production deploy, run `npm run check:production`. The Worker deploy script already calls it. It blocks deploys when durable Supabase secrets are missing, `ENVIRONMENT` is not `production`, or the synced mini-app asset set is broken.

For frontend/UI work, read `.agents/skills/elite-frontend-ux/SKILL.md` and apply:

- 60-30-10 color ratio: 60% neutral canvas, 30% text/structure, 10% accent.
- One bold chrome accent only (mint); mango only for attention; green/red only for answer feedback.
- Subject color is content, not chrome: each lesson has one fixed hue; use it only on the flashcard spine, subject chip, session progress and session CTA. Mint is off during review; see plan §5.2.1.
- Body text at least 16px; touch targets at least 44px; one primary CTA per screen.
- No purple/blue gradients, no generic glass/bento card kit, no more than 3 font weights.
- Respect `prefers-reduced-motion`; never animate layout properties.

## Persian copy (mandatory project-wide rule)

Source of truth: [`ali2000hos/persian-writing`](https://github.com/ali2000hos/persian-writing) (installed at `.agents/skills/persian-writing/`, v2.1.1). These rules apply to **every** Persian text in the project: UI strings, docs, reports, flashcards, explanations, stories, scripts, commit messages, PR descriptions, and chat replies.

Before writing or editing Persian text, read `.agents/skills/persian-writing/SKILL.md` and the matching reference (`orthography.md`, `writing-style.md`, `neutral-documentation.md`, `localization.md`, `reports.md`, `imla-academy.md`, `locale.md`, `chat-answers.md`, `html-css.md`).

- UI and docs register: formal-but-human. Full verb forms, direct address, short sentences. No `می‌باشد`, `لازم به ذکر است`, `در راستای`, `نقش بسزایی`, em dashes, tatweel (کشیده), or rule-of-three filler.
- ZWNJ (نیم‌فاصله), Persian ی/ک, Persian digits (۰-۹), Persian thousands separator (`٬`), Persian guillemets `«...»`, Persian comma/question mark (`،`/`؟`).
- Every Persian sentence, heading, bullet, and table cell starts with a Persian word (bidi rule). Wrap Latin fragments in `<bdi>` or inline code; use `dir="ltr"` for formulas/code.
- Lint every new or edited Persian prose file and reply before handover (never pass `--fix` blindly on files with numbers/code without checking diff):

```bash
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/fa_lint.py --check <file>
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/rtl_output.py --check <file>
```

## Flashcards

For flashcard content or review UI, read `.agents/skills/cognitive-flashcards/SKILL.md`, `references/COGNITIVE_LAYERS.md`, `references/ATOMICITY.md`, and `.agents/skills/flashcard-reasoning/SKILL.md`.

- One concept per card; split at "and".
- Label each card L1 (recall), L2 (understanding) or L3 (boundary).
- No cards for multi-step proofs, worked examples or tightly coupled lists longer than 3 items; send those to practice/lesson.
- L1 answer: one sentence or up to 3 bullets. L2/L3: up to 2 sentences.

## Lesson profiles (mandatory onboarding rule)

Every lesson/course — including any new course added to `src/data/lessonProfiles.ts` or any new `content/exam-import-staging/<pack>/stage1/taxonomy.json` — must have a profile in `content/lesson-profiles/lesson-profiles.json` from day one (status `active`, `excluded_with_reason`, or `needs_owner_decision`). Never leave a new course unmapped or rely on raw `provisional` candidate keys as `official`.

After adding or changing a lesson or its notes:

```bash
npm run build:lesson-profiles
npm run check:lesson-profiles
npm run audit:lesson-profiles:check
```

## Redesign status

The redesign plan in `docs/design/MINIAPP_REDESIGN_PLAN_FA.md` is **pending owner approval**. Do not start UI restructuring, navigation changes, or token replacement until the owner approves.

The user journey and feature expansion spec is `docs/design/USER_JOURNEY_AND_FEATURE_SPEC_FA.md`. On 2026-11-13 the owner approved and the team implemented slice A + B + C: rescued Anki text cards, personal flashcards, content reports, dual-goal settings and the daily-reminder backend/UI. The 100-mode lab, APKG import, card sync and the visual redesign remain pending. Feature work may add additive tables/API as the spec describes; a UI-only change must still not alter engine, data, auth or storage shape.

When approved, the plan's constraints apply: four top-level destinations (امروز، مطالعه، تمرین، پیشرفت), settings in the header, one card system, radius 12/8/pill, no decorative gradients. The HTML prototype `docs/design/prototypes/ael-today-v2.html` is the visual reference for the new palette.

Do not change engine, data, API, auth or storage shape as part of a UI change. See `.agents/skills/README.md` for skill sources, versions and licenses.

## Repository layout & hygiene

Keep the repo root lean. Never place scratch scripts, binary dumps, logs, ZIP archives, or Python virtual environments in the repo root or tracked directories:

- `src/` — React 19 mini-app source (`src/components/`, `src/data/`, `src/engine/`, `src/import/`, `src/utils/`, `src/tests/{engine,content,exams,security,v2,v3}/`).
- `apps/` — Deployable apps (`apps/worker/` Hono Cloudflare Worker + server key registry, `apps/miniapp/` synced Vite bundle, `apps/pages/` public entry).
- `packages/` — Shared TypeScript packages (`contracts`, `learning-engine`, `utils`).
- `content/` — Structured curriculum, knowledge graph, evidence JSON/JSONL, and OCR staging (no raw `.anki2`/`.apkg`/`.colpkg` binaries or unused media screenshots).
- `scripts/` — Organized by domain: `build/`, `content/`, `exams/`, `db/`, `qa/`, `lib/`, `v2/`.
- `tools/` — Specialized offline adapter and exam/UI audit tools (`content-coverage`, `course-audit`, `exam-import`, `offline`, `ui-audit` outputting to `.ael-work/ui-audit/`).
- `docs/` — Active documentation indexed in `docs/README.md`; historical reports belong under `docs/archive/`.
- `.ael-work/` — Local gitignored workspace for PDF/OCR/UI-audit artifacts (keep Python venvs outside the repo).

## Skill routing by area

Before editing any area, load the matching repo skill (`.agents/skills/`) and global skill (`~/.gemini/config/skills/`), plus `Cloudflare` / `Supabase` plugins when installed:

| Area | Primary skills |
|---|---|
| UI / CSS / Components (`src/components/`, `src/styles/`, `apps/pages/`) | `.agents/skills/elite-frontend-ux`, `.agents/skills/modern-web-guidance`, `react-expert`, `better-interface`, `fixing-accessibility` |
| Persian copy & RTL (`src/`, `content/`, `docs/`) | `.agents/skills/persian-writing`, `persian-prose-humanizer`, `pol-persian-rtl-qa` |
| Telegram Mini App & Bot (`src/utils/telegramBridge.ts`, `scripts/qa/telegram-bot-service.mjs`) | `.agents/skills/telegram-miniapp` |
| Flashcards & Curriculum (`src/data/`, `content/learning-*`) | `.agents/skills/cognitive-flashcards`, `.agents/skills/flashcard-reasoning` |
| Question bank & exam content (`content/questions/`, `content/explanations/`, `content/exam-key-evidence/`, `scripts/audit/`) | `.agents/skills/question-source-research`, `.agents/skills/answer-adjudication`, `.agents/skills/explanation-authoring`, `.agents/skills/question-content-quality-control` |
| 4-stage content pipeline (`skills/`, `content/schemas/`, `docs/pipeline/`) | `skills/exam-knowledge-flashcard-architect`, `skills/question-explanation-architect`, `skills/scientific-storytelling-architect`, `skills/persian-multivoice-audio-producer` (verify with `npm run validate:pipeline`) |
| Shared Packages & Engine (`packages/*`, `src/engine/`) | `typescript-pro`, `architecture-designer`, `legacy-modernizer` |
| Cloudflare Worker API (`apps/worker/`, `wrangler.jsonc`) | `api-designer`, `debugging-wizard`, `security-reviewer`, Cloudflare plugin |
| Database & Migrations (`supabase/`) | `postgres-pro`, `database-optimizer`, `sql-pro`, Supabase plugin |
| Tests & E2E (`src/tests/`, `apps/*/tests/`, `packages/*/tests/`, `scripts/qa/`) | `test-master`, `playwright-expert` |
| Python / OCR Pipelines (`tools/exam-import/`, `scripts/exams/*.py`) | `python-pro`, `managing-python-dependencies` |

