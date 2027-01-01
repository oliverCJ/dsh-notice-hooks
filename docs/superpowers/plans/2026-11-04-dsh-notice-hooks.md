# DSH Notice Hooks Plugin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and install a standalone DSH plugin that maps AI lifecycle events to Codex/Claude-style Hooks and safely executes explicitly enabled external commands configured in `~/.dsh/hook.json`.

**Architecture:** A Host-side immutable config store feeds an event adapter and bounded non-shell process runner; a small loopback API lets a Client Settings section toggle only each Hook's `enabled` field. Event dispatch is fire-and-forget and fail-closed, with every route, watcher, timer, listener, and child process disposed through Cordis lifecycle hooks.

**Tech Stack:** Node.js `>=24.9.0`, pnpm `11.28.5`, ESM, strict TypeScript, Cordis, DSH session APIs, React 18, Schemastery, `string-argv`, Vitest, tsdown.

**Spec:** `docs/superpowers/specs/2026-11-04-dsh-notice-hooks-design.md`

## Global Constraints

- Package name, Cordis plugin ID, Settings section ID: `dsh-notice-hooks`.
- Default configuration path: `~/.dsh/hook.json`; API prefix: `/dsh-notice-hooks`.
- Support exactly the 11 events listed in the spec, with `source: "deepseek-harness"` and schema version `1`.
- A Hook runs only when `enabled` is the literal boolean `true`; no separate approval store.
- Parse the single `command` string into argv and always spawn with `shell: false`.
- Never interpolate event, model, tool, session, or user data into argv; stdin is the only full-payload transport.
- No retries, queue, persistent history, built-in notification channel, raw JSON editor, or `cc-notice` code.
- Hook failures must not throw into DSH, block its events, or alter Agent/tool outcomes.
- Defaults and bounds: `timeoutMs=10000` (`100..60000`), `maxConcurrent=1` (`1..4`), 64 KiB capture per output stream, 128 KiB serialized payload, 100 ms watcher coalescing.
- All visible Settings copy must be available in English and Simplified Chinese.
- Do not modify `/Users/work/working/node/dsh-hooks`, `/Users/work/working/node/cc-notice`, or `/Users/work/working/node/deepseek-harness`.

## Review Focus

- A quoted executable path plus arguments must split correctly while `|`, `&&`, `$()`, redirection, and glob characters remain inert argv data; Task 1 pins this.
- A partial, malformed, symlinked, or stale-revision config write must fail closed; Task 4 pins detection of newer file content before the final replacement check. The spec documents the portable conditional-rename limitation.
- Large/circular tool payloads must serialize deterministically under 128 KiB without throwing into the event listener; Task 2 pins this.
- Disable, removal, timeout, and plugin disposal must terminate all descendants without transferring state when Hooks are reordered; Task 3 pins this.
- Duplicate DSH lifecycle signals must not emit duplicate Hook events, and unknown event variants must be ignored; Task 5 pins this.

---

## File Structure

- `src/config.ts`: public Hook schema, validation, defaults, matcher compilation, flattening, and JSON-preserving enable mutation.
- `src/command.ts`: deterministic command-string-to-argv parsing and rejected empty/operator-only forms.
- `src/payload.ts`: stable stdin payload types, bounded normalization, and serialization.
- `src/events.ts`: DSH session lifecycle classification and event-specific matcher values.
- `src/runner.ts`: spawn, stdin, capture, concurrency, timeout, cancellation, stats, and process-tree teardown.
- `src/config-store.ts`: config creation/loading/watching, immutable state/revisions, atomic writes, subscriptions, and disposal.
- `src/server.ts`: guarded loopback status/reload/enable routes.
- `src/index.ts`: Cordis composition, dispatch, subscriptions, reconciliation, and cleanup.
- `src/types.ts`: narrow DSH service/event module augmentation shared by Host modules.
- `src/client/api.ts`: typed Host API client.
- `src/client/i18n.ts`: English and Simplified Chinese copy selection.
- `src/client/settings-section.tsx`: operational Hook list and states.
- `src/client/index.ts`: `settings.section` registration and stylesheet lifecycle.
- `src/client/settings-section.module.css`: compact Settings layout.
- `examples/capture-hook.mjs`: stdin capture example.
- `examples/hook.json`: disabled example configuration.
- `test/*.spec.ts(x)`: one focused suite per production responsibility plus real-composition coverage.

