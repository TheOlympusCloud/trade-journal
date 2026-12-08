# Fork add-ons and upstream merges

This fork keeps its installable web app, background alerts, single sign-on and AI chat as add-ons: new files that plug
into the journal through Next.js conventions, so merging new commits from the upstream project
touches as little as possible.

## Where the add-ons touch upstream files

| File                                                                                     | Change                                                                                                                                                            | If a merge conflicts                                                             |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `apps/web/src/middleware.ts`                                                             | One import and one line: `if (isPublicAppAsset(pathname)) return NextResponse.next();` after the `/login` check.                                                  | Keep upstream's version and add the line back after its public-path checks.      |
| `CHANGELOG.md`                                                                           | Entries under `[Unreleased]`.                                                                                                                                     | Keep both.                                                                       |
| `apps/web/src/middleware.ts` (single sign-on)                                            | The gate also turns on for `JOURNAL_OIDC_ISSUER`, lets `/api/auth/*` through, and passes `?next=` to `/login`.                                                    | Keep upstream's version and re-add the three changes.                            |
| `apps/web/src/server/auth.ts`, `server/api.ts`                                           | `authRequired()` (password or OIDC) replaces `passwordConfigured()` in the handler gate; `verifySession` also accepts `o1.` sessions from `server/oidc/store.ts`. | Keep upstream's password logic and re-add `authRequired`/`oidcSession`.          |
| `apps/web/src/app/api/auth/route.ts`, `app/login/page.tsx`                               | A public `GET` describing the sign-in methods; the login page's SSO button, error codes and `next` return path.                                                   | Keep upstream's password flow and re-add the SSO parts.                          |
| `apps/web/src/components/shell.tsx`                                                      | `<SignOutButton />` under the privacy toggle (desktop sidebar and mobile drawer).                                                                                 | Re-add the import and the two elements.                                          |
| `apps/web/package.json`, `pnpm-lock.yaml`                                                | `openid-client` and `jose` (MIT).                                                                                                                                 | Keep upstream's and re-add the two dependencies.                                 |
| `apps/web/src/app/journal/page.tsx`                                                      | Three imports and three elements above the day list: `<WeeklyReview timeZone={timeZone} />`, `<AiDigests timeZone={timeZone} />` and `<DayTypeStats />`.          | Keep upstream's page and add the three elements back above the day list.         |
| `apps/web/src/app/api/ai/recap/route.ts`, `.../critique/route.ts`                        | `await` before `linkedAnalyses(...)` (it fetches the day's price action).                                                                                         | Keep upstream's route and add the `await` back.                                  |
| `apps/web/src/server/ai.ts` (AI chat)                                                    | `aiModel()` and `aiFailure()` split out of `runAi` (same behavior), `AI_SYSTEM` exported, and `streamAi()` added.                                                 | Keep upstream's `runAi` and re-add the three exports around it.                  |
| `apps/web/src/server/ai-scope.ts`                                                        | Filter checks moved into `parseAiFilters()` (the chat's tools use them); `readAiRequest` accepts and returns `stream`.                                            | Keep upstream's checks inside `parseAiFilters` and re-add `stream`.              |
| `apps/web/src/app/api/ai/{recap,critique,weekly}/route.ts`                               | The prompt goes into a variable; `stream: true` returns `streamedAnswer(...)` instead of `ok(...)`.                                                               | Keep upstream's prompt and re-add the two lines.                                 |
| `apps/web/src/components/ai-recap.tsx`, `weekly-review.tsx`, `app/trades/[key]/page.tsx` | Requests use `postAiStream` and show the text as it is written.                                                                                                   | Swap `postJson` back to `postAiStream` and re-add the preview.                   |
| `apps/web/src/app/reports/page.tsx`                                                      | `<AskJournalChat />` in place of `<AskJournal />` (the component is kept).                                                                                        | Swap the element and import back.                                                |
| `apps/web/src/app/trades/[key]/page.tsx`, `app/journal/[date]/page.tsx`                  | A `<JournalChat>` in the AI review card and an "Ask about this day" card; the day page keeps the last recap to seed it and opens `?chat=` (a digest) in it.       | Re-add the imports and the elements.                                             |
| `apps/web/tests/ai-ui.test.ts`                                                           | Mocks for `journal-chat` and `ai-stream`.                                                                                                                         | Re-add the two mocks.                                                            |
| `apps/web/src/app/reports/page.tsx` (coaching)                                           | A "Habits" tab rendering `<BehaviourPatterns>`.                                                                                                                   | Re-add the tab entry and its branch.                                             |
| `apps/web/src/app/trades/page.tsx`                                                       | `<BulkLabelSuggestions>` in the selection bar.                                                                                                                    | Re-add the import and the element.                                               |
| `apps/web/src/app/trades/[key]/page.tsx` (coaching)                                      | `<TradeLabelSuggestions>`, `<VoiceMemo>`, `<SimilarPast>`, and the replay chart's picture with the critique.                                                      | Re-add the imports and elements.                                                 |
| `apps/web/src/app/journal/[date]/page.tsx` (coaching)                                    | `<VoiceMemo>` above the recap and `<SimilarPast>` in the chat card.                                                                                               | Re-add the imports and elements.                                                 |
| `apps/web/src/app/import/page.tsx`                                                       | **Suggest with AI** in the column mapper (`suggestMapping`, `mappingNote`).                                                                                       | Re-add the button, note and handler.                                             |
| `apps/web/src/components/rule-checklist.tsx`                                             | **Check with AI** and per-rule suggestions; the select saves through `save()`.                                                                                    | Re-add the AI block.                                                             |
| `apps/web/src/components/trade-market-data.tsx`                                          | The replay chart registers its screenshot (`registerTradeSnapshot`).                                                                                              | Re-add the registration and cleanup.                                             |
| `apps/web/src/app/api/ai/critique/route.ts` (coaching)                                   | Market context from `tradeMarketContext`, and `chartImage`.                                                                                                       | Re-add the context block and image.                                              |
| `apps/web/src/app/api/ai/recap/route.ts`, `.../weekly/route.ts`                          | `recurringLessonsText(...)` appended to the prompt.                                                                                                               | Re-add the line.                                                                 |
| `apps/web/src/server/ai.ts` (coaching)                                                   | `withImages` exported and taking `AiImage` (a buffer or `{ data, mediaType }`).                                                                                   | Re-add the export and type.                                                      |
| `packages/core/src/index.ts`                                                             | `export * from "./behaviour";`                                                                                                                                    | Re-add the export.                                                               |
| `apps/web/src/components/shell.tsx` (performance)                                        | `NavLink` prefetches on hover, focus or touch (`prefetch={false}` plus `router.prefetch`).                                                                        | Re-add the three handlers and `prefetch={false}`.                                |
| `apps/web/src/components/shell.tsx` (external analysis)                                  | An "External analysis" entry in `NAV` (icon `MonitorPlay`).                                                                                                       | Re-add the entry and the icon import.                                            |
| `apps/web/src/components/shell.tsx` (backtesting)                                        | A "Backtesting" entry in `NAV` after Charts (icon `FlaskConical`).                                                                                                | Re-add the entry and the icon import.                                            |
| `apps/web/src/components/shell.tsx` (alerts)                                             | An "Alerts" entry in `NAV` after External analysis (icon `BellRing`).                                                                                             | Re-add the entry and the icon import.                                            |
| `apps/web/src/components/shell.tsx` (BTC metrics)                                        | A "BTC metrics" entry in `NAV` after Strategy research (icon `Bitcoin`).                                                                                          | Re-add the entry and the icon import.                                            |
| `packages/core/src/index.ts` (BTC metrics)                                               | `export * from` `./mvrv-bands`, `./ytd-roi` and `./fear-greed`                                                                                                    | Re-add the exports.                                                              |
| `apps/web/src/app/layout.tsx` (languages)                                                | Reads the journal's language (`getLocale`, after `connection()`), sets `<html lang>` and wraps the app in `I18nProvider`.                                         | Re-add the three lines and the provider.                                         |
| `apps/web/src/components/shell.tsx` (languages)                                          | Navigation labels, footer and aria labels through `t()` (`useT`).                                                                                                 | Re-wrap the strings.                                                             |
| `apps/web/src/lib/use-api.ts`, `lib/api-request.ts` (languages)                          | API error messages are shown through `tr()`.                                                                                                                      | Re-add the `tr` import and call.                                                 |
| Upstream pages and components (languages)                                                | Visible text wrapped in `t()` from `useI18n()`; the English stays in the code as the lookup key.                                                                  | Keep upstream's text and re-wrap; a missing wrap only shows English.             |
| `apps/web/src/server/executions.ts` (trade corrections)                                  | `insertExecutions` skips imported or synced fills removed on their trade (`removedFillHashes` from `server/fill-corrections.ts`).                                 | Re-add the import, the `removed` set and the skip at the top of the insert loop. |
| `apps/web/src/app/trades/[key]/page.tsx` (trade corrections)                             | **Edit fills** in the Executions card (`TradeFillsEditor`, `FillCorrections`); `ExecutionRow` reads `symbol` and `source`.                                        | Re-add the button, the editor, the list and the two fields.                      |
| `docs/importers.md` (trade corrections)                                                  | A pointer to `trade-corrections.md` under "Correcting an earlier import".                                                                                         | Re-add the paragraph.                                                            |
| `apps/web/src/components/shell.tsx` (update notice)                                      | `<UpdateNotice />` at the end of the sidebar footer.                                                                                                              | Re-add the import and the element.                                               |
| `Dockerfile`, `docker-compose.yml` (update notice)                                       | A `JOURNAL_BUILD_COMMIT` build argument, kept as an environment variable in the image.                                                                            | Re-add the `ARG`/`ENV` pair and the compose `build.args`.                        |
| `packages/core/src/index.ts` (backtesting)                                               | `export * from "./backtest";` for the fork's `packages/core/src/backtest.ts`.                                                                                     | Re-add the export.                                                               |
| `apps/web/src/app/journal/[date]/page.tsx` (external analysis)                           | `<ExternalOpinions>` above "Ask about this day", appending to the note like recaps.                                                                               | Re-add the import and the element.                                               |
| `apps/web/src/server/market-data/http.ts`, `transport.ts`, `public-crypto.ts`            | Concurrent grid-aligned `windows()`, per-host `HOST_LIMITS`, hour-long cache for every source's past pages, Binance symbol details beside the candles.            | Keep upstream's adapters and re-add the pacing, paging and cache changes.        |
| `README.md` (canonical repository)                                                       | The clone URL points at `TheOlympusCloud/trade-journal`.                                                                                                          | Keep upstream's README and re-point the clone URL.                               |
| `SECURITY.md`, `package.json`, `components/shell.tsx`, `app/page.tsx` (canonical repo)   | The security report link, the root `repository` field, the sidebar's GitHub link and the edge-score formula link point at `TheOlympusCloud/trade-journal`.        | Keep upstream's version and re-point the link.                                   |
| `apps/web/package.json`, `pnpm-lock.yaml` (Vela pin)                                     | `@luxalgo/vela` pinned to exactly `0.7.8`: the chart fixes wrap its internals, and `tests/vela-contract.test.ts` checks they exist.                               | Keep the exact pin; change it only with a passing `vela-contract.test.ts`.       |
| `apps/web/tests/review-export.test.ts`                                                   | A 30 s timeout on the PDF export test (3.5 s alone, 7 s in a full run).                                                                                           | Keep upstream's test and re-add the timeout.                                     |

Nothing else upstream owns is changed: the add-ons create their own tables, and the only
schema upgrade in upstream files is the chart analyses' columns (`layers_json`,
`indicators_json`, `zones_json`, `plan_json`) in `migrate()` in `db/bootstrap.ts`. No
`next.config.ts` edits. The only dependencies added are single sign-on's (push uses Node's
crypto).

