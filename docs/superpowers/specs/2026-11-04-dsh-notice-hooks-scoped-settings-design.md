# dsh-notice-hooks 作用域配置与设置界面设计

**日期：** 2026-11-04

**状态：** 已批准

## 目标

升级 `dsh-notice-hooks`：Settings 页面采用用户指定的分组式 Hook 管理模型，运行时在用户级 Hook 之上叠加当前项目的 Hook。

插件继续保持通用、最小化的命令 Hook 运行器定位。本次不增加 JSON 编辑器、通知供应商集成、历史数据库、队列、重试系统或隐式 Shell。

## 已确认的产品决策

- Settings 导航名称和页面标题严格为中文 `Hooks 设置`、英文 `Hooks setting`；包名、插件 ID、API 和 Slot ID 保持 `dsh-notice-hooks`。
- 页面始终渲染全部 11 种受支持的 Hook 事件分组，即使某个分组没有配置项。
- 每个 Hook 显示在所属事件分组中，并拥有独立启用开关。
- 用户配置与项目配置采用叠加语义：先运行匹配的用户级 Hook，再运行匹配的项目级 Hook。
- 用户配置路径保持为 `~/.dsh/hook.json`，对所有项目生效。
- 项目配置路径为 `<workspace-root>/.dsh/hook.json`，仅对属于该 DSH 注册工作区的 Session 生效。
- Settings 的交互与信息层级参考用户提供的 Codex Hook 管理截图，同时使用 DSH 主题变量和现有 Settings 插槽。

## 作用域模型

配置作用域分为以下两类：

```ts
type HookScope =
  | { kind: 'user'; id: 'user'; title: 'User config'; path: string }
  | { kind: 'workspace'; id: string; title: string; workspaceId: string; path: string }
```

Host 从精确的 `workspaceRegistry` 服务获取工作区根目录。Client 不提交文件系统路径。Client 请求只使用 `workspaceId` 标识项目；Host 通过注册表解析该 ID，再构造 `<workspace.path>/.dsh/hook.json`。

未注册目录不会自动成为项目作用域。无法解析到已注册工作区的 Session 只运行用户级 Hook。

Hook ID 只需在各自配置文件中唯一。运行时标识必须携带作用域，例如 `user\0notify` 和 `workspace:<workspaceId>\0notify`，从而使不同作用域中相同的展示 ID 在执行、统计、取消和修改时互不冲突。

## 运行时项目解析

Session 创建时，Host 根据 Session 的原始项目目录解析已注册工作区，并记录该 Session 对应的工作区 ID。后续工作目录变更不会悄然把 Session 切换到其他 Hook 作用域。子代理通过其 Session 元数据继承或解析相同的注册项目；无法解析的旧 Session 只使用用户作用域。

每次触发按以下顺序处理：

1. 读取当前有效的用户作用域快照。
2. 当 Session 属于某个工作区时，读取该项目作用域的当前有效快照。
3. 按配置文档顺序匹配并派发已启用的用户级 Hook。
4. 按配置文档顺序匹配并派发已启用的项目级 Hook。

派发继续采用即发即忘模式。任一作用域中的失败都不能传播到 Agent 或工具执行流程。

## Store 生命周期与故障隔离

用户 Store 保持现有行为：当 `~/.dsh/hook.json` 不存在时，创建一个空配置文档。

项目 Store 不会仅因工作区存在或在 Settings 中被选中就创建 `.dsh/hook.json`。项目文件缺失时，作用域表现为有效空配置，并带有 `exists: false`。Store 必须监听文件创建、原子替换、编辑和删除；界面始终提供手动重新加载。

Store 在以下情况延迟打开：

- 某个工作区被活动 Session 使用；
- 某个工作区在 Settings 中被选中。

项目 Store 采用引用计数或有界工作区映射管理；不再需要时或插件卸载时必须释放。工作区注册被删除后，应从新的 Settings 作用域列表移除；若仍有活动 Session 依赖，则在依赖结束后释放。

校验与故障按作用域隔离：

- 用户配置无效时，禁用用户级 Hook，但不禁用有效的项目级 Hook。
- 项目配置无效时，只禁用该项目的 Hook；有效用户级 Hook继续运行。
- 禁用、删除、配置失效、工作区移除或插件卸载时，只取消受影响的作用域化活动进程。
- 保持现有文件安全策略：拒绝符号链接和非普通文件，保留未知字段，执行 revision/内容哈希校验，并在同一目录内原子替换。
- 已记录的最终哈希检查到 `rename` 之间的可移植性竞态继续作为已知限制保留。

同时修复现有 watcher 韧性问题：`FSWatcher` 异常或意外关闭后，只要 Store 仍处于活动状态，就应安排重新加载，并以有界退避方式重建 watcher。

## Host 状态契约

Settings API 改为作用域感知。

### 列出作用域

`GET /dsh-notice-hooks/scopes`

返回用户作用域，然后按工作区注册顺序返回项目作用域：

```json
{
  "ok": true,
  "value": {
    "scopes": [
      { "kind": "user", "id": "user", "title": "User config", "path": "/home/me/.dsh/hook.json" },
      { "kind": "workspace", "id": "workspace:abc", "workspaceId": "abc", "title": "Project A", "path": "/work/a/.dsh/hook.json" }
    ]
  }
}
```

### 读取或重新加载单个作用域

- `GET /dsh-notice-hooks/status?scope=user`
- `GET /dsh-notice-hooks/status?scope=workspace:<workspaceId>`
- `POST /dsh-notice-hooks/reload`，请求体为 `{ "scope": "..." }`

状态结构如下：