### Task 1: Package Scaffold, Config Contract, And Command Parsing

**Files:**
- Create: `package.json`
- Create: `pnpm-lock.yaml` (generated)
- Create: `tsconfig.json`
- Create: `tsconfig.client.json`
- Create: `tsconfig.test.json`
- Create: `vitest.config.ts`
- Create: `tsdown.config.ts`
- Create: `cordis.patch.yml`
- Create: `.gitignore`
- Create: `src/config.ts`
- Create: `src/command.ts`
- Create: `test/config.spec.ts`
- Create: `test/command.spec.ts`

**Interfaces:**
- Produces: `HOOK_EVENTS`, `HookEvent`, `HookDocument`, `ResolvedHook`, `ParsedHookConfig`, `parseHookConfig(input: unknown): ParsedHookConfig`, `setHookEnabled(input: unknown, id: string, enabled: boolean): unknown`, and `parseCommandLine(command: string): readonly [string, ...string[]]`.
- Produces package scripts: `test`, `typecheck`, `typecheck:test`, `build`, and `check`.

- [ ] **Step 1: Write failing schema tests in `test/config.spec.ts`**

Assert the approved example parses to one flattened Hook with `timeoutMs: 10000`, `maxConcurrent: 1`, a compiled case-insensitive matcher, and preserved unknown metadata. Assert missing `enabled` resolves false, and reject version mismatch, unknown event, malformed matcher, empty command, timeout/concurrency bounds, and globally duplicate IDs.

- [ ] **Step 2: Write failing parsing tests in `test/command.spec.ts`**

Assert `"/Applications/My Tool/bin/hook" --event "Pre Tool"` yields three argv entries. Assert metacharacters in `echo "$(touch /tmp/pwn)" "a|b" "x&&y"` remain literal arguments and no shell is invoked. Reject empty/whitespace-only input and NUL bytes.

- [ ] **Step 3: Run focused tests and verify RED**

Run: `pnpm exec vitest run test/config.spec.ts test/command.spec.ts`
Expected: FAIL because `src/config.ts` and `src/command.ts` do not exist.

- [ ] **Step 4: Create package/build metadata**

Use the exact runtime and scripts from Global Constraints. Export Host `lib/index.js`, Client `lib/client.js`, package metadata, and a bundle patch that inserts `{ id: dsh-notice-hooks, name: dsh-notice-hooks }`. Bundle Client as a DSH `window.__ModuleLoader__` closure with React externals.

- [ ] **Step 5: Implement config and command interfaces**

Use explicit unknown-value guards for the JSON contract and `string-argv` for tokenization. Reject only structurally invalid input; keep shell-looking tokens as inert argv strings. Preserve unknown JSON fields in `setHookEnabled` while changing exactly the matching Hook's boolean.

- [ ] **Step 6: Run Task 1 checks and verify GREEN**

Run: `pnpm exec vitest run test/config.spec.ts test/command.spec.ts && pnpm run typecheck:test`
Expected: both suites pass and TypeScript exits 0.

- [ ] **Step 7: Commit**

```bash
git add package.json pnpm-lock.yaml tsconfig*.json vitest.config.ts tsdown.config.ts cordis.patch.yml .gitignore src/config.ts src/command.ts test/config.spec.ts test/command.spec.ts
git commit -m "feat: define hook configuration contract"
```

### Task 2: Stable Payloads And DSH Event Classification

**Files:**
- Create: `src/payload.ts`
- Create: `src/events.ts`
- Create: `src/types.ts`
- Create: `test/payload.spec.ts`
- Create: `test/events.spec.ts`

