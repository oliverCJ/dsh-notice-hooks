# DSH Notice Hooks Plugin Design

## Summary

`dsh-notice-hooks` is a standalone, deliberately small DeepSeek Harness Cordis plugin. It observes durable DSH lifecycle events, translates them to a stable Codex/Claude-style Hook contract, and launches explicitly enabled external commands without allowing Hook failures to affect the Agent loop.

The plugin uses `~/.dsh/hook.json` as its only Hook configuration file. Its Settings section exposes load state and one enable/disable switch per Hook. It does not provide notification channels, a history database, retries, a general JSON editor, Feishu/Webhook integrations, or application-specific behavior.

`dsh-hooks` is an implementation reference only. No source is copied wholesale and no existing repository is modified.

## Goals

- Trigger external scripts or applications from AI work-status changes.
- Present a familiar matcher-group configuration shape to Codex/Claude Hook users.
- Deliver one stable JSON payload on stdin for every invocation.
- Keep command execution bounded, asynchronous, non-shell, and isolated from DSH failures.
- Let users enable or disable every Hook independently in DSH Settings.
- Hot-reload `~/.dsh/hook.json` and save Settings changes atomically.
- Provide a generic contract that applications such as `cc-notice` can adapt independently.

## Non-goals

- Modifying or embedding `cc-notice`.
- Supporting shell syntax directly in `command`.
- Blocking, replacing, approving, or changing DSH tool execution.
- Returning Hook output to the model or Agent.
- Retries, execution queues, persistent run history, notification transports, or a full config editor.
- Compatibility with the profile-local `dsh-hooks` YAML schema.

## Package And Runtime

- Source directory: `/Users/work/working/node/dsh-notice-hooks`
- npm package and Cordis plugin ID: `dsh-notice-hooks`
- Host runtime: ESM, Node.js `>=24.9.0`, strict TypeScript
- Package manager: pnpm `11.28.5`
- Client runtime: React 18 and DSH `settings.section`
- Default config path: `~/.dsh/hook.json`
- API prefix: `/dsh-notice-hooks`
- Settings section ID: `dsh-notice-hooks`

The plugin depends on DSH session events and treats the Web server as optional. Hook execution continues in headless profiles; the Settings section and Host API are registered only when their services exist.

## Hook Configuration

```json
{
  "version": 1,
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "bash|write",
        "hooks": [
          {
            "id": "notify-tool-use",
            "type": "command",
            "command": "/usr/local/bin/my-hook --event PreToolUse",
            "enabled": true,
            "timeoutMs": 10000,
            "maxConcurrent": 1
          }
        ]
      }
    ]
  }
}
```

### Schema

- Root `version` must equal `1`.
- Root `hooks` is an object keyed by supported Hook event.
- Each event contains matcher groups.
- `matcher` is optional; an absent or empty matcher matches all payloads.
- Each matcher group contains one or more command Hooks.
- `id` is required, non-empty, and globally unique across the file.
- `type` must equal `command`.
- `command` is a non-empty command line no longer than 8192 characters.
- `enabled` defaults to `false`; only the literal value `true` permits execution.
- `timeoutMs` defaults to `10000` and must be an integer from `100` through `60000`.
- `maxConcurrent` defaults to `1` and must be an integer from `1` through `4`.
- Unknown root and Hook fields are preserved by Settings writes so another producer can add metadata safely.
- Unknown events and malformed known-event entries are rejected; the entire snapshot fails closed.

The file is authoritative configuration, not a security boundary. The selected permission model is operational enablement: editing a Hook to `enabled: true` grants execution. There is no separate approval or executable fingerprint store.

## Command Parsing And Execution

`command` is parsed with a maintained argv parser. Quoted arguments and paths containing spaces are supported. The parser output is executed as:

```ts
spawn(argv[0], argv.slice(1), { shell: false, ...options })
```

Shell operators, redirections, command substitution, glob expansion, and environment expansion are not interpreted. A user who intentionally needs shell behavior must make the shell explicit, for example `bash -lc '...'`.

No payload value is interpolated into the command line. The complete payload is written once to stdin as UTF-8 JSON followed by a newline. stdout and stderr are drained continuously and retained only up to 64 KiB per stream for diagnostics.

Execution is fire-and-observe:

- DSH listeners dispatch without awaiting process completion.
- Spawn errors, non-zero exits, timeouts, and stream errors are logged and never thrown into DSH.
- There are no retries and no queue.
- When one Hook reaches `maxConcurrent`, new matching invocations are skipped.
- Every process is indexed by stable Hook ID.
- Disabling/removing a Hook, invalidating the configuration, or unloading the plugin terminates its active process tree.
- Timeout termination targets the POSIX process group and the Windows process tree.

## Supported Events