## Upstream merge of 2026-10-15

Upstream's 15 commits (OpenAI-compatible AI server, account currencies and conversion, XTB
`.xlsx` and IBKR Flex XML imports, Open/Close position CSVs, optional AI statement parsing,
notebook folder deletion, sectioned Settings, a concurrency-safe database setup) were merged
with these decisions:

- **AI providers** (`lib/ai-settings.ts`, `server/settings.ts`, `server/ai.ts`,
  `components/ai-settings.tsx`, `app/api/settings/route.ts`): four providers, Anthropic,
  OpenAI, Google Gemini (the fork's) and the OpenAI-compatible server (upstream's).
  `AI_KEY_ENVIRONMENT` lists each provider's key variables (none for a compatible server);
  `AiConnection` carries both `environmentKey` and `baseUrl`. `aiModel()` builds every
  provider's model through upstream's `languageModel`, and `aiFailure()` adds upstream's
  "server unreachable" message for a compatible server. AI statement parsing
  (`lib/ai-import.ts`) stays on OpenAI and Anthropic, as upstream wrote it: it needs PDF input
  and strict structured output.
- **Database setup**: upstream moved the column upgrades into `migrate()` in
  `db/bootstrap.ts`, run under one write lock; the fork's chart analysis columns moved there
  with them.