**Interfaces:**
- Consumes: `HookEvent` from Task 1.
- Produces: `HookPayload`, `HookInvocation`, `serializePayload(payload: HookPayload): string`, `matchInvocation(invocation: HookInvocation, matcher: RegExp): boolean`, `classifySessionEvent(session: SessionLike, event: unknown): HookInvocation | undefined`, `sessionCreatedInvocation(session: SessionLike): HookInvocation`, and `sessionDisposedInvocation(session: SessionLike): HookInvocation`.

- [ ] **Step 1: Write failing payload tests**

Snapshot the complete snake_case shape with all absent optional fields as `null`. Assert structured tool input/response survives; circular objects become bounded diagnostic strings; oversized text and serialized payload stay at or below 128 KiB without throwing.

- [ ] **Step 2: Write failing event tests**

Use minimal session/event fixtures to cover all 11 mappings and matcher values from the spec. Assert successful and failed tool results split correctly, direct user messages alone emit `UserPromptSubmit`, root/child sessions split lifecycle events, error turn reasons emit `StopFailure`, unknown events return `undefined`, and case-insensitive matcher behavior is exact.

- [ ] **Step 3: Run focused tests and verify RED**

Run: `pnpm exec vitest run test/payload.spec.ts test/events.spec.ts`
Expected: FAIL because payload/event modules do not exist.

- [ ] **Step 4: Implement bounded payload normalization**

Define exact stable keys from the spec. Use safe JSON normalization with cycle detection, per-value truncation, and a final deterministic size-reduction pass before appending one newline.

- [ ] **Step 5: Implement event classification**

Adapt only emitted/post-commit session events and session lifecycle events. Keep any tool-call pairing state keyed by session and call ID, expose an explicit session cleanup function, and never throw for unknown DSH data.

- [ ] **Step 6: Run Task 2 checks and verify GREEN**

Run: `pnpm exec vitest run test/payload.spec.ts test/events.spec.ts && pnpm run typecheck:test`
Expected: both suites pass and TypeScript exits 0.

- [ ] **Step 7: Commit**

```bash
git add src/payload.ts src/events.ts src/types.ts test/payload.spec.ts test/events.spec.ts
git commit -m "feat: map dsh lifecycle hook payloads"
```

### Task 3: Bounded Non-shell Process Runner

**Files:**
- Create: `src/runner.ts`
- Create: `test/fixtures/child-process.mjs`
- Create: `test/runner.spec.ts`

**Interfaces:**
- Consumes: `ResolvedHook`, `parseCommandLine`, `HookPayload`, and `serializePayload`.
- Produces: `HookRunner`, `HookRunResult`, and `createHookRunner(options?: HookRunnerOptions): HookRunner`; methods are `run(hook, payload)`, `cancel(id)`, `reconcile(enabledIds)`, `stats()`, and `dispose()`.

- [ ] **Step 1: Write failing mocked-spawn tests**

Assert the runner calls `spawn(executable, args, { shell: false, detached: process.platform !== 'win32', stdio: ['pipe','pipe','pipe'] })`, writes exactly one newline-terminated payload, honors session cwd when available, skips above `maxConcurrent`, captures at most 64 KiB per stream, and logs spawn/non-zero/stream errors without throwing.

- [ ] **Step 2: Write failing timer and lifecycle tests**

With fake timers, assert timeout terminates the Hook and releases its slot. Assert `cancel`, `reconcile`, and `dispose` terminate only the intended stable IDs, clear timers/state, and a reordered Hook list cannot transfer concurrency state.

- [ ] **Step 3: Write failing real process-tree test**

Use `test/fixtures/child-process.mjs` to spawn a descendant, then verify timeout/dispose makes both parent and descendant unavailable. Gate platform-specific assertions but exercise POSIX group kill on macOS/Linux and Windows tree-kill command construction on Windows.

- [ ] **Step 4: Run focused tests and verify RED**

Run: `pnpm exec vitest run test/runner.spec.ts`
Expected: FAIL because `src/runner.ts` does not exist.

- [ ] **Step 5: Implement the runner**

Track children and timers by Hook ID. Drain streams even after capture caps. For POSIX use a detached group and negative PID termination with direct-child fallback; for Windows invoke `taskkill /pid <pid> /T /F`. Make every external callback exception-safe.

- [ ] **Step 6: Run Task 3 checks and verify GREEN**

