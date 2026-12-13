# 发现与决策 — 第三轮复核（独立复核，不采信前两轮结论）

## 需求

- 检查当前分支与上游最新 `master` 的全部差异。
- 检查本地修改是否造成行为破坏。
- 检查简体中文翻译质量与缺失。
- 全部修复优化。

## 上游差异概况

- 上游 `upstream/master` = `3b155aa`，本地 `master` = `ffb7bde`，本地领先 35 个提交。
- `git rev-list --left-right --count upstream/master...master` = `0  35`：上游无新提交。
- 差异规模：`git diff --stat upstream/master..master` = 106 文件，+5321 / −1131。

## 本轮基线测试

| 测试 | 结果 |
|------|------|
| Bun 全量（18 文件） | 290 通过 / 0 失败 |
| Rust `herdr-app --bins` | 686 通过 / 0 失败 / 2 忽略 |
| Rust `herdr-app --test api_lock` | 2 通过 / 0 失败 |

## 本轮发现的问题

### A. 破坏性 Bug

#### A1. 启动时读语言会创建 settings.json，首次启动的缩放再也不生效

`src/main.rs` 在计算 `fresh` **之前**调用 `settings::load_person()` 来发布界面语言，
而 `load_person()` 在 settings.json 缺失时会**写入**默认设置。于是：

1. 启动 → `load_person()` 创建了 settings.json
2. `let fresh = !settings::path().exists();` → 永远 `false`
3. `if fresh { let zoom = settings::first_zoom(width); ... }` → 永远不执行

按屏幕宽度与系统文字大小（GNOME 的大字、Windows 的「放大文字」）定的初始缩放，
在本地这一版里完全失效。上一轮把语言从 `thread_local!` 挪到进程级时引入了这个顺序问题。

修法：新增 `settings::peek_locale()`（只读不写），`main.rs` 用它发布语言。

#### A2. 进程级语言状态让并行测试互相干扰

`i18n::CURRENT` 是进程级的 `RwLock`（这是对的：后台线程也要用界面语言）。
但每个改语言的测试都在改**同一个**值：

- `i18n::tests::the_language_is_the_same_on_every_thread` 设成 `zh-CN`
- `i18n::tests::an_unsupported_language_follows_the_system` 断言 `en-US`
- `mod_files::tests::a_write_that_fails_on_another_thread_speaks_the_chosen_language` 设成 `zh-CN`

实测：`cargo test --locked --bins i18n::` 连跑 15 轮，第 9 轮出现
`an_unsupported_language_follows_the_system` 失败（`left: "zh-CN", right: "en-US"`）。
全量 `--bins` 偶发 `the_rust_side_shows_no_english_of_its_own` 失败。

#### A3. `settings::set()` 会重发语言，冲掉别的测试选的语言

`settings::set()` 每次安装设置都调 `crate::i18n::set_locale(Some(&s.locale))`。
`src/terminal.rs` 的字体测试只改字体，但它顺带把全局语言重置成 `en-US`——
如果另一个测试正在断言中文，就被它改掉了。

修法：`cfg(test)` 下 `settings::set()` 不再发布语言（测试自己选）。

### B. 漏翻译

Rust 侧漏翻扫描的门槛是「首字母大写 + 至少两个词 + 不含 `/ \ _ { }`」。
下面三条以 `{` 开头，被当成占位符跳过了：

| 位置 | 英文 |
|------|------|
| `src/window.rs` | `{id:?} visibility is set by a layout option in Settings → Look` |
| `src/window.rs` | `{id:?} size is set by a layout option in Settings → Look` |
| `src/window.rs` | `{name:?} isn't a layout Herdr ships` |

第四条不在上表里，是加严扫描后才发现的：

| 位置 | 英文 |
|------|------|
| `src/window.rs` | `Only supported click/look fields can change on Herdr's own layouts: clone one for other changes` |

### C. 文档门禁失败（CI 会红）

`README.md` 里的 `cargo test -p herdr-app the_rust_side_shows_no_english_of_its_own`
被 `scripts/docs.ts` 的示例检查器误认成调用应用二进制
（它的正则 `[\w./-]+/herdr-app` 匹配 `-p herdr-app` 后面的一切），
报 `unknown command or flag: the_rust_side_shows_no_english_of_its_own`。

`git stash` 对照确认这是本地这一版引入的（上游 README 没有这句），
`just docs-check` 在 Linux CI 上会失败。

### D. 未采纳：命令协议错误保持英文

`self.fail(...)` 的错误串会同时出现在**两处**：

- 人的界面：toast（标题已翻译：`window.command_failed`）
- Agent 的协议：`{"error": "..."}`（`defaults/AGENTS.md` 第 938 行写明了这是协议）

把协议错误也翻译会改变 Agent 读到的内容。设计文档明确「不修改命令名称、参数、
设置 JSON 键的既有语义」，所以这些错误串保持英文，只翻译真正的人类标签。

## 修法

### A1：读语言只读不写

`settings::peek_locale()` 只解析文件里的 `locale` 字段，读不到就当没有。
`main.rs` 用它发布语言，`fresh` 的计算回到干净状态。

### A2/A3：改全局状态的测试要串行

`i18n::LanguageGuard` 持一把进程内的 `Mutex`，改语言的测试拿住它，
读语言的测试也就被挡住。守卫在 drop 时把语言放回原值。

断言英文文案的测试（macOS 菜单项、WSL 等待提示、启动失败、符号链接）
都拿一个 `LanguageGuard::english()`。

### B：扫描要另外匹配「占位符开头」的整句

在 `src/i18n.rs` 的漏翻扫描里加一条正则：
`\{[a-z_][a-z0-9_]*(?::[^}]*)?\} [^"]*[A-Z][^"]*`（≥4 词）。
红绿验证：把修复回退成英文，扫描确实报错。

### C：文档里的 cargo 命令用 `--package=`

`cargo test --package=herdr-app <filter>` 里的 `herdr-app` 前面是 `=`，
检查器的正则要求前面是 `/` 或路径字符，因此不会误判。

## 验证结果

| 测试 | 结果 |
|------|------|
| Bun 全量（18 文件） | 290 通过 / 0 失败 / 3365 断言 |
| Rust `herdr-app --bins` | 687 通过 / 0 失败 / 2 忽略（基线 686，+1） |
| Rust `i18n::` 子集连跑 30 轮 | 0 失败（修复前 15 轮内必现） |
| Rust `herdr-app --test api_lock` | 2 通过 / 0 失败 |
| `bun scripts/docs.ts check` | 通过 |
| 端到端（隔离 `HERDR_APP_HOME`） | `--help` / `ls` 不再创建 settings.json |

## 翻译审查结论

- 键集：en 1057 / zh 1056（差 `english.only`，故意）；占位符全一致。
- 同英文不同译文 3 组（`Done` / `System` / `None`）逐条核对，语义均正确。
- 术语一致性：Terminal/Space/Tab/Pane/Layout/Mod/Search/Close 等 20 组全部一致。
- 独立扫描（不复用门禁）Rust 与 JS 的上屏点：除本轮修的 4 处外无漏翻；
  JS 侧剩下的都是产品名、颜色或协议串（`Herdr 98`、`#ffffff`、`user@host`）。