- **Imports**: `tradeToExecutions` keeps the fork's reconstruction facts and returns a pair;
  XTB drops them, since its source identity replaces them. `rowsToFills` keeps the fork's
  decimal comma reading, unknown side warning, earlier readings and file order alongside
  upstream's Open/Close position rows.
- **Accounts**: `server/account-data.ts` (clear, transfer, delete) also carries upstream's
  IBKR statement timezone: clearing forgets it, a transfer moves it (checked before the
  duplicate check) in an immediate transaction.
- **Pages**: upstream's layouts win (Settings sections with **Language** under General, the
  dashboard's currency groups replacing the fork's mixed-currency notice, drag-only card
  moves, the account form in a dialog, the trade rating and navigation) with every text
  through `t()`. Net ROI uses upstream's `netReturnOnEntry`. The trade replay keeps the
  fork's animated chart with upstream's icon controls, previous-candle button, counter and
  loading cover; `tests/replay-chart.test.ts` and `tests/trade-interactions.test.ts` read
  the revealed candles from the replay's data source instead of `setMarket` data.
- **Tests changed for the fork**: `ai-settings-ui.test.ts` (Gemini connection),
  `ai-import-ui.test.ts` (renders inside `PrivacyProvider`, since fees respect privacy
  mode).

## Upstream merge of 2026-12-07

