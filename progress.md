# 进度日志

## 会话：上游差异复核 + 翻译质量与缺失修复（第三轮独立复核）

### 当前状态
- **阶段：** 6 - 验证与交付（完成）
- **开始时间：** 当前会话

### 已执行操作
- 刷新 `upstream/master`（`3b155aa`）：`git rev-list --left-right --count upstream/master...master` = `0 35`，
  上游无新提交，本地 35 个提交全是中文集成。
- 审阅 `git diff upstream/master..master`（106 文件，+5321 / −1131）：`src/`（i18n、settings、window、setup、
  feedback、mods、terminal、wsl、macos、persist、sound、control、alert、mirror_sync、main）、
  `defaults/`（各界面 `tr()` 包装与两个 locale 文件）、`scripts/`（翻译门禁测试）、`api/`、`justfile`、`ci.yml`。
- 基线测试：Bun 290 通过；Rust `herdr-app --bins` 686 通过 / 0 失败；`api_lock` 2 通过。
- 翻译审查：
  - 键集：英文 1054 / 中文 1053（差 `english.only`，故意）。
  - 占位符：两处门禁都过。
  - 同英文不同译文：`Done`（3 键）、`None`（2 键）、`System`（2 键）三组，逐条确认语义正确。
  - 用独立扫描器（不复用门禁）全量扫 Rust 与 JS 的「上屏点」。
  - 对照上游源码，列出上游每一条英文文案，确认全部有对应键。

### 本轮修复

**Bug A1（破坏性）**：`main.rs` 在计算 `fresh` 之前调用 `settings::load_person()`，
而 `load_person()` 会创建 settings.json。于是 `fresh` 永远是 `false`，
首次启动按屏幕与系统文字大小定的初始缩放永远不生效。

修法：新增 `settings::peek_locale()`（只读不写），`main.rs` 用它发布语言。

**Bug A2（竞态）**：语言是进程级状态（后台线程也要用），并行测试互相干扰。
实测 `cargo test --bins i18n::` 15 轮内必现随机失败。

修法：`i18n::LanguageGuard` 持进程内的锁；macOS 菜单、WSL 等待、启动失败、
符号链接等断言英文的测试都拿守卫。

**Bug A3（竞态）**：`settings::set()` 每次安装设置都重发语言，会把别的测试选的语言改回英文。
修法：`cfg(test)` 下不再发布语言。

**漏翻 4 处**（`src/window.rs`）：两条「布局选项决定显示/尺寸」、一条「不是内置布局」、
一条「只能改动受支持的字段」。

**文档门禁**：`README.md` 里的 `cargo test -p herdr-app <filter>` 被文档检查器误认成
调用应用二进制 → `just docs-check` 失败。改用 `cargo test --package=herdr-app <filter>`。

**守门加强**：Rust 侧漏翻扫描加入「以 `{名字}` 或 `{名字:?}` 开头」的整句匹配
（红绿验证：回退修复后确实变红，并因此发现了第 4 处漏翻）。

### 验证结果

| 测试 | 结果 |
|------|------|
| Bun 全量（18 文件） | 290 通过 / 0 失败 / 3365 断言 |
| Rust `herdr-app --bins` | 687 通过 / 0 失败 / 2 忽略（基线 686，+1） |
| Rust `i18n::` 子集连跑 30 轮 | 0 失败（修复前 15 轮内必现） |
| Rust `herdr-app --test api_lock` | 2 通过 / 0 失败 |
| `bun scripts/docs.ts check` | 通过 |
| `cargo build --locked` | 通过 |
| 端到端（隔离 `HERDR_APP_HOME`） | `--help` / `ls` 不再创建 settings.json |

### 改动文件

- `src/settings.rs`：新增 `peek_locale()`；`set()` 在测试里不再发布语言；新测试
- `src/main.rs`：用 `peek_locale()` 发布语言
- `src/i18n.rs`：`LanguageGuard`；漏翻扫描加严
- `src/macos.rs`、`src/mod_files.rs`、`src/window.rs`：测试持语言守卫
- `src/window.rs`：4 处漏翻接键
- `defaults/locales/en-US.json`、`defaults/locales/zh-CN.json`：新增 4 组键
- `README.md`：文档检查器不再误判
- `CHANGELOG.md`、`lessons.md`、`findings.md`、`task_plan.md`：文档