Run: `pnpm exec vitest run test/runner.spec.ts && pnpm run typecheck:test`
Expected: all runner tests pass with no surviving fixture process.

- [ ] **Step 7: Commit**

```bash
git add src/runner.ts test/runner.spec.ts test/fixtures/child-process.mjs
git commit -m "feat: execute hooks with bounded processes"
```

### Task 4: Fail-closed Configuration Store

**Files:**
- Create: `src/config-store.ts`
- Create: `test/config-store.spec.ts`

**Interfaces:**
- Consumes: `ParsedHookConfig`, `parseHookConfig`, and `setHookEnabled`.
- Produces: `HookConfigState`, `HookConfigStore`, `resolveHookConfigPath(home?: string): string`, and `openHookConfigStore(options): Promise<HookConfigStore>`; methods are `state()`, `subscribe(listener)`, `reload()`, `setEnabled(id, enabled, expectedRevision)`, and `dispose()`.

- [ ] **Step 1: Write failing load-state tests**

In temporary homes, assert a missing file is created as version 1/empty Hooks with owner-only mode, valid JSON publishes flattened Hooks, malformed JSON/schema publishes no executable Hooks plus a visible error, and a symlink/non-regular target is rejected.

- [ ] **Step 2: Write failing watcher tests**

Assert parent-directory rename-save reloads after 100 ms, duplicate notifications with equal hashes do not increment revision, invalid replacement fails closed, a later valid replacement recovers, and disposal closes the watcher/timer.

- [ ] **Step 3: Write failing atomic-mutation tests**

Assert `setEnabled` preserves unrelated/unknown fields, writes via same-directory temporary rename with mode `0600`, increments revision once, rejects a stale expected revision with a typed conflict, and does not overwrite externally changed content.

- [ ] **Step 4: Run focused tests and verify RED**

Run: `pnpm exec vitest run test/config-store.spec.ts`
Expected: FAIL because `src/config-store.ts` does not exist.

- [ ] **Step 5: Implement the config store**

Serialize reload/write transitions, hash raw bytes, validate before publish, watch the parent directory, and expose immutable snapshots. On any invalid/non-regular target publish `hooks: []` and retain the diagnostic, rather than running last-known-good commands.

- [ ] **Step 6: Run Task 4 checks and verify GREEN**

Run: `pnpm exec vitest run test/config-store.spec.ts && pnpm run typecheck:test`
Expected: config-store suite passes and leaves no watcher or temporary file behind.

- [ ] **Step 7: Commit**

```bash
git add src/config-store.ts test/config-store.spec.ts
git commit -m "feat: add fail-closed hook config store"
```

### Task 5: Host API And Cordis Composition

**Files:**
- Create: `src/server.ts`
- Create: `src/index.ts`
- Create: `test/server.spec.ts`
- Create: `test/index.spec.ts`
- Modify: `src/types.ts`

**Interfaces:**
- Consumes: config store, event adapter, matcher, payload serializer, and runner interfaces from Tasks 1-4.
- Produces: `registerHookRoutes(webServer, dependencies): () => void`, Cordis `name`, `inject`, and `apply(ctx): Promise<void>`.

- [ ] **Step 1: Write failing route tests**

Assert `GET /dsh-notice-hooks/status`, `POST /dsh-notice-hooks/reload`, and `PUT /dsh-notice-hooks/hooks/:id/enabled` envelopes. Pin loopback/same-origin checks, JSON content type, body limit, unknown ID 404, malformed body 400, stale revision 409, and unexpected store error 500 without leaking stack traces.

- [ ] **Step 2: Write failing composition tests**

Compose the plugin with a real Cordis context and test services. Assert listeners register for `session/event`, `session/created`, and `session/disposed`; Web routes register only when `webServer` exists; matched enabled Hooks dispatch once; disabled/unmatched/unknown events do not; invalid reload cancels active Hooks; disposal unregisters routes/listeners, clears event pairing state, closes the store, and disposes the runner.

- [ ] **Step 3: Add duplicate-signal and isolation tests**

