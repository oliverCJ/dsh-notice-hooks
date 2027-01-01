# dsh-notice-hooks 维护约束

## 项目职责

本项目是 DeepSeek Harness 的双端 Bundle 插件：Host 监听 14 类 Session/Agent 生命周期事件，按用户与项目两个作用域分派外部命令；Client 提供 `Hooks 设置` / `Hooks setting` 页面，并在 `conversation.chat.flow` 中显示每次事件的一条 Hook 分派聚合行。

插件不改变 Agent、工具或权限请求结果。外部命令启动、退出、超时和输出都只用于诊断；活动提示不进入模型上下文。

## 不可破坏的边界

- 用户配置固定为 `~/.dsh/hook.json`。
- 项目配置固定为 `<workspace-root>/.dsh/hook.json`，只信任 `workspaceRegistry` 返回的已注册根目录；禁止根据任意 Session `cwd` 向上扫描或推断项目作用域。`workspaceRegistry` 缺失或无效时必须退化为纯用户作用域，Bundle 不得插入 fallback provider。
- 用户 Hook 始终先于项目 Hook，同一配置文件内保持文档顺序。
- `ResolvedHook.enabled` 只表示不可信的配置声明，不能直接作为 Runner 准入条件。
- 配置启用与执行授权必须是独立操作：Settings 启用开关只修改 `hook.json` 的 `enabled` 声明，授权按钮与会话审核弹窗只修改用户授权 Store。授权只能由用户明确授予，统一保存在 `~/.dsh/dsh-notice-hooks/authorizations.json`；项目目录不能保存或授予授权，Agent 不得获得授权工具。
- 授权绑定 `[version, scope, id, event, matcherSource, command, timeoutMs, maxConcurrent]` 的稳定指纹。任一执行语义变化都必须 fail closed 并要求重新授权。
- 旧配置中的 `enabled: true` 不得迁移为授权。授权文件损坏、版本未知、权限不安全、目标或父级配置目录为符号链接、读取失败时，全部 Hook 必须视为未授权。
- 禁用配置事务先撤销授权再写 `enabled: false`；启用配置事务只写 `enabled: true`，绝不授予权限。授权事务要求配置已启用，完成 revision/指纹复核后才写授权；最终配置复核失败时必须补偿撤销。撤销授权不写配置、不改变 config revision。所有 Settings 修改必须串行。
- Settings 必须始终显示全部 14 个事件组，包括空组和服务不可用状态。
- 会话审核提示只覆盖当前 session 对应的 user 与已注册 workspace scope；待审核条件固定为 `configuredEnabled && !authorized`。批量授权只处理弹窗当前显示的指纹，不得形成 blanket trust；同 scope 按 Host 返回 revision 串行，失败后停止该 scope。

## 会话活动提示

- Host 对一次事件只形成一份分派决策：Runner 消费 `admitted`，活动记录消费同一决策中的 `admitted` 与 `blocked`。
- 每次事件最多写一条 `plugin:dsh-notice-hooks/dispatch` 记录；空结果和 `SessionEnd` 不写记录。
- 必须使用 `appendPluginRecord()`，不得退回普通 `Session.append()`；记录必须保持 `ignorable`，不能进入模型上下文。
- Client 通过 `uiConversation.events.register()` 把受信记录转换为 `dsh-notice-hooks.dispatch` Chat node，并在 keyed `conversation.chat.node` Slot 渲染。
- 载荷校验必须拒绝其他 owner、未知版本、未知字段、未知事件或阻止原因、空 scope/ID，以及没有条目的记录；不可信记录不得产生占位行。
- 活动行按用户优先、项目随后及原始 Hook 顺序显示，使用 `Hook · <event> · <scope/id> <状态>` 短格式和中性弱化颜色；文字使用 `--dsh-code-font-size`，行高与图标尺寸跟随 `--dsh-code-font-delta`，但保留普通界面字体。Renderer 与生命周期注入 CSS 必须共用稳定的 `dnh-dispatch-*` 类名，禁止混用 CSS Modules 哈希类和未哈希 inline 选择器。不得改成 toast、输入框状态、独立消息卡片，也不得替换 `conversation.chat.flow`。
- `PreCompact`、`PostCompact`、`PostCompactFailure` 只映射 `compaction/start` 与 `compaction/end`；matcher 为 `manual` 或 `automatic`。`compaction/summary` 和 `compaction/prune` 不产生独立 Hook。
- `SessionEnd` 仍执行 Hook，但 Session 已离开活动 Store，因此有意不显示活动行。

## 兼容性

- `engines.dsh` 覆盖 `>=0.2.1-rc.1 <0.5.0-0`。Host 只可选动态读取 `dsh-session-store` 或旧 `dsh-session` 的 `appendPluginRecord()`，不能作为普通依赖重复安装；缺失时仅关闭 Chat 活动行并警告一次。
- 支持 Cordis 4.0.5 起的 4.x 与当前 Alpha 对应的 4.3.1 预发布版，客户端复用 React 18/19。新版按 resolveBySession 和默认环境主目录绑定，项目指纹必须包含主目录，不能从附加目录推测归属。
- `@deepseek-ai/dsh-workspace`、Conversation 和 Chat UI 包由 Harness 运行时提供，不要把它们添加为 npm peer；Conversation 和 Chat 必须列入 `dsh.client.inject`。
- Client 只能 type-only 引用 `@deepseek-ai/dsh-session`；其根入口是 Host 模块，禁止在 `lib/client.js` 中留下对应的运行时 `require()`，Client 必须本地校验 plugin-record 的 `ignorable` 标记、精确记录类型和插件载荷。
- 当前开发 GUI 若仍运行 DSH `0.2.0-rc.2`，只能验证旧 Settings 路径，不能完成 plugin-record 活动行的端到端验收。
- 插件图标使用原创深色鲸鱼和黄色鱼钩组合；鱼钩主体在鲸鱼上层，进入嘴内的钩尖由上嘴唇局部覆盖。钩眼上方使用短 S 形鱼线与两道信号弧表达“外部信号/指令触发 Hook”。`icon.svg` 是矢量源，`assets/icon-180.png` 必须由 `@resvg/resvg-js` 以 180px 宽度确定性生成并与 SVG 一致。不得直接复制 DeepSeek Harness 官方鲸鱼路径。
- 用户级 `~/.dsh/dsh-notice-hooks/preferences.json` 的 `showSessionActivity` 默认必须为 `true`；关闭只禁止 Hook Chat activity record，不得影响 Hook Runner、授权、CC Notice 或 DSH Goal/Task。

## 修改流程

功能或缺陷修复必须先写能真实失败的测试，再实现最小生产修改。授权、状态事务、活动记录、Client Definition/renderer 和生命周期接线均应保留独立测试。

发布前至少执行：

```sh
pnpm run typecheck
pnpm run typecheck:test
pnpm run test
pnpm run build
git diff --check
npm publish --dry-run --access public --registry=https://registry.npmjs.org/
```

禁止自动 commit、tag、push 或真实 publish。根 `README.md` 保持详细英文，`README.zh.md` 及计划、方案、进度和操作文档使用简体中文。Settings 标签必须精确保持英文 `Hooks setting`、中文 `Hooks 设置`；包名、插件 ID、API 路由和 Slot ID 保持 `dsh-notice-hooks`。