```ts
interface HookStatus {
  scope: HookScopeView
  path: string
  exists: boolean
  revision: number
  loadError: string | null
  hooks: HookView[]
}
```

### 修改单个 Hook

`PUT /dsh-notice-hooks/scopes/:scopeId/hooks/:hookId/enabled`

请求体保持 `{ enabled, revision }`。Host 解析并校验 `scopeId`，只针对该作用域执行 compare-and-swap 检查，并保留未知字段。项目文件缺失时不存在可修改的 Hook，返回 `hook_not_found`；此时 UI 不显示开关。

所有路由继续执行以下安全约束：仅允许 loopback、精确校验已提供的 `Origin`、在缺少 `Origin` 时校验 Host、修改请求必须使用 JSON content type、限制请求体大小，并保留现有成功/错误 envelope。

## Settings UI

页面采用无外层卡片、紧凑、面向操作的布局，禁止卡片嵌套。

### 页头

- 标题：`dsh-notice-hooks`。
- 简短的本地化说明。
- 仅图标的重新加载按钮，带 tooltip 和无障碍名称。

### 作用域选择器

页头下方使用紧凑选择器列出：

- `User config`，次级文本为 `All projects`；
- 每个已注册工作区，主文本为工作区标题，次级文本为工作区根路径。

切换作用域时只加载该作用域状态。页面挂载期间保持当前选择。如果所选工作区被删除，自动回退到 `User config` 并显示简明提示。

当前配置路径以弱化元数据呈现。如果项目文件不存在，页面说明该文件尚未创建，但不会创建文件。

### 事件分组

Client 维护一个按 `HOOK_EVENTS` 排序的本地化目录。无论状态中是否有配置项，全部 11 个分组始终渲染：

- 事件名；
- 一行本地化触发说明；
- 非零时显示配置项数量；
- 展开/折叠按钮。

含配置项的分组默认展开。空分组保持紧凑显示，也可以展开查看“尚未配置 Hook”。重新加载后，对未变更的事件名保留展开状态。

### Hook 配置项

每个 Hook 行显示：

- 展示 ID；
- 独立原生开关；
- 展开/折叠图标按钮；
- 可选的最近一次聚合运行状态。

展开详情显示命令、matcher、超时、并发数、运行中/跳过/错误计数和作用域。命令必须安全换行，不能改变控制区尺寸。开关只在 Host 确认后更新。revision 冲突时，重新加载当前作用域并显示明确的冲突提示。

界面必须适应较窄的 Settings 内容宽度，不得发生文本与控制项重叠。优先使用 Lucide 图标，保持控制项尺寸稳定，圆角不超过 8px，字距为 0，并使用当前 DSH 主题变量。

## 命名与展示资源

- 包名、Cordis ID、API 前缀、CSS 前缀和目录名继续使用 `dsh-notice-hooks`。
- `sectionLabel` 与 `title` 分别使用中文 `Hooks 设置`、英文 `Hooks setting`。
- 描述文本保持本地化，并说明用户级/项目级生命周期 Hook。
- 现有图标和 locale 导出保持不变，除非视觉验证发现明确缺陷。

## 测试策略

### Config Store 测试

- 项目文件缺失时为空且不会被创建；
- 项目文件创建、编辑、原子替换和删除后正确重新加载；
- watcher 异常后能够重建，且不泄漏 timer/watcher；
- 各作用域 revision 和哈希冲突相互隔离；
- 用户和项目作用域都拒绝符号链接及非普通文件。

### 运行时测试

- 仅用户作用域的 Session 运行用户级 Hook；
- 已注册项目 Session 先运行匹配的用户级 Hook，再运行项目级 Hook；
- 无法解析的 Session 只运行用户级 Hook；
- 项目配置无效时用户级 Hook 保持活动；
- 用户配置无效时项目级 Hook 保持活动；
- 不同作用域中相同展示 ID 能独立执行；
- 禁用或使某个作用域化 Hook 失效时，只取消该作用域进程；
- Session 清理时释放项目关联，插件卸载时释放全部 Store。

### Server 测试

- 作用域列表来自 `workspaceRegistry`；
- 未知或伪造的 workspace ID 不能访问任意路径；
- status、reload、mutation、冲突、请求体限制、Origin 和 Host 检查都支持作用域；
- 工作区删除和项目文件缺失返回稳定状态或错误。

### Client 测试

- 导航名称与标题严格为中文 `Hooks 设置`、英文 `Hooks setting`；
- 零配置时仍渲染全部 11 个事件分组；
- 配置项按事件分组并可独立切换；
- 分组与详情展开有效，重新加载后保留分组状态；
- 切换作用域时加载正确状态；
- 文件缺失、配置无效、服务不可用、revision 冲突和作用域删除拥有不同状态；
- 长命令与窄视口结构不会改变控制区尺寸。

### 最终验证

- Host/Client 类型检查和测试类型检查；
- 完整 Vitest 测试套件；
- 生产构建与 `pnpm pack --dry-run` 检查；
- 通过 `plugin_manager` 重新安装到当前 DSH profile；
- 检查实时 `settings.section` 注册；
- 验证作用域 API 的信任边界；
- 使用真实事件验证某项目同时触发用户级和项目级 Hook，而另一项目只触发用户级 Hook；
- 实时测试后逐字节恢复用户与项目配置文件。

## 兼容性

现有 `~/.dsh/hook.json` 无需迁移即可继续使用。现有 API 调用方需要在 reload 和 mutation 中显式指定作用域；Client 与 Host 作为同一 bundle 原子更新。旧的无作用域只读 status 请求可在一个版本内默认解释为 `user`，但所有新 Client 请求必须显式传入作用域。