| Hook event | DSH source | Matcher value |
| --- | --- | --- |
| `SessionStart` | root `session/created` | session origin/source |
| `SubagentStart` | child `session/created` | agent type/preset |
| `UserPromptSubmit` | direct `session/event: user/message` | message source |
| `PreToolUse` | `session/event: tool/call` | tool name |
| `PostToolUse` | successful `session/event: tool/result` | tool name |
| `PostToolUseFailure` | failed `session/event: tool/result` | tool name |
| `PermissionRequest` | `session/event: approval/asked` | requested tool/type |
| `Stop` | non-error `session/event: turn/end` | end reason |
| `StopFailure` | error `session/event: turn/end` | end reason |
| `SessionEnd` | root `session/disposed` | disposal reason |
| `SubagentStop` | child `session/disposed` | agent type/preset |

Matchers are case-insensitive regular expressions tested against exactly the value in the table. Invalid regular expressions reject the snapshot. An empty matcher matches every payload for that event.

Only post-commit or emit-style lifecycle events are observed. The plugin does not register a waterfall listener that could stall or replace a DSH tool call.

## Stdin Payload

Every event emits one object with stable snake_case keys:

```json
{
  "schema_version": 1,
  "source": "deepseek-harness",
  "hook_event_name": "PreToolUse",
  "session_id": "...",
  "cwd": "...",
  "timestamp": "2026-11-04T12:00:00.000Z",
  "turn_id": "1",
  "agent_id": "...",
  "agent_type": "main",
  "tool_name": "bash",
  "tool_use_id": "...",
  "tool_input": {},
  "tool_response": null,
  "prompt": null,
  "last_assistant_message": null,
  "reason": null,
  "error": null
}
```

Absent optional values are represented as `null` so consumers receive a predictable shape. `tool_input` and `tool_response` preserve structured JSON where DSH provides it and otherwise use a string. Individual text values are truncated deterministically and the serialized payload is capped at 128 KiB.

The compatibility boundary for third-party applications is the event name, `source: "deepseek-harness"`, and this stdin object. The plugin has no knowledge of a consumer's relay executable or internal event mapping.

## Configuration Store

The store owns an immutable current snapshot and a monotonically increasing revision.

- Resolve the default from the user's home directory; tests can inject another path.
- Create a missing file as `{ "version": 1, "hooks": {} }` with owner-only permissions where supported.
- Watch the parent directory so atomic rename saves are detected.
- Coalesce filesystem notifications for 100 ms.
- Parse and validate the whole document before publishing a snapshot.
- On invalid JSON or schema, publish a load error, stop new dispatches, and cancel active Hook processes.
- Settings writes require the caller's expected revision and reject content changed before the final pre-replacement hash check.
- A stale revision returns HTTP 409. Portable Node.js filesystem APIs cannot make rename conditional, so an uncooperative writer in the final hash-check-to-rename window remains a documented race.
- Writes use a same-directory temporary file, fsync/close, rename, and owner-only mode.
- Self-generated watcher notifications are harmless because equal content hashes do not increment the revision.
- Store watchers, timers, and subscriptions are disposed with the plugin.

## Host API And Settings

The Host API is intentionally small:

- `GET /dsh-notice-hooks/status` returns config path, revision, load error, and flattened Hook descriptors.
- `PUT /dsh-notice-hooks/hooks/:id/enabled` accepts `{ enabled, revision }` and returns the new status.
- `POST /dsh-notice-hooks/reload` requests an immediate disk reload.

All routes require a loopback peer and either a matching `Origin` or, when `Origin` is absent, a matching `Host`. Mutating routes additionally require JSON content type and bounded bodies.

The Settings section contains:

- Header, config path, current load state, and a reload icon button.
- One compact row per Hook showing its switch, event, ID, command, and running/skipped/error state.
- Empty, loading, conflict, malformed-config, and unavailable-Host states.
- English and Simplified Chinese visible copy selected from browser locale.

It does not include a raw JSON editor. Users edit command definitions in `~/.dsh/hook.json`; Settings owns only the `enabled` field.

## Lifecycle And Failure Policy

All listeners, routes, file watchers, debounce timers, and children have explicit Cordis disposal paths. Every asynchronous callback catches errors at its boundary. A Hook can consume its own timeout and concurrency budget but cannot block a DSH event or cause Agent execution to fail.

Config changes are reconciled by stable ID. Removed or newly disabled Hooks are cancelled immediately. Reordering matcher groups cannot transfer running state between Hooks.

## Testing And Verification

Tests are written before implementation for each module:

- Schema validation, duplicate IDs, matcher compilation, defaults, and unknown-field preservation.
- Quoted command parsing and adversarial shell metacharacters.
- stdin payload limits and stable snapshots for all 11 events.
- Spawn options, concurrency skips, timeout, output caps, process-tree termination, and disposal.
- Missing/valid/invalid config load, watcher reload, atomic writes, owner-only mode, equal-hash suppression, and revision conflicts.
- Host route validation and enable toggles.
- Client API behavior, Settings states, slot registration, and disposal.
- Real Cordis composition proving listeners and cleanup are installed.

Installation verification uses a temporary capture executable that writes stdin to a test file. A real DSH event must invoke it when enabled, must not invoke it when disabled, and a failing or timing-out Hook must leave the Agent and subsequent tools operational.

## Documentation

The package README documents installation, configuration, all events and matcher values, the stdin schema, command parsing limitations, Settings behavior, and troubleshooting. An example capture script and example `hook.json` are shipped with the package.