Upstream's 15 commits up to `31b99fd` (broker-sdk 0.6.0 with Binance USDⓈ-M futures and Webull
sync, identical partial fills kept on sync and IBKR Flex XML, a Hyperliquid CSV importer,
manual trades with several targets at one price, the day P&L chart in the display timezone,
negative amounts after a currency symbol, the 0.2.0 package release) were merged with these
decisions:

- **Fill validation and manual fills** (`server/executions.ts`): `executionProblem` keeps the
  fork's UTC-offset rule for manual fills and adds upstream's checks on `occurrence` and
  `hashQuantity`. Manual fills are first stored as UTC instants, then upstream's
  `numberIdenticalFills` numbers identical legs, so one moment written two ways is still two
  legs (test: `manual-fills.test.ts`).
- **Fill type** (`packages/importers/src/types.ts`): `ImportedExecution` has the fork's
  `reconstruction` and upstream's `occurrence` and `hashQuantity`.
- **Amounts** (`packages/importers/src/numbers.ts`): upstream fixed its old `parseMoney`, which
  in the fork is `legacyParseMoney`. The legacy reader stays as earlier imports read values, so
  it still recognises their rows. The fix went into the fork's `parseMoney` instead: currency
  symbols and spaces are removed before parentheses and the sign are read, so `$(45.20)` is
  -45.2 (it was NaN). Both sides' tests are kept in `importers.test.ts`.
- **Manual trade entry** (`components/manual-trade-entry.tsx`): both sides refuse a partly
  filled leg. The fork's version stays, with its translated message; upstream's English-only
  hint is dropped.
- **Day page** (`app/journal/[date]/page.tsx`): both sides showed the intraday P&L chart in the
  journal's timezone the same way. Git kept both `formatTimestamp` imports; one was removed.
