# 任务计划：上游差异复核 + 简体中文翻译修复（第二轮独立复核）

## 目标

独立复核本地分支与上游 `master` 的差异，检查本地改动是否造成行为破坏，
检查简体中文翻译的质量与缺失，全部修复。

## 当前状态

完成。上游无新提交（本地领先 34）。基线：Bun 290 通过、Rust 686 通过
（`kitchen_sink` 的 zlib 失败为上游 Windows QuickJS 限制，`git stash` 对照确认）。

## 各阶段

### 阶段 1：上游差异复核
- [x] `git fetch upstream`，上游 `3b155aa` 无新提交，本地领先 34
- [x] 审阅 `git diff upstream/master..master`（103 文件，+5153 / −1118）
- [x] 确认上游行为未被本地化破坏
- **状态：** complete

### 阶段 2：基线测试
- [x] Bun 全量：290 通过 / 0 失败
- [x] Rust `herdr-app --bins`：683 通过 / 0 失败 / 2 忽略
- [x] `kitchen_sink` 失败为上游 Windows QuickJS zlib 限制（`git stash` 对照确认）
- **状态：** complete

### 阶段 3：翻译质量与缺失审查
- [x] 键集一致性、占位符一致性、死键检查（既有门禁，全过）
- [x] Rust 侧「上屏点」全量扫描（独立写扫描器）
- [x] JS 侧「上屏点」全量扫描（独立写扫描器）
- [x] 同英文不同译文的键逐条比对
- [x] 术语一致性核对（Terminal/Space/Tab/Pane/Layout/Mod/Search/Close…）
- [x] API 兼容性基线（`api/` vs `api/released/`）
- **状态：** complete

### 阶段 4：修复
- [x] **Bug A1（破坏性）**：界面语言存在 `thread_local!` 里 → 后台线程永远用默认语言。
      改为进程级 `RwLock`（`i18n::current_locale()`），`settings::set()` 与启动时发布。
- [x] **Bug B1**：字体选择器 `Default (${def})` 硬编码英文 → `settings.font_default`
- [x] **漏翻 C1**：终端查找栏（`.placeholder("Find in terminal")`、`"Searching…"`、`"No matches"`、`"N matches"`）
- [x] **漏翻 C2**：`control.rs` 反馈草稿提示（`eprintln!`）
- [x] **漏翻 C3**：`persist.rs` "Too many symlinks"
- [x] **漏翻 C4**：`terminal.rs` "the pasted image"
- [x] **漏翻 C5**：`wsl.rs` "Cannot convert {path} for WSL"
- [x] **漏翻 C6**：`sound.rs` "MCI error {code}"
- **状态：** complete

### 阶段 5：守门加强
- [x] `i18n::tests::the_language_is_the_same_on_every_thread`（红绿验证）
- [x] `mod_files::tests::a_write_that_fails_on_another_thread_speaks_the_chosen_language`
      （红绿验证：回退修复后确实变红）
- [x] Rust 侧漏翻扫描加严：加入 `.placeholder(`、`eprintln!`、`Err(`、`ok_or(`、
      `Error::other(`；跳过 `#[cfg(test)] mod tests` 块；词数门槛 3 → 2
- **状态：** complete

### 阶段 6：验证与交付
- [x] Bun 全量：290 通过 / 0 失败
- [x] Rust 全量：686 通过 / 0 失败 / 2 忽略（比基线 +3）
- [x] `api_lock`：基线与生成物一致
- [x] `CHANGELOG.md` 已更新
- [x] `lessons.md` 已记录 4 条经验
- [x] `findings.md` / `progress.md` 已更新
- **状态：** complete

## 关键决策

### A1 修法：语言是进程级状态，不放在 `thread_local!` 里

`src/settings.rs` 的 `CURRENT` 是 `thread_local!`。后台线程（写文件、WSL 路径转换、
发送反馈的线程）调 `settings::get()` 拿到的是 `Settings::default()`，语言是系统默认
而不是用户选的，于是这些失败提示永远显示英文。

界面语言是**整个应用**的一个设置，不是某个线程的。改为 `src/i18n.rs` 里的
`static CURRENT: RwLock<&'static str>`：
- `i18n::current_locale()`：任何线程都能读到当前语言
- `i18n::set_locale(Option<&str>)`：`settings::set()` 时发布；启动时（`main.rs`）
  也发布一次，让命令行与安装向导也说这门语言

`src/feedback.rs` 的 `tr_in(locale, key)` 保留：它按**请求发出时**的语言回复，
即使用户在请求路上改了语言。

### B1 修法：字体选择器

`defaults/frame/settings/pages/look.js` 的 `Default (${def})` 是模板字符串，
既不是字面量也不是键，所以两套门禁都扫不到。改为
`tr("settings.font_default", "Default ({font})", { font: def })`。

### 未采纳：改 `settings.appearance` 的分组标题

`settings.appearance`（英文 "Appearance"，中文「配色」）是设置 › 外观 里的分组标题，
下面装的是「配色模式」这一项。中文读成「配色 › 配色模式」略同义反复，但侧栏那一项
已译作「外观」，两个「外观」反而更混淆。保留现状（`配色`），改动收益不抵歧义。
