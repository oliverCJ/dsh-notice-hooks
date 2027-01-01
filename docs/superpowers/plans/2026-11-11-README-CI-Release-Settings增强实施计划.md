# README、CI、Release 与 Settings 增强实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use executing-plans (Native selected) to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** 重整双语 README、加入 hook-settings 截图、建立 CI/Codecov 与 tag Release 自动化，并按官方 DSH API 给配置文件增加打开按钮。

**Architecture:** 文档、GitHub Actions 和 Settings UI 分成三个任务。CI 只检查并上传 coverage；tag workflow 生成 GitHub Release tarball，不自动 npm publish。Settings 先解析官方 editor/open-file 能力，只有正式 API 存在时才接入；没有公开 API 时按钮保持禁用/不落地 shell fallback。

**Tech Stack:** Markdown、GitHub Actions YAML、Vitest coverage、React/TypeScript、Cordis Host/Client。

**Spec:** `docs/superpowers/specs/2026-11-11-README-CI-Release-Settings增强设计.md`

## Global Constraints

- README 市场详情由 GitHub `README.md` / `README.zh.md` 抓取；不修改 awesome-dsh-plugin 生成 README。
- CI 不发布 npm、不创建 tag、不修改 profile。
- Release workflow 只响应数字开头版本 tag（如 `0.1.4`），验证 tag 与 package version 一致，上传 `.tgz`。
- Codecov 使用安全 secret/OIDC，不把 token 写入仓库。
- Settings 打开文件必须使用官方公开 API；未找到 API 时不得调用 `open`、`start`、`xdg-open` 或 shell 打开任意路径。
- 不自动 commit、push、tag、publish 或市场 PR。

## Review Focus

1. README 截图相对链接在 GitHub/npm 展示中可解析；双语章节结构一致。
2. CI coverage 在无 token/PR fork 场景不泄露凭据且不会错误阻断基础测试。
3. Release workflow 不会在非 tag push 发布，也不会把错误版本 tarball 上传到 release。
4. Settings 打开按钮不会把任意 Host 返回路径直接交给 shell。
5. GitHub Actions 权限最小化，仅 Release job 需要 `contents: write`。

### Task 1：README 与截图

**Files:** `README.md`, `README.zh.md`, `assets/hook-settings.png`, `test/release-materials.spec.ts`

- [ ] RED：测试要求截图引用、双语章节、CC Notice 链接、安装后配置/授权说明。
- [ ] 运行 focused release-materials 测试确认 RED。
- [ ] 参考 `cc-notice/README.md` 重排章节；加入 `assets/hook-settings.png` 的 Settings 展示和中英文说明。
- [ ] 运行 focused test、检查图片尺寸/格式、`git diff --check`。

### Task 2：CI、Codecov 与 tag Release

**Files:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `package.json`, `vitest.config.ts`, tests/README release notes

- [ ] RED：新增静态 workflow 合约测试，要求 CI frozen install/check、Codecov、release tag/version 校验、pack/upload tarball、无 npm publish。
- [ ] 运行测试确认 RED。
- [ ] 实现 CI workflow：Node 24.9.0、pnpm 11.28.5、`pnpm install --frozen-lockfile`、coverage、Codecov。
- [ ] 配置 Vitest coverage 输出，使用现有测试环境，不改变测试命令语义。
- [ ] 实现 release workflow：数字版本 tag、检查 package version、`pnpm pack`、GitHub Release upload、`contents: write`。
- [ ] 升级/同步 package scripts 或发布文档（不自动发布 npm）。
- [ ] 运行 YAML/静态测试、`pnpm run check` 和本地等价 pack 验证。

### Task 3：Settings 默认编辑器按钮

**Files:** `src/client/settings-section.tsx`, `src/client/settings-section.module.css`, `src/client/api.ts`/Host route only if official API requires it, tests

- [ ] RED：测试路径旁按钮的 label、disabled 状态、点击行为和不改变 Hook 状态。
- [ ] 通过 Cordis Inspect/source 解析正式 editor/open-file API；记录精确 Service/Tool/Slot contract。
- [ ] 若官方 API 存在，实现 Host/Client 最小接线和跨平台错误处理；若不存在，实现 disabled explanatory state，不添加 shell fallback。
- [ ] 运行 Settings focused tests、typecheck。

### Task 4：完整验证与交付说明

- [ ] `pnpm run check`、coverage、pack/dry-run、`git diff --check`。
- [ ] GitHub workflow YAML 静态检查和 tarball 文件检查。
- [ ] 安装最新 tarball/当前 npm 版本验证 Settings、Host active。
- [ ] 独立复审，修复 Critical/Important。
- [ ] 记录市场 README probe 延迟、CI/Release 使用方法和 editor API 能力状态。

## Success Criteria

- GitHub README 双语结构清晰并展示真实 Settings 截图。
- CI 每次 PR/push 可执行检查并上传 Codecov。
- `0.1.4` 等数字版本 tag 可生成 GitHub Release tarball，不自动 publish npm。
- Settings 配置路径旁有安全的官方 editor button，或明确显示官方能力不可用且无危险 fallback。
- 全量验证通过。