- **CHANGELOG**: both sides' entries are kept. The fork's line for the day chart's timezone
  gave way to upstream's (#61), which describes the same fix. Upstream's manual-leg and
  `$(45.20)` fixes came without an entry; the fork added one and extended another.

## Bug fixes in upstream code

The September 2026 audit (branch `chore/audit`) fixed bugs in upstream-owned files. They are
fixes, not add-ons, and are worth proposing upstream. On a merge conflict keep upstream's
structure and re-apply the fix; each one has a test that fails without it.

- **Security** (`server/api.ts`, `server/auth.ts`, `app/api/auth/route.ts`): cross-site
  changes refused, signed and expiring password sessions, a sign-in pause, 400 for malformed
  bodies, raw database errors kept out of responses. Tests: `api-security.test.ts`.
- **Reads after writes** (`lib/api-request.ts`, `lib/use-api.ts`): a refresh never joins a
  read started before it. Test: `api-request.test.ts`.
- **Importers and core** (`packages/importers/src/**`, `packages/core/src/metrics.ts`):
  MetaTrader 4 profit and swap, MT5 swap credits, decimal commas, TradeZella fees, sides and
  times, DAS short sells, ThinkorSwim options, fill order at one instant, UTC suffixes and
  dash dates (the contract-multiplier ROI fix is now upstream's `netReturnOnEntry`). Hashes stay stable; see "Parsing fixes and earlier
  imports" in `docs/importers.md`. Tests: the package test suites.
- **Accounts, trades and data** (`app/api/accounts/**`, `app/api/trades/**`,
  `app/api/playbooks/**`, `app/api/notes/**`, `app/api/journal/[date]`, `app/api/export`,
  `app/api/executions`, `app/api/settings`, `server/executions.ts`,
  `server/trades-query.ts`): transfers and deletes keep or clean every trade reference,
  hand validation, manual fills stored as UTC instants, spreadsheet-safe CSV export,
  multipliers rebuilt only when changed. Tests: `account-data`, `api-validation`,
  `manual-fills`, `export-data`, `multipliers`, `trade-status`.
- **Trade keys** (`server/rebuild.ts`, with `server/executions.ts`, `server/account-data.ts`
  and the fork's `server/fill-corrections.ts`): when a rebuild gives a trade a new key (fills
  earlier than its first one, from an import, a sync or a manual entry), `rebuildAccount`
  moves its annotations and references to the trade now holding its fills instead of deleting
  them, and removes the references of trades with no fills left. Corrections and fill deletes
  use that instead of their own copies; `ANNOTATIONS` lives in `rebuild.ts`. On a conflict keep
  upstream's rebuild and re-add the block after the upsert loop. Test: `trade-key-change`.
- **Pages** (dashboard, trades, trade detail, notebook, playbooks, progress, import, login,
  settings, accounts, reports; `components/manual-trade-entry.tsx`,
  `import-reconciliation.tsx`, `prop-firm-*.tsx`, `report-market-estimates.tsx`,
  `market-csv-settings.tsx`, `charts/daily-bars.tsx`): currency on the dashboard, labelled
  fields, keyboard and drop import, partial legs refused, typed numbers never clearing a
  value, the notebook's open note kept while searching, loading and error states, signed
  P&L, ids that work over plain http (`lib/random-id.ts`). Tests: `ai-ui`,
  `notebook-editor`, `random-id` and the page tests.

## Files the add-ons own

- Installable app: `app/manifest.ts`, `app/icons/[name]/route.tsx`, `app/apple-icon.tsx`,
  `app/icon.tsx` (the tab icon),
  `components/app-icon.tsx`, `lib/pwa.ts`, `instrumentation-client.ts`, `public/sw.js`.
- Background alerts and the Alerts page: `server/background-alerts/*` (with the preferences
  and `notification_log`), `instrumentation.ts`, `instrumentation-node.ts`, `app/api/alerts/**`,
  `app/alerts/page.tsx`, `components/alerts/*`, `components/background-alerts.tsx`,
  `lib/alert-messages.ts`, `lib/alert-preferences.ts`, `lib/indicator-alerts.ts` (RSI rules),
  `packages/core/src/indicators.ts` (RSI), tests `background-alerts.test.ts`,
  `alert-preferences.test.ts`, `indicator-urgent-alerts.test.ts`, `indicators.test.ts` and
  `web-push.test.ts`. The urgent alarm is mounted in `components/shell.tsx` (one line).
- Beta features (Settings, Beta features): `lib/beta-features.ts`, `server/beta-features.ts`
  (`betaGate` in the beta features' API routes, `betaEnabled` in their workers),
  `components/beta.tsx` (`BetaProvider` from `app/layout.tsx`, `BetaGate` on their pages),
  `components/beta-settings.tsx`, `app/api/beta/route.ts`, test `beta-features.test.ts`. They
  touch upstream files only through the provider in `app/layout.tsx`, a filter on `NAV` in
  `components/shell.tsx` and one section in `app/settings/page.tsx`.
- Single sign-on: `server/oidc/*` (configuration, provider client, sessions and login
  transactions in their own tables), `app/api/auth/oidc/**`, `app/api/auth/logout/route.ts`,
  `components/sign-out.tsx`, `lib/auth-redirect.ts`, `docs/authentication.md`, tests
  `oidc-auth.test.ts`, `oidc-config.test.ts` and `oidc-provider-fixture.ts`.
- AI chat: `server/ai-agent/*` (tools, chat turn, conversations in their own tables),
  `server/ai-stream.ts`, `app/api/ai/chat/**`, `components/journal-chat.tsx`,
  `components/ask-journal-chat.tsx`, `lib/ai-chat.ts`, `lib/ai-stream.ts`, `docs/ai-chat.md`,
  test `ai-chat.test.ts`. Scheduled digests: `server/ai-digests/*`, `app/api/ai/digests/**`,
  `components/ai-digests.tsx`, tests `ai-digests.test.ts` and `ai-provider-fixtures.ts`; the
  scheduler starts from `instrumentation-node.ts`.
- Explained alerts: `lib/alert-explain.ts`, test `alert-explain.test.ts`.
- Update notice (docs/updates.md): `server/update-check.ts`, `app/api/update/route.ts`,
  `components/update-notice.tsx`, test `update-check.test.ts`.
- Languages (docs/i18n.md): `lib/i18n.ts`, `lib/i18n/*` (the Spanish dictionaries),
  `components/i18n.tsx`, `components/language-settings.tsx`, `server/i18n.ts` (the `locale`
  setting), `app/api/locale/route.ts`, test `i18n.test.ts`.
- Trade corrections (docs/trade-corrections.md): `server/fill-corrections.ts` (its
  `fill_corrections` and `removed_fills` tables), `app/api/trades/[key]/fills/route.ts`,
  `lib/fill-editor.ts`, `components/trade-fills-editor.tsx`, `components/fill-corrections.tsx`,
  tests `fill-corrections.test.ts` and `fill-editor.test.ts`.
- Chart workspace (docs/charts.md#workspace): `app/charts/workspace/page.tsx`,
  `components/chart-workspace.tsx`, `components/workspace-symbol-search.ts`,
  `lib/chart-workspace.ts`, `server/chart-workspace/store.ts` (its `chart_workspaces` table),
  `app/api/chart-workspace/route.ts`, `components/workspace-overlays.ts`, test `chart-workspace.test.ts`.
- Watchlist (docs/charts.md#watchlist): `lib/watchlist.ts`, `server/market-data/quotes.ts`,
  `server/market-data/latest.ts`, `app/api/market-data/quotes/route.ts`,
  `components/watchlist-panel.tsx`, `lib/chart-extra-symbols.ts`, test `watchlist.test.ts`. It replaced the fork's
  multiview on the Charts page.
- Backtesting (docs/backtesting.md): `packages/core/src/backtest.ts` (the fill engine and
  report), `lib/backtest-session.ts`, `lib/backtest-replay.ts`, `lib/backtest-strategies.ts`,
  `server/backtest/*` (its `backtest_sessions` table), `app/api/backtests/**`,
  `app/backtest/**`, `components/backtest/*`, `lib/pine-ai.ts`, `app/api/ai/pine-script/route.ts`,
  test `pine-ai.test.ts`.
- External analysis (docs/external-analysis.md): `lib/youtube.ts`, `lib/external-summary.ts`,
  `server/external-analysis/*` (its own tables; scheduler started from `instrumentation-node.ts`),
  `app/api/external/**`, `app/external/page.tsx`, components `external-summary-view.tsx` and
  `external-opinions.tsx`, the chat's `external_opinions` tool, tests `youtube`,
  `youtube.live`, `external-analysis` and `external-summary`.
- Video intelligence (docs/video-intelligence.md): `packages/core/src/claims.ts`,
  `lib/video-claims.ts`, `lib/video-intelligence.ts`, `server/video-intelligence/*` (its
  `vi_*` tables; worker started from `instrumentation-node.ts`), `app/api/video-intelligence/**`,
  `app/video-intelligence/**`, `components/video-intelligence/*`, tests `claims` and
  `video-intelligence`. It plugs into upstream files only through `export * from "./claims"`
  in `packages/core/src/index.ts`, a `NAV` entry in `components/shell.tsx`, and the optional
  `onUsage` callback of `runAiObject` (`server/ai-structured.ts`, fork code).
- Strategy research (docs/strategy-research.md, docs/trading/): `packages/core/src/research/*`
  (exported as the `research` namespace), `lib/strategy-research.ts`, `lib/i18n/strategy-research.ts`,
  `server/strategy-research/*` (its `sr_*` tables; worker started from `instrumentation-node.ts`),
  `app/api/research/**`, `app/research/**`, `components/strategy-research/*`,
  `scripts/research/reference.py`, tests `research`, `research-evaluate`, `strategy-research` and
  `strategy-research.live`. It plugs into upstream files only through
  `export * as research from "./research"` in `packages/core/src/index.ts`, a `NAV` entry in
  `components/shell.tsx`, the `strategy` alert kind in `lib/alert-preferences.ts` and a
  `fapi.binance.com` entry in `HOST_LIMITS` (`server/market-data/transport.ts`).
- BTC metrics (docs/btc-metrics.md): `packages/core/src/{mvrv-bands,ytd-roi,fear-greed}.ts`, `server/btc-metrics.ts`,
  `app/api/btc-metrics/**`, `app/btc-metrics/page.tsx`, `components/btc-metrics/*`,
  `lib/btc-metrics.ts`, `lib/i18n/btc-metrics.ts`, tests `mvrv-bands`, `ytd-roi`, `fear-greed` and `btc-metrics`. It plugs into
  upstream files only through `export * from` `./mvrv-bands`, `./ytd-roi` and `./fear-greed` in `packages/core/src/index.ts` and a
  `NAV` entry in `components/shell.tsx`.
- AI coaching (docs/ai-coaching.md): `packages/core/src/behaviour.ts`; `lib/{lesson-tracking,trade-context,goals,plan-draft,note-search,trade-snapshot}.ts`;
  `server/{ai-structured,ai-images,lessons,trade-context,goals,note-search}.ts` (goals and note passages in their own
  tables); `app/api/{behaviour,lessons,goals,notes-search}/**` and
  `app/api/ai/{playbook-check,suggest-labels,suggest-mapping,structure-note,plan-draft,chart-levels,suggest-goals,period-review}/**`;
  components `behaviour-patterns`, `recurring-lessons`, `period-reviews`, `note-search`, `label-suggestions`, `voice-memo`,
  `plan-draft`, `screenshot-levels`; tests `behaviour`, `lesson-tracking`, `trade-context`, `goals`, `plan-draft`,
  `note-search`, `ai-actions`.
- Fork code they plug into (the chart section, not upstream): one `<BackgroundAlerts>` element in
  `app/charts/page.tsx`, and the process-wide feed map in `server/market-data/live.ts`.

## If upstream adds the same Next.js convention files

Next.js allows one `instrumentation.ts`, one `instrumentation-client.ts` and one
`app/manifest.ts`. If upstream adds its own, merge by calling both: keep upstream's `register()`
body and add `await import("./instrumentation-node")` for the Node runtime; append the service
worker registration to upstream's client file; and prefer upstream's manifest, keeping the
`/icons/*` entries if it has none.
