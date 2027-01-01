# dsh-notice-hooks 双层作用域与分组设置实施计划

> **面向智能体执行者：** 必须使用 `subagent-driven-development`（推荐）或 `executing-plans` 子技能，逐任务执行本计划。所有步骤使用复选框跟踪。

**目标：** 将 `dsh-notice-hooks` 升级为工作区感知的双层 Hook 插件，统一产品名称，固定展示全部 Hook 类型，并安全叠加执行用户级与项目级配置。

**架构：** `config-store.ts` 继续负责单个文件的安全读取、监听和原子修改；新增 `scope-manager.ts`，以可信的 `workspaceRegistry` 为唯一项目来源，管理用户 Store、延迟项目 Store、作用域化运行 ID 和 Session 归属。Host API 只接收 scope ID，Client 先读取作用域列表，再读取或修改当前作用域；运行时依次派发用户级和项目级 Hook，各作用域独立失败。

**技术栈：** Node.js >=24.9.0、TypeScript 5.9（strict/ESM）、Cordis 4、React 18、Vitest 4、Testing Library、Lucide React、tsdown、pnpm 11.28.5。

**设计规范：** `docs/superpowers/specs/2026-11-04-dsh-notice-hooks-scoped-settings-design.md`

## 全局约束

- 永远使用简体中文进行思考和对话。
- 必须使用简体中文生成文档；只有用户明确要求时才使用其他语言。
- Settings 导航名称和页面标题严格为中文 `Hooks 设置`、英文 `Hooks setting`；包名、插件 ID、API 和 Slot ID 保持 `dsh-notice-hooks`。
- 用户配置固定为 `~/.dsh/hook.json`；项目配置固定为 `<workspace-root>/.dsh/hook.json`。
- 用户 Hook 与项目 Hook 叠加执行，用户作用域先于项目作用域。
- 项目路径只能由 Host 通过 `workspaceRegistry` 解析，Client 不能提交文件路径。
- `enabled: true` 只声明配置启用；只有 Settings 已批准当前执行指纹时才允许运行。继续使用 `shell: false`、有界并发、超时、输出和载荷。
- Hook、配置、watcher 或诊断失败不能传播到 Agent/工具执行。
- 不增加 JSON 编辑器、历史数据库、队列、重试、隐式 Shell 或 `cc-notice` 特殊逻辑。
- 不修改 `/Users/work/working/node/dsh-hooks`、`/Users/work/working/node/cc-notice` 或 DeepSeek Harness 实现仓库。

## 评审重点

1. 伪造 scope ID、路径穿越、已删除工作区和符号链接不能扩大文件访问范围。
2. 相同 Hook ID 在用户/项目作用域中的执行、并发、统计、取消和开关必须完全隔离。
3. 任一配置文件无效、缺失、替换或 watcher 异常时，其他作用域仍保持正确行为。
4. revision/哈希 compare-and-swap 必须继续阻止外部修改被覆盖，项目文件缺失时不得被查看动作创建。
5. Settings 在空配置、长命令、窄宽度、异步切换和 revision 冲突时不得出现状态串用或布局重叠。

## 文件结构

### 新增

- `AGENTS.md`：仓库级简体中文协作规范。
- `src/scope-manager.ts`：作用域模型、可信工作区解析、用户/项目 Store 生命周期、Session 归属和作用域化运行 ID。
- `test/scope-manager.spec.ts`：作用域安全、Store 复用/释放、Session 解析和同名 Hook 隔离测试。
- `docs/superpowers/specs/2026-11-04-dsh-notice-hooks-scoped-settings-design.md`：已批准的中文增量设计。
- `docs/superpowers/plans/2026-11-04-scoped-hooks-settings.md`：本实施计划。

### 修改

- `src/config-store.ts`：加入 `exists`、`createIfMissing`、缺失项目文件状态和 watcher 自动重建。
- `src/runner.ts`：运行、统计、取消和 reconcile 改用作用域化运行 ID，同时保留展示 Hook ID。
- `src/types.ts`：补充运行时所需的最小工作区/Session 类型（若不适合放入作用域模块）。
- `src/index.ts`：声明 `workspaceRegistry` 依赖，创建作用域管理器，按 Session 叠加派发并完成清理。
- `src/server.ts`：作用域列表、作用域状态、reload 和 mutation API；拒绝未知 scope。
- `src/client/api.ts`：新增作用域数据模型、严格解码和 scope-aware 请求。
- `src/client/settings-section.tsx`：作用域选择、固定 11 事件分组、分组/条目折叠及逐项开关。
- `src/client/settings-section.module.css`：紧凑分组布局、稳定控制尺寸和响应式处理。
- `src/client/i18n.ts`：统一产品名，增加作用域、事件说明、空文件和折叠控件文案。
- `test/config-store.spec.ts`：项目文件缺失/创建/删除及 watcher 恢复测试。
- `test/runner.spec.ts`：作用域化同名 Hook 的并发、统计和取消测试。
- `test/index.spec.ts`：用户+项目叠加、故障隔离、Session 归属和清理集成测试。
- `test/server.spec.ts`：可信作用域 API 和安全边界测试。
- `test/client-api.spec.ts`：作用域响应解码、URL 编码和请求体测试。
- `test/client-settings.spec.tsx`：全部事件分组、作用域切换、折叠、开关及错误状态测试。
- `test/client-index.spec.ts`：`dsh-notice-hooks` 精确导航标签测试。
- `README.zh.md`：双层配置、Settings 和故障隔离说明。
- `README.md`：改为简体中文入口或同步中文说明，避免发布过时的英文行为文档。

