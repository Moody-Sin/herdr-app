# 进度日志

## 会话：上游差异复核 + 翻译质量与缺失修复（第二轮独立复核）

### 当前状态
- **阶段：** 6 - 验证与交付（完成）
- **开始时间：** 当前会话

### 已执行操作
- 刷新 `upstream/master`（`3b155aa`）：`git rev-list --left-right --count upstream/master...master` = `0 34`，
  上游无新提交，本地 34 个提交全是中文集成。
- 审阅 `git diff upstream/master..master`（103 文件，+5153 / −1118）：`src/`（i18n、settings、window、setup、
  feedback、mods、terminal、wsl、macos、persist、sound、control）、`defaults/`（各界面 `tr()` 包装与
  两个 locale 文件）、`scripts/`（翻译门禁测试）、`api/`（`translate` 声明，已同步 `api/released/`）。
- 基线测试：Bun 290 通过；Rust `herdr-app --bins` 683 通过 / 0 失败。
  - `kitchen_sink` 报 `incomplete deflate stream`：`git stash` 对照确认基线同样失败，
    是上游 Windows QuickJS 的 zlib 限制。
- 翻译审查：
  - 键集：英文 1044 / 中文 1043（差 `english.only`，故意）。
  - 占位符：`src/i18n.rs` 与 `scripts/locales.test.ts` 两处门禁都过。
  - 同英文不同译文：`Done`（3 键）、`None`（2 键）、`System`（2 键）三组，逐条确认语义正确。
  - 术语一致性：Terminal/Space/Tab/Pane/Layout/Mod/Search/Close/Rename 等 20 组，全部一致。
  - 用独立扫描器（不复用门禁）全量扫 Rust 与 JS 的「上屏点」。

### 本轮修复

**Bug A1（破坏性）**：`settings::get()` 读 `thread_local!`，后台线程拿到的是
`Settings::default()`——语言是系统默认而不是用户选的。写文件、WSL 路径转换、
发送反馈的线程因此永远显示英文失败提示。

修法：界面语言是整个应用的一个设置，改为进程级 `RwLock`
（`i18n::current_locale()` / `i18n::set_locale()`），在 `settings::set()` 与
`main.rs` 启动时发布。

**漏翻 6 处**：字体选择器 `Default (${def})`、终端查找栏 4 句、反馈草稿提示、
"Too many symlinks"、"Cannot convert {path} for WSL"、"MCI error {code}"、
"the pasted image"。

**守门加强**：
- 新增 2 个测试（`the_language_is_the_same_on_every_thread`、
  `a_write_that_fails_on_another_thread_speaks_the_chosen_language`），
  后者做过红绿验证：回退修复后确实变红。
- Rust 侧漏翻扫描加严（新增 `.placeholder(`、`eprintln!`、`Err(`、`ok_or(`、
  `Error::other(` 上屏点；跳过 `#[cfg(test)] mod tests` 块；词数门槛 3 → 2）。

### 验证结果

| 测试 | 结果 |
|------|------|
| Bun 全量（18 文件） | 290 通过 / 0 失败 / 3361 断言 |
| Rust `herdr-app --bins` | 686 通过 / 0 失败 / 2 忽略（基线 683，+3） |
| Rust `herdr-app --test api_lock` | 2 通过 / 0 失败 |
| Rust `herdr-app --test kitchen_sink` | 1 失败（上游 zlib 限制，`git stash` 对照确认） |
| `cargo build --locked` | 通过 |

### 改动文件

- `src/i18n.rs`：进程级语言状态 + 2 个测试 + 扫描器加严
- `src/window.rs`：`tr()` 读全局语言
- `src/settings.rs`：`set()` 发布语言
- `src/main.rs`：启动时发布语言（在命令行与安装向导之前）
- `src/feedback.rs`、`src/macos.rs`、`src/mods.rs`：改读全局语言
- `src/control.rs`、`src/persist.rs`、`src/sound.rs`、`src/terminal.rs`、`src/wsl.rs`：漏翻接键
- `src/mod_files.rs`：后台线程语言测试
- `defaults/frame/settings/pages/look.js`：字体选择器接键
- `defaults/locales/en-US.json`、`defaults/locales/zh-CN.json`：新增 10 组键
- `CHANGELOG.md`、`lessons.md`、`findings.md`、`task_plan.md`：文档
