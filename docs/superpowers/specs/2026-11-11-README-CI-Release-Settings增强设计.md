# README、CI、Release 与 Settings 增强设计

## 目标

为 dsh-notice-hooks 完成四项发布准备与体验增强：

1. 参考 cc-notice 的结构重整双语 README，并展示 `assets/hook-settings.png`。
2. 增加 GitHub Actions CI，执行冻结依赖检查、完整测试和 Codecov 覆盖率上传。
3. 增加 tag 触发的 GitHub Release workflow，执行检查、打包并上传 `.tgz`，不自动 publish npm。
4. 在 Settings 配置文件路径后增加打开文件图标，优先接入 DSH 官方默认编辑器 API。

## 市场 README 说明

awesome-dsh-plugin 的卡片简介来自投稿 YAML；详情页 README 由上游 `probe-readmes` 定期抓取 GitHub 根目录 `README.md` 与 sibling `README.zh.md`，写入上游 `data/readmes.json`。收录后 README 可能等待上游定时 probe 刷新，不是插件仓库未提供 README。

## README 结构

英文和中文 README 使用相同章节结构：

- 标题、简短定位和语言切换。
- Quick start / 快速开始。
- Recommended companion: CC Notice / 推荐搭配：CC Notice。
- Settings 截图展示：`assets/hook-settings.png`。
- Profile 支持矩阵。
- 配置格式与作用域。
- 配置启用与执行授权分离。
- 14 个事件与 matcher。
- 命令执行和 stdin 协议。
- Settings 审核交互。
- Chat activity feedback。
- 限制、隔离、故障排查和开发检查。

截图使用相对链接 `assets/hook-settings.png`，同时确保文件进入 GitHub `main`；npm tarball 是否携带该图由 package `files` 明确控制，本轮保留市场/源码 README 资源，不把开发文档塞入运行包。

## GitHub Actions CI

新增 `.github/workflows/ci.yml`：

- 触发：push 到 `main`、所有 pull request。
- Node.js 24.9.0，pnpm 11.28.5。
- `pnpm install --frozen-lockfile`。
- `pnpm run check`。
- 生成覆盖率报告并上传 Codecov；Codecov token 使用 GitHub OIDC/tokenless 配置，若仓库设置要求 token 则从 secret 读取，不把 token 写入仓库。
- 不执行 npm publish、Git tag 或 profile 安装。

若当前 Vitest 未输出 coverage，增加最小 coverage 配置/脚本，保持既有测试行为不变。

## GitHub Release Workflow

新增 `.github/workflows/release.yml`：

- 触发：推送数字开头版本 tag（如 `0.1.4`）。
- checkout tag 对应 commit。
- Node/pnpm 固定版本，`pnpm install --frozen-lockfile`。
- 执行 `pnpm run check`。
- 执行 `pnpm pack`，提取生成的 `dsh-notice-hooks-<package.version>.tgz`。
- 使用 `softprops/action-gh-release` 或 GitHub 官方 release action 创建/更新 Release，并上传 tarball。
- 权限仅 `contents: write`。
- 不运行 `npm publish`；npm 发布继续由维护者手工执行。
- tag 与 package version 不一致时 workflow 失败。

## Settings 打开文件

当前公开 Host Service 目录未发现明确的“默认编辑器打开文件” Service。实现前必须通过 `cordis_inspect_list/query` 或 Harness 源码确认正式接口。

允许的实现顺序：

1. 找到官方 Host Service/Client action，按其公开类型接入。
2. 若当前 DSH 版本没有公开接口，只有在用户明确接受后才使用受控跨平台 fallback。
3. 当前已获用户明确接受 fallback：Host 从已验证 scope store 获取路径，Client 只传 public scope ID；按平台调用 `open`、`explorer.exe` 或 `xdg-open`，使用 `shell: false`，不接受任意 Client 路径。

目标交互：

- 路径旁显示图标按钮，tooltip/aria-label 为 Open configuration file / 打开配置文件。
- 配置不存在或打开能力不可用时禁用并给出可访问提示。
- 点击不改变 Hook 状态，不写配置，不授权。

## 非目标

- 不自动 npm publish。
- 不自动 commit、push、tag、市场 PR。
- 不修改 awesome-dsh-plugin 上游 README。
- 不把 `@deepseek-ai/dsh-session` 改成普通 dependency。
- 不在未确认官方 API 前使用 shell 打开任意路径。

## 验证

- README 双语、截图链接、CC Notice 链接和安装说明测试。
- GitHub Actions YAML 静态校验和本地等价命令。
- Codecov coverage 文件生成。
- Release workflow tag/version/tarball 断言。
- `pnpm run check`、`git diff --check`、npm dry-run。
- Settings icon/render/accessibility tests；官方 editor API 可用时执行真实打开能力验证，否则明确记录 blocked capability。