## Task 1：扩展单文件 Config Store

**涉及文件：**
- 修改：`src/config-store.ts`
- 修改：`test/config-store.spec.ts`

- [ ] 在 `test/config-store.spec.ts` 增加失败测试：`createIfMissing: false` 时缺失项目文件返回 `{ exists: false, hooks: [], loadError: null }`，且不创建 `.dsh` 或 `hook.json`。
- [ ] 增加失败测试：随后创建 `.dsh/hook.json` 会自动加载；删除文件后恢复为空的 `exists: false` 状态；原子替换继续生效。
- [ ] 增加失败测试：watcher 报错/关闭后会以有界退避重建，Store dispose 后不再重建且不泄漏 timer。
- [ ] 运行 `pnpm vitest run test/config-store.spec.ts`，确认新测试因缺少功能而失败。
- [ ] 为 `HookConfigState` 增加 `exists: boolean`，为 `OpenHookConfigStoreOptions` 增加 `createIfMissing?: boolean`；用户 Store 默认保持 `true`。
- [ ] 实现缺失文件签名和 revision 发布逻辑：缺失是有效空状态，权限/类型/解析错误仍为 fail-closed 错误状态。
- [ ] 实现“最近存在祖先目录”监听，使项目根下 `.dsh` 尚不存在时也能发现创建；目标目录出现后迁移 watcher。
- [ ] watcher 的 `error`/意外 `close` 安排 reload 和有界重建；dispose 清理 watcher、reload timer 和重试 timer。
- [ ] 保持原子写、哈希冲突、未知字段、0600 权限和符号链接拒绝行为不变。
- [ ] 运行 `pnpm vitest run test/config-store.spec.ts` 和 `pnpm run typecheck`，确认通过。
- [ ] 提交：`git add src/config-store.ts test/config-store.spec.ts && git commit -m "feat: support optional project hook stores"`

## Task 2：建立作用域管理器与作用域化 Runner

**涉及文件：**
- 新增：`src/scope-manager.ts`
- 新增：`test/scope-manager.spec.ts`
- 修改：`src/runner.ts`
- 修改：`test/runner.spec.ts`
- 可能修改：`src/types.ts`

- [ ] 在 `test/scope-manager.spec.ts` 定义最小 `workspaceRegistry` 假对象，增加失败测试：用户作用域始终存在，工作区作用域严格来自 `list()`，路径固定拼接 `.dsh/hook.json`。
- [ ] 增加失败测试：未知、伪造和已删除 workspace ID 无法获得 Store；选择项目不会创建缺失配置；重复获取复用同一 Store，dispose 释放全部 Store。
- [ ] 增加失败测试：Session cwd 只匹配注册工作区；无法解析的 Session 仅关联用户作用域；同名 Hook 生成不同 runtime ID。
- [ ] 在 `test/runner.spec.ts` 增加失败测试：两个 scope 中相同展示 ID 的并发限制、统计、取消和 reconcile 相互隔离。
- [ ] 运行 `pnpm vitest run test/scope-manager.spec.ts test/runner.spec.ts`，确认失败原因符合预期。
- [ ] 新建 `scope-manager.ts`，定义 `HookScopeView`、最小 `WorkspaceRegistryLike`、`ScopedHook`、`HookScopeManager` 与 `createHookScopeManager()`。
- [ ] 作用域管理器持有一个用户 Store，并为可信 workspace ID 延迟创建 `createIfMissing: false` 的项目 Store；所有路径由注册表实体计算。
- [ ] 为 Session 记录稳定工作区 ID；删除注册仅阻止新 API 访问，不改变仍在活动 Session 的既有归属，最后一个 Session 释放后 dispose 项目 Store。
- [ ] 修改 Runner API 为 `run(runtimeId, hook, payload)`；`stats()`、`cancel()`、`reconcile()` 使用 runtime ID，结果和日志继续包含展示 ID与必要的 scope 信息。
- [ ] 运行上述定向测试、`pnpm run typecheck` 和 `pnpm run typecheck:test`，确认通过。
- [ ] 提交：`git add src/scope-manager.ts src/types.ts src/runner.ts test/scope-manager.spec.ts test/runner.spec.ts && git commit -m "feat: isolate hook runtime scopes"`

