# npm 安装 Host 可选 Session 依赖设计

## 问题

`dsh-notice-hooks@0.1.0` 的 Host artifact `lib/dispatch-notice.js` 顶层静态导入 `@deepseek-ai/dsh-session`。DSH profile 的 pnpm 配置为 `autoInstallPeers: false`，第三方 npm 插件的 peerDependency 不会安装到插件可解析路径，导致 Host 在 import 阶段报 `ERR_MODULE_NOT_FOUND`，插件无法启用，Settings API 随后显示不兼容响应。

不能把 Session 改成普通 dependency：`appendPluginRecord()` 调用 Session 类的私有 `#appendRecord`，第二份 Session runtime 与 Harness 创建的 Session 可能 private-brand 不匹配，也可能覆盖核心运行时版本。

## 选定方案

发布 `0.1.1`，把 Session plugin-record 能力改为可选动态依赖。

### Host 启动

- 所有 Host 顶层模块只保留 `@deepseek-ai/dsh-session` 的 type-only import。
- `apply()` 启动时调用可测试的 `loadAppendPluginRecord()`：
  - 动态 import 成功且导出函数有效：保留 Chat 活动行。
  - import 失败或导出无效：返回 `undefined`，记录一次 warning，继续启动。
- 动态加载失败不得阻断 Scope Manager、Runner、事件监听或 Settings API 注册。

### 活动记录

- `appendHookDispatchNotice(session, notice, appendRecord?)` 通过参数接收 Session append 能力。
- `appendRecord` 缺失时返回 `undefined`，不写记录，不抛错。
- `SessionEnd`、空 notice 和载荷语义保持不变。
- 活动记录降级只影响 `conversation.chat.flow` 的 Hook 分派行；外部命令执行和授权决策仍使用同一个 dispatch decision。

### 安全与兼容

- 不安装、不打包第二份 `@deepseek-ai/dsh-session` runtime。
- peerDependency 保留，用于类型与支持范围声明。
- Client artifact 继续不得包含 Session runtime import。
- npm 安装环境缺少可解析 Session runtime 时，插件必须完整启用，Settings API 正常。
- 当未来 Harness 通过正式 Cordis Service 暴露 plugin-record append 时，再移除动态 import 降级路径。

## 版本与文档

- package 版本从 `0.1.0` 升级到 `0.1.1`。
- README 双语说明：npm 安装环境若无法解析同实例 Session plugin-record API，Hooks/Settings 正常，Chat 活动行降级关闭，并在 Host 日志记录 warning。
- CHANGELOG/发布检查材料同步记录 0.1.1 修复。

## 验证

- RED：Host artifact 顶层 import 在无 Session 包目录中触发 `ERR_MODULE_NOT_FOUND`。
- GREEN：构建后的 Host 入口可在缺少 `@deepseek-ai/dsh-session` 的隔离目录 import；调用 loader 返回 `undefined` 而不失败。
- Loader 成功路径注入 mock append 函数，活动记录仍写入。
- Loader 失败路径只 warning 一次，Host apply 继续注册事件和 Settings API。
- 完整 `pnpm run check`、npm pack/dry-run、从 tarball/registry 安装和 live Host/Settings 验证。
