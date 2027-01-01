# npm 安装 Host 可选 Session 依赖实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use executing-plans (Native execution selected) to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** 发布 `0.1.1`，使 npm 安装的插件在无法解析 `@deepseek-ai/dsh-session` 时仍可启动 Host、执行 Hooks 和提供 Settings，仅安全降级 Chat 活动行。

**Architecture:** 把 `appendPluginRecord` 从顶层静态 import 改为 `apply()` 时可选动态加载；活动记录函数通过参数注入 append 能力。Host artifact 测试在缺少 Session runtime 的隔离条件下验证加载不失败，loader 成功路径仍验证活动记录。

**Tech Stack:** TypeScript ESM、Cordis Host、Vitest、Node ESM、npm pack。

**Spec:** `docs/superpowers/specs/2026-11-09-npm安装Host可选Session依赖设计.md`

## Global Constraints

- 不把 `@deepseek-ai/dsh-session` 加入 dependencies，不打包第二份 Session runtime。
- peerDependency 和兼容范围保持不变。
- 缺失 Session runtime 只关闭 Chat 活动记录，不影响 Runner、Scope Manager、授权、Settings API。
- warning 每次插件 apply 最多一次，不泄露路径或堆栈到 UI。
- Client artifact 不得出现 Session runtime import。
- 版本升级为 `0.1.1`；不自动 commit、tag、push 或真实 publish。

## Review Focus

1. 动态 import 失败必须被完整 containment，Host apply 仍注册事件/API。
2. append 导出存在但不是函数时必须安全降级。
3. append 成功路径必须使用传入的同实例函数，不自行安装/加载第二份 runtime。
4. 活动能力缺失时命令 dispatch 仍执行 admitted Hooks。
5. npm tarball 的 Host artifact 不得保留顶层 Session runtime import。

### Task 1：Host 可选 Session runtime 与 0.1.1 发布材料

**Files:**
- Modify: `src/dispatch-notice.ts`
- Modify: `src/index.ts`
- Test: `test/dispatch-notice.spec.ts`
- Test: `test/index.spec.ts`
- Create: `test/host-artifact.spec.ts`
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `README.md`
- Modify: `README.zh.md`
- Modify: `CLAUDE.md`
- Modify: `docs/2026-11-06-npm-0.1.0发布前检查报告.md` 或新增 0.1.1 报告

**Interfaces:**
- `loadAppendPluginRecord(importer?) => Promise<AppendPluginRecord | undefined>`：捕获 import/shape 失败。
- `appendHookDispatchNotice(session, notice, appendRecord?)`：append 缺失时返回 undefined。
- `dispatch()` 使用 apply 时解析出的 append 函数。

- [ ] 写 RED：dispatch notice 缺少 append 时不抛且不写；注入 mock append 时保持记录语义。
- [ ] 写 RED：loader import reject/无效导出返回 undefined并 warning；Host apply 继续完成注册。
- [ ] 写 RED Host artifact：构建产物不得在 `lib/dispatch-notice.js` 顶层静态 import Session；隔离 import 不报 `ERR_MODULE_NOT_FOUND`。
- [ ] 运行 focused tests确认 RED。
- [ ] 最小实现 type-only import、可选 loader 和 append 参数注入。
- [ ] 升级 package/lock 到 `0.1.1`，同步 README、CLAUDE 和 0.1.1 发布报告。
- [ ] 运行 focused tests、typecheck、`pnpm run check`、`git diff --check`。
- [ ] 运行 npm pack/dry-run，不真实发布。
- [ ] 独立最终 review；修复 Critical/Important 后重跑全套。
- [ ] 通过 Plugin Manager 安装 packed/npm 形态，确认 Host active、Settings API 正常；检查 warning 与活动行降级。

## Success Criteria

- npm 安装版不再因 `ERR_MODULE_NOT_FOUND @deepseek-ai/dsh-session` 启动失败。
- Settings 不再显示不兼容响应。
- Hooks 与授权功能保持正常。
- Session append 能力缺失时仅活动行降级，并有一次 Host warning。
- `0.1.1` tarball/dry-run 和完整测试通过。