## Task 3：接入 Host 运行时与作用域 API

**涉及文件：**
- 修改：`src/index.ts`
- 修改：`src/server.ts`
- 修改：`test/index.spec.ts`
- 修改：`test/server.spec.ts`

- [ ] 在 `test/index.spec.ts` 增加失败集成测试：注册项目的同一事件先触发用户 Hook、再触发项目 Hook；另一项目只触发用户 Hook。
- [ ] 增加失败测试：用户和项目使用相同 Hook ID 时都执行；某一作用域无效只取消/禁用该作用域，另一作用域继续执行。
- [ ] 增加失败测试：未注册 cwd 只运行用户 Hook；Session dispose 和插件 unload 释放关联 Store、事件状态与子进程。
- [ ] 在 `test/server.spec.ts` 增加失败测试：`GET /scopes` 返回用户作用域和注册表顺序的工作区作用域。
- [ ] 增加失败测试：显式 scope 的 status/reload/mutation 读取正确 Store；同 ID 在不同作用域独立修改和统计。
- [ ] 增加安全失败测试：未知/伪造/错误编码/已删除 scope 返回稳定 404/400，不能提交任意路径；Origin、Host、body 限制和 content type 约束继续生效。
- [ ] 运行 `pnpm vitest run test/index.spec.ts test/server.spec.ts`，确认新测试失败。
- [ ] 在 `src/index.ts` 声明 `workspaceRegistry` 依赖，创建 manager；对每个 invocation 立即派发用户 Hook，再派发该 Session 的项目 Hook；每次 runner 调用传入 runtime ID。
- [ ] 分作用域订阅 Store 并 reconcile 全部有效 runtime ID；单个作用域读取/匹配/执行失败只记录诊断。
- [ ] 将 `server.ts` 改为依赖作用域管理器，增加 `/scopes`、scope-aware status/reload/mutation；无 scope 的只读 status 暂时回退到 `user`。
- [ ] 在 status 输出中加入 `scope`、`exists`，并通过 runtime ID 查统计；绝不返回 stdout/stderr、真实错误栈或未校验路径。
- [ ] 运行定向测试、Host 类型检查和完整服务端测试，确认通过。
- [ ] 提交：`git add src/index.ts src/server.ts test/index.spec.ts test/server.spec.ts && git commit -m "feat: layer workspace hooks at runtime"`

## Task 4：升级 Client API 与分组 Settings

**涉及文件：**
- 修改：`src/client/api.ts`
- 修改：`src/client/i18n.ts`
- 修改：`src/client/settings-section.tsx`
- 修改：`src/client/settings-section.module.css`
- 修改：`src/client/index.ts`
- 修改：`test/client-api.spec.ts`
- 修改：`test/client-settings.spec.tsx`
- 修改：`test/client-index.spec.ts`

- [ ] 在 `test/client-api.spec.ts` 增加失败测试：严格解码 scope 列表和带 `scope/exists` 的状态；status/reload/mutation 正确编码 scope ID 与 Hook ID。
- [ ] 在 `test/client-settings.spec.tsx` 增加失败测试：空用户配置仍按固定顺序显示全部 11 个事件标题及说明。
- [ ] 增加失败测试：配置项只出现在所属事件中；含配置项分组默认展开；空分组可展开；条目详情可独立折叠。
- [ ] 增加失败测试：作用域选择先加载 scopes，再加载所选 status；切换项目、项目文件缺失、项目被删除回退、revision 冲突及请求竞态不串用状态。
- [ ] 在 `test/client-index.spec.ts` 增加精确断言：slot label 在中文环境返回 `Hooks 设置`、英文环境返回 `Hooks setting`。
- [ ] 运行 `pnpm vitest run test/client-api.spec.ts test/client-settings.spec.tsx test/client-index.spec.ts`，确认失败。
- [ ] 扩展 `HookApi`：`scopes()`、`status(scopeId)`、`reload(scopeId)`、`setEnabled(scopeId, id, enabled, revision)`，对所有响应执行严格结构校验。
- [ ] 在 `i18n.ts` 中将 `sectionLabel/title` 分别设为中文 `Hooks 设置`、英文 `Hooks setting`，增加 11 个事件说明、作用域、缺失文件、空分组、展开/折叠和错误文案。
- [ ] 重写 Settings 状态流：首次并行/顺序获取可信 scope 列表和用户状态；切换时使用请求代次丢弃过期响应；刷新和冲突只作用于当前 scope。
- [ ] 使用 `HOOK_EVENTS` 的 Client 安全镜像或共享无 Node 依赖常量生成固定分组；每个分组与 Hook 详情使用 Lucide Chevron 图标按钮，开关保持 Host 确认后更新。
- [ ] 重写 CSS 为无嵌套卡片的紧凑分组列表，控制区固定尺寸，命令可换行，窄宽度不重叠，圆角不超过 8px，字距为 0，只使用已核对的 DSH 主题变量。
- [ ] 运行定向测试、Client 类型检查和 jsdom 测试，确认通过。
- [ ] 提交：`git add src/client test/client-api.spec.ts test/client-settings.spec.tsx test/client-index.spec.ts && git commit -m "feat: add scoped grouped hook settings"`