Assert one durable DSH event yields one Hook invocation even when unrelated agent status signals occur. Make runner/store/logger throw from test doubles and assert the DSH listener still returns normally and a subsequent event is processed.

- [ ] **Step 4: Run focused tests and verify RED**

Run: `pnpm exec vitest run test/server.spec.ts test/index.spec.ts`
Expected: FAIL because Host API and entrypoint do not exist.

- [ ] **Step 5: Implement guarded routes**

Reuse the narrow structural `webServer.register({ kind: 'prefix', path, handler })` contract. Bound request bodies and return typed JSON envelopes. Do not expose stdout/stderr content in status.

- [ ] **Step 6: Implement Cordis wiring**

Open the default store, subscribe runner reconciliation, dispatch current snapshot Hooks by event/matcher, and register all cleanup with `ctx.effect`/`ctx.on`. Do not register `tools/execute` waterfall listeners or a model-facing system-prompt section.

- [ ] **Step 7: Run Task 5 checks and verify GREEN**

Run: `pnpm exec vitest run test/server.spec.ts test/index.spec.ts && pnpm run typecheck:test`
Expected: route and real-composition tests pass.

- [ ] **Step 8: Commit**

```bash
git add src/server.ts src/index.ts src/types.ts test/server.spec.ts test/index.spec.ts
git commit -m "feat: compose hook host and settings api"
```

### Task 6: Settings Section And Localized Client

**Files:**
- Create: `src/client/api.ts`
- Create: `src/client/i18n.ts`
- Create: `src/client/settings-section.tsx`
- Create: `src/client/settings-section.module.css`
- Create: `src/client/css-modules.d.ts`
- Create: `src/client/index.ts`
- Create: `test/client-api.spec.ts`
- Create: `test/client-settings.spec.tsx`
- Create: `test/client-index.spec.ts`

**Interfaces:**
- Consumes: status and mutation wire shapes from Task 5.
- Produces: `fetchHookStatus`, `setHookEnabled`, `reloadHookConfig`, locale copy selector, `HookSettingsSection`, and Client `apply(ctx)`.

- [ ] **Step 1: Write failing Client API tests**

Assert correct methods/paths/bodies, status envelope parsing, 409 conflict preservation, and network/HTTP/envelope errors become typed UI results rather than uncaught exceptions.

- [ ] **Step 2: Write failing Settings component tests**

Assert loading, empty, loaded rows, malformed config, Host unavailable, stale conflict, and mutation failure states in both locales. Assert each row has an accessible switch, event/ID/command text, stable dimensions, and toggling sends the row ID plus current revision then refreshes state.

- [ ] **Step 3: Write failing slot lifecycle tests**

Assert registration at `settings.section` with ID `dsh-notice-hooks`, localized label, cleanup unregisters the slot and injected stylesheet, and repeated HMR apply/dispose does not duplicate either.

- [ ] **Step 4: Run focused tests and verify RED**

Run: `pnpm exec vitest run test/client-api.spec.ts test/client-settings.spec.tsx test/client-index.spec.ts`
Expected: FAIL because Client modules do not exist.

- [ ] **Step 5: Implement API, i18n, and Settings UI**

Use a compact unframed settings layout, row switches for the binary permission, a reload icon button with tooltip, visible config path/load diagnostics, and no raw editor. Keep text inside responsive rows at narrow and desktop widths.

- [ ] **Step 6: Implement Client slot registration**

Register through `ctx.slots.inject`/`register`, inject bundled CSS once, and remove both on Cordis disposal. Keep apply failures logged rather than thrown into Web shell boot.

- [ ] **Step 7: Run Task 6 checks and verify GREEN**

Run: `pnpm exec vitest run test/client-api.spec.ts test/client-settings.spec.tsx test/client-index.spec.ts && pnpm run typecheck && pnpm run typecheck:test`
Expected: Client suites and both TypeScript programs pass.

- [ ] **Step 8: Commit**

```bash
git add src/client test/client-api.spec.ts test/client-settings.spec.tsx test/client-index.spec.ts
git commit -m "feat: add per-hook settings controls"
```

### Task 7: Examples, Documentation, Packaging, Installation, And Live Verification

