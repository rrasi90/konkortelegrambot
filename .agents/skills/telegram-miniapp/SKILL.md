---
name: telegram-miniapp
description: Guidelines for developing and auditing Telegram Mini App (TMA) UI, Telegram.WebApp bridge, bot deep links, and initData authentication in AEL. Use when touching src/utils/telegramBridge.ts, apps/miniapp/, scripts/qa/telegram-bot-service.mjs, or apps/worker/src/auth.ts.
---

# Telegram Mini App (TMA) & Bot Integration — AEL

## 1. Native WebView & Viewport Ergonomics

- Always initialize `Telegram.WebApp` cleanly (`ready()`, `expand()`, `disableVerticalSwipes()` when scrolling flashcards, skill graphs, or vertical decks) via [src/utils/telegramBridge.ts](../../../src/utils/telegramBridge.ts).
- Respect Telegram safe-area insets (`env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`) and `viewportStableHeight` so bottom action bars and `MainButton` never collide.
- Wire `Telegram.WebApp.BackButton` on nested study/exam/book views and clean up `onClick` handlers on unmount (`offClick`) to avoid stacked callbacks.
- Minimum touch target size: `44px × 44px` on all interactive controls, inline options, and rating pills.
- Use `HapticFeedback` (`impactOccurred`, `notificationOccurred`, `selectionChanged`) conservatively for quiz feedback and milestone confirmations without noisy double triggers.

## 2. Authentication & Security Boundaries

- **Never** create manual forms asking for a user's Telegram ID.
- In Telegram, authenticate exclusively with signed `Telegram.WebApp.initData` verified server-side via HMAC-SHA256 (`WebAppData`) in [apps/worker/src/auth.ts](../../../apps/worker/src/auth.ts) with constant-time comparison and `auth_date` replay window checks (reject future timestamps beyond 60s skew).
- Never trust `initDataUnsafe` for authorization or ownership decisions; use it only for non-authoritative display hints (`first_name`, `start_param`) before `/api/auth/telegram` succeeds.
- Web fallback sessions must use cryptographic `deviceToken` (`crypto.getRandomValues()`), never `Math.random()`.
- Production Worker enforces fail-closed (`ENVIRONMENT === "production"` disables demo auth routes and wildcard CORS).

## 3. Deep Links & Bot Service Rules

- Supported `startapp` parameters in `telegramBridge.ts`:
  - `lesson_<nodeId>` — open specific topic lesson
  - `practice_<nodeId>` — launch practice queue for node
  - `proof_<nodeId>` — launch quarantined 1404 mastery-proof item
  - `night_quiz` — launch evening formative quiz
- **Never** run `npm run bot` (`scripts/qa/telegram-bot-service.mjs` Long Polling) concurrently against the live production bot token if a Cloudflare Worker webhook is active; `getUpdates` deletes or disrupts webhook delivery.

## 4. Verification Checklist

- Run `npm run build:miniapp && npm run sync:miniapp && npm run audit:miniapp` after UI/bridge changes.
- Run `npm test` (specifically `src/tests/security/miniappWiring.test.ts`, `src/tests/security/telegramBridgePersistence.test.ts`, and `apps/worker/tests/auth.test.ts` & `telegram-inbox.test.ts`).
- When testing visually, verify both `390px` mobile and `430px` Telegram WebView viewports in RTL dark/light modes.