## Task 5：中文文档与全量回归

**涉及文件：**
- 修改：`README.zh.md`
- 修改：`README.md`
- 检查：`AGENTS.md`
- 检查：`docs/superpowers/specs/2026-11-04-dsh-notice-hooks-scoped-settings-design.md`

- [ ] 更新 `README.zh.md`：说明用户/项目路径、叠加顺序、注册工作区边界、相同 ID 规则、项目文件不自动创建、分作用域 fail-closed 和新版 Settings。
- [ ] 处理 `README.md`：以简体中文作为默认文档入口，避免保留与实现不一致的英文说明。
- [ ] 搜索可见名称，确认不再出现旧标题 `Command Hooks`、`命令 Hooks` 或导航标签 `Hooks`。
- [ ] 运行 `pnpm run typecheck`、`pnpm run typecheck:test`、`pnpm run test` 和 `pnpm run build`。
- [ ] 运行 `pnpm pack --dry-run`，检查 tarball 仍包含 Host、Client、patch、icon、locale、示例和中文文档，不包含测试或临时文件。
- [ ] 运行 `git diff --check`，检查 `git status --short`，确认没有无关修改或生成物。
- [ ] 提交：`git add README.md README.zh.md AGENTS.md docs src test && git commit -m "docs: document scoped hook configuration"`

## Task 6：安装与当前 DSH 桌面端验证

**涉及环境：**
- 插件目录：`/Users/work/working/node/dsh-notice-hooks`
- 当前 GUI：`http://127.0.0.1:63736`
- 用户配置：`~/.dsh/hook.json`
- 测试项目配置：选定的已注册工作区根目录下 `.dsh/hook.json`

- [ ] 使用 `plugin_manager` 先列出当前插件/Bundle，记录精确安装标识、启用状态和任何待批准构建脚本。
- [ ] 从当前目录重新安装 Bundle；若安装器报告 `pendingBuilds`，向用户说明具体脚本并取得明确批准后再传 `approvedBuilds`。
- [ ] 确认 Bundle 与 `dsh-notice-hooks` 插件已启用，且运行时版本约束满足；不得无授权设置版本豁免。
- [ ] 使用 Cordis Inspect 检查实时 `settings.section`，确认 `dsh-notice-hooks` 注册存在且名称正确。
- [ ] 请求 `GET /dsh-notice-hooks/scopes` 和显式 user/workspace status，确认未知 scope 被拒绝，项目文件缺失不会被创建。
- [ ] 在改写前以字节方式备份用户配置和选定项目配置（包括“不存在”状态），写入临时验证 Hook：用户和项目各记录一次可区分输出。
- [ ] 触发同一项目事件，确认输出顺序为用户 Hook 后项目 Hook；在另一注册项目触发事件，确认只出现用户 Hook。
- [ ] 在当前 GUI 刷新 Settings，验证标题、作用域切换、全部 11 个分组、空分组、详情折叠、独立开关、长文本和窄窗口无重叠。
- [ ] 验证完成或发生任何失败后，逐字节恢复用户/项目配置及原本不存在状态，删除验证输出，再确认 Store 已重新加载恢复内容。
- [ ] 最后再次运行关键 API 健康检查和 `git status --short --branch`，记录安装版本、API 结果和 UI 验证证据。

## 完成标准

- 所有自动化检查通过，生产构建与 pack 检查通过。
- 当前 DSH profile 使用新 Bundle，实时 API 与 Settings 注册可见。
- 用户/项目叠加、跨项目隔离和同名 ID 隔离均有自动化与实时证据。
- Settings 始终展示全部 11 种 Hook，名称严格为中文 `Hooks 设置`、英文 `Hooks setting`，每项可独立启停和展开。
- 验证期间修改的真实配置已逐字节恢复。
- 工作区仅包含本任务预期修改，没有遗留进程、watcher、临时文件或未收集后台任务。