**Files:**
- Create: `README.md`
- Create: `README.zh.md`
- Create: `LICENSE`
- Create: `examples/capture-hook.mjs`
- Create: `examples/hook.json`
- Modify: `package.json`
- Test: all `test/**/*.spec.ts(x)`

**Interfaces:**
- Consumes: complete plugin from Tasks 1-6.
- Produces: installable DSH bundle and documented third-party Hook contract.

- [ ] **Step 1: Write the executable capture example and its failing integration test**

The test launches `examples/capture-hook.mjs <output-file>`, sends a sample payload, and asserts the exact JSON was atomically captured. It then runs through `HookRunner` to prove the example works with the real command parser/stdin path.

- [ ] **Step 2: Run the integration test and verify RED**

Run: `pnpm exec vitest run test/example-integration.spec.ts`
Expected: FAIL because the example and test target do not yet exist.

- [ ] **Step 3: Add docs and examples**

Document installation, `~/.dsh/hook.json`, all 11 events/matcher values, exact stdin fields, quoting and explicit-shell behavior, enable semantics, Settings behavior, limits, troubleshooting, and an independent-consumer example. Ship `examples/hook.json` with every Hook disabled.

- [ ] **Step 4: Complete package metadata and build**

Include only `lib`, `cordis.patch.yml`, examples, READMEs, and license. Run: `pnpm run check`.
Expected: all tests/typechecks pass and `lib/index.js`, declarations, and `lib/client.js` exist.

- [ ] **Step 5: Inspect the packed artifact**

Run: `pnpm pack --dry-run`.
Expected: no source tests, temporary files, local absolute paths, or unrelated repository content; all runtime files and examples are present.

- [ ] **Step 6: Install through DSH bundle management**

Use `plugin_manager list_bundles`, then install the local package spec through `plugin_manager install_bundle`, approving only required local build scripts if the manager reports them. Confirm the bundle is enabled and no DSH engine/version exemption is needed.

- [ ] **Step 7: Verify current Host and Client integration**

Use Cordis Inspect to confirm the Host plugin is composed, its three routes/services are healthy, and `settings.section` contains `dsh-notice-hooks`. Rebuild the affected Client artifact as required by the active DSH checkout/profile and refresh the existing GUI at `http://127.0.0.1:63736`; do not start a replacement server.

- [ ] **Step 8: Perform real enabled/disabled/failure verification**

Back up any pre-existing `~/.dsh/hook.json`, install a temporary capture Hook, trigger a supported event with a real tool call, and assert payload capture. Toggle it off through the Host API/Settings and assert a later event is not captured. Configure a non-zero and timeout fixture and assert subsequent DSH tool calls still work. Restore the user's original config exactly.

- [ ] **Step 9: Run final verification**

Run: `pnpm run check` and the focused live smoke script.
Expected: clean exit 0, no live children/watchers from tests, no unexpected DSH log errors, and the Settings section remains usable at desktop and narrow widths.

- [ ] **Step 10: Request whole-branch code review and address findings**

Use the `requesting-code-review` skill with the design, plan, diff, and verification output. For each accepted finding, add a regression test before the fix and rerun `pnpm run check`.

- [ ] **Step 11: Commit**

```bash
git add README.md README.zh.md LICENSE examples package.json pnpm-lock.yaml test/example-integration.spec.ts
git commit -m "docs: ship dsh hook plugin"
```

## Self-review Result

- Spec coverage: every goal/non-goal, event, config bound, payload field, Settings behavior, cleanup path, package artifact, and live verification requirement maps to Tasks 1-7.
- Step scan: each task has an explicit RED command, one implementation boundary, a GREEN command, and a commit; no task depends on an undefined neighboring symbol.
- Type consistency: `ResolvedHook`, `HookInvocation`, `HookPayload`, `HookRunner`, and `HookConfigStore` flow in one direction through Tasks 1-5; Client consumes only Task 5 wire shapes.
- Review Focus: all five high-risk classes have named tests in their owning tasks.
- Proportion: implementation details are limited to contracts and pinned safety behavior; algorithms remain with each implementer.
